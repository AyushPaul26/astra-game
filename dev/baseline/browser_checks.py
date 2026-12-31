"""Offline entry, fixed HUD views and one real-time input recording."""
import json
import math
import os
import subprocess
import sys
import tempfile
import traceback
from collections import Counter
from importlib.metadata import version
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
VIEWPORT = {"width": 1920, "height": 1080}
STILLS = ("moor", "lamp", "gateFight", "paperGuard", "duel", "oniFight")
FIXED_TICKS = 90


def write(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def check(condition, message):
    if not condition:
        raise AssertionError(message)


def attach_log(page, log):
    def console(message):
        if message.type in ("error", "warning"):
            log[message.type].append(message.text[:800])

    page.on("console", console)
    page.on("pageerror", lambda err: log["pageerror"].append(str(err)[:800]))
    page.on("requestfailed", lambda req: log["failed"].append([req.url[:200], req.failure]))
    page.on("request", lambda req: log["external"].append(req.url[:200])
            if req.url.startswith(("http:", "https:")) else None)
    page.on("crash", lambda _: log["pageerror"].append("Page crashed"))


def offline_entry(page, result):
    def state(label, expected):
        save = page.evaluate("JSON.parse(localStorage.getItem('astra-story-01'))")
        check(save["cursor"] == expected, f"{label}: checkpoint {save['cursor']}")
        result["steps"].append({"action": label, "save": save})

    result["steps"] = []
    result["initialSettings"] = page.evaluate("JSON.parse(localStorage.getItem('astra-settings-01'))")
    check(page.evaluate("localStorage.getItem('astra-story-01') === null"), "Unexpected initial save")
    page.get_by_role("button", name="Play", exact=True).click()
    page.get_by_role("heading", name="The last place").wait_for()
    state("Play from empty storage", "opening")
    page.locator("#skip").click()
    page.locator('[data-mode="play"]').wait_for()
    page.wait_for_function("document.getElementById('mission-hint').textContent.length>0")
    state("Skip scene to real 3D", "moor")
    result["scripts"] = page.evaluate("Array.from(document.scripts, s=>s.getAttribute('src'))")
    result["three"] = page.evaluate("THREE.REVISION")
    page.reload()
    page.get_by_role("button", name="Continue", exact=True).click()
    page.locator('[data-mode="play"]').wait_for()
    state("Reload and Continue", "moor")
    page.keyboard.press("Escape")
    page.get_by_role("button", name="Restart encounter").click()
    page.locator('[data-mode="play"]').wait_for()
    state("Restart encounter", "moor")
    page.keyboard.press("Escape")
    page.get_by_role("button", name="Main menu").click()
    page.locator('[data-open="chronicle"]').click()
    page.get_by_role("button", name="Prologue").click()
    state("Chronicle replays unlocked chapter", "opening")
    page.keyboard.press("Escape")
    page.get_by_role("button", name="Main menu").click()
    page.locator("#new-story").click()
    page.get_by_role("button", name="Begin from the prologue").click()
    state("New story", "opening")
    result["keys"] = page.evaluate("Object.keys(localStorage).sort()")
    check(result["keys"] == ["astra-settings-01", "astra-story-01"], "Unexpected save keys")


def live_inputs(page):
    """Use Playwright's keyboard and pointer on the same application loop as a player."""
    page.wait_for_function("control.frames.length >= 3")
    page.mouse.move(1000, 630)
    page.keyboard.down("w")
    page.wait_for_timeout(440)
    page.mouse.down(button="right")
    page.mouse.move(1074, 642, steps=12)
    page.mouse.up(button="right")
    page.wait_for_timeout(150)
    page.keyboard.up("w")
    page.wait_for_function("control.arena.player.speed < .15")
    page.wait_for_timeout(390)
    page.keyboard.press("f")
    page.keyboard.down("q")
    page.wait_for_timeout(510)
    page.keyboard.up("q")
    for key in ("j", "j", "k", "j", "k", "j", "j", "k"):
        page.keyboard.press(key)
        page.wait_for_timeout(500 if key == "j" else 760)
    page.keyboard.down("l")
    page.wait_for_timeout(380)
    page.keyboard.up("l")
    page.wait_for_timeout(600)


def percentiles(values):
    ordered = sorted(values)
    return {str(p): round(ordered[math.ceil(len(values)*p/100) - 1], 3) for p in (50, 95)}


def summarize(frames):
    result = {
        "frames": len(frames),
        "frameStartIntervalMs": percentiles([b["ms"]-a["ms"] for a,b in zip(frames, frames[1:])]),
        "loopMs": percentiles([f["loopMs"] for f in frames]),
        "passes": {}
    }
    for name in ("main", "reflection", "shadow"):
        passes = [p for f in frames for p in f["passes"] if p["name"] == name]
        check(passes, f"Missing {name} pass")
        result["passes"][name] = {
            "count": len(passes), "size": passes[0]["size"],
            **{key: percentiles([p[key] for p in passes])
               for key in ("calls", "triangles", "points", "lines", "submitMs")}
        }
    return result


def verify_sequence(report, frames):
    events = report["events"]
    turn = next(e["ms"] for e in events if e["type"] == "pointer" and e["dx"])
    stop = next(e["ms"] for e in events if e.get("code") == "KeyW" and not e["down"])
    attack = next(e["ms"] for e in events if e.get("code") == "KeyJ" and e["down"])
    check(turn < stop < attack, "Walk, turn, stop, attack order")
    check(any(f["speed"] > 1 and f["ms"] < turn for f in frames), "No walk before turn")
    check(any(abs(f["yaw"]) > .1 and f["ms"] < attack for f in frames), "No turn")
    check(any(f["speed"] < .15 and stop < f["ms"] < attack for f in frames), "No stop")
    cues = Counter(e["id"] for e in events if e["type"] == "cue")
    check(cues["swing"] > 0 and cues["hit"] + cues["heavy"] > 0, "No registered combat contact")
    report["cues"] = dict(cues)


def convert_clip(video, path):
    # A browser recording includes HTML and CSS layered on top of the 3D canvas.
    subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-threads", "3", "-i", str(video.path()),
                    "-an", "-c:v", "libx264", "-threads", "4", "-preset", "veryfast", "-crf", "17",
                    "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(path)], check=True, timeout=120)
    info = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
        "stream=codec_name,width,height,avg_frame_rate,nb_frames,duration", "-of", "json", str(path)
    ]))["streams"][0]
    check([info["width"], info["height"]] == list(VIEWPORT.values()), "Video output size")
    check(float(info["duration"]) >= 6, "Short video stream")
    return info


