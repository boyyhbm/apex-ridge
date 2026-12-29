"""Public and local checks only use normal DOM interactions. Keep radiance and WebGL captures separate."""

from pathlib import Path
from playwright.sync_api import sync_playwright
import sys, os, shutil, time, json

base = sys.argv[1]
out = Path(sys.argv[2])
out.mkdir(exist_ok=True, parents=True)
W = int(os.environ.get("W", "1920"))
H = W * 9 // 16
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=shutil.which("chromium") or shutil.which("google-chrome"),
        headless=not os.getenv("LAB_MESA"),
        args=(
            [
                "--no-sandbox",
                "--use-angle=gl",
                "--use-gl=angle",
                "--disable-dev-shm-usage",
                "--ignore-gpu-blocklist",
                "--disable-gpu-watchdog",
            ]
            if os.getenv("LAB_MESA")
            else [
                "--no-sandbox",
                "--enable-unsafe-swiftshader",
                "--use-angle=swiftshader",
                "--disable-dev-shm-usage",
            ]
        ),
    )
    p = b.new_page(viewport=dict(width=W, height=H))
    p.set_default_timeout(390000)
    errors = []

    def err(s):
        print(s[:1400], flush=True)
        errors.append(s)

    p.on("pageerror", lambda e: err(e.stack))
    p.on("console", lambda m: err(m.text) if m.type == "error" else None)
    p.on("response", lambda r: err(str(r.status) + " " + r.url) if r.status >= 400 else None)
    t = time.monotonic()
    p.goto(base, wait_until="domcontentloaded")
    p.wait_for_function("document.body.dataset.stage", polling=80)
    assert not errors, errors[:1]
    p.wait_for_selector("#loader", state="hidden")
    info = p.evaluate("""() => {
 const g=document.querySelector('canvas').getContext('webgl2')
 return {...document.body.dataset,adapter:g.getParameter(g.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL),
  bytes:performance.getEntriesByType('resource').reduce((n,r)=>n+r.encodedBodySize,0)}
 }""")
    info.update(url=base, secondsToReady=round(time.monotonic() - t, 3))
    print(info, flush=True)
    assert info["resolution"] == str(W) + "×" + str(H)
    names = p.evaluate(
        "performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname.split('/').pop())"
    )
    assert not set(names).intersection({"cycles.png", "webgl.png", "after05.webp", "Bay04.blend"})
    compact = info["quality"] == "realtime"
    assert set(
        [
            "compact.glb" if compact else "coupe.glb",
            "shell.glb",
            "service-lod.glb" if compact else "service.glb",
            "day.hdr",
            "ground.png",
            "plates.png",
            "display.rgba",
        ]
    ).issubset(names)
    info["sceneResources"] = sorted(names)
    p.keyboard.press("h")
    p.screenshot(path=out / "webgl.png", timeout=120000)
    if "quick" not in sys.argv:

        def move(key):
            before = p.evaluate("document.body.dataset.frame")
            p.keyboard.press(key)
            p.wait_for_function("v=>document.body.dataset.frame!==v", arg=before, polling=100)

        move("ArrowRight")
        move("KeyW")
        move("Equal")
        p.screenshot(path=out / "orbit.png")
        move("KeyR")
        p.screenshot(path=out / "reset.png")
        from PIL import Image, ImageStat, ImageChops

        im = Image.open(out / "webgl.png").convert("RGB")
        for key in ["orbit", "reset"]:
            other = Image.open(out / (key + ".png")).convert("RGB")
            info[key + "Difference"] = (
                sum(ImageStat.Stat(ImageChops.difference(im, other)).mean) / 3
            )
        print(info["orbitDifference"], info["resetDifference"])
        assert info["orbitDifference"] > 4 and info["resetDifference"] < 1
        p.keyboard.press("h")
        p.screenshot(path=out / "controls.png")
        assert p.evaluate("""() => {
         const header = document.querySelector('#lab header').getBoundingClientRect()
         const nav = document.querySelector('#lab nav').getBoundingClientRect()
         return (header.right <= nav.left || header.bottom <= nav.top) && nav.right <= innerWidth + 1
        }""")
        if "gates" in sys.argv:
            for gate in ["2", "11", "1"]:
                p.locator("#view").select_option(gate)
                p.wait_for_function("id=>document.body.dataset.view===id", arg=gate, polling=100)
                if gate == "2":
                    assert (
                        abs(
                            p.evaluate(
                                "document.querySelector('canvas').width / document.querySelector('canvas').height"
                            )
                            - 1.5
                        )
                        < 0.004
                    )
                p.screenshot(path=out / ("gate-" + gate + ".png"))
        if "report" in sys.argv:
            p.locator(".action").click()
            p.wait_for_url("**/review.html*")
            for i in range(4 if "photo" in sys.argv else 3):
                p.locator("nav button").nth(i).click()
                p.wait_for_function(
                    "document.querySelector('#right').complete&&document.querySelector('#right').naturalWidth==="
                    + str(1440 if i == 3 else 1920)
                )
                if i in (0, 1):
                    p.wait_for_function(
                        "src=>document.querySelector('#left').complete && document.querySelector('#left').currentSrc.endsWith(src) && document.querySelector('#left').naturalWidth===1920",
                        arg="views/b01.png" if i == 0 else "before-webgl.png",
                    )
                if i == 3:
                    p.wait_for_function("document.querySelector('#left').naturalWidth===4488")
                    p.evaluate(
                        "async()=>{await Promise.all([...document.querySelectorAll('figure img')].map(e=>e.decode()))}"
                    )
                    p.screenshot(path=out / "source.png", full_page=True)
                if i == 0:
                    p.locator("input").focus()
                    p.keyboard.press("ArrowRight")
                    assert p.locator("input").input_value() == "51"
                    p.screenshot(path=out / "review.png")
            for view in [str(j) for j in range(1, 13)] + ["cloud", "evening", "studio"]:
                p.locator("#view").select_option(view)
                dimensions = p.evaluate(
                    """async()=>await Promise.all(['left','right'].map(async name=>{
                  const image=document.getElementById(name)
                  await image.decode()
                  return [image.naturalWidth,image.naturalHeight]
                }))"""
                )
                assert dimensions[0] == dimensions[1] and dimensions[0][0] >= 640
            p.set_viewport_size(dict(width=390, height=844))
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not errors, errors[:2]
    info["errors"] = errors
    (out / "results.json").write_text(json.dumps(info, ensure_ascii=False, indent=2) + "\n")
    b.close()
