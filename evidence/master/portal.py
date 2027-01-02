"""PYTHONPATH=scripts/delivery python evidence/master/portal.py URL output
Move the inspection lens past the service partitions. Retain the renderer and all caches.
"""
from pathlib import Path
import json,sys
from campus import launch,context,sync_playwright

url,out = sys.argv[1:3]
dest=Path(out)
dest.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    b=launch(pw)
    p=context(b,960,540,2)
    p.goto(url+'?inspect&view=5',wait_until='domcontentloaded')
    p.wait_for_function('window.parkSurvey && parkSurvey.rig.c.frames>=3 && !parkSurvey.rig.pending()',polling=250)
    samples=[]
    for i,angle in enumerate([0,.27,.54,.92,1.24,1.44,.8,.42,0,-.5,-1.23,0]):
        frame=p.evaluate("""async angle=>{
          const {shots,rig:{c,pending,paint}}=parkSurvey
          const [,orig,period,id]=shots[4], pose=orig.slice()
          pose[4]+=angle
          const pause=()=>new Promise(r=>setTimeout(r,45))
          const busy=()=>c.transportState().pending.length || c.loadingTools || c.studioState().pending.length
          const frames=[]
          for(let j=0;j<7;j++){
            paint(pose,performance.now()/1000,period,id,1,false)
            const f=c.report.frames.at(-1), loading=busy()
            frames.push({cell:f.cell,pass:f.passes,capture:f.capture,used:[...c.visibleRooms].map(r=>r.id)})
            let n=0
            while(pending()||busy()){
              if(++n>1350)throw Error('Asset/fence timeout')
              await pause()
            }
            if(!loading && !f.capture)break
          }
          return {angle,frames}
        }""",angle)
        for f in frame['frames']:
            if f['cell'].startswith('bay'):
                assert not f['capture'] or (f['capture'].startswith('bay') and f['capture'] in f['used']),f
        last=frame['frames'][-1]
        if angle==0:assert last['cell']=='bay4' and 'bay4' in last['used']
        if angle==1.24:assert last['cell']=='outdoor'
        assert not p.errors,p.errors
        p.screenshot(path=dest/('%02d.png'%i))
        print(i,angle,last['cell'],last['used'],flush=True)
        samples.append(frame)
        (dest/'orbit.json').write_text(json.dumps(samples,indent=2))
    b.close()
