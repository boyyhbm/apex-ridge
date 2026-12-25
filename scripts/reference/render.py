"""One CPU Cycles run from an actual saved Porsche camera. No game code uses this image."""

import argparse, http.server, json, shutil, subprocess, threading, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

here = Path(__file__).resolve().parent
cli = argparse.ArgumentParser()
cli.add_argument("metadata", type=Path)
cli.add_argument("output", type=Path)
cli.add_argument("--samples", type=int, default=16)
cli.add_argument("--browser", default=shutil.which("chromium"))
args = cli.parse_args()
meta = json.loads(args.metadata.read_text())["meta"]
assert (
    meta["camera"] == 4
    and not meta["wet"]
    and not meta["sunset"]
    and meta["model"] == 0
    and meta["v"] == 0
)


class Server(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_POST(self):
        if self.path != "/scene":
            return self.send_error(404)
        glb.write_bytes(self.rfile.read(int(self.headers["content-length"])))
        self.send_response(204)
        self.end_headers()


with tempfile.TemporaryDirectory() as temp:
    glb = Path(temp) / "scene.glb"
    with http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0), Server
    ) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        b = pw.chromium.launch(executable_path=args.browser)
        p = b.new_page()
        p.route(
            "**/extract.html",
            lambda r: r.fulfill(
                body='<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>',
                content_type="text/html",
            ),
        )
        p.goto(f"http://127.0.0.1:{server.server_port}/extract.html")
        print(p.evaluate((here / "extract.js").read_text(), meta), flush=True)
        b.close()
        server.shutdown()
    args.output.parent.mkdir(exist_ok=True, parents=True)
    subprocess.run(
        [
            "blender",
            "-b",
            "--factory-startup",
            "-t",
            "1",
            "--python-exit-code",
            "1",
            "-P",
            str(here / "cycles.py"),
            "--",
            str(glb),
            str(args.metadata.resolve()),
            str(args.output.resolve()),
            str(args.samples),
        ],
        check=True,
    )
