"""Record a HUD-free camera sweep in the released park. Render every frame, no image interpolation."""

import math, os, shutil, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

url, destination = sys.argv[1:3]
out = Path(destination)
out.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    with pw.chromium.launch(
        executable_path=shutil.which("chromium") or shutil.which("google-chrome"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--no-sandbox"],
    ) as browser:
        p = browser.new_page(viewport={"width": 1280, "height": 720})
        p.set_default_timeout(120000)
        errors = []
        p.on("pageerror", lambda e: errors.append(e.stack))
        p.add_init_script("""
        localStorage.setItem("apex.world",JSON.stringify({quality:0,fast:false,time:1}));
        localStorage.apex=JSON.stringify({sound:false});
        const queue = new Map(); let handle=0;
        window.requestAnimationFrame=fn=>{queue.set(++handle,fn); return handle}
        window.cancelAnimationFrame=h=>queue.delete(h)
        window.stepCamera=()=>{window.stamp??=performance.now();window.stamp+=1000/12;
          const jobs=Array.from(queue.values());queue.clear();jobs.forEach(fn=>fn(window.stamp))}
        """)
        p.goto(url, wait_until="domcontentloaded")
        bundle = p.locator('script[src*="living/park.js"]').get_attribute("src")
        print(bundle, flush=True)
        if os.environ.get("APEX_PARK_REV"):
            assert bundle.endswith(os.environ["APEX_PARK_REV"])
        p.wait_for_function('document.querySelector("#park").dataset.state==="Idle"', polling=80)
        p.wait_for_timeout(1600)
        p.keyboard.press("h")
        assert p.locator("#park[data-clean]").count()
        p.mouse.move(656, 314)
        p.mouse.down()
        for i in range(108):
            phase = i / 107
            a = math.sin(phase * math.pi) ** 2
            x = 656 + 215 * math.sin(phase * 2 * math.pi) * math.sin(phase * math.pi)
            y = 314 + 328 * a
            p.mouse.move(round(x), round(y))
            if i == 22 or i == 30:
                p.mouse.wheel(0, -100)
            if i == 78 or i == 86:
                p.mouse.wheel(0, 100)
            p.evaluate("stepCamera()")
            p.screenshot(path=out / ("%03d.jpg" % i), quality=98)
            if i % 12 == 0:
                print("Frame", i, flush=True)
        p.mouse.up()
        assert not errors, errors
