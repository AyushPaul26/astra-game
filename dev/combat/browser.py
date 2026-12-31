"""Offline HUD comparison and live browser input. Run with python dev/combat/browser.py."""
from pathlib import Path
import json
import os
import sys
import tempfile
import traceback
sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE.parent / "baseline"))
import run as baseline
import browser_checks as browser
from playwright.sync_api import sync_playwright


def capture(chromium, game, out, cursor, ticks, before=False):
    name = ("before-" if before else "after-") + cursor
    context = chromium.new_context(offline=True, viewport=browser.VIEWPORT, device_scale_factor=1)
    page = context.new_page()
    log = {k: [] for k in ("error", "pageerror", "failed", "external", "warning")}
    browser.attach_log(page, log)
    observer = (HERE.parent/"baseline/observe.js").read_text(encoding="utf8")
    settings = json.dumps(dict(cursor=cursor, fixedTicks=ticks))
    # Fixed views use the same public pointer and key edges on both builds.
    control = """
    document.addEventListener('DOMContentLoaded', () => {
        const tick=AstraArena.prototype.tick;
        AstraArena.prototype.tick=function(...args){
            if(!control.frozen && control.frames.length===control.fixedTicks-34){
                const m=this.markers[0].root.position,p=this.player.pos;
                this.pointer(-Math.atan2(p.x-m.x,p.z-m.z)/.006,0);
                this.input('KeyL',true);
            }
            return tick.apply(this,args);
        }
    });
    """
    try:
        page.add_init_script(f"({observer})({settings});\n"+control)
        page.goto((game/"index.html").as_uri())
        page.get_by_role("button",name="Continue",exact=True).click()
        page.wait_for_function("control.frozen",timeout=140000)
        page.locator("#chapter-banner").wait_for(state="hidden")
        page.locator("#toast").wait_for(state="hidden")
        page.wait_for_function("document.getElementById('hud-face').naturalWidth>0")
        page.screenshot(path=out/(name+".png"))
        report = page.evaluate("control.report()")
        frames = report.pop("frames")
        report.update(lastFrame=frames[-1], measured=browser.summarize(frames), log=log)
        report["aim"] = page.evaluate("""() => {
            const a=document.querySelector('#bow-aim');
            return a && {text:a.innerText,classes:a.className,visible:!!a.getClientRects().length};
        }""")
        browser.write(out/(name+".json"),report)
        browser.check(report["fresh"] and report["hud"]["visible"] and len(frames)==ticks,name)
        if not before:
            browser.check("ready" in report["aim"]["classes"] and report["aim"]["visible"],"no Ready state")
        browser.check(not any(log.values()), str(log))
        print(name, "PASS", flush=True)
    finally:
        context.close()


def live(chromium, game, out, scratch):
    # No clock substitution. Use real browser event handlers, including pause and blur.
    context = chromium.new_context(offline=True,viewport=browser.VIEWPORT,device_scale_factor=1,
        record_video_dir=scratch,record_video_size=browser.VIEWPORT)
    page = context.new_page()
    log = {k: [] for k in ("error", "pageerror", "failed", "external", "warning")}
    browser.attach_log(page, log)
    observer = (HERE.parent/"baseline/observe.js").read_text(encoding="utf8")
    page.add_init_script("("+observer+")({cursor:'rescueTower',fixedTicks:0})")
    page.goto((game/"index.html").as_uri())
    page.get_by_role("button",name="Continue",exact=True).click()
    page.wait_for_function("control.frames.length>3")
    def drag(dx):
        page.mouse.move(950, 540)
        page.mouse.down(button="right")
        page.mouse.move(950+dx, 540, steps=7)
        page.mouse.up(button="right")

    def ready():
        page.keyboard.down("l")
        page.locator("#bow-aim.ready").wait_for(state="visible",timeout=10000)

    def state():
        return page.evaluate("""() => [control.arena.player.action.kind,control.arena.arrows.length,
          control.arena.markers.filter(m=>m.done).length,control.events.filter(e=>e.id==='bow').length]""")
    checks = {}
    try:
        ready()
        page.keyboard.press("Escape")
        page.keyboard.up("l")
        page.get_by_role("button",name="Resume",exact=True).click()
        checks["pause"]=state()
        ready()
        page.evaluate("window.dispatchEvent(new Event('blur'))")
        page.keyboard.up("l")
        checks["blur"]=state()
        for row in checks.values():
            browser.check(row==["idle",0,0,0], "stale release "+str(row))
        for i,dx in enumerate((-43,88)):
            page.keyboard.down("l")
            drag(dx)
            page.locator("#bow-aim.ready.assisted").wait_for(state="visible",timeout=12000)
            page.wait_for_timeout(480)
            page.keyboard.up("l")
            page.wait_for_function("n=>control.arena.markers.filter(m=>m.done).length===n",arg=i+1,timeout=9000)
            checks["shot"+str(i+1)] = state()
        page.wait_for_function("control.arena.finished",timeout=10000)
        report=page.evaluate("control.report()")
        frames=report.pop("frames")
        report.update(log=log,checks=checks,measured=browser.summarize(frames))
        browser.check(report["outcome"]["complete"] and checks["shot2"][-1]==2, str(checks))
        browser.check(not any(log.values()), str(log))
        video=page.video
        context.close()
        report["video"]=browser.convert_clip(video,out/"tower.mp4")
        browser.write(out/"tower.json",report)
        print("tower live PASS",flush=True)
    except Exception:
        browser.write(out/"failure.json",dict(checks=checks,log=log,failure=traceback.format_exc()))
        if not page.is_closed():
            page.screenshot(path=out/"failure.png")
        raise
    finally:
        context.close()


