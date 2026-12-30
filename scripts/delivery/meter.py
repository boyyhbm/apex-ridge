"""Sample the ordinary park renderer. No frozen scene, external GPU estimates or race inputs."""
import json,sys
from pathlib import Path
from campus import launch, context, sync_playwright
site,out=sys.argv[1:3]
dest=Path(out)
dest.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    browser=launch(pw)
    page=context(browser,1920,1080,int(sys.argv[3]) if len(sys.argv)>3 else 2)
    page.set_default_timeout(300000)
    for name in ['first','reload']:
        page.goto(site+'?meter',wait_until='domcontentloaded')
        hud=page.locator('button[title="Скачать локальные измерения JSON"]')
        hud.wait_for()
        page.wait_for_function('document.querySelector("button[title*=JSON]").innerText.includes("calls")',polling=250)
        page.evaluate("()=>new Promise(done=>{let i=0;function frame(){requestAnimationFrame(++i<20?frame:()=>done(true))}frame()})")
        with page.expect_download() as grab:
            hud.evaluate('e=>e.click()')
        filename=dest/(name+'.json')
        grab.value.save_as(filename)
        info=json.loads(filename.read_text())
        print(name,info['renderer'],info['firstFenceMs'],info['mapBytesEstimate'],len(info['frames']),flush=True)
        assert not page.errors,page.errors
    browser.close()
