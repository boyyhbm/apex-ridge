"""Compare live Pages bytes and operate the comparison page in a real browser."""

import sys, shutil, urllib.request, time, concurrent.futures as cf
from pathlib import Path
from playwright.sync_api import sync_playwright

sha = sys.argv[1][:10]
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
site = "https://boyyhbm.github.io/apex-ridge/"


def matches(x):
    url = site + str(x) + "?rev=" + sha
    for i in range(34):
        try:
            if urllib.request.urlopen(url, timeout=22).read() == Path(x).read_bytes():
                print(x, "ok", flush=True)
                return True
        except Exception as e:
            if i == 3:
                print(x, e)
        time.sleep(6)
    raise Exception(x)


matches("living/index.html")
with cf.ThreadPoolExecutor(4) as pool:
    list(
        pool.map(
            matches,
            [
                "index.html",
                "release.json",
                "game.js",
                "style.css",
                "living/review.html",
                "living/park.css",
                "living/park.js",
                *Path("living/proofs").iterdir(),
                *Path("living/media").iterdir(),
            ],
        )
    )
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=shutil.which("chromium") or shutil.which("google-chrome"),
        args=["--no-sandbox"],
    )
    p = b.new_page(viewport=dict(width=1920, height=1080))
    errors = []
    p.on("pageerror", lambda e: errors.append(e.stack))
    p.goto(site + "living/review.html?revision=" + sha)
    p.wait_for_function('document.querySelector("#mask").naturalWidth>0')
    p.locator("#slider").focus()
    p.keyboard.press("ArrowRight")
    assert p.locator("#mask").evaluate("el=>el.style.clipPath").find("49%") >= 0
    p.screenshot(path=out / "review.png")
    assert p.locator("nav button").count() == 12
    for i in range(1, 11):
        p.locator("nav button").nth(i).click()
        p.evaluate("document.querySelector('#shot').decode()")
        assert p.evaluate(
            "document.querySelector('#shot').naturalWidth===1920 && document.querySelector('#shot').naturalHeight===1080"
        )
    p.locator("nav button").nth(11).click()
    p.wait_for_function("document.querySelector('video').currentTime > 0.1")
    print(p.evaluate("document.querySelector('video').duration"), "seconds")
    assert not errors, errors
    print("Review page verified")
    b.close()