def boss(chromium, game, out, scratch):
    """Read telegraphs and positions. Only browser key and pointer events drive the fight."""
    context=chromium.new_context(offline=True,viewport=browser.VIEWPORT,device_scale_factor=1,
        record_video_dir=scratch,record_video_size=browser.VIEWPORT)
    page=context.new_page()
    log={k: [] for k in ("error", "pageerror", "failed", "external", "warning")}
    browser.attach_log(page,log)
    observer=(HERE.parent/"baseline/observe.js").read_text(encoding="utf8")
    page.add_init_script("("+observer+")({cursor:'oniFight',fixedTicks:0})")
    page.goto((game/"index.html").as_uri())
    page.get_by_role("button",name="Continue",exact=True).click()
    impacts=[]
    try:
        page.wait_for_function("control.frames.length>=2")
        page.keyboard.down("a")
        page.wait_for_function("control.arena.player.pos.x < -4.6")
        page.keyboard.up("a")
        page.wait_for_function("control.arena.player.speed < .2")
        for index in range(3):
            dx=page.evaluate("""i=>{
              const a=control.arena,m=a.markers[i].root.position,p=a.player.pos;
              return (a.yaw-Math.atan2(p.x-m.x,p.z-m.z))/.006
            }""",index)
            page.mouse.move(950,540)
            page.mouse.down(button="right")
            page.mouse.move(950+round(dx),540,steps=5)
            page.mouse.up(button="right")
            page.wait_for_function("""i=>{
              const a=control.arena;
              return a.opening?.marker===a.markers[i] && a.claspsOpen>0 && a.claspsOpen<=1.78
            }""",arg=index,timeout=8000)
            page.keyboard.press("Space")
            page.wait_for_function("control.arena.claspsOpen<1.4")
            page.keyboard.down("l")
            page.wait_for_function("""()=>{
              const a=control.arena;
              return a.player.pos.y===0 && a.time-a.player.action.start>=.30 &&
                document.getElementById('bow-aim').matches('.ready.assisted')
            }""",timeout=2500)
            page.keyboard.up("l")
            page.wait_for_function("i=>control.arena.markers[i].done",arg=index,timeout=1900)
            impacts.append(page.evaluate("""()=>{
              const a=control.arena;
              return {time:a.time,remaining:a.claspsOpen,hp:a.player.hp,done:a.markers.filter(m=>m.done).length}
            }"""))
        page.wait_for_function("control.arena.finished",timeout=3000)
        report=page.evaluate("control.report()")
        report.update(log=log,impacts=impacts,measured=browser.summarize(report.pop("frames")))
        for cue in ("slam","bow","jump"):
            browser.check(sum(e.get("id")==cue for e in report["events"])==3, cue)
        browser.check(all(v["remaining"]==0 and v["done"]==i+1 for i,v in enumerate(impacts)),"clasp reset")
        browser.check(not any(log.values()),str(log))
        video=page.video
        context.close()
        report["video"]=browser.convert_clip(video,out/"three-slams.mp4")
        browser.write(out/"three-slams.json",report)
        print("boss live PASS",flush=True)
    except Exception:
        if not page.is_closed():
            browser.write(out/"boss-failure.json",dict(impacts=impacts,log=log,
                events=page.evaluate("control.events"),failure=traceback.format_exc()))
            page.screenshot(path=out/"boss-failure.png")
        raise
    finally:
        context.close()


