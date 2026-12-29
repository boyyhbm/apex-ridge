"""Use public controls only. Save a free inspection of the front corner and a reset."""

from pathlib import Path
import json
import shutil
import sys
from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright

dest = Path(sys.argv[1])
dest.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=shutil.which("chromium") or shutil.which("google-chrome"),
        args=[
            "--no-sandbox",
            "--enable-unsafe-swiftshader",
            "--use-angle=swiftshader",
            "--disable-dev-shm-usage",
        ],
    )
    page = browser.new_page(viewport={"width": 960, "height": 540})
    page.set_default_timeout(180000)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto("https://boyyhbm.github.io/apex-ridge/fidelity/")
    page.wait_for_selector("body[data-stage=ready]")
    page.locator("#hide").click()
    results = dict(url=page.url, errors=errors)

    def capture(name):
        page.screenshot(path=dest / (name + ".png"))
        return Image.open(dest / (name + ".png")).convert("RGB")

    base = capture("initial")
    for action, button, end in [
        ("orbit", "left", (551, 269)),
        ("pan", "right", (665, 228)),
        ("zoom", None, None),
        ("reset", None, None),
    ]:
        old = page.evaluate("document.body.dataset.frame")
        page.mouse.move(480, 270)
        if button:
            page.mouse.down(button=button)
            page.mouse.move(*end)
            page.mouse.up(button=button)
        elif action == "zoom":
            page.mouse.wheel(0, -1950)
        else:
            page.mouse.dblclick(400, 200)
            page.locator("#reset").click()
            page.locator("#hide").click()
        page.wait_for_function("old=>document.body.dataset.frame!==old", arg=old)
        image = capture(action)
        results[action] = sum(ImageStat.Stat(ImageChops.difference(base, image)).mean) / 3
        assert results[action] < 1 if action == "reset" else results[action] > 4, results
    browser.close()
    assert not errors, errors
    (dest / "pointer.json").write_text(json.dumps(results, indent=2) + "\n")
    print(results)
