"""Measure the live park with real cursor motion, idle, and wake. No simulated clock."""
import json,sys
from pathlib import Path
from campus import launch,context,sync_playwright
site,out=sys.argv[1:3]
dest=Path(out)
with sync_playwright() as pw:
    browser=launch(pw)
    p=context(browser,800,450,0)
    p.add_init_script('localStorage.setItem("apex.world",JSON.stringify({quality:0,mode:"eco",fast:true,battery:true}))')
    p.goto(site+'?meter',wait_until='domcontentloaded')
    hud=p.locator('button[title="Скачать локальные измерения JSON"]')
    hud.wait_for()
    p.wait_for_function('document.querySelector("button[title*=JSON]").innerText.includes("calls")',polling=250)
    def grab():
        with p.expect_download() as save:
            hud.evaluate('e=>e.click()')
        data=json.loads(save.value.path().read_text())
        dest.write_text(json.dumps(data))
        return data
    sample=grab()
    offset=len(sample['frames'])
    for i in range(50):
        for j in range(6):
            p.mouse.move(15+(j%2)*18,300+(i%7))
            p.wait_for_timeout(150)
        sample=grab()
        f=sample['frames']
        print('active',len(f),f[-1]['scale'],f[-1]['idle'],flush=True)
        if len(f)>=offset+100:break
    for _ in range(24):
        p.wait_for_timeout(2200)
        sample=grab()
        if sum(f['idle'] for f in sample['frames'])>=4:break
    p.mouse.move(44,300)
    p.wait_for_timeout(2400)
    sample=grab()
    frames=sample['frames']
    print('sample',sample['renderer'],sample['pacing'],'idle',sum(f['idle'] for f in frames),'wake',not frames[-1]['idle'],flush=True)
    assert any(f['idle'] for f in frames) and not frames[-1]['idle']
    assert not p.errors,p.errors
    browser.close()