def preferences(chromium, game, out):
    """Exercise the two new fields starting with an existing-format local save."""
    context=chromium.new_context(offline=True,viewport=browser.VIEWPORT)
    page=context.new_page()
    log={k: [] for k in ("error", "pageerror", "failed", "external", "warning")}
    browser.attach_log(page, log)
    entry=(game/"index.html").as_uri()
    page.goto(entry)
    profile={"cursor":"rescueTower","choices":{"crews":False},"seen":{"0":{}},
             "endings":["Keeper"],"record":{"kills":3,"parries":1,"retries":2}}
    old={"volume":0.4,"difficulty":"story","quality":"auto","sound":False}
    page.evaluate("""([save,preferences])=>{
        localStorage.setItem("astra-story-01",JSON.stringify(save));
        localStorage.setItem("astra-settings-01",JSON.stringify(preferences))
    }""",[profile,old])
    page.reload()
    def prefs():
        return page.evaluate("JSON.parse(localStorage.getItem('astra-settings-01'))")
    initial=prefs()
    browser.check(initial["bowTap"]=="cancel" and initial["aimAssist"],"old profile defaults")
    page.get_by_role("button",name="Settings",exact=True).click()
    page.get_by_label("Short bow taps in Story").select_option("assist")
    page.get_by_label("Bow aim assist").uncheck()
    page.get_by_role("button",name="Done",exact=True).click()
    page.reload()
    updated=prefs()
    browser.check(updated=={**initial,"bowTap":"assist","aimAssist":False},"new prefs did not persist")
    browser.check(all(updated[k]==v for k,v in old.items()),"old preference drift")
    browser.check(page.evaluate("JSON.parse(localStorage.getItem('astra-story-01'))")==profile,"save changed")
    browser.check(not any(log.values()),str(log))
    browser.write(out/"settings.json",dict(initial=initial,updated=updated,saveUnchanged=True,log=log))
    context.close()
    print("preferences PASS",flush=True)


def main():
    base=ROOT/"tmp/combat-runs"
    base.mkdir(parents=True,exist_ok=True)
    out=Path(tempfile.mkdtemp(dir=base,prefix="browser-"))
    print(out,flush=True)
    cache=Path.home()/"AppData/Local/ms-playwright"
    if cache.is_dir():
        os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH",str(cache))
    with tempfile.TemporaryDirectory(dir=base) as tmp,sync_playwright() as pw:
        chromium=pw.chromium.launch(headless=True,args=["--use-angle=d3d11"] if sys.platform=="win32" else [])
        for before in [True,False]:
            game=Path(tmp)/("archive" if before else "working")
            game.mkdir()
            source=baseline.copy_source(game,before)
            browser.write(out/(game.name+".json"),source)
            for node,ticks in [("rescueTower",100),("oniFight",148)]:
                capture(chromium,game,out,node,ticks,before)
        for node in ["rescueTower","oniFight"]:
            a,b=[json.loads((out/(label+"-"+node+".json")).read_bytes()) for label in ("before","after")]
            browser.check(b["settings"]=={**a["settings"],"aimAssist":True,"bowTap":"cancel"},
                          "settings or new defaults changed")
            for key in ["camera","target","internal","output","fixedTicks","yaw","pitch"]:
                browser.check(a[key]==b[key],f"mismatched {key} for {node}")
        preferences(chromium,game,out)
        live(chromium,game,out,tmp)
        boss(chromium,game,out,tmp)
        for case in ["offline","walk-turn-stop-fight"]:
            status=browser.capture(chromium,(game/"index.html").as_uri(),out,case,tmp)
            browser.check(status=="PASS",case)
        chromium.close()
    print("Browser checks PASS",flush=True)


if __name__=="__main__":
    main()
