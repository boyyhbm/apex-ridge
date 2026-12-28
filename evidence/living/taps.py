"""Measure observations of 160 ms Back taps without synchronizing with input reads."""

import json, shutil, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

site, output = sys.argv[1:3]
with sync_playwright() as pw:
    with pw.chromium.launch(
        executable_path=shutil.which("chromium") or shutil.which("google-chrome"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--no-sandbox"],
    ) as browser:
        p = browser.new_page(viewport={"width": 768, "height": 432})
        p.set_default_timeout(120000)
        p.add_init_script("""
        localStorage["apex.world"]=JSON.stringify({quality:0,fast:true})
        const pad=window.pad={index:0,id:"DualSense Wireless Controller",mapping:"standard",buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0,0,0,0]};
        Object.defineProperty(navigator,'getGamepads',{value:()=>{
           if(pad.buttons[1].pressed) window.reads++;
           return [pad]
        }});
        """)
        p.goto(site, wait_until="domcontentloaded")
        bundle = p.locator('script[src*="living/park.js"]').get_attribute("src")
        p.wait_for_function('document.querySelector("#park").dataset.state==="Idle"', polling=80)
        rows = []
        for i in range(10):
            p.keyboard.press("m")
            p.locator("#pk-panel").wait_for(state="visible")
            # Real browser timer. Record any scheduling delay and all pad reads.
            row = p.evaluate("""() => new Promise(resolve=>{
              const t=performance.now(),key=pad.buttons[1];
              window.reads=0;key.pressed=true;key.value=1;
              setTimeout(()=>{
                key.pressed=false;key.value=0;
                resolve({durationMs:Math.round(performance.now()-t),reads:window.reads,closed:document.getElementById('pk-panel').hidden})
              },160)
            })""")
            rows.append(row)
            print(row, flush=True)
            if not row["closed"]:
                p.keyboard.press("Escape")
            p.locator("#pk-panel").wait_for(state="hidden")
            p.wait_for_timeout(175)
        Path(output).write_text(
            json.dumps(dict(bundle=bundle, software=True, emulated=True, samples=rows), indent=2)
            + "\n"
        )
