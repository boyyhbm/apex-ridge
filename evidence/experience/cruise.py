from playwright.sync_api import sync_playwright
from pathlib import Path
import json,time,sys
out=Path('capture/cruise')
out.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding'])
 errors=[];samples={};start=time.monotonic()
 def record(name,msg):
  m=json.loads(msg)
  if m['type']=='room':print(name,m['room']['phase'],m['room']['players'][0].get('result'),time.monotonic()-start,flush=True)
  if m['type']=='snapshot':samples[name].append([m['tick'],[v['values'][0] for v in m['cars']]])
 def make(i,name,gas):
  c=b.new_context(viewport=dict(width=640,height=360),record_video_dir=str(out),record_video_size=dict(width=640,height=360))
  p=c.new_page();p.set_default_timeout(265000)
  p.on('pageerror',lambda e: errors.append(e.stack));samples[name]=[]
  p.on('websocket',lambda ws:ws.on('framereceived',lambda msg:record(name,msg)))
  p.add_init_script('localStorage.apex=JSON.stringify('+json.dumps(dict(cam=1,quality=0,sound=False,model=i,light=0,server='ws://127.0.0.1:3991/grid',pilot=dict(id=name,name=name,history=[],favorites=[])))+');'+"""window.usb={mapping:'standard',axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0})),id:'Xbox test',index:0}
Object.defineProperty(navigator,'getGamepads',{value:()=>[window.usb]});window.usb.buttons[7].value="""+str(gas))
  return p
 a=make(1,'Audi',.0745);g=make(0,'Porsche',.0699)
 a.goto('http://127.0.0.1:3961/');a.click('#online');a.select_option('#netMode','sprint');a.click('#create')
 g.goto(a.input_value('#link'));g.wait_for_selector('#ready')
 a.click('#ready');g.click('#ready');a.wait_for_selector('#begin:enabled')
 a.click('#begin')
 for p in (a,g):p.wait_for_function("!document.getElementById('race').hidden",polling=200)
 for k in range(3):
  for p,name in [(a,'Audi'),(g,'Porsche')]:
   if p.locator('#race').is_visible():p.screenshot(path=out/(name+str(k)+'.png'))
  a.wait_for_timeout(4500)
 a.wait_for_selector('#leave:visible');g.wait_for_selector('#leave:visible')
 print(a.inner_text('#stage'),flush=True)
 assert 'Результаты' in a.inner_text('#stage') and 'Результаты' in g.inner_text('#stage')
 assert all(any(min(s)>40 for t,s in frames) for frames in samples.values())
 (out/'samples.json').write_text(json.dumps(samples))
 for p,n in [(a,'Audi'),(g,'Porsche')]:
  p.context.close();p.video.save_as(out/(n+'.webm'));p.video.delete()
 assert not errors,errors
 b.close()
