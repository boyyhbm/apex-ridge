"""Verify the shipped independent renderer, including a renderer switch at rest."""

import json, shutil, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

site = sys.argv[1]
folder = Path(sys.argv[2])
folder.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=shutil.which("google-chrome") or shutil.which("chromium"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--no-sandbox"],
    )
    page = browser.new_page(viewport={"width": 960, "height": 540})
    page.set_default_timeout(390000)
    errors = []
    page.on("pageerror", lambda e: errors.append(e.stack))
    page.on(
        "console",
        lambda m: (
            errors.append(m.text[:550])
            if m.type == "error"
            or "INVALID_" in m.text
            or "feedback loop" in m.text.lower()
            else None
        ),
    )
    page.on(
        "response",
        lambda r: errors.append([r.url, r.status]) if r.status >= 400 else None,
    )
    page.goto(site)
    version = page.inner_text("#version")
    assert version == "v1.5.4 · 0d5695e", version
    link = page.get_attribute("#render-link", "href")
    assert link == "rendering.html"
    page.screenshot(path=folder / "home.png")
    page.goto(site + link + "?width=640&shot=summit")
    data = []

    def record(label):
        state = page.evaluate("apexRendering()")
        assert state["error"] == 0 and not state["lost"] and not errors, errors
        assert state["buffer"] == [640, 360], state
        data.append(dict(label=label, **state))
        print(label, state["mode"], state["cam"], state["s"], flush=True)
        (folder / "run.json").write_text(
            json.dumps(
                dict(
                    site=site,
                    version=version,
                    page=page.url,
                    samples=data,
                    errors=errors,
                ),
                indent=2,
            )
        )
        return state

    try:
        page.wait_for_function(
            "window.apexRendering || document.querySelector('output a')"
        )
        first = record("initial")
        assert first["s"] == 1146 and first["mode"] == "local" and first["cam"] == 0
        page.screenshot(path=folder / "local.png")
        page.click("[data-mode=legacy]")
        page.wait_for_function(
            "!apexRendering().busy && apexRendering().mode==='legacy'"
        )
        second = record("legacy")
        assert all(
            first[k] == second[k]
            for k in ("s", "v", "x", "time", "fov", "quaternion", "position")
        )
        page.screenshot(path=folder / "legacy.png")
        page.click("[data-mode=local]")
        page.wait_for_function(
            "!apexRendering().busy && apexRendering().mode==='local'"
        )
        page.keyboard.press("c")
        assert record("camera")["cam"] == 4
        page.keyboard.down("ArrowUp")
        page.keyboard.down("ArrowRight")
        page.wait_for_function("apexRendering().s>1147")
        page.keyboard.up("ArrowUp")
        page.keyboard.up("ArrowRight")
        page.keyboard.press("p")
        end = record("paused")
        assert (
            end["time"] > first["time"]
            and not end["playing"]
            and end["input"] == "keyboard"
        )
        page.keyboard.press("r")
        assert record("reset")["s"] == first["s"]
    finally:
        if errors:
            print(errors[:5], flush=True)
        browser.close()
