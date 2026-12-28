"""Lens comparison from one optical centre. Set the test camera projection before drawing."""

from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

out = Path(sys.argv[2])
out.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=(
            "/usr/bin/google-chrome"
            if Path("/usr/bin/google-chrome").exists()
            else "/usr/bin/chromium"
        ),
        args=[
            "--no-sandbox",
            "--enable-unsafe-swiftshader",
            "--use-angle=swiftshader",
            "--disable-dev-shm-usage",
        ],
    )
    p = b.new_page(viewport=dict(width=1024, height=576))
    p.set_default_timeout(160000)
    p.add_init_script(
        'localStorage["apex.world"]=JSON.stringify({quality:1,fast:false});window.requestAnimationFrame=()=>1;'
    )
    p.route(
        "**/living/park.js*", lambda r: r.fulfill(path=sys.argv[1], content_type="text/javascript")
    )
    p.goto("http://127.0.0.1:3911/living/", wait_until="domcontentloaded")
    p.wait_for_function("window.rig?.c!==undefined", polling=80)
    p.keyboard.press("h")
    p.wait_for_timeout(580)
    for focal in [28, 35.78, 48]:
        p.wait_for_function("!rig.pending()", polling=40)
        p.evaluate(
            """f=>{const c=rig.camera;const orig=Object.getPrototypeOf(c).updateProjectionMatrix;c.updateProjectionMatrix=function(){this.fov=Math.atan(18/(f*this.aspect))*360/Math.PI;orig.call(this)};rig.paint([0,6,-4,183,.038,12.38],1.5,1,'drive',0,false)}""",
            focal,
        )
        p.screenshot(path=out / ("lens-" + str(round(focal)) + ".png"))
    b.close()
