"""PYTHONPATH=scripts/delivery python pins.py URL OUT"""
from campus import launch,sync_playwright
from pathlib import Path
import sys,json
url,out=sys.argv[1:3]
dest=Path(out)
dest.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 b=launch(pw)
 a=b.new_page(viewport=dict(width=844,height=390),has_touch=True,device_scale_factor=1)
 a.add_init_script('localStorage.setItem("apex.world",JSON.stringify({quality:0,mode:"eco",fast:true}));localStorage.apex=JSON.stringify({quality:0,sound:false,still:true})')
 a.set_default_timeout(120000)
 a.goto(url,wait_until='domcontentloaded')
 a.wait_for_selector('#park[data-state=Idle]')
 history=[]
 for w,h in [(844,390),(640,360),(568,320),(932,430),(852,460),(960,540),(1024,768),(768,1024),(390,844),(360,640),(320,568)]:
  a.set_viewport_size(dict(width=w,height=h));a.wait_for_timeout(1450)
  r=a.evaluate("""()=>{
  const results=[]
  for(const pin of document.querySelectorAll('#pk-pins button')){
   for (const tag of ['i','b']){
     const box=pin.querySelector(tag).getBoundingClientRect()
     const hits=[]
     for(const [x,y] of [[.5,.5],[.1,.5],[.9,.5],[.5,.1],[.5,.9]]) {
       const el=document.elementFromPoint(box.x+x*box.width,box.y+y*box.height)
       if(!pin.contains(el))hits.push({x,y,at:el?.closest('button')?.id||el?.className||null})
     }
     results.push({id:pin.id,tag,width:Math.round(box.width),height:Math.round(box.height),x:Math.round(box.x),y:Math.round(box.y),miss:hits})
   }
  }
  return results
  }""")
  history.append(dict(w=w,h=h,checks=r))
  print(w,h,[(s['id'],s['tag'],len(s['miss'])) for s in r if s['miss']],flush=True)
  a.screenshot(path=dest/f'{w}.png')
  (dest/'pins.json').write_text(json.dumps(history,indent=2))
 b.close()
 assert all(len(s["checks"])==12 and not any(q["miss"] for q in s["checks"]) for s in history)
