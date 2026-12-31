"""Run from repository root with PYTHONPATH=scripts/delivery.
python evidence/rc2/garage.py http://127.0.0.1:3906/ output
"""
from campus import launch, context, sync_playwright
from PIL import Image,ImageChops,ImageStat
from pathlib import Path
import sys,json

site, folder = sys.argv[1:3]
out = Path(folder)
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=launch(pw)
    page=context(browser,1920,1080,2)
    page.add_init_script('localStorage.apex=JSON.stringify({model:0,sound:false,still:true})')
    page.goto(site+'?inspection=997')
    page.wait_for_selector('#park[data-state=Idle]')
    page.click('#pin-studio')
    for i,model in enumerate(['997','ar-91','ar-28','ar-46']):
        if i==1:
            page.click('#exhibit04')
        elif i>1:
            page.keyboard.press('e')
        page.wait_for_function("""model=>{
            const x=document.getElementById('turntable')?.dataset
            return x?.ready==='true' && x?.model===model
        }""",arg=model)
        if i==0:page.keyboard.press('h')
        page.wait_for_timeout(800)
        page.screenshot(path=out/(model+'.png'))
        if i==0:page.keyboard.press('Escape')
    assert not page.errors,page.errors
    browser.close()
reference,product=(Image.open(file).convert('RGB') for file in ('fidelity/webgl.png',out/'997.png'))
assert reference.size==product.size==(1920,1080)
stats=ImageStat.Stat(ImageChops.difference(reference,product))
print(json.dumps(dict(meanAbsRGB=stats.mean,rmsRGB=stats.rms,rangeRGB=stats.extrema)))
