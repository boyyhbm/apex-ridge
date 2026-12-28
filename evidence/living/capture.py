from playwright.sync_api import sync_playwright
from pathlib import Path
import time, os, json, sys

T = Path(sys.argv[2])
T.mkdir(exist_ok=True, parents=True)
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
    p = b.new_page(viewport=dict(width=1920, height=1080))
    p.set_default_timeout(120000)
    p.on("pageerror", lambda e: print(e.stack, flush=True))
    p.on(
        "console",
        lambda m: print(m.text[:900], flush=True) if m.type in ["error", "warning"] else None,
    )
    p.add_init_script("""localStorage.setItem("apex.world",JSON.stringify({quality:%s,fast:false}));
 const q=new Map();
 let frame=0;
 window.requestAnimationFrame=cb=>{q.set(++frame,cb);return frame};
 window.cancelAnimationFrame=i=>q.delete(i);
 window.advance=(n=1,ms=100)=>{window.stamp??=performance.now();for(let i=0;i<n;i++){window.stamp+=ms;let set=Array.from(q.values());q.clear();for(const f of set)f(window.stamp)}};
 """ % 2)
    start = time.time()
    p.goto(sys.argv[1], wait_until="domcontentloaded")
    p.wait_for_function('document.querySelector("#park").dataset.state==="Idle"', polling=80)

    def log(name):
        snap = p.evaluate(
            """() => [document.querySelector('#park').dataset.state,document.querySelector('#menu').dataset.screen,document.activeElement.id,document.querySelector('#pk-grid').innerText]"""
        )
        p.screenshot(path=T / (name + ".png"), timeout=140000)
        print(name, snap, round(time.time() - start, 1), flush=True)

    p.wait_for_timeout(600)
    log("day")

    # The unmodified WebGL game is stepped between normal input events.
    # Each camera move takes its ordinary damping steps, followed by a GPU fence.
    def settle():
        p.evaluate("advance(17)")
        p.screenshot(clip={"x": 0, "y": 0, "width": 32, "height": 32})
        p.evaluate("advance()")

    def flight(key, filename):
        p.keyboard.press(key)
        p.evaluate("advance()")
        p.screenshot(clip={"x": 0, "y": 0, "width": 32, "height": 32})
        p.keyboard.press("Space")
        settle()
        log(filename)
        p.keyboard.press("Escape")

    for key, name in [("e", "circuit"), ("e", "garage"), ("e", "grid")]:
        flight(key, name)
    settle()
    log("focus")
    for j, name in enumerate(["sunset", "night", "auto", "morning"]):
        p.keyboard.press("t")
        if j == 2:
            continue
        p.evaluate("advance()")
        log(name)
    p.keyboard.press("t")
    p.keyboard.press("h")
    p.mouse.move(1180, 700)
    p.mouse.down()
    p.mouse.move(995, 922)
    p.mouse.up()
    settle()
    log("orbit")
    p.keyboard.press("h")
    p.keyboard.press("q")
    p.keyboard.press("Enter")
    p.evaluate("window.stamp=performance.now()+360;advance()")
    log("enter")
    p.keyboard.press("Enter")
    p.wait_for_function("document.getElementById('menu').dataset.screen==='studio'", polling=80)
    assert not p.locator("#parkView").count()
    print("Entered native studio, park canvas released", flush=True)
    b.close()
