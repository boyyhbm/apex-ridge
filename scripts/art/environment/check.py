import os, sys, io, base64, json, time, shutil
from playwright.sync_api import sync_playwright
from pathlib import Path
from PIL import Image, ImageStat

D = Path(os.environ["T"])
out = Path(os.environ["OUT"]) / "views"
out.mkdir(exist_ok=True)


def browser(pw):
    return pw.chromium.launch(
        executable_path=shutil.which("chromium") or shutil.which("google-chrome"),
        headless=False,
        args=[
            "--no-sandbox",
            "--use-angle=gl",
            "--use-gl=angle",
            "--disable-dev-shm-usage",
            "--ignore-gpu-blocklist",
            "--disable-gpu-watchdog",
            "--disk-cache-dir=" + str(D / "cache"),
        ],
    )


def prepare(b, url, w=768, h=432):
    p = b.new_page(viewport=dict(width=w, height=h))
    p.set_default_timeout(390000)
    p.errors = []

    def err(msg):
        print("ERROR", msg[:1300], flush=True)
        p.errors.append(msg)

    p.on("console", lambda msg: err(msg.text) if msg.type == "error" else None)
    p.on("pageerror", lambda e: err(e.stack))
    p.on("response", lambda r: err(str(r.status) + " " + r.url) if r.status >= 400 else None)
    p.goto(url, wait_until="domcontentloaded")
    p.wait_for_function("document.body.dataset.error||document.body.dataset.stage", polling=200)
    assert not p.errors, p.errors[:1]
    return p


def read(p, path):
    data = p.evaluate('document.querySelector("canvas").toDataURL("image/png").split(",")[1]')
    raw = base64.b64decode(data)
    im = Image.open(io.BytesIO(raw))
    assert min(ImageStat.Stat(im.convert("RGB")).stddev) > 5 and not p.errors, p.errors[:1]
    path.write_bytes(raw)
    return im.size


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = browser(pw)
        mode = sys.argv[2]
        w = int(os.getenv("W", "1920"))
        prefix = os.getenv("TAG", mode[0])
        p = prepare(b, sys.argv[1] + "?capture=1&mode=" + mode)
        print("ready", p.evaluate("lab.info"), flush=True)
        metrics = {}
        for k in sys.argv[3:]:
            n = int(k)
            t = time.monotonic()
            p.evaluate("([n,w])=>lab.draw(n,w,w*9/16)", [n, w])
            path = out / (prefix + str(n).zfill(2) + ".png")
            assert read(p, path) == (w, w * 9 // 16)
            info = p.evaluate("lab.read()")
            info["frameAndReadbackSec"] = round(time.monotonic() - t, 3)
            metrics[k] = info
            print(
                path.name, info["frameAndReadbackSec"], info["calls"], info["submitted"], flush=True
            )
            (D / (prefix + "-views.json")).write_text(json.dumps(metrics, indent=2))
        b.close()
