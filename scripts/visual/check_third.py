"""Check the self-contained comparison, including the intermediate captures."""

from pathlib import Path
import sys, shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = b.new_page(viewport=dict(width=990, height=920))
    errors = []
    page.on("pageerror", lambda e: errors.append(e.stack))
    page.set_content(Path(sys.argv[1]).read_text(), timeout=120000)
    for key in ["driver", "rain", "porsche", "endurance", "showers"]:
        page.click(f'[data-key="{key}"]')
        if page.is_visible("#step"):
            expected = []
            if key in ("showers", "endurance", "porsche"):
                expected.append("8d07ee5")
            if key in ("rain", "showers", "endurance"):
                expected.append("1.2.0")
            for label in expected + ["До"]:
                page.click("#step")
                assert page.inner_text("#left") == label
        page.eval_on_selector(
            "#pos", "(el)=>{el.value=55;el.dispatchEvent(new Event('input'))}"
        )
        page.wait_for_function("[...document.images].every(i=>i.naturalWidth===768)")
        assert page.locator("#note").inner_text() and page.locator(
            "#split"
        ).get_attribute("style").strip().endswith("55%;")
    page.screenshot(path=sys.argv[2])
    assert not errors, errors
    print("5 pairs, intermediate states and slider verified")
    b.close()
