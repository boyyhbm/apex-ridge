"""Measure actual wood vertices against both rendered hillside meshes. Run at repo root."""

import json, shutil, threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


with ThreadingHTTPServer(("127.0.0.1", 0), Quiet) as srv, sync_playwright() as pw:
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    b = pw.chromium.launch(
        executable_path=shutil.which("chromium"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--no-sandbox"],
    )
    p = b.new_page(viewport={"width": 640, "height": 360})
    p.route(
        "**/height.html",
        lambda r: r.fulfill(
            content_type="text/html",
            body="""<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><canvas></canvas>""",
        ),
    )
    p.goto(f"http://127.0.0.1:{srv.server_port}/height.html", timeout=120000)
    p.evaluate(
        Path("scripts/visual/harness.js")
        .read_text()
        .replace("import('/src/world.js')", "import('/src/r2/world.js')"),
        dict(quality=2, plain=True),
    )
    heights = p.evaluate("""async()=>{
      const T=await import('three')
      const {frame}=await import('/src/race.js')
      const {scene}=lab
      scene.updateMatrixWorld(true)
      const slopes=[],wood=[],coverage={}
      scene.traverse(m=>{
        if(m.userData.slope||m.name==='Spa valley')slopes.push(m)
        if(m.isInstancedMesh&&m.material.name.startsWith('bark_')&&m.material.name.endsWith('tree_01'))wood.push(m)
      })
      const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),m=new T.Matrix4(),v=new T.Vector3()
      ray.layers.enable(1)
      const center=Array.from({length:521},(_,i)=>frame(890+i).p)
      const list=[]
      for(const set of wood){
        const position=set.geometry.attributes.position
        const base=new T.Vector3(0,Infinity,0)
        // Inspect only indexed vertices surviving mesh simplification.
        for(const id of set.geometry.index.array){
          v.fromBufferAttribute(position,id)
          if(v.y<base.y)base.copy(v)
        }
        for(let i=0;i<set.count;i++){
          set.getMatrixAt(i,m)
          const foot=base.clone().applyMatrix4(m).applyMatrix4(set.matrixWorld)
          ray.set(foot.clone().setY(foot.y+70),down)
          const hits=ray.intersectObjects(slopes,false)
          const ds=center.map(p=>Math.hypot(p.x-foot.x,p.z-foot.z))
          const x=Math.min(...ds)
          list.push({species:set.material.name,station:890+ds.indexOf(x),distance:x,
            depth:hits.length?hits[0].point.y-foot.y:null,ground:hits[0]?.object.name||'bank',
            shadow:set.castShadow,probe:set.layers.isEnabled(0)})
        }
      }
      return {surfaces:slopes.length,trees:list}
    }""")
    b.close()
    srv.shutdown()
print(json.dumps(heights, indent=2))
assert len(heights["trees"]) > 20
assert all(
    m["depth"] is not None
    and m["depth"] >= 0
    and m["distance"] > 10
    and m["shadow"]
    and m["probe"]
    for m in heights["trees"]
)
