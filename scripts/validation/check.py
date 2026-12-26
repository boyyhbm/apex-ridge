"""Exercise the standalone kit on loopback. Force the diagnostic route only."""

from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from tempfile import TemporaryDirectory
import argparse, shutil, threading, json, zipfile, subprocess

from playwright.sync_api import sync_playwright
from PIL import Image

cli = argparse.ArgumentParser()
cli.add_argument("html", type=Path)
cli.add_argument("--out", type=Path, default=Path("evidence/phase2/kit"))
cli.add_argument("--browser", default=shutil.which("chromium"))
args = cli.parse_args()
args.out.mkdir(exist_ok=True, parents=True)
with TemporaryDirectory() as root:
    try:
        (Path(root) / "index.html").hardlink_to(args.html.resolve())
    except OSError:
        shutil.copyfile(args.html, Path(root) / "index.html")
    with ThreadingHTTPServer(
        ("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=root)
    ) as srv, sync_playwright() as pw:
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        b = pw.chromium.launch(
            executable_path=args.browser,
            args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
        )
        page = b.new_page(viewport=dict(width=960, height=648))
        page.set_default_timeout(900000)
        errors = []
        page.on("pageerror", lambda e: errors.append(e.stack[:440]))
        page.on(
            "console",
            lambda msg: errors.append(msg.text[:600]) if msg.type == "error" else None,
        )
        with page.expect_download() as save:
            page.goto("http://127.0.0.1:%s/" % srv.server_port, timeout=900000)
            page.wait_for_selector("#export:visible")
        path = Path(root) / "result.zip"
        save.value.save_as(path)
        print(page.locator("#msg").inner_text(), flush=True)
        with zipfile.ZipFile(path) as a:
            assert a.testzip() is None
            for name in ["report.json", "sector.webm", "driver.png", "chase.png", "body.png"]:
                if name == "body.png" and name not in a.namelist():
                    continue
                (args.out / name).write_bytes(a.read(name))
            r = json.loads(a.read("report.json"))
            if r.get("engine", "").startswith("Rendering 2"):
                assert [s["id"] for s in r["scenes"]] == ["chase", "body", "driver"]
                assert all(s["buffer"] == [640, 360] for s in r["scenes"])
            print(r["gpu"], r["acceleration"], r.get("video"), r["errors"])
            assert (
                not r["errors"]
                and r["video"]["endM"] > r["video"]["startM"]
                and r["acceleration"] == "software"
                and not r["comparable"]
            )
        for scene in r["scenes"]:
            with Image.open(args.out / (scene["id"] + ".png")) as im:
                assert list(im.size) == scene["buffer"]
                im.verify()
        page.screenshot(path=str(args.out / "result.png"))
        b.close()
        srv.shutdown()
        assert not errors, errors
if shutil.which("ffprobe"):
    info = json.loads(
        subprocess.check_output(
            [
                "ffprobe",
                "-loglevel",
                "error",
                "-count_frames",
                "-show_entries",
                "stream=codec_name,width,height,nb_read_frames",
                "-of",
                "json",
                args.out / "sector.webm",
            ]
        )
    )
    (args.out / "probe.json").write_text(json.dumps(info, indent=2) + "\n")
    print(info)
    assert int(info["streams"][0]["nb_read_frames"]) >= 2
