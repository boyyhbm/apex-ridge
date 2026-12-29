"""Reproducible WebGL2 film gates. No synthetic image generation or frame interpolation."""

import sys, os, shutil, json, math, time, base64, io
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageStat
from urllib.parse import urlencode

base = sys.argv[1]
out = Path(sys.argv[2])
out.mkdir(exist_ok=True, parents=True)
frames = out.parent.parent / "frames"
frames.mkdir(exist_ok=True)
clips = int(os.getenv("FRAMES", "54"))


def orbit(t):
    # A hand-operated orbit can stop anywhere along this cubic rail.
    q = 0.5 - 0.5 * math.cos(math.pi * t)
    a = 0.912 - 1.47 * q
    r = 4.71 - 0.89 * q
    return [
        -r * math.sin(a),
        -r * math.cos(a),
        1.26 - 0.58 * math.sin(math.pi * q),
        -0.24 + 0.53 * q,
        0.07,
        0.804,
        28 + 0.7 * q,
    ]


def take(browser, mode, light, keys, dest):
    w, h = (800, 450)
    t = time.monotonic()
    p = browser.new_page(viewport=dict(width=w, height=h))
    p.set_default_timeout(390000)
    errors = []

    def err(msg):
        errors.append(msg)
        print(msg[:3500], flush=True)

    p.on("pageerror", lambda e: err(e.stack))
    p.on("console", lambda msg: err(msg.text) if msg.type == "error" else None)
    p.on("response", lambda r: err(str(r.status) + " " + r.url) if r.status >= 400 else None)
    p.goto(
        base + "?" + urlencode(dict(capture=1, mode=mode, light=light)),
        wait_until="domcontentloaded",
    )
    p.wait_for_function("document.body.dataset.stage")
    assert not errors and p.get_attribute("body", "data-stage") == "ready"
    data = p.evaluate("""() => {
      const gl=document.querySelector('canvas').getContext('webgl2')
      return {...document.body.dataset,adapter:gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL),
      bytes:performance.getEntriesByType('resource').reduce((n,r)=>n+r.encodedBodySize,0), urls:performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname)}
    }""")
    data["readyWallSeconds"] = round(time.monotonic() - t, 2)
    assert not any(
        "/views/" in url or url.endswith(("blend", "webgl.png", "cycles.png", "mp4"))
        for url in data["urls"]
    )
    print(mode, light, {k: v for k, v in data.items() if k != "urls"}, flush=True)
    data["captures"] = []
    for i, k in enumerate(keys):
        destfile = out / ("c" + str(k).zfill(2) + ".png")
        path = None
        if dest == "movie":
            path = orbit(i / (clips - 1))
            wh = (960, 540)
            destfile = frames / ("%03d.png" % i)
        elif dest == "look":
            wh = (800, 450)
            destfile = out / ("look" + str(k) + ".png")
        elif light != "day":
            wh = (640, 360)
            destfile = out / ("c-" + light + ".png")
        elif mode == "realtime":
            wh = (1920, 1080)
            destfile = out / "realtime.png"
        else:
            wh = {1: (1920, 1080), 2: (1440, 960)}.get(k, (832, 468))
        start = time.monotonic()
        uri = p.evaluate("opts=>window.captureBay(opts)", dict(n=k, w=wh[0], h=wh[1], path=path))
        blob = base64.b64decode(uri.split(",")[1])
        im = Image.open(io.BytesIO(blob))
        assert im.size == wh and min(ImageStat.Stat(im.convert("RGB")).stddev) > 9
        assert not errors, errors[:1]
        destfile.write_bytes(blob)
        d = p.evaluate("({...document.body.dataset})")
        data["captures"].append(
            dict(
                file=destfile.name,
                readback=round(time.monotonic() - start, 3),
                cpuMs=d["cpuMs"],
                draws=d["draws"],
                triangles=d["triangles"],
            )
        )
        print(destfile.name, data["captures"][-1], flush=True)
        (out.parent.parent / (dest + "-" + mode + "-" + light + ".json")).write_text(
            json.dumps(data, indent=2)
        )
    p.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=shutil.which("chromium") or shutil.which("google-chrome"),
        headless=not os.getenv("LAB_MESA"),
        args=(
            [
                "--no-sandbox",
                "--use-angle=gl",
                "--use-gl=angle",
                "--disable-dev-shm-usage",
                "--ignore-gpu-blocklist",
                "--disable-gpu-watchdog",
            ]
            if os.getenv("LAB_MESA")
            else [
                "--no-sandbox",
                "--enable-unsafe-swiftshader",
                "--use-angle=swiftshader",
                "--disable-dev-shm-usage",
                "--disable-gpu-watchdog",
            ]
        ),
    )
    for op in sys.argv[3:]:
        if op == "look":
            take(browser, "reference", "day", [1, 2, 6], "look")
        elif op == "movie":
            take(browser, "realtime", "day", [1] * clips, "movie")
        elif op == "compact":
            take(browser, "realtime", "day", [1], "frame")
        elif op == "day":
            take(
                browser,
                "reference",
                "day",
                [int(s) for s in os.getenv("CAMERAS", "2 1 3 4 5 6 7 8 9 10 11 12").split()],
                "frame",
            )
        elif op in ("cloud", "evening", "studio"):
            take(browser, "reference", op, [1], "frame")
        else:
            raise ValueError(op)
    browser.close()
