from pathlib import Path
from playwright.sync_api import sync_playwright
import shutil,sys
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=shutil.which("chromium"),args=['--no-sandbox','--disable-dev-shm-usage'])
 p=b.new_page(viewport=dict(width=1920,height=1080))
 p.set_default_timeout(30000)
 e=[]
 p.on('pageerror',lambda m:e.append(m.stack[:200]))
 p.on('response',lambda r:e.append([r.status,r.url[:128]])if r.status>=400 else None)
 p.goto(sys.argv[1])
 p.wait_for_function("document.querySelectorAll('#group option').length>35")
 for k in p.locator('#group option').evaluate_all('(items)=>items.map(o=>o.value)'):
  p.select_option('#group',k)
  name='cold-new' if k=='cold' else k.replace('compare-', 'high-')
  p.wait_for_function("([k,name])=>location.hash==='#'+k && document.querySelector('#raw').href.split('/').pop().startsWith(name+'.') && document.querySelector('#heading').innerText===document.querySelector('#group option:checked').textContent.slice(2).trim()",arg=[k,name])
  sizes=p.evaluate("""async()=>await Promise.all([...document.images].map(async im=>{await im.decode();return [im.naturalWidth,im.naturalHeight]}))""")
  assert sizes[0]==[1920,1080],(k,sizes)
  if k.startswith('compare-'):
   assert sizes[1]==[1280,720] and p.inner_text('#oldOnly')=='Low' and p.inner_text('#newOnly')=='High'
  if k=='cold':assert p.inner_text('#oldOnly')=='До' and sizes[1]==[1920,1080]
  print(k,sizes,flush=True)
  if k in ['19','garage','997']:
   p.click('#wipe')
   p.screenshot(path=Path(sys.argv[2])/('review-'+k+'.png'))
 for width,height in [(390,844),(1920,1080),(3840,2160)]:
  p.set_viewport_size(dict(width=width,height=height))
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
 p.select_option('#group','02')
 p.click('#wipe')
 p.locator('#split').press('ArrowRight')
 assert p.locator('#split').input_value()=='51'
 p.evaluate("document.querySelector('video').play()")
 p.wait_for_function("document.querySelector('video').currentTime>.2")
 print('complete',e,flush=True)
 assert not e,e
 b.close()
