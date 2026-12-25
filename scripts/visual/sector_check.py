"""Check the viewer without downloading any third-party images."""

from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from tempfile import TemporaryDirectory
import argparse, shutil, threading

from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("html", type=Path)
parser.add_argument("--browser", default=shutil.which("chromium"))
args = parser.parse_args()
with TemporaryDirectory() as root:
    shutil.copyfile(args.html, Path(root) / "index.html")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.browser)
        for directory, path in [(root, "/"), (".", "/phase2.html")]:
            with ThreadingHTTPServer(
                ("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=directory)
            ) as srv:
                threading.Thread(target=srv.serve_forever, daemon=True).start()
                page = browser.new_page(viewport=dict(width=1400, height=850))
                errors = []
                page.on("pageerror", lambda e: errors.append(e.stack))
                page.on(
                    "request",
                    lambda r: (
                        errors.append(r.url[:100])
                        if r.url.startswith("https:")
                        else None
                    ),
                )
                page.goto(f"http://127.0.0.1:{srv.server_port}" + path + "#driver")
                page.wait_for_selector("#tabs button")
                assert page.locator("#tabs button").count() == 9
                for tab in page.locator("#tabs button").all():
                    tab.click()
                    page.evaluate(
                        '() => Promise.all([document.querySelector("#first").decode(),document.querySelector("#last").decode()])'
                    )
                    assert (
                        page.locator("#last").evaluate("(img)=>img.naturalWidth") == 768
                    )
                    assert "SSIM" in page.inner_text("#metrics")
                    if tab.get_attribute("data-key") == "driver":
                        page.select_option("#stage", "hd-lane")
                        page.evaluate(
                            '() => Promise.all([document.querySelector("#first").decode(),document.querySelector("#last").decode()])'
                        )
                        assert page.inner_text("#revA") == "1074f54"
                        assert (
                            page.locator("#last").evaluate("img=>img.naturalWidth")
                            == 1920
                        )
                        page.select_option("#stage", "hd")
                        page.evaluate(
                            '() => Promise.all([document.querySelector("#first").decode(),document.querySelector("#last").decode()])'
                        )
                        for selector in ("#first", "#last"):
                            assert (
                                page.locator(selector).evaluate("img=>img.naturalWidth")
                                == 1920
                            )
                    if tab.get_attribute("data-key") == "chase":
                        page.locator("#series summary").click()
                        page.select_option("#priorMotion", "move-initial")
                        page.evaluate('()=>document.querySelector("#motionA").decode()')
                        page.select_option("#priorMotion", "move-lane")
                        for n in range(4):
                            if n:
                                page.locator("#frame").press("ArrowRight")
                            page.evaluate(
                                '() => Promise.all([document.querySelector("#motionA").decode(),document.querySelector("#motionB").decode()])'
                            )
                            assert page.inner_text("#step") == str(n + 1) + " / 4"
                    if tab.get_attribute("data-key") == "porsche":
                        page.locator("#ray summary").click()
                        page.evaluate('()=>document.querySelector("#trace").decode()')
                    if tab.get_attribute("data-key") == "endurance":
                        assert "gran-turismo.com/images" in page.locator(
                            "#gt"
                        ).get_attribute("href")
                        assert page.locator("#news").is_visible()
                        continue
                    page.select_option("#stage", "trim")
                    assert page.inner_text("#revA") == "56e5da2"
                    page.select_option("#stage", "before")
                page.click("#split")
                page.locator("#slider").press("Home")
                assert page.locator("#slice").is_visible()
                assert (
                    page.locator("#slice").evaluate(
                        "e=>e.style.getPropertyValue('--at')"
                    )
                    == "0%"
                )
                page.set_viewport_size(dict(width=390, height=844))
                assert page.evaluate(
                    "document.documentElement.scrollWidth <= innerWidth"
                )
                assert not errors, errors
                page.close()
                srv.shutdown()
        browser.close()
        print(
            "9 pairs, 1080p cockpit comparisons, 4 motion pairs and previous run, stage selector, local images, offline Cycles panel, overlay and phone layout passed on both versions"
        )
