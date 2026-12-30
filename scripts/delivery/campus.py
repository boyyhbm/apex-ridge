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
    p.set_default_timeout(145000)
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
        p.goto(url+'?inspect&view='+sys.argv[3],wait_until='domcontentloaded')
        p.wait_for_function("window.parkSurvey||document.querySelector('.pk-fail')",polling=250)
        assert p.evaluate("!!window.parkSurvey"),p.errors
        p.mouse.move(1,1)
        res={}
        for i,k in enumerate(sys.argv[3:]):
            if i:p.evaluate('n=>parkSurvey.shot(n)',int(k))
            p.wait_for_function("()=>parkSurvey.rig.c.frames>=2 && !parkSurvey.rig.pending()",polling=170)
            p.wait_for_timeout(450)
            stats=p.evaluate("""()=>{const {renderer:r,c}=parkSurvey.rig,gl=r.getContext()
            const ext=gl.getExtension('WEBGL_debug_renderer_info')
            return {time:performance.now(),renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
             bytes:performance.getEntriesByType('resource').reduce((n,r)=>n+r.encodedBodySize,0),lod:c.exhibit?.userData.lod,
             size:[gl.drawingBufferWidth,gl.drawingBufferHeight],...r.info.render,...r.info.memory}}""")
            name=str(k).zfill(2)
            p.screenshot(path=out/(name+'.png'))
            print(name,stats,flush=True)
            res[name]=stats
            (out/'cost.json').write_text(json.dumps(res,indent=2))
            assert not p.errors,p.errors
        b.close()
if __name__=='__main__': run()
