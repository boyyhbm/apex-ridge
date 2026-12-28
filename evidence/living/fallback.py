"""Check the real recovery interface when Chromium has no WebGL."""

import json, shutil, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

url, destination = sys.argv[1:3]
out = Path(destination)
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    with pw.chromium.launch(
        executable_path=shutil.which("chromium") or shutil.which("google-chrome"),
        args=["--disable-webgl", "--no-sandbox"],
    ) as browser:
        p = browser.new_page(viewport={"width": 1280, "height": 720})
        unhandled = []
        p.on("pageerror", lambda e: unhandled.append(e.stack))
        p.goto(url, wait_until="domcontentloaded")
        bundle = p.locator('script[src*="living/park.js"]').get_attribute("src")
        p.locator('#park[data-state="Unavailable"]').wait_for()
        assert p.locator("#parkView").count() == 0
        assert p.locator("#park [data-space]").count() == 6
        p.screenshot(path=out / "unavailable.png")
        p.locator(".pk-fail button").click(timeout=15000)
        p.locator('#park[data-state="Unavailable"]').wait_for()
        p.keyboard.press("e")
        assert p.locator("#pin-circuits").get_attribute("aria-pressed") == "true"
        p.keyboard.press("Enter")
        p.locator('#menu[data-screen="circuits"]:visible').wait_for()
        p.keyboard.press("Escape")
        p.locator('#park[data-state="Unavailable"]').wait_for()
        assert not unhandled, unhandled
        report = {
            "bundle": bundle,
            "WebGL": False,
            "retry": True,
            "circuitCatalog": True,
            "returnToFallback": True,
            "unhandled": unhandled,
        }
        print(report)
        (out / "fallback.json").write_text(json.dumps(report, indent=2) + "\n")
