from playwright.sync_api import sync_playwright
from pathlib import Path
import json

base = "https://boyyhbm.github.io/apex-ridge/atelier/"
proof = Path("surfaces")
proof.mkdir(exist_ok=True)
results = []
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path="/usr/bin/chromium", args=["--no-sandbox", "--disable-dev-shm-usage"]
    )
    errors = []
    for w, h, name, touch in [
        (390, 844, "model", True),
        (1194, 834, "pits", True),
        (3440, 1440, "world", False),
        (3840, 2160, "model", False),
    ]:
        p = b.new_page(viewport=dict(width=w, height=h), is_mobile=touch, has_touch=touch)
        p.set_default_timeout(14500)
        p.on("pageerror", lambda m: errors.append(str(m)))
        p.goto(base + "?look=" + name)
        p.wait_for_selector("#scene")
        p.wait_for_function('!document.querySelector("#header").textContent.includes("Проверка")')
        p.evaluate("document.fonts.ready")
        p.wait_for_timeout(240)
        tag = name + "-" + str(w)
        p.screenshot(path=proof / (tag + ".png"))
        if touch:
            zone = (
                "#handList [data-action=circuits]"
                if h > w
                else "#choices [data-action=circuits] .hit"
            )
            p.locator(zone).first.tap()
            f = p.frame_locator("iframe")
            f.locator('#menu[data-screen="circuits"]').wait_for()
            f.locator("#back").tap()
            p.locator("iframe").wait_for(state="detached")
            p.locator('#choices [data-action="circuits"][aria-pressed=true]').first.wait_for()
        else:
            p.keyboard.press("ArrowRight")
            p.wait_for_selector('#choices [data-action="online"][aria-pressed=true]')
            p.keyboard.press("Escape")
            p.locator("#review").wait_for()
        print(tag, "OK", flush=True)
        results.append(dict(viewport=[w, h], name=name, chromiumTouch=touch))
        p.close()
    b.close()
assert not errors, errors
(proof / "results.json").write_text(json.dumps(results, indent=2))
