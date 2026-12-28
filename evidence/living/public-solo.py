"""A real menu-to-pause drive. No harness, time overrides or injected input state."""

import os
from playwright.sync_api import sync_playwright
from pathlib import Path
import csv, json, shutil, sys, time


def check_build(page):
    version = page.locator('script[src*="living/park.js"]').get_attribute("src").split("?v=")[1]
    expected = os.environ.get("APEX_PARK_REV")
    print("Living World bundle", version, flush=True)
    assert version and (not expected or version == expected)
    return version


bundles = []
site = sys.argv[1]
out = Path(sys.argv[2])
out.mkdir(exist_ok=True, parents=True)
release = json.loads(Path("release.json").read_text())
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=shutil.which("google-chrome") or shutil.which("chromium"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--no-sandbox"],
    )
    page = b.new_page(viewport=dict(width=940, height=618))
    page.set_default_timeout(390000)
    errors = []
    page.on("pageerror", lambda e: errors.append(e.stack))
    page.on("console", lambda e: errors.append(e.text[:500]) if e.type == "error" else None)
    page.on(
        "response",
        lambda r: errors.append([r.url, r.status]) if r.status >= 400 else None,
    )
    page.add_init_script('localStorage["apex.world"]=JSON.stringify({quality:0,fast:true})')
    page.goto(site)
    bundles.append(check_build(page))
    page.wait_for_selector('#park[data-state="Idle"]')
    page.keyboard.press("Enter")
    page.locator("#start").wait_for()
    assert not page.locator("#parkView").count()
    version = page.inner_text("#version")
    assert release["revision"][:7] in version and release["version"] in version, version
    print(site, version, flush=True)
    page.screenshot(path=out / "drive.png")

    page.select_option("#rivals", "0")
    page.click("#settings")
    page.select_option("#quality", "0")
    page.check("#telemetry")
    page.click("#done")
    page.set_viewport_size(dict(width=480, height=270))
    page.click("#start")
    page.wait_for_selector("#race:visible")
    start = time.monotonic()
    page.keyboard.down("w")
    page.wait_for_function("parseFloat(document.querySelector('#speed').textContent)>9")
    page.keyboard.up("w")
    print("Accelerated", flush=True)
    page.keyboard.down("d")
    page.wait_for_function("""()=>{
 const now=parseFloat(document.getElementById('clock').textContent.split(':')[1])
 window.driveStart??=now
 return now-window.driveStart>.19
 }""")
    page.keyboard.up("d")
    page.screenshot(path=out / "on-track.png")
    page.keyboard.down("s")
    page.wait_for_function("parseFloat(document.querySelector('#speed').textContent)<4")
    page.keyboard.up("s")
    page.keyboard.press("Escape")
    page.wait_for_selector("#resume:visible")
    with page.expect_download() as grab:
        page.click("#csv")
    grab.value.save_as(out / "drive.csv")
    with (out / "drive.csv").open() as f:
        rows = list(csv.DictReader(f))
    peaks = {
        k: max(float(r[k]) for r in rows)
        for k in [
            "speed_kmh",
            "rawSteer",
            "rawGas",
            "rawBrake",
            "road_angle_deg",
            "brake_force_n",
            "frameMs",
            "inputCpuMs",
            "eventAgeMs",
        ]
    }
    print(peaks, flush=True)
    assert all(
        peaks[k] > 0 for k in ["rawSteer", "rawGas", "rawBrake", "road_angle_deg", "brake_force_n"]
    )
    page.click("#exit")
    page.wait_for_selector("#parkView")
    page.wait_for_selector('#park[data-state="Returning"],#park[data-state="Idle"]')
    assert page.locator("#pin-drive").get_attribute("aria-pressed") == "true"
    assert not errors, errors
    report = dict(
        peaks=peaks,
        parkBundle=bundles[0],
        url=site,
        version=version,
        browser=b.version,
        software=True,
        elapsed_s=time.monotonic() - start,
        actions=[
            "menu",
            "start",
            "W > 9 km/h",
            "D",
            "S < 4 km/h",
            "pause",
            "CSV",
            "exit",
        ],
        errors=errors,
    )
    (out / "drive.json").write_text(json.dumps(report, indent=2, ensure_ascii=False))
    print(report)
    b.close()
