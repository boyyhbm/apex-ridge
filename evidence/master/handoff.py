"""PYTHONPATH=scripts/delivery LAB_MESA=1 python evidence/master/handoff.py URL out"""
from campus import launch, sync_playwright
from pathlib import Path
import sys,json
url,out=sys.argv[1:3]
dest=Path(out)
dest.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 b=launch(pw)
 a=b.new_page(viewport=dict(width=1920,height=1080))
 a.set_default_timeout(300000)
 errors=[]
 a.on('pageerror',lambda e: errors.append(e.stack))
 a.on('response',lambda r: errors.append([r.status,r.url]) if r.status>=400 else None)
 a.add_init_script('localStorage.apex=JSON.stringify({quality:0,model:0,sound:false,still:true})')
 def snap(n):
  a.screenshot(path=dest/(n+'.png'),timeout=120000)
  print(n,flush=True)
 a.goto(url,wait_until='domcontentloaded')
 a.wait_for_selector('#pk-load:visible')
 snap('boot')
 a.wait_for_selector('#park[data-state=Idle]')
 a.wait_for_selector('#pin-drive:visible')
 stats={'auto':a.evaluate('JSON.parse(localStorage.getItem("apex.calibration.v2"))')}
 print(stats)
 a.keyboard.press('m')
 a.wait_for_selector('#pk-panel:visible')
 a.select_option('#pk-level',index=7)
 a.select_option('#pk-detail',index=0)
 a.select_option('#pk-scale','0.75')
 a.select_option('#pk-shadows','512')
 a.select_option('#pk-fps','90')
 a.check('#pk-fast')
 a.check('#pk-battery')
 a.wait_for_timeout(500)
 snap('graphics')
 a.click('#pk-close')
 a.wait_for_function('document.querySelector("#park").dataset.state==="Idle" && !document.getElementById("pk-panel").offsetWidth')
 a.wait_for_selector('#pin-drive:visible')
 stats['settings']=a.evaluate("JSON.parse(localStorage.getItem('apex.world'))")
 print(stats['settings'])
 assert stats['settings']['mode']=='custom' and stats['settings']['battery'] and stats['settings']['fps']==90
 a.evaluate("""()=>{window.parkGL=[...document.querySelectorAll('#park canvas')].find(e=>e.clientWidth>500).getContext('webgl2')}""")
 assert not a.evaluate("parkGL.isContextLost()")
 a.click('#pin-drive')
 print('drive screen')
 a.select_option('#rivals','0')
 print('rivals set')
 # Hold a single real asset until the capture completes. A SW renderer
 # can otherwise finish loading before the screenshot command runs.
 fetches=[]
 a.route('**/assets/*.glb*',lambda route: fetches.append(route),times=1)
 a.click('#start')
 print('starting',a.evaluate('[document.getElementById("menu").className, document.getElementById("waiting").hidden,document.getElementById("race").hidden]'))
 a.wait_for_selector('#waiting:visible',timeout=120000)
 a.wait_for_timeout(800)
 # Capture the composited loading frame while a real mesh is still in flight.
 import base64
 page_capture=a.context.new_cdp_session(a)
 frame=page_capture.send('Page.captureScreenshot', {'format':'png'})
 (dest/'track-load.png').write_bytes(base64.b64decode(frame['data']))
 page_capture.detach()
 assert fetches and a.is_visible('#waiting')
 fetches[0].continue_()
 a.wait_for_selector('#race:visible')
 stats['parkDisposed']=a.evaluate("parkGL.isContextLost() && document.querySelectorAll('#park canvas').length===0")
 print(stats['parkDisposed'])
 snap('solo')
 a.keyboard.down('w')
 a.wait_for_function("parseFloat(document.getElementById('speed').textContent)>9")
 a.keyboard.up('w')
 stats['speed']=a.inner_text('#speed')
 a.keyboard.press('Escape')
 a.wait_for_selector('#resume:visible')
 a.wait_for_timeout(360)
 snap('pause')
 stats['errors']=errors
 (dest/'handoff.json').write_text(json.dumps(stats,indent=2))
 assert not errors and stats['parkDisposed'] and stats['auto'],stats
 b.close()
