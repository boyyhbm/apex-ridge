"""Audit the built WebGL application, including diagnostic channels, with real frames."""

import argparse, shutil, functools, http.server, json, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageStat

parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
parser.add_argument("--url")
parser.add_argument("--software", action="store_true")
parser.add_argument("--small", action="store_true")
parser.add_argument("--diagnostics", action="store_true")
parser.add_argument("--drive", action="store_true")
parser.add_argument("--variant", choices=["A", "B"], default="B")
args = parser.parse_args()
out = args.output
out.mkdir(exist_ok=True, parents=True)


class Local(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


with http.server.ThreadingHTTPServer(
    ("127.0.0.1", 0), Local
) as srv, sync_playwright() as pw:
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = args.url or "http://127.0.0.1:%s/" % srv.server_port
    url += "photolab.html?clean&variant=" + args.variant
    if args.small:
        url += "&width=640&quality=high"
    w = 640 if args.small else 1920
    flags = (
        ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"]
        if args.software
        else []
    )
    browser = pw.chromium.launch(
        executable_path=shutil.which("chromium") or shutil.which("google-chrome"),
        args=flags,
    )
    page = browser.new_page(viewport={"width": w, "height": w * 9 // 16})
    page.set_default_timeout(640000)
    errors = []

    def error(msg):
        print("ERROR", str(msg)[:1800], flush=True)
        errors.append(str(msg))

    page.on("pageerror", error)
    page.on(
        "console",
        lambda msg: (
            error(msg.text) if msg.type == "error" or "INVALID_" in msg.text else None
        ),
    )
    page.on("response", lambda r: error(r.url) if r.status >= 400 else None)
    page.goto(url, wait_until="domcontentloaded")
    page.wait_for_function(
        'window.apexLab || document.querySelector("output").textContent.includes("Не удалось")'
    )
    assert not errors
    channels = page.evaluate("apexLab.channels")
    assert len(channels) == 11
    results = []
    for i in range(len(channels) if args.diagnostics else 1):
        m = page.evaluate("i=>i?apexLab.select(i):apexLab.meta()", i)
        assert (
            not m["error"]
            and not m["contextLost"]
            and m["buffer"] == [w, w * 9 // 16]
            and m["channel"] == channels[i]
        ), m
        dest = out / (str(i).zfill(2) + ".png")
        page.screenshot(path=dest)
        assert not errors
        stat = ImageStat.Stat(Image.open(dest))
        print(m["channel"], m["gpu"], stat.mean, flush=True)
        assert max(stat.stddev) > 1
        results.append(m)
        (out / "results.json").write_text(json.dumps(results, indent=2))
    if args.drive:
        page.keyboard.press("p")
        page.keyboard.down("ArrowLeft")
        page.wait_for_function("apexLab.meta().seconds>5.04 && apexLab.meta().steer<0")
        page.keyboard.press("p")
        page.keyboard.up("ArrowLeft")
        end = page.evaluate("apexLab.meta()")
        assert (
            not end["playing"]
            and end["s"] > 885
            and end["device"] == "keyboard"
            and end["steer"] < 0
        ), end
        page.screenshot(path=out / "rolling.png")
        print(end)
        (out / "drive.json").write_text(json.dumps(end, indent=2))
    assert not errors
    browser.close()
    srv.shutdown()
