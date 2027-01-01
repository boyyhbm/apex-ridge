import * as T from 'three'
import { materialLibrary } from '../src/visual/materials.js'
import { stationaryBody } from '../src/visual/vehicle.js'
import { resources, transport } from './transport.js'

// The two rooms share decoded vertex/index buffers, never materials or probes.
async function exhibitAsset(c, tier, signal, report) {
  const src = await transport(c).load('environment/' + tier + '.glb', signal, report)
  const base = resources(src), copies = new Map()
  return {
    bytes: base.bytes,
    at(root, room, museum) {
      if (copies.has(root)) return copies.get(root)
      root.updateMatrixWorld()
      const local = { value: root.matrixWorld.clone().invert() }
      const body = stationaryBody(src, materialLibrary('day'), local)
      body.traverse(obj => {
        if (!obj.isMesh) return
        const mat = obj.material
        if (mat.name === 'Riviera | 2K coat') {
          if (museum) mat.color.setRGB(.63,.077,.012)
          mat.clearcoatRoughness = .051
          obj.onAfterRender = (renderer, scene, camera) => {
            if (camera !== c.camera) return
            root.userData.drawnLod = tier
            root.userData.drawnFrame = renderer.info.render.frame
          }
        }
        if (room) c.projectRoom(mat, room)
      })
      copies.set(root, body)
      return body
    },
    dispose() {
      for (const [root, body] of copies) {
        if (body.parent === root) {
          body.removeFromParent()
          root.userData.lod = null
          root.visible = false
        }
        body.traverse(o => o.material?.dispose())
      }
      copies.clear()
      base.dispose()
    }
  }
}

export function heritage(c, row) {
  const {pool,eco,record} = transport(c)
  const {car} = row, museum = car.role === 'museum'
  const root = new T.Group()
  root.name = 'Porsche 911 GT3 RS 4.0 (997) · Antonis_zks'
  root.position.fromArray(car.p)
  root.rotation.y = car.a - Math.PI / 2
  root.visible = false
  c.scene.add(root)
  if (museum) c.galleryCar = root
  else c.exhibit = root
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
  let current
  function select(asset, tier) {
    const body = asset.at(root, row.room, museum)
    if (current !== body) {
      current?.removeFromParent()
      root.add(body)
      current = body
    }
    root.visible = true
    root.userData.lod = tier
  }
  const tiers = ['coupe','game','middle','far','traffic']
  const first = eco ? 2 : c.level < 2 ? 1 : 0
  return (pixels,distance) => {
    root.visible = false
    if (!pixels || distance > (museum ? 71 : 93)) return false
    const close = distance < 10 && pixels > Math.min(140,c.renderer.domElement.height*.16)
    let rank = close ? first : Math.max(first,
      pixels > 436 ? 0 : pixels > 206 ? 1 : pixels > 97 ? 2 : pixels > 48 ? 3 : 4)
    while (rank < tiers.length && pool.failed('997-'+tiers[rank])) rank++
    if (rank === tiers.length) return false
    const tier = tiers[rank]
    const wanted = pool.demand('997-'+tier,pixels + (close ? 2000 : 0),
      (signal, report) => exhibitAsset(c, tier, signal, report), asset => select(asset, tier))
    if (wanted) select(wanted, tier)
    else {
      // An already resident lighter body can bridge a zoom. Never substitute
      // a distant shell at the inspection camera or keep drawing a costly
      // close-up after the user has left the room.
      for (let i=rank+1; i<(close ? 2 : tiers.length); i++) {
        const ready = pool.peek('997-'+tiers[i])
        if (ready) { select(ready,tiers[i]); break }
      }
    }
    if (root.visible) record(root.userData.lod)
    return root.visible
  }
}
