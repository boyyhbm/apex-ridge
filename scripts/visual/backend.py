"""Small TSL feature probe. Not the game benchmark."""

import argparse, functools, http.server, json, threading, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument("tree", type=Path)
ap.add_argument("output", type=Path)
ap.add_argument("--software", action="store_true")
cfg = ap.parse_args()
cfg.output.mkdir(exist_ok=True, parents=True)
with http.server.ThreadingHTTPServer(
    ("127.0.0.1", 0),
    functools.partial(
        http.server.SimpleHTTPRequestHandler, directory=cfg.tree.resolve()
    ),
) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    args = ["--enable-gpu"]
    if cfg.software:
        args += [
            "--enable-unsafe-swiftshader",
            "--use-angle=swiftshader",
            "--enable-unsafe-webgpu",
            "--use-webgpu-adapter=swiftshader",
        ]
    b = pw.chromium.launch(executable_path=shutil.which("chromium"), args=args)
    result = {"browser": b.version, "flags": args}
    for backend in ("webgl", "webgpu"):
        page = b.new_page(viewport=dict(width=400, height=225))
        errors = []
        page.on(
            "console",
            lambda msg: errors.append(msg.text) if msg.type == "error" else None,
        )
        page.route(
            "**/probe.html",
            lambda r: r.fulfill(
                body="""<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.webgpu.js","three/webgpu":"/node_modules/three/build/three.webgpu.js","three/tsl":"/node_modules/three/build/three.tsl.js"}}</script><body style="margin:0">""",
                content_type="text/html",
            ),
        )
        page.goto(f"http://127.0.0.1:{server.server_port}/probe.html")
        try:
            record = page.evaluate(
                """async backend=>{
     const T=await import('three/webgpu'),{color,mix,normalWorld}=await import('three/tsl')
     const renderer=new T.WebGPURenderer({antialias:true,forceWebGL:backend==='webgl'})
     renderer.setSize(400,225)
     document.body.append(renderer.domElement)
     await renderer.init()
     const device=renderer.backend.device,gl=renderer.backend.gl
     const scene=new T.Scene(), camera=new T.PerspectiveCamera(42,400/225,.1,80)
     scene.background=new T.Color(0x8997ac)
     camera.position.set(1,1.3,4);camera.lookAt(0,.15,0)
     scene.add(new T.HemisphereLight(0xddedff,0x775944,1.5))
     const sun=new T.DirectionalLight(0xffeed9,3.8)
     sun.position.set(2,3,4);scene.add(sun)
     const mat=new T.MeshPhysicalNodeMaterial({roughness:.27,metalness:.41,clearcoat:1,clearcoatRoughness:.076})
     mat.colorNode=mix(color(0x1d0a08),color(0xbe2515),normalWorld.y.mul(.5).add(.5))
     const mesh=new T.Mesh(new T.SphereGeometry(1,96,64),mat)
     const road=new T.Mesh(new T.BoxGeometry(20,.1,20),new T.MeshStandardNodeMaterial({color:0x34363a,roughness:.78}))
     road.position.y=-.63;mesh.scale.set(1.37,.59,.9)
     scene.add(road,mesh)
     const elapsed=[]
     for(let i=0;i<14;i++){
       const t=performance.now()
       mesh.rotation.y=.035*i
       renderer.render(scene,camera)
       if(device)await device.queue.onSubmittedWorkDone()
       else gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
       if(i>=4)elapsed.push(performance.now()-t)
     }
     return {actual:renderer.backend.isWebGPUBackend?'webgpu':'webgl',elapsed,adapter:device?.adapterInfo?.description||gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
   }""",
                backend,
            )
            page.screenshot(path=cfg.output / (backend + ".png"))
            result[backend] = {**record, "errors": errors}
        except Exception as e:
            result[backend] = {"error": str(e), "errors": errors}
        page.close()
    b.close()
    server.shutdown()
    (cfg.output / "backend.json").write_text(json.dumps(result, indent=2))
    print(result)
