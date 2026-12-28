from playwright.sync_api import sync_playwright
from pathlib import Path
import time, os, json, sys

D = Path(__file__).parent
shots = json.loads((D.parents[1] / "living" / "shots.json").read_text())
dest = Path(sys.argv[2])
dest.mkdir(exist_ok=True, parents=True)
W = int(os.environ.get("W", 1920))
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
    p = b.new_page(viewport=dict(width=W, height=W * 9 // 16))
    p.set_default_timeout(160000)
    p.on("pageerror", lambda e: print(e.stack))
    p.on("console", lambda m: print(m.text[:900]) if m.type in ["error", "warning"] else None)
    p.route(
        "**/living/park.js*", lambda r: r.fulfill(path=sys.argv[1], content_type="text/javascript")
    )
    p.add_init_script(
        'localStorage.setItem("apex.world",JSON.stringify({quality:'
        + os.getenv("Q", "2")
        + ",fast:false}));window.requestAnimationFrame=()=>1;"
    )
    start = time.monotonic()
    p.goto("http://127.0.0.1:3911/living/" + os.getenv("SEARCH", ""), wait_until="domcontentloaded")
    p.wait_for_function('document.querySelector("#park").dataset.state==="Idle"', polling=80)
    print("Idle", time.monotonic() - start)
    p.wait_for_timeout(500)
    metrics = []
    print(
        p.evaluate('performance.getEntriesByType("resource").reduce((v,r)=>v+r.encodedBodySize,0)')
    )
    hidden = False
    for i in [int(s) for s in sys.argv[3:]] or range(1, 16):
        name, pose, period, key = shots[i - 1]
        if hidden != (i > 1):
            p.keyboard.press("h")
            hidden = not hidden
            p.wait_for_timeout(500)
        p.wait_for_function("!rig.pending()", polling=40)
        t = time.monotonic()
        m = p.evaluate(
            """([pose,period,id,emphasis])=>{if(emphasis)rig.select(id)
  const t=performance.now();rig.paint(pose,1.5,period,id,emphasis,false)
  const r=rig.renderer;return {cpu:performance.now()-t,calls:r.info.render.calls,triangles:r.info.render.triangles,...r.info.memory,size:[r.domElement.width,r.domElement.height]}}""",
            [pose, period, key, int(i in range(3, 10))],
        )
        p.screenshot(path=dest / f"{i:02}.png")
        m.update(shot=i, wall=time.monotonic() - t)
        print(m)
        metrics.append(m)
        (dest / "metrics.json").write_text(json.dumps(metrics, indent=2))
    b.close()
