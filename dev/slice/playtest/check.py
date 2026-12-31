"""Offline form test only. Never load the game or retain test downloads."""
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

here = Path(__file__).resolve().parent
with sync_playwright() as pw, pw.chromium.launch(args=["--disable-gpu", "--disable-webgl"]) as browser:
    context = browser.new_context(offline=True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(5000)
    for name in ("player", "observer"):
        page.goto((here / (name + ".html")).as_uri())
        for width in (320, 1280):
            page.set_viewport_size({"width": width, "height": 720})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if name == "player":
            invitation = page.locator("body").inner_text().lower()
            assert not any(word in invitation for word in ("shrine", "nao", "mira", "pin", "knocks", "bow", "attack"))

    def export():
        with page.expect_download() as download:
            page.locator("button[type=submit]").click()
        assert download.value.suggested_filename == "ASTRA-first-play-P05.json"
        return json.loads(download.value.path().read_text(encoding="utf8"))

    form = page.locator("form")
    assert page.locator("[name=id] option").count() == 6
    assert not form.evaluate("e=>e.checkValidity()")
    page.locator("[name=id]").select_option("P05")
    blank = export()
    assert blank.pop("deaths") == [] and blank.pop("id") == "P05"
    assert all(v is None for v in blank.values())
    page.locator("#add").click()
    markers = ["FORM TEST 0", "FORM TEST 1"]
    for number, marker in enumerate(markers):
        page.locator("[name=cause]").nth(number).fill(marker)
    page.locator("[name=firstActionS]").fill("-1")
    assert not form.evaluate("e=>e.checkValidity()")
    page.locator("[name=firstActionS]").fill("0")
    record = export()
    assert record["firstActionS"] == 0 and record["retries"] is None and "cause" not in record
    assert [death["cause"] for death in record["deaths"]] == markers
    page.reload()
    assert not page.locator("[name=id]").input_value() and not page.locator("[name=cause]").input_value()
    assert page.evaluate("localStorage.length + sessionStorage.length") == 0
    assert not errors, errors
    context.close()
    print("PASS offline forms only. No participant data.")
