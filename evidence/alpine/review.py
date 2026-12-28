"""QA comparison, same script locally and after the Pages release."""

import shutil, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

site, out = sys.argv[1:3]
out = Path(out)
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=shutil.which("chromium") or shutil.which("google-chrome"),
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    p = b.new_page(viewport=dict(width=1920, height=1080))
    p.set_default_timeout(60000)
    errors = []
    p.on("pageerror", lambda e: errors.append(e.stack))
    p.on(
        "response",
        lambda r: errors.append(str(r.status) + " " + r.url) if r.status >= 400 else None,
    )
    p.goto(site + "review.html", wait_until="domcontentloaded")

    def check(size=None):
        p.evaluate(
            "Promise.all(Array.from(document.querySelectorAll('img:not([hidden])')).map(im=>im.decode()))"
        )
        if size:
            assert p.locator("#shot").evaluate("im=>[im.naturalWidth,im.naturalHeight]") == size
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")

    check([1920, 1080])
    p.screenshot(path=out / "compare.png")
    p.locator("#slider").focus()
    p.keyboard.press("ArrowRight")
    assert "49%" in p.locator("#mask").evaluate("el=>el.style.clipPath")
    assert p.locator("nav button").count() == 15
    total = 12 if "early" in sys.argv else 15
    for i in range(total):
        p.locator("nav button").nth(i).click()
        check([1920, 1080])
        assert p.locator("#mask").evaluate("im=>[im.naturalWidth,im.naturalHeight]") == [1920, 1080]
        assert p.locator("#open").get_attribute("href").endswith("view=" + str(i + 1))
        assert p.locator("#photo").get_attribute("href").startswith("https://")
    print(total, "pairs decoded")
    for i in [1, 2, 3, 4]:
        p.locator("#modes button").nth(i).click()
        check()
        if i == 4:
            for j in range(4):
                p.locator("nav button").nth(j).click()
                check([960, 540])
    for k in ([5] if "early" in sys.argv else [5, 6]):
        p.locator("#modes button").nth(k).click()
        p.wait_for_function('document.querySelector("video").currentTime>.08')
        print(p.evaluate('document.querySelector("video").duration'), "s")
    p.set_viewport_size(dict(width=390, height=844))
    p.goto(site + "review.html#compare-04", wait_until="domcontentloaded")
    p.wait_for_function("document.querySelector('#number').value.startsWith('04')")
    check([1920, 1080])
    assert "04" in p.locator("#number").inner_text()
    p.screenshot(path=out / "mobile.png", full_page=True)
    print(errors)
    assert not errors, errors
    b.close()
