"""Browser control checks. Only the Gamepad API is emulated; the original park and game handlers run."""

import json, sys, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

site, folder = sys.argv[1:3]
out = Path(folder)
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=shutil.which("chromium"),
        args=[
            "--no-sandbox",
            "--enable-unsafe-swiftshader",
            "--use-angle=swiftshader",
            "--disable-dev-shm-usage",
        ],
    )
    p = b.new_page(viewport={"width": 768, "height": 432})
    p.set_default_timeout(120000)
    errors = []
    notes = []

    def check(note):
        notes.append(note)
        print(note, flush=True)

    p.on("pageerror", lambda e: errors.append(e.stack))
    p.on("console", lambda e: errors.append(e.text[:400]) if e.type == "error" else None)
    p.add_init_script("""localStorage["apex.world"]=JSON.stringify({quality:0,fast:true})
 const pad=window.pad={index:0,id:"Xbox Wireless Controller",mapping:"standard",buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0,0,0,0]};
 window.samples=0;
 Object.defineProperty(navigator,'getGamepads',{value:()=>{window.samples++;return [pad]}});
 """)

    def ready():
        p.wait_for_function(
            "document.getElementById('park').dataset.state==='Idle' || document.getElementById('park').dataset.state==='Returning'",
            polling=80,
        )

    def button(i):
        # Wait for actual browser Gamepad API polls. A blocked SwiftShader tab
        # can receive a press and a release between two polls.
        for pressed in (True, False):
            p.evaluate(
                """([i,pressed])=>{
                pad.buttons[i].pressed=pressed
                pad.buttons[i].value=+pressed
                window.samples=0
            }""",
                [i, pressed],
            )
            p.wait_for_function("window.samples >= 4", polling=80, timeout=30000)
        print(
            "Released button",
            i,
            p.evaluate("""() => [
            document.getElementById("park").dataset.state,
            document.getElementById("menu").dataset.screen,
            document.getElementById("pk-panel").hidden
        ]"""),
            flush=True,
        )

    def expect(key):
        p.wait_for_function(
            "k=>document.getElementById('pin-'+k).getAttribute('aria-pressed')==='true'",
            arg=key,
            polling=100,
            timeout=30000,
        )
        check(key)

    p.goto(site, wait_until="domcontentloaded")
    ready()
    expect("drive")
    assert p.evaluate("!!document.getElementById('parkView').getContext('webgl2')")
    button(5)
    expect("circuits")
    labels = p.locator("#pk-hints kbd")
    assert labels.all_text_contents()[-3:] == ["X", "B", "A"]
    check("Xbox Wireless Controller shows X, B and A")
    button(5)
    expect("studio")
    button(2)
    p.wait_for_function('document.getElementById("park").hasAttribute("data-close")', polling=100)
    assert "LB / RB" in labels.all_text_contents()
    button(1)
    p.evaluate("pad.id='DualSense Wireless Controller'")
    button(4)
    expect("circuits")
    assert labels.all_text_contents()[-3:] == ["□", "○", "×"]
    check("DualSense shows square, circle and cross")
    button(9)
    p.wait_for_selector("#pk-panel")
    button(15)
    assert p.evaluate("JSON.parse(localStorage['apex.world']).time===2")
    button(1)
    p.wait_for_selector("#pk-panel", state="hidden")
    button(0)
    p.wait_for_selector('#menu[data-screen="circuits"]:visible')
    assert not p.locator("#parkView").count()
    button(1)
    ready()
    expect("circuits")
    check("synthetic Xbox and DualSense, preference, disposal and native return")
    p.keyboard.press("f")
    p.wait_for_function("!!document.fullscreenElement", polling=60)
    p.keyboard.press("f")
    p.wait_for_function("!document.fullscreenElement", polling=60)
    check("keyboard fullscreen")
    p.locator("#pk-setup").click()
    p.locator("#modal[open]").wait_for()
    p.keyboard.press("Escape")
    p.locator("#modal").wait_for(state="hidden")
    check("settings opened and closed")
    p.set_viewport_size(dict(width=390, height=844))
    p.wait_for_timeout(600)
    p.screenshot(path=out / "portrait.png")
    p.locator("#pk-mix").click()
    p.locator("#pk-panel").wait_for(state="visible")
    p.wait_for_function(
        """() => {
        const panel=document.querySelector("#pk-panel")
        const box=panel.getBoundingClientRect()
        return getComputedStyle(panel).opacity > .99 && box.x >= 0 &&
            box.y >= 0 && box.right <= innerWidth && box.bottom <= innerHeight &&
            !panel.getAnimations().some(a=>a.playState==="running")
    }""",
        polling=100,
        timeout=30000,
    )
    p.screenshot(path=out / "preferences.png")
    check("portrait display and visible park controls")
    p.locator("#pk-close").click()
    p.set_viewport_size(dict(width=960, height=540))
    for dest in ["cars", "studio", "pilot"]:
        p.locator("#pk-pilot" if dest == "pilot" else "#pin-" + dest).click(timeout=60000)
        screen = "profile" if dest == "pilot" else dest
        p.locator('#menu[data-screen="' + screen + '"]:visible').wait_for()
        assert not p.locator("#parkView").count()
        p.keyboard.press("Escape")
        ready()
        check(screen + " and native return")
    assert not errors, errors
    (out / "controls.json").write_text(
        json.dumps(
            {"hardware": False, "browser": b.version, "checks": notes, "errors": errors}, indent=2
        )
    )
    b.close()
