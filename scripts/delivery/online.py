"""Drive two independent Chromium profiles through a real Grid WebSocket endpoint."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys,shutil,time
site=sys.argv[1]
folder=Path(sys.argv[2])
folder.mkdir(exist_ok=True,parents=True)
endpoint=sys.argv[3] if len(sys.argv)>3 else None
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"),args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding'])
 errors=[]; got=[[],[]]
 def listen(msg,i):
  if isinstance(msg,str):
   m=json.loads(msg)
   if m['type']=='room':print(i,m['room']['phase'],[p['loaded'] if 'loaded' in p else False for p in m['room']['players']],flush=True)
   if m['type']=='error':print('protocol error',m['code'],flush=True)
   if m['type']=='snapshot' and len(m['cars'])==2:got[i].append([m['tick'],[v['values'][0] for v in m['cars']]])
 def new(i,name):
  c=b.new_context(viewport={'width':1920,'height':1080},record_video_dir=str(folder),record_video_size={'width':1280,'height':720})
  p=c.new_page();p.set_default_timeout(260000)
  p.on("pageerror",lambda e:(errors.append(e.stack),print(i,e.stack[:300],flush=True)))
  p.on("console",lambda e: print(i,e.text[:170],flush=True) if e.type=='error' else None)
  p.on('websocket',lambda ws:ws.on('framereceived',lambda msg:listen(msg,i)))
  options=dict(cam=1,quality=0,sound=False,light=0,pilot=dict(id='test'+str(i),name=name,history=[],favorites=[]))
  if endpoint:options['server']=endpoint
  p.add_init_script('localStorage.setItem("apex.world",JSON.stringify({quality:1}))')
  p.add_init_script('localStorage.apex=JSON.stringify('+json.dumps(options)+')')
  return p
 a=new(0,'Алекс');g=new(1,'Марк')
 def snap(p,n):
  p.wait_for_timeout(1300);p.screenshot(path=folder/(n+'.png'));print(n,time.time(),flush=True)
 print(time.time(),flush=True);a.goto(site);a.wait_for_selector('#park[data-state=Idle]');snap(a,'hub');a.keyboard.press('KeyE' if False else 'e');a.wait_for_timeout(450);a.keyboard.press('q');a.wait_for_timeout(850)
 a.click('#pk-pilot');snap(a,'profile');a.click('#back')
 a.click('#pk-setup');snap(a,'settings');a.click('#done')
 a.click('#pk-controls');snap(a,'controls');a.click('#close')
 a.keyboard.press('Escape');a.wait_for_timeout(750)
 a.click('#pin-cars');a.click('[data-model="1"]');snap(a,'collection')
 a.click('#present');a.wait_for_selector('#turntable + small',state='detached');a.click('#spinR');a.wait_for_timeout(600);snap(a,'garage')
 a.click('#useCar');snap(a,'drive')
 a.click('#route');a.click('[data-track=spa]');snap(a,'circuit')
 a.click('#driveFrom');a.click('#back')
 a.click('#pk-grid');a.wait_for_selector('#host');snap(a,'rooms');a.click('#byCode');snap(a,'code');a.click('#back');a.click('#browse');snap(a,'browse');a.click('#host');a.wait_for_selector('#create');a.select_option('#netMode','sprint');snap(a,'create')
 a.select_option('#private','1');a.click('#create');a.wait_for_selector('#ready');link=a.input_value('#link')
 g.goto(link);g.wait_for_selector('#ready')
 a.click('#ready');g.click('#ready');a.wait_for_selector('#begin:enabled')
 snap(a,'lobby')
 for p in (a,g):p.set_viewport_size(dict(width=640,height=360))
 a.click('#begin')
 print('loading',flush=True)
 for p in (g,a):p.wait_for_selector('#race:visible',state='attached')
 for p in (a,g):
  p.wait_for_function("!document.getElementById('race').hidden",polling=100)
  p.keyboard.down('w')
 print('green',flush=True)
 for p,n in [(a,'one'),(g,'two')]:
  snap(p,'grid-'+n)
 for p in (a,g):p.wait_for_timeout(2400)
 for p,n in [(a,'one'),(g,'two')]:snap(p,'drive-'+n)
 a.wait_for_selector('#leave:visible');g.wait_for_selector('#leave:visible')
 for p in (a,g):p.keyboard.up('w');p.set_viewport_size(dict(width=1920,height=1080))
 snap(a,'results')
 print(a.inner_text('#stage'),flush=True)
 assert 'Результаты' in a.inner_text('#stage') and 'Результаты' in g.inner_text('#stage')
 assert all(any(min(s)>40 for t,s in frames) for frames in got),[len(x) for x in got]
 (folder/'samples.json').write_text(json.dumps(got))
 a.click('#begin');g.wait_for_selector('#ready')
 for p,n in [(a,'one'),(g,'two')]:
  p.context.close();p.video.save_as(folder/(n+'.webm'));p.video.delete()
 assert not errors,errors
 b.close()
