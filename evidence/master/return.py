"""PYTHONPATH=scripts/delivery LAB_MESA=1 python evidence/master/return.py URL output.json"""
from campus import launch, context, sync_playwright
from pathlib import Path
import sys,json,os
url,dest=sys.argv[1:3]
with sync_playwright() as pw:
    b=launch(pw)
    width=int(os.environ.get('W',960))
    p=context(b,width,round(width*9/16),0)
    p.add_init_script('localStorage.setItem("apex.world",JSON.stringify({quality:0,mode:"eco",fast:true}))')
    p.goto(url+'?inspect&view=19',wait_until='domcontentloaded')
    def wait():
        p.wait_for_function('window.parkSurvey && parkSurvey.rig.c.frames>=3 && !parkSurvey.rig.pending()',polling=250,timeout=90000)
    def frame():
        return p.evaluate("""()=>{const {c}=parkSurvey.rig,f=c.report.frames.at(-1)
         return {zone:f.cell,geometry:f.geometries,textures:f.textures,
                 calls:f.passes.main.calls,vehicles:c.transportState().resident}}""")
    wait()
    records=[]
    p.evaluate('window.contexts=[]')
    for visit in range(int(sys.argv[3]) if len(sys.argv)>3 else 2):
        states=[]
        for i in [19,18,1]:
            if i==19 and not visit:pass
            else:
                p.evaluate('i=>parkSurvey.shot(i)',i)
                wait()
            # A return flight can finish during the 3-frame survey. Reissue
            # that camera once if its pose was superseded by the return.
            cell={19:'salon',18:'bay4',1:'outdoor'}[i]
            sample=frame()
            if sample['zone']!=cell:
                p.evaluate('i=>parkSurvey.shot(i)',i)
                wait()
                sample=frame()
                sample['recued']=True
            assert sample['zone']==cell,(cell,sample)
            states.append(sample)
        print(visit,states,flush=True)
        p.wait_for_selector('#pin-drive:visible',timeout=45000)
        p.evaluate("contexts.push(parkSurvey.rig.c.renderer.getContext())")
        p.click('#pin-drive')
        p.select_option('#rivals','0')
        p.click('#start')
        p.wait_for_selector('#race:visible',timeout=120000)
        released=p.evaluate("""()=>({lost:contexts.map(gl=>gl.isContextLost()), canvases:document.querySelectorAll('#park canvas').length, hasSurvey:!!window.parkSurvey})""")
        print('at race entry',released,flush=True)
        assert all(released['lost']) and not released['canvases'] and not released['hasSurvey'],released
        p.keyboard.down('w')
        p.wait_for_function("parseFloat(document.getElementById('speed').textContent)>9",timeout=60000)
        p.keyboard.up('w')
        p.keyboard.press('Escape')
        p.click('#exit')
        p.wait_for_function('window.parkSurvey && !contexts.includes(parkSurvey.rig.c.renderer.getContext())',timeout=90000)
        wait()
        states.append(frame())
        assert not p.errors,p.errors
        records.append(dict(width=width,path=states,speedAbove9=True,handoff=released,errors=p.errors))
        Path(dest).write_text(json.dumps(records,indent=2))
    b.close()
