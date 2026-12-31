import * as T from 'three'
import { streams } from '../src/visual/stream.js'
import { materialLibrary } from '../src/visual/materials.js'
import { vehicleLOD } from '../src/visual/vehicle.js'

// A stationary exhibit. It is not a registry entry and cannot inherit the C4S spec.
export function heritage(c, car, batch, index) {
  const store = streams(c.renderer, false, 'fidelity/')
  const remote = {
    load: file => store.load('environment/' + file),
    forget: file => store.forget('environment/' + file)
  }
  const model = vehicleLOD(remote, materialLibrary('day'), c.level < 2,
    { progressive: true, signal: c.signal })
  const { root } = model
  root.name = 'Porsche 911 GT3 RS 4.0 (997) · Antonis_zks'
  root.position.fromArray(car.p)
  root.rotation.y = car.a - Math.PI / 2
  // The unscaled source faces -X. The bay centreline points out along local +Z.
  root.visible = false
  c.scene.add(root)
  if (car.role==='museum') c.galleryCar=root
  else c.exhibit = root
  const rest = { heave:0, roll:0, pitch:0, brake:0,
    wheels: Array.from({length:4},()=>({hub:0, angle:0, rotation:0})) }
  const point = new T.Mesh(new T.PlaneGeometry(5.15,2.38),new T.ShaderMaterial({
    transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;
      void main(){vec2 q=abs(v-.5)*vec2(5.15,2.38);vec2 d=max(vec2(0.),q-vec2(1.48,.5));
      float a=1.-smoothstep(.0,.63,length(d));float tread=1.-smoothstep(.07,.24,length(q-vec2(1.2,.77)));
      gl_FragColor=vec4(.001,.002,.003,.68*a+.95*tread);}`
  }))
  point.rotation.x=-Math.PI/2
  point.position.y=.024
  point.renderOrder=3
  root.add(point)
  let started=false, loaded=false, room, last
  const empty = new T.Matrix4().makeScale(0,0,0)
  const parked = new T.Matrix4()
  batch.getMatrixAt(index, parked)
  let culled=false
  const projected=new Set()
  return () => {
    const dist = c.camera.position.distanceTo(root.position)
    const height = c.renderer.domElement.height * [.58,.85,1,1.32,1.7][c.level]
    const close = dist < 10
    if (!started && dist < (car.role==='museum'?69:105)) {
      started=true
      model.init(c.camera, height, close).then(()=>{
        if (c.signal.aborted) return
        batch.setMatrixAt(index, new T.Matrix4().makeScale(0,0,0))
        batch.instanceMatrix.needsUpdate=true
        loaded = true
      }).catch(e=>console.warn('Bay 04',e))
    }
    if (!loaded) {
      // Never show a traffic surrogate in a close shot, even on a slow connection.
      if ((dist < 29) !== culled) {
        culled=dist<29
        batch.setMatrixAt(index,culled?empty:parked)
        batch.instanceMatrix.needsUpdate=true
      }
      return
    }
    room ||= c.roomOf?.(root.position)
    model.update(rest, c.camera, height, close)
    // On rapid camera jumps the far mesh may still be resident while the
    // requested body decodes. Keep updating the stream, but never draw that
    // silhouette over a close-up.
    const lod = root.userData.lod
    root.visible = !close || (lod !== 'traffic' && lod !== 'far' && lod !== 'middle')
    if (!root.visible) return
    if(room && last!==root.userData.lod) {
      last=root.userData.lod
      root.traverseVisible(obj=>{
        const mat=obj.material
        if(!mat?.isMeshStandardMaterial || projected.has(mat))return
        projected.add(mat)
        if(mat.name==='Riviera | 2K coat'){
          // A decoded mesh can be selected after the last submitted frame.
          // Distinguish a real draw in the main view from a reflection capture.
          obj.onAfterRender = (renderer, scene, camera) => {
            if (camera !== c.camera) return
            root.userData.drawnLod = lod
            root.userData.drawnFrame = renderer.info.render.frame
          }
          if(car.role==='museum')mat.color.setRGB(.62,.094,.026)
          mat.clearcoatRoughness=.055
        }
        c.projectRoom(mat,room)
        mat.addEventListener('dispose',()=>projected.delete(mat))
      })
    }
    if (dist>82) model.trim()
  }
}
