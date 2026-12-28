from pathlib import Path
import sys, json
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path="/usr/bin/chromium",
        args=[
            "--no-sandbox",
            "--enable-unsafe-swiftshader",
            "--use-angle=swiftshader",
            "--disable-dev-shm-usage",
        ],
    )
    p = b.new_page(viewport={"width": 768, "height": 432})
    p.on("pageerror", lambda e: print(e.stack))
    p.add_init_script(
        'localStorage.setItem("apex.world",JSON.stringify({quality:1}));window.requestAnimationFrame=()=>1;'
    )
    p.route(
        "**/living/park.js*", lambda r: r.fulfill(path=sys.argv[1], content_type="text/javascript")
    )
    p.goto("http://127.0.0.1:3911/living/", wait_until="domcontentloaded")
    p.wait_for_function("window.rig?.c!==undefined", polling=100, timeout=90000)
    with open(sys.argv[2], "w") as f:
        p.expose_function("stash", lambda v: f.write(json.dumps(v) + "\n"))
        p.evaluate("(" + Path(__file__).with_name("export.js").read_text() + ")(rig)")
    b.close()
