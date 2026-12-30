"""Browser UI and persistence checks with a simulated USB controller."""

import sys, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=shutil.which("google-chrome") or shutil.which("chromium"),
        args=["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    )
    page = b.new_page(viewport=dict(width=1140, height=865))
    errors = []
    page.on("pageerror", lambda e: errors.append(e.stack))
    page.add_init_script(
        """window.usb={id:'MOZA R3 TEST',mapping:'',axes:[0,1,-1],buttons:[]}
 Object.defineProperty(navigator,'getGamepads',{value:()=>[window.usb]})"""
    )
    page.set_default_timeout(240000)
    page.add_init_script('localStorage.setItem("apex.world",JSON.stringify({quality:0,fast:true}))')
    page.goto(sys.argv[1])
    page.click("#pk-controls")
    page.keyboard.down("d")
    page.wait_for_function("document.querySelector('#pc0').textContent==='100%'")
    page.screenshot(path=out / "controls.png")
    page.keyboard.up("d")
    page.wait_for_function("document.querySelector('#pc0').textContent==='0%'")
    page.locator("#pspeed").fill("3")
    page.select_option("#editProfile", "gamepad")
    page.locator("#pgamma").fill("1.85")
    page.get_by_text("Назначение кнопок").click()
    page.select_option("#bup", "9")
    page.click("#calibrate")
    for axes in (
        [0, 1, -1],
        [-1, 1, -1],
        [1, 1, -1],
        [0, -1, -1],
        [0, 1, 1],
        [0, 1, -1],
    ):
        page.evaluate("a=>usb.axes=a", axes)
        page.click("#next")
    page.evaluate("usb.axes=[.5,0,.5]")
    page.wait_for_function("document.querySelector('#pc0').textContent==='50%'")
    assert page.inner_text("#pc1") == "49%" and page.inner_text("#pc2") == "75%"
    page.screenshot(path=out / "wheel.png")
    page.reload()
    page.click("#pk-controls")
    page.select_option("#editProfile", "keyboard")
    assert page.input_value("#pspeed") == "3"
    page.select_option("#editProfile", "gamepad")
    assert page.input_value("#pgamma") == "1.85" and page.input_value("#bup") == "9"
    page.select_option("#editProfile", "wheel")
    page.set_viewport_size(dict(width=375, height=700))
    assert page.evaluate(
        'document.querySelector("dialog").scrollWidth<=document.querySelector("dialog").clientWidth+1'
    )
    page.screenshot(path=out / "narrow.png")
    assert not errors, errors
    print(
        "Keyboard return, controller profiles, remapping, wheel calibration, persistence and narrow UI verified"
    )
    b.close()
