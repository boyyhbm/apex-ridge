"""Use pointer input, measure every movement, return to the exact starting pose."""

from pathlib import Path
import json
import os
import shutil
import sys
from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright

dest = Path(sys.argv[1])
dest.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=shutil.which("chromium") or shutil.which("google-chrome"),
        headless=not os.getenv("LAB_MESA"),
        args=[
            "--no-sandbox",
            "--use-angle=gl",
            "--use-gl=angle",
            "--disable-dev-shm-usage",
            "--ignore-gpu-blocklist",
            "--disable-gpu-watchdog",
        ] if os.getenv("LAB_MESA") else [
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
    page.goto(sys.argv[2] if len(sys.argv)>2 else "https://boyyhbm.github.io/apex-ridge/fidelity/?mode=realtime")
    page.wait_for_selector("body[data-stage=ready]")
    page.locator("#hide").click()
    results = dict(url=page.url, errors=errors, mode=page.evaluate("document.body.dataset.quality"))
    assert results["mode"] == "realtime"

    def capture(name):
        page.screenshot(path=dest / (name + ".png"))
        return Image.open(dest / (name + ".png")).convert("RGB")

    base = previous = capture("initial")
    for action, button, end in [
        ("orbit", "left", (551, 269)),
        ("pan", "right", (508, 250)),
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
            page.mouse.wheel(0, -840)
        else:
            page.mouse.dblclick(400, 200)
            page.locator("#reset").click()
            page.locator("#hide").click()
        page.wait_for_function("old=>document.body.dataset.frame!==old", arg=old)
        image = capture(action)
        reference = base if action == "reset" else previous
        results[action] = sum(ImageStat.Stat(ImageChops.difference(reference, image)).mean) / 3
        previous = image
        assert results[action] < 1 if action == "reset" else results[action] > 4, results
    browser.close()
    assert not errors, errors
    (dest / "pointer.json").write_text(json.dumps(results, indent=2) + "\n")
    print(results)
