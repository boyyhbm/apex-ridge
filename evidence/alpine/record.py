"""Non-real-time controller for Chromium frames. No optical-flow retiming."""

from pathlib import Path
import math, sys, os, time, subprocess
from playwright.sync_api import sync_playwright

base = Path(sys.argv[2])


def flight(name, cam0, cam1, n, level, id):
    out = base / name
    out.mkdir(exist_ok=True, parents=True)
    p = b.new_page(viewport=dict(width=896, height=504))
    p.set_default_timeout(180000)
    p.on("pageerror", lambda e: print(e.stack))
    p.add_init_script(
        'localStorage.setItem("apex.world",JSON.stringify({quality:'
        + str(level)
        + ",fast:false,time:1}));window.requestAnimationFrame=()=>1;"
    )
    p.route(
        "**/living/park.js*", lambda r: r.fulfill(path=sys.argv[1], content_type="text/javascript")
    )
    p.goto("http://127.0.0.1:3911/living/", wait_until="domcontentloaded")
    p.wait_for_function("window.rig?.c!==undefined", polling=80)
    p.keyboard.press("h")
    p.wait_for_timeout(520)
    t = time.monotonic()
    for j in range(n):
        u = 0.5 - 0.5 * math.cos(math.pi * j / (n - 1))
        pose = [a + (b - a) * u for a, b in zip(cam0, cam1)]
        p.wait_for_function("!rig.pending()", polling=25)
        p.evaluate(
            """([pose,t,id])=>{if(id)rig.select(id);rig.paint(pose,t,1,id||'drive',id?1:0,false)}""",
            [pose, 1 + j / 10, id],
        )
        p.screenshot(path=out / f"{j:03}.png")
        if j % 5 == 0:
            print(name, j, round(time.monotonic() - t, 1))
    p.close()
    subprocess.run(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-framerate",
            "10",
            "-i",
            str(out / "%03d.png"),
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "17",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            str(base / (name + ".mp4")),
        ],
        check=True,
    )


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
    flight("flight", [0, 5, -4, 185, -0.37, 22], [0, 6, -4, 166, 0.38, 12], 52, 0, None)
    flight(
        "service", [-44, 2.4, 26, 44, 0.03, 16], [-43.9, 1.48, 26, 12.6, -0.46, 6], 46, 1, "studio"
    )
    b.close()
