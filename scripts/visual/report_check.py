from playwright.sync_api import sync_playwright
from pathlib import Path
import json, sys, shutil

url = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000/Apex-Spa-Report.html"
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=shutil.which("chromium"))
    p = b.new_page(viewport=dict(width=1176, height=838))
    errors = []
    p.on("pageerror", lambda e: errors.append(e.stack))
    p.goto(url, wait_until="load", timeout=120000)
    assert p.locator("#scene option").count() == 12
    assert p.locator("h1").inner_text() == "Eau Rouge"

    p.click("#next")
    assert p.locator("h1").inner_text() == "Raidillon"
    for s in json.loads(Path("scripts/visual/scenes.json").read_text()):
        p.select_option("#scene", s["id"])
        for stage, revision in zip(
            ["a", "b", "c", "d"], ["2cf62b8", "c9c3f32", "94d5015", "28371ee"]
        ):
            p.click("#" + stage)
            p.evaluate(
                'Promise.all(Array.from(document.querySelectorAll("main img")).map(x=>x.decode()))'
            )
            caps = p.locator("main figcaption").all_text_contents()
            assert revision in caps[0] and "065c755" in caps[1], caps
            assert p.evaluate(
                'Array.from(document.querySelectorAll("main img")).every(x=>x.naturalWidth===640)'
            )
            assert p.locator(".delta").count() == 2
    p.select_option("#scene", "speed")
    p.click("#split")
    assert p.locator("input").is_visible()
    p.locator("input").fill("65")
    assert p.locator("main").evaluate("e=>e.style.getPropertyValue('--mask')") == "65%"

    p.click("#split")
    assert p.locator("#full button").count() == 2
    for button in p.locator("#full button").all():
        button.click()
        p.evaluate("document.querySelector('dialog img').decode()")
        assert p.locator("dialog").is_visible()
        assert p.locator("dialog img").evaluate(
            "img=>img.naturalWidth===1920 && img.naturalHeight===1080"
        )
        p.click("#native")
        assert p.locator("dialog img").evaluate("img=>img.clientWidth===1920")
        if p.locator("#swap").is_visible():
            assert "d79589d" in p.inner_text("#heading")
            p.click("#swap")
            p.evaluate("document.querySelector('dialog img').decode()")
            assert "065c755" in p.inner_text("#heading")
            p.click("#swap")
            assert "d79589d" in p.inner_text("#heading")
        p.click("#return")
    p.set_viewport_size(dict(width=390, height=844))
    p.locator("#full button").first.click()
    assert p.locator("dialog img").evaluate("img=>img.clientWidth<=390")
    p.keyboard.press("Escape")
    assert not p.locator("dialog").is_visible()

    assert p.evaluate("document.documentElement.scrollWidth<=390")
    assert not errors, errors
    print(
        "All 48 image pairs, captions, metrics, slider, three 1080p frames at native scale and mobile width passed in Chromium."
    )
    b.close()
