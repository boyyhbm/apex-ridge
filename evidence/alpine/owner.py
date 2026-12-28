"""Public development gallery validation. No access to application internals."""

import sys, shutil, json
from pathlib import Path
from playwright.sync_api import sync_playwright

site, out = sys.argv[1:3]
out = Path(out)
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=shutil.which("google-chrome") or shutil.which("chromium"),
        args=[
            "--no-sandbox",
            "--enable-unsafe-swiftshader",
            "--use-angle=swiftshader",
            "--disable-dev-shm-usage",
        ],
    )
    p = b.new_page(viewport=dict(width=800, height=450))
    p.set_default_timeout(160000)
    errors = []
    p.on("pageerror", lambda e: print(e.stack, flush=True) or errors.append(e.stack))
    p.on(
        "console",
        lambda m: (
            print(m.text[:500], flush=True) or errors.append(m.text[:500])
            if m.type == "error"
            else None
        ),
    )
    p.add_init_script('localStorage["apex.world"]=JSON.stringify({quality:0,fast:true,time:1})')
    p.goto(site + "?view=07&meter=1", wait_until="domcontentloaded")
    p.wait_for_function(
        'document.querySelector("#park").dataset.state==="Idle"||document.querySelector("#park").dataset.state==="Unavailable"',
        polling=75,
    )
    print("boot", p.locator("#park").get_attribute("data-state"), flush=True)
    assert not errors, errors
    p.wait_for_function('document.querySelector("#park").hasAttribute("data-clean")', polling=80)
    meter = p.locator('button[title*="JSON"]')
    p.wait_for_function(
        "document.querySelector('button[title*=\"JSON\"]').textContent.includes('calls')",
        polling=100,
    )
    p.screenshot(path=out / "stand.png")
    p.keyboard.press("h")
    p.wait_for_function('!document.querySelector("#park").hasAttribute("data-clean")', polling=80)
    p.keyboard.press("Escape")
    p.keyboard.press("e")
    p.wait_for_function(
        'document.querySelector("#pin-studio").getAttribute("aria-pressed")==="true"', polling=80
    )
    with p.expect_download() as save:
        meter.click()
    save.value.save_as(out / "meter.json")
    data = json.loads((out / "meter.json").read_text())
    assert data["mapBytesEstimate"] > 0 and data["frames"][0]["pose"] == [12, 5, -103, 28, 0.12, 18]
    print("profile", data["renderer"], data["firstFenceMs"], data["mapBytesEstimate"])
    p.keyboard.press("Enter")
    p.wait_for_selector('#menu[data-screen="studio"]:visible')
    assert meter.count() == 0
    assert not errors, errors
    print("park inspection, reset and garage handoff OK")
    b.close()
