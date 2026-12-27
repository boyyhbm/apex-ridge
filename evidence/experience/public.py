from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
out=Path('capture/live')
out.mkdir(exist_ok=True, parents=True)
screens=out.parent/'screens'
screens.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader'])
 p=b.new_page(viewport=dict(width=1920,height=1080))
 p.set_default_timeout(390000)
 errors=[];blocked=[]
 p.on('pageerror',lambda e: errors.append(e.stack))
 p.on('response',lambda r: errors.append([r.url,r.status]) if r.status>=400 else None)
 p.add_init_script("localStorage.apex=JSON.stringify({quality:0,light:0,sound:false,rivals:1,cam:1})")
 p.goto(sys.argv[1])
 print(p.inner_text('#version'),flush=True)
 assert '4d671c0' in p.inner_text('#version')
 def snap(n,path=out):
  p.wait_for_timeout(580);p.screenshot(path=path/(n+'.png'));print(n,flush=True)
 snap('pages')
 p.click('#online');snap('endpoint')
 p.keyboard.press('Escape');p.click('#drive')
 p.route('**/overcast.hdr*',lambda route:blocked.append(route))
 p.click('#start')
 p.wait_for_function('document.getElementById("loadTrack").value>0')
 snap('loading',screens)
 assert blocked
 blocked[0].continue_()
 p.wait_for_selector('#race:visible')
 p.keyboard.press('Escape')
 p.wait_for_selector('#resume')
 snap('pause',screens)
 p.click('#resume')
 snap('grid',screens)
 print(errors,flush=True)
 assert not errors
 b.close()
