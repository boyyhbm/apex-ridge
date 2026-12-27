"""Two browser profiles. Inject a single WebSocket close on the guest."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path('capture')
(base/"screens").mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox','--enable-unsafe-swiftshader'])
 ps=[b.new_page(viewport=dict(width=1920,height=1080)) for _ in range(2)]
 errors=[]
 def setup(p,i):
  p.set_default_timeout(12000)
  p.on('pageerror',lambda e: errors.append(e.stack))
  p.add_init_script('localStorage.apex=JSON.stringify('+json.dumps(dict(quality=0,sound=False,model=i,server='ws://127.0.0.1:3982/grid',pilot=dict(id='test'+str(i),name=['Alex','Mark'][i],history=[],favorites=[])))+');'+"""
  window.handshakes=[];
  window.WebSocket=class extends WebSocket {
   constructor(...args){ super(...args);window.lastWS=this;this.addEventListener('message',e=>{
    const m=JSON.parse(e.data);if(m.type==='joined')window.handshakes.push(m.id);
   })}
  };
  """)
 for i,p in enumerate(ps):setup(p,i)
 a,g=ps
 a.goto('http://127.0.0.1:3961/')
 a.click('#online');a.wait_for_selector('#create');a.select_option('#private','1')
 a.click('#create');a.wait_for_selector('#ready')
 link=a.input_value('#link')
 g.goto(link);g.wait_for_selector('#ready');g.click('#ready');a.click('#ready')
 a.wait_for_selector('#begin:enabled')
 g.evaluate('lastWS.close(4001,"test reconnect")')
 g.wait_for_function('document.querySelector("#netStatus")?.innerText.includes("потеряна")', polling=10)
 g.screenshot(path=base/'screens/reconnecting.png')
 g.wait_for_function('handshakes.length===2')
 g.wait_for_selector('#ready')
 a.wait_for_selector('#begin:enabled')
 assert g.input_value('#link')==link
 ids=g.evaluate('handshakes')
 assert ids[0]==ids[1] and 'Снять' in g.inner_text('#ready')
 g.wait_for_timeout(450)
 g.screenshot(path=base/'screens/restored.png')
 a.click('#leave')
 g.wait_for_selector('#begin')
 g.click('#leave')
 assert not errors,errors
 print(json.dumps(dict(contexts=2,protocol='ws',host='local workerd',private=True,identical_id=True,retained_ready=True,host_transfer=True,errors=errors)))
 b.close()
