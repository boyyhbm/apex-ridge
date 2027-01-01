"""Profile real cell transitions, including asynchronous commits and GL fences.
Usage: python scripts/delivery/residency.py http://127.0.0.1:3962/ out.json
"""
from campus import launch,context,sync_playwright
import json,sys,os
from pathlib import Path
url,dest=sys.argv[1:3]
dest=Path(dest)
dest.parent.mkdir(exist_ok=True,parents=True)
cycles=int(os.getenv('CYCLES',20))
with sync_playwright() as pw:
    browser=launch(pw)
    p=context(browser,640,360,int(os.getenv('Q','0')))
    if os.getenv('ECO'):p.add_init_script('localStorage.setItem("apex.world",JSON.stringify({quality:0,mode:"eco",fast:true}))')
    p.goto(url+'?inspect&view=18',wait_until='domcontentloaded')
    p.wait_for_function('window.parkSurvey && parkSurvey.rig.c.frames>=3 && !parkSurvey.rig.pending()',polling=200)
    sample="""async i=>{
      const {shots,rig:{c,pending,paint}}=parkSurvey
      const [,pose,period,id]=shots[i-1]
      const pause=()=>new Promise(r=>setTimeout(r,45))
      const busy=()=>c.transportState().pending.length || c.loadingTools || c.studioState().pending.length
      let record
      for(let j=0;j<6;j++){
        paint(pose,performance.now()/1000,period,id,i===2?0:1,false)
        const requested=busy()
        let spins=0
        while(pending()||busy()){
          if(++spins>1200)throw Error('Asset/fence timeout in '+i)
          await pause()
        }
        record=c.report.frames.at(-1)
        if(!requested && !record.capture)break
      }
      const pool=c.transportState(),studio=c.studioState()
      const car=i===18?c.exhibit:i===19?c.galleryCar:null
      const active=car?.userData.drawnFrame===c.renderer.info.render.frame?car?.userData.drawnLod:null
      return {id:i,cell:record.cell,visible:pool.visible,active,calls:record.passes.main.calls,
        tris:record.passes.main.triangles,drawCount:record.calls,geometry:record.geometries,textures:record.textures,
        bytes:pool.bytes,limit:pool.limit,studio:studio.bytes,studioLimit:studio.limit,
        failure:[...pool.failures,...studio.failures],resident:pool.resident,modules:studio.resident,
        probes:record.volumes.length,estimated:record.memoryEstimate.total,
        jsHeap:performance.memory?.usedJSHeapSize}
    }"""
    data=[]
    for n in range(1,cycles+1):
        batch=[]
        for i in [19,2,18]:
            d=p.evaluate(sample,i)
            assert not d['failure'] and d['bytes']<=d['limit'] and d['studio']<=d['studioLimit'],d
            assert d['active'] or i==2,d
            batch.append(d)
        data.append(batch)
        dest.write_text(json.dumps(data,indent=1))
        print(n,[(d['cell'],d['geometry'],d['textures'],d['bytes'],d['active']) for d in batch],flush=True)
        assert not p.errors,p.errors
    # Compare like cells after the first complete warm-up round trip.
    for j,d in enumerate(batch):
        warm=data[min(len(data)-1,3)][j]
        assert d['textures']<=warm['textures']+3 and d['geometry']<=warm['geometry']+5,(warm,d)
    browser.close()
