"""PYTHONPATH=scripts/delivery python evidence/master/touch.py URL out"""
from campus import launch, sync_playwright
from pathlib import Path
import sys,json
url,dest=sys.argv[1:3]
dest=Path(dest)
dest.mkdir(exist_ok=True,parents=True)
sizes=[(844,390),(640,360),(932,430),(852,460)]
with sync_playwright() as pw:
    b=launch(pw)
    a=b.new_page(viewport=dict(width=844,height=390),has_touch=True,device_scale_factor=1)
    a.set_default_timeout(100000)
    errors=[]
    a.on('pageerror',lambda e:errors.append(e.stack))
    a.add_init_script('localStorage.setItem("apex.world",JSON.stringify({quality:0,mode:"eco",fast:true}));localStorage.apex=JSON.stringify({quality:0,sound:false,still:true})')
    a.goto(url,wait_until='domcontentloaded')
    a.wait_for_selector('#park[data-state=Idle]')
    result=[]
    def sample(tag,selector):
        for w,h in sizes:
            a.set_viewport_size(dict(width=w,height=h))
            a.wait_for_timeout(560)
            # Do not let Playwright scroll the control into view. Test
            # the visible centre hit region from this viewport directly.
            data=a.evaluate("""selector=>{
                const target=document.querySelector(selector)
                const r=target.getBoundingClientRect()
                const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
                const stage=document.getElementById('stage')
                const o=stage.getBoundingClientRect()
                return {visible:target.contains(hit),x:r.x,y:r.y,w:r.width,h:r.height,
                  scroll:stage.scrollTop,clip:Math.max(0,r.bottom-o.bottom),device:document.getElementById('menu').dataset.device}
            }""",selector)
            if tag=='park':data.pop('clip')
            result.append(dict(screen=tag,width=w,height=h,**data))
            print(tag,w,h,data,flush=True)
            a.screenshot(path=dest/(tag+'-'+str(w)+'.png'))
        a.set_viewport_size(dict(width=844,height=390))
    sample('park','#pin-drive')
    a.tap('#pin-drive')
    a.wait_for_selector('#start')
    sample('drive','#start')
    a.tap('#back')
    a.wait_for_selector('#pin-online:visible')
    a.tap('#pin-online')
    a.wait_for_selector('#host')
    sample('grid','#byCode')
    a.tap('#byCode')
    sample('code','#join')
    a.tap('[data-key=A]')
    assert a.input_value('#code')=='A'
    a.tap('#back')
    a.tap('#host')
    sample('create','#create')
    a.keyboard.press('Tab')
    assert a.get_attribute('#menu','data-device')=='key'
    a.tap('#roomName')
    assert a.get_attribute('#menu','data-device')=='touch'
    (dest/'touch.json').write_text(json.dumps(result,indent=2))
    assert not errors,errors
    assert all(v['visible'] and v.get('clip',0)<1 and v['device']=='touch' and not v['scroll'] for v in result),result
    b.close()
