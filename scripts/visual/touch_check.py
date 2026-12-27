"""Start the real practice URL in a fresh touch-enabled Chromium context."""

import argparse, json, shutil, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--url", default="http://127.0.0.1:3000/")
parser.add_argument("--out", type=Path, default=Path("evidence/phase2/ui"))
parser.add_argument("--software", action="store_true")
parser.add_argument("--rain", action="store_true")
args = parser.parse_args()
args.out.mkdir(exist_ok=True, parents=True)
seed = json.dumps(
    dict(
        track="monza",
        model=1,
        quality=0,
        sound=False,
        rivals=3,
        records={"monza": 127.59},
    )
)
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=shutil.which("chromium"),
        args=(
            ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
            if args.software
            else []
        ),
    )
    page = browser.new_page(
        viewport=dict(width=736, height=368),
        is_mobile=True,
        has_touch=True,
        device_scale_factor=1,
    )
    page.set_default_timeout(300000)
    errors = []
    page.on("pageerror", lambda e: errors.append(e.stack))
    page.on(
        "console", lambda m: errors.append(m.text[:360]) if m.type == "error" else None
    )
    page.on(
        "response",
        lambda r: errors.append([r.status, r.url[:128]]) if r.status >= 400 else None,
    )
    page.add_init_script("localStorage.apex=" + json.dumps(seed))
    url = (
        args.url.rstrip("/")
        + "/?sector=raidillon"
        + ("&rain&sunset" if args.rain else "")
    )
    page.goto(url)
    release = json.loads(Path("release.json").read_text())
    version = page.inner_text("#version")
    assert version == "v" + release["version"] + " · " + release["revision"][:7]
    page.tap("#settings")
    assert page.input_value("#surface") == ("1" if args.rain else "0")
    page.tap("#done")
    assert page.inner_text("#carName").find("911 C4S") >= 0
    page.tap("#drive")
    assert page.input_value("#rivals") == "0"
    assert page.locator("#menu").get_attribute("data-track") == "spa"
    page.tap("#start")
    page.wait_for_selector("#race.inside:visible")
    assert page.text_content("#corner") == "Eau Rouge"
    assert page.locator("#position").get_attribute("data-value") == "1/1"
    info = page.evaluate("""() => {
      const canvas=document.querySelector('#view')
      const gl=canvas.getContext('webgl2')
      const d=gl.getExtension('WEBGL_debug_renderer_info')
      const hit=[...document.querySelectorAll('#touch button')].map(button=>{
        const r=button.getBoundingClientRect()
        return [button.dataset.key,button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))]
      })
      return {viewport:[innerWidth,innerHeight],buffer:[canvas.width,canvas.height],
        coarse:matchMedia('(pointer:coarse)').matches,gpu:gl.getParameter(d?d.UNMASKED_RENDERER_WEBGL:gl.RENDERER),hit}
    }""")
    print(info, flush=True)
    page.screenshot(path=args.out / "practice-touch.png")
    assert info["coarse"] and len(info["hit"]) == 4 and all(k[1] for k in info["hit"])
    page.tap('#touch [data-key="ArrowUp"]')
    page.tap("#pause")
    page.wait_for_selector("#resume:visible")
    page.tap("#exit")
    assert page.is_visible("#menu") and page.evaluate("localStorage.apex") == seed
    assert not errors, errors
    info.update(
        browser=browser.version,
        revision=subprocess.check_output(
            ["git", "rev-parse", "HEAD"], text=True
        ).strip(),
        url=url,
        version=version,
        wet=args.rain,
        emulation=True,
        quality=0,
        corner="Eau Rouge",
        view="driver",
        actions=["start", "tap throttle", "pause", "exit"],
        preferencesPreserved=True,
        errors=errors,
    )
    (args.out / "practice-touch.json").write_text(
        json.dumps(info, indent=2, ensure_ascii=False) + "\n"
    )
    browser.close()
