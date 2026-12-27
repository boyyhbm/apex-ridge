"""Start the portable build from an empty directory on loopback HTTP."""

import argparse
from hashlib import sha256
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


parser = argparse.ArgumentParser()
parser.add_argument("html", type=Path)
parser.add_argument("--browser", default=shutil.which("chromium"))
parser.add_argument("--software", action="store_true")
args = parser.parse_args()

with tempfile.TemporaryDirectory() as root:
    src = Path(root) / "index.html"
    shutil.copyfile(args.html, src)
    print("HTML SHA-256", sha256(src.read_bytes()).hexdigest())
    with ThreadingHTTPServer(
        ("127.0.0.1", 0), partial(Quiet, directory=root)
    ) as srv, sync_playwright() as pw:
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        flags = (
            ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
            if args.software
            else []
        )
        browser = pw.chromium.launch(executable_path=args.browser, args=flags)
        print("Chromium", browser.version, flags)
        page = browser.new_page(viewport=dict(width=1024, height=690))
        page.set_default_timeout(240000)
        errors = []
        page.on("pageerror", lambda e: errors.append(e.stack))
        page.on(
            "console",
            lambda msg: errors.append(msg.text) if msg.type == "error" else None,
        )
        page.on(
            "response",
            lambda r: (
                errors.append([r.status, r.url[:128]]) if r.status >= 400 else None
            ),
        )
        url = "http://127.0.0.1:%s/" % srv.server_port
        page.on(
            "request",
            lambda r: (
                errors.append(r.url[:128])
                if r.url.startswith("http") and r.url != url
                else None
            ),
        )
        page.goto(url)
        assert page.title() == "Apex Ridge — Spa-Francorchamps", page.title()
        assert "911 C4S" in page.inner_text("#carName")
        page.click("#drive")
        page.select_option("#rivals", "0")
        page.click("#settings")
        assert page.input_value("#surface") == "0"
        assert page.input_value("#cam") == "3"
        page.select_option("#quality", "0")
        page.click("#done")
        page.set_viewport_size(dict(width=560, height=316))
        page.click("#start")
        page.wait_for_selector("#race:visible")
        page.keyboard.press("Escape")
        page.wait_for_selector("#resume")
        page.click("#exit")
        assert page.is_visible("#menu") and not errors, errors
        print("Spa dry cockpit · start, pause and exit passed")
        print("No additional network requests or browser errors")
        browser.close()
        srv.shutdown()
