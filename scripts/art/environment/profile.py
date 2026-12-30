"""Owner hardware check. Run course.mjs first. No upload or simulated GPU values."""

from pathlib import Path
import json, os, sys, shutil
from playwright.sync_api import sync_playwright
from check import prepare, D

base = sys.argv[1]
samples = [i["raw"] for i in json.loads((D / "signals.json").read_text())]
# Use the actual browser adapter. No Mesa, SwiftShader, GPU-blocklist overrides or frame interpolation.
for key in ["LIBGL_ALWAYS_SOFTWARE", "GALLIUM_DRIVER", "MESA_LOADER_DRIVER_OVERRIDE"]:
    os.environ.pop(key, None)
with sync_playwright() as pw:
    for mode in sys.argv[2:] or ["realtime", "reference"]:
        b = pw.chromium.launch(
            headless=False,
            executable_path=shutil.which("chromium") or shutil.which("google-chrome"),
        )
        p = prepare(b, base + "?capture=1&mode=" + mode, 1920, 1080)
        meta = p.evaluate("lab.read()")
        if any(k in meta["adapter"].lower() for k in ["llvmpipe", "swiftshader", "software"]):
            print("Software renderer detected. Hardware measurements skipped.", meta["adapter"])
            b.close()
            continue
        recorded = p.evaluate(
            """async samples=>{
    const gl=document.querySelector('canvas').getContext('webgl2')
    const timer=gl.getExtension('EXT_disjoint_timer_query_webgl2')
    const output=[], pending=[]
    const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    function poll(){
      if(!timer)return
      const invalid=gl.getParameter(timer.GPU_DISJOINT_EXT)
      while(pending.length){
       const {query,row}=pending[0]
       if(!invalid&&!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))break
       if(!invalid)row.gpuMs=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6
       gl.deleteQuery(query);pending.shift()
      }
    }
    lab.start()
    let last=await next()
    for(let i=0;i<samples.length;i+=2){
     const t=await next()
     poll()
     const query=timer&&gl.createQuery()
     if(query)gl.beginQuery(timer.TIME_ELAPSED_EXT,query)
     const [s,x,v]=lab.trace(samples.slice(i,i+2),i<280?'seat':'chase')
     if(query)gl.endQuery(timer.TIME_ELAPSED_EXT)
     const {cpuSubmitMs,lod,calls,submitted}=lab.info
     const row={s,x,v,lod,calls,submitted,cpuSubmitMs,rafMs:t-last,gpuMs:null}
     if(query)pending.push({query,row})
     output.push(row);last=t
    }
    for(let k=0;k<120&&pending.length;k++){await next();poll()}
    return output
  }""",
            samples,
        )
        assert not p.errors and recorded[-1]["s"] > 250
        out = D / ("device-" + mode + ".json")
        out.write_text(json.dumps({"startup": meta, "measurements": recorded}, indent=2))
        print(mode, meta["adapter"], out)
        for key in ["cpuSubmitMs", "gpuMs", "rafMs"]:
            values = sorted(x[key] for x in recorded if x[key] is not None)
            if values:
                print(
                    key,
                    "median",
                    round(values[len(values) // 2], 2),
                    "p95",
                    round(values[int(len(values) * 0.95)], 2),
                )
        b.close()