def capture(browser, entry, out, name, scratch):
    is_clip = name == "walk-turn-stop-fight"
    cursor = "gateFight" if is_clip else name
    recording = {"record_video_dir": scratch, "record_video_size": VIEWPORT} if is_clip else {}
    context = browser.new_context(offline=True, viewport=VIEWPORT, device_scale_factor=1,
                                  reduced_motion="no-preference", **recording)
    log = {k: [] for k in ("pageerror", "error", "failed", "external", "warning")}
    result = {"case": name, "entry": "file:///…/index.html", "offline": True, "browser": browser.version,
              "playwright": version("playwright"), "log": log}
    try:
        page = context.new_page()
        page.set_default_timeout(55000)
        attach_log(page, log)
        if name != "offline":
            options = json.dumps({"cursor": cursor, "fixedTicks": 0 if is_clip else FIXED_TICKS})
            observer = (HERE / "observe.js").read_text(encoding="utf-8")
            page.add_init_script(f"({observer})({options})")
        page.goto(entry)
        if name == "offline":
            offline_entry(page, result)
        else:
            page.get_by_role("button", name="Continue", exact=True).click()
            page.locator('[data-mode="play"]').wait_for()
            if is_clip:
                live_inputs(page)
                video = page.video
            else:
                page.wait_for_function("control.frozen", timeout=120000)
                page.locator("#chapter-banner").wait_for(state="hidden")
                page.locator("#toast").wait_for(state="hidden")
                page.wait_for_function("document.getElementById('hud-face').naturalWidth>0")
                destination = out / (name + ".png")
                page.screenshot(path=destination)
                with Image.open(destination) as im:
                    check(list(im.size) == list(VIEWPORT.values()), "Screenshot output size")
                    check(im.convert('L').getextrema()[1] > 80, "Empty screenshot")
            report = page.evaluate("control.report()")
            frames = report.pop("frames")
            frame_file = name + "-frames.json"
            (out / frame_file).write_text(json.dumps(frames, separators=(",", ":")) + "\n", encoding="utf-8")
            result.update(report, rawFrames=frame_file)
            result["method"] = {
                "clock": "fixed 1/60 s on each app frame" if not is_clip else "live app animation loop",
                "timing": "performance.now() wall time at tick start and around CPU calls, including any driver waits",
                "passes": "Camera render counters after each render. Shadow deltas before Three.js resets them.",
                "caveat": "Main submission includes nested shadow work. No GPU timers. Load and enter excluded."
            }
            result["lastFrame"] = frames[-1]
            result["measured"] = summarize(frames)
            check(report["fresh"] and report["hud"]["visible"], "Expected isolated profile and visible HUD")
            check(report["settings"]["difficulty"] == "standard" and report["settings"]["quality"] == "high",
                  "Unexpected capture preset")
            if is_clip:
                verify_sequence(result, frames)
            else:
                check(len(frames) == FIXED_TICKS, "Wrong frame")
                check(frames[-1]["position"] == report["initial"]["position"], "Fixed start moved")
        context.close()
        if is_clip:
            result["video"] = convert_clip(video, out / (name + ".mp4"))
        check(not any(log[k] for k in ("pageerror", "error", "failed", "external")), str(log)[:600])
        result["status"] = "PASS"
    except Exception:
        result.update(status="FAILED", failure=traceback.format_exc())
        context.close()
    write(out / (name + ".json"), result)
    print(name, result["status"], result.get("failure", "")[-600:], flush=True)
    return result["status"]


def run_browser(root, out, cases=None):
    out.mkdir(parents=True, exist_ok=True)
    cache = Path.home() / "AppData" / "Local" / "ms-playwright"
    if cache.is_dir():
        os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", str(cache))
    args = ["--use-angle=d3d11"] if sys.platform == "win32" else []
    with sync_playwright() as pw, tempfile.TemporaryDirectory(prefix="astra-video-") as temp:
        browser = pw.chromium.launch(headless=True, args=args)
        try:
            return {case: capture(browser, (root / "index.html").as_uri(), out, case, temp)
                    for case in cases or ["offline", *STILLS, "walk-turn-stop-fight"]}
        finally:
            browser.close()
