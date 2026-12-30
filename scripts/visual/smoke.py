from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
import shutil

output = Path(sys.argv[2] if len(sys.argv) > 2 else "../ui-check")

with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=shutil.which("google-chrome") or shutil.which("chromium"),
        args=["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    )
    page = b.new_page(viewport=dict(width=1024, height=690))
    page.set_default_timeout(240000)
    errors = []
    page.on(
        "console", lambda msg: errors.append(msg.text) if msg.type == "error" else None
    )
    page.on("pageerror", lambda e: print(e.stack, flush=True) or errors.append(e.stack))
    page.on(
        "response",
        lambda r: errors.append([r.url, r.status]) if r.status >= 400 else None,
    )
    page.set_default_timeout(240000)
    page.add_init_script('localStorage.setItem("apex.world",JSON.stringify({quality:0,fast:true}))')
    page.goto(sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000/")
    assert page.inner_text("#dayPeriod") == "Закат"
    page.click("#pin-drive")
    page.select_option("#rivals", "2")
    page.click("#settings")
    assert page.input_value("#cam") == "3"
    assert page.input_value("#surface") == "0"
    assert page.locator("#quality option").count() == 7
    page.check("#plain")
    assert page.is_checked("#plain")
    output.mkdir(exist_ok=True, parents=True)
    page.select_option("#quality", "0")
    page.select_option("#cam", "4")
    page.click("#done")
    page.set_viewport_size(dict(width=560, height=312))
    page.click("#start")
    page.wait_for_selector("#race.cinema:visible")
    print("Started a dry race in cinema with 2 opponents")
    page.keyboard.press("h")
    page.wait_for_selector("#race.clean")
    page.mouse.move(160, 162)
    page.mouse.down()
    page.mouse.move(423, 188)
    page.mouse.up()
    page.mouse.wheel(0, -65)
    page.screenshot(path=output / "live-orbit2.png")
    print("HUD hidden, orbit and zoom")
    page.keyboard.press("c")
    page.wait_for_function(
        "!document.querySelector('#race').classList.contains('cinema')"
    )
    page.keyboard.press("c")
    page.keyboard.press("h")
    page.wait_for_function(
        "!document.querySelector('#race').classList.contains('clean')"
    )
    page.screenshot(path=output / "live-chase.png")
    page.keyboard.press("Escape")
    page.wait_for_selector("#resume")
    page.click("#change")
    assert page.input_value("#cam") == "0"
    print("Switched through TV to chase")
    page.click("#done")
    page.click("#exit")
    assert page.is_visible("#menu") or page.is_visible("#park")
    assert not errors, errors
    print("Pause and exit, no script/WebGL/loading errors")
    b.close()
