"""Capture the production park, with regular rendering and inspect-only camera cues."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json,os,sys,shutil,time
def launch(pw):
    mesa=os.getenv('LAB_MESA')
    return pw.chromium.launch(
        executable_path=shutil.which("chromium") or shutil.which("google-chrome"),
        headless=not mesa,
        args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu-watchdog",
        "--ignore-gpu-blocklist","--disable-backgrounding-occluded-windows","--disable-renderer-backgrounding"]+
        (["--use-angle=gl","--use-gl=angle"] if mesa else ["--enable-unsafe-swiftshader"]))
def context(b,w=1280,h=720,quality=1):
    p=b.new_page(viewport=dict(width=w,height=h))
    p.set_default_timeout(300000)
    p.errors=[]
    def err(s):
        print('ERROR',s[:600],flush=True);p.errors.append(s[:600])
    p.on('pageerror',lambda e:err(e.stack))
    p.on('response',lambda r:err(str(r.status)+' '+r.url) if r.status>=400 else None)
    p.on('console',lambda m:err(m.text) if m.type=='error' or 'GL_INVALID' in m.text else None)
    p.add_init_script('localStorage.setItem("apex.world",JSON.stringify({quality:'+str(quality)+',fast:true}));')
    return p
def run():
    url,dest=sys.argv[1:3]
    out=Path(dest);out.mkdir(parents=True,exist_ok=True)
    quality=int(os.environ.get("Q",2));w=int(os.environ.get("W",1920))
    with sync_playwright() as pw:
        b=launch(pw)
        p=context(b,w,round(w*9/16),quality)
        if os.getenv('ECO'):p.add_init_script('localStorage.setItem("apex.world",JSON.stringify({quality:0,mode:"eco",fast:true}))')
        p.goto(url+'?inspect&view='+sys.argv[3],wait_until='domcontentloaded')
        p.wait_for_function("window.parkSurvey||document.querySelector('.pk-fail')",polling=250)
        assert p.evaluate("!!window.parkSurvey"),p.errors
        p.mouse.move(1,1)
        res={}
        for i,k in enumerate(sys.argv[3:]):
            if i:p.evaluate('n=>parkSurvey.shot(n)',int(k))
            p.wait_for_function("()=>parkSurvey.rig.c.frames>=2 && !parkSurvey.rig.pending()",polling=170)
            def waiting():
                return p.evaluate("""()=>{const {c}=parkSurvey.rig
                return !!(c.loadingTools||c.studioState?.().pending.length||c.transportState?.().pending.length)}""")
            if waiting():
                for j in range(3):
                    for step in range(50):
                        if not waiting():break
                        p.wait_for_timeout(160)
                    p.evaluate('n=>parkSurvey.shot(n)',int(k))
                    p.wait_for_function("parkSurvey.rig.c.frames>=3 && !parkSurvey.rig.pending()",polling=240)
                    if not waiting(): break
            if k in ('18','19'):
                # A late decode can change userData.lod after the survey has
                # stopped rendering. Require paint in the last main pass.
                def drawn():
                    return p.evaluate("""k=>{
                      const {renderer,c}=parkSurvey.rig
                      const car=k==='18'?c.exhibit:c.galleryCar
                      const d=car?.userData
                      return d?.drawnFrame===renderer.info.render.frame &&
                        d.drawnLod===(c.eco?'middle':c.level<2?'game':'coupe') && !c.loadingTools && !c.loadingStudio &&
                        c.probeState?.().some(p=>p[0]===(k==='18'?'bay4':'salon'))
                    }""",k)
                for _ in range(5):
                    if drawn():break
                    p.wait_for_timeout(650)
                    p.evaluate('n=>parkSurvey.shot(n)',int(k))
                    p.wait_for_function("parkSurvey.rig.c.frames>=3 && !parkSurvey.rig.pending()",polling=250)
                assert drawn(), f"View {k}: no confirmed main-pass draw of the requested vehicle"
            p.wait_for_timeout(450)
            stats=p.evaluate("""()=>{const {renderer:r,c}=parkSurvey.rig,gl=r.getContext()
            const ext=gl.getExtension('WEBGL_debug_renderer_info')
            return {time:performance.now(),renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
             surfaces:c.surfaceState,bytes:performance.getEntriesByType('resource').reduce((n,r)=>n+r.encodedBodySize,0),lod:c.exhibit?.userData.lod,gallery:c.galleryCar?.userData.lod,volumes:c.probeState?.(),baked:!!c.studioLight,fleet:[...c.modelsLoaded||[]],
             submitted:[c.exhibit,c.galleryCar].map(car=>car?.userData.drawnFrame===r.info.render.frame?car.userData.drawnLod:null),
             size:[gl.drawingBufferWidth,gl.drawingBufferHeight],...r.info.render,...r.info.memory}}""")
            trace=p.evaluate("""()=>{const c=parkSurvey.rig.c;return c.report?.frames.slice(-3)}""")
            if trace:
                stats['trace']=trace
                stats['active']=trace[-1]['passes']
                stats['zone']=trace[-1]['cell']
            name=str(k).zfill(2)
            p.screenshot(path=out/(name+'.png'))
            print(name,{k:v for k,v in stats.items() if k not in ('trace','volumes','active')},flush=True)
            res[name]=stats
            (out/'cost.json').write_text(json.dumps(res,indent=2))
            assert not p.errors,p.errors
        b.close()
if __name__=='__main__': run()
