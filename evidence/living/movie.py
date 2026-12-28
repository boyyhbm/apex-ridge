import os, sys, time, json
from pathlib import Path
from playwright.sync_api import sync_playwright

T = Path(os.environ["T"])
(T / "movie").mkdir(exist_ok=True)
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
    p = b.new_page(viewport=dict(width=960, height=540))
    p.set_default_timeout(120000)
    p.on("pageerror", lambda e: print(e.stack, flush=True))
    p.on(
        "console",
        lambda m: print(m.text[:900], flush=True) if m.type in ["error", "warning"] else None,
    )
    p.add_init_script(
        """localStorage.setItem("apex.world",JSON.stringify({quality:0,fast:false}));localStorage.apex=JSON.stringify({sound:false});
 const q=new Map();
 let frame=0;
 window.requestAnimationFrame=cb=>{q.set(++frame,cb);return frame};
 window.cancelAnimationFrame=i=>q.delete(i);
 window.advance=()=>{window.stamp??=performance.now();window.stamp+=100;let set=Array.from(q.values());q.clear();for(const f of set)f(window.stamp)};
 """
    )
    start = time.time()
    p.goto(os.environ.get("SITE", "http://127.0.0.1:3911/living/"), wait_until="domcontentloaded")
    p.wait_for_function('document.querySelector("#park").dataset.state==="Idle"', polling=80)
    p.wait_for_timeout(600)
    for i in range(110):
        if i == 4:
            p.keyboard.press("h")
        if i == 6:
            p.mouse.move(690, 350)
            p.mouse.down()
        if 6 <= i <= 30:
            p.mouse.move(690 - (i - 6) * 8, 350 + (i - 6) * 6)
        if i == 31:
            p.mouse.up()
        if i == 33:
            p.keyboard.press("h")
        if i == 35:
            p.keyboard.press("Escape")
        if i == 41:
            p.keyboard.press("e")
        if i == 44:
            p.keyboard.press("e")
        if i == 46:
            p.keyboard.press("Space")
        if i == 62:
            p.keyboard.press("Escape")
        if i == 71:
            p.keyboard.press("e")
        if i == 74:
            p.keyboard.press("t")
        if i == 77:
            p.keyboard.press("Space")
        if i == 90:
            p.keyboard.press("Escape")
        if i == 100:
            p.keyboard.press("t")
        p.evaluate("advance()")
        p.screenshot(path=T / "movie" / ("%03d.jpg" % i), quality=96, timeout=140000)
        if i % 5 == 0:
            print(
                i,
                p.evaluate(
                    """() => [document.querySelector('#park').dataset.state,document.activeElement.id,document.querySelector('#pk-title').textContent]"""
                ),
                round(time.time() - start, 1),
                flush=True,
            )
    b.close()
