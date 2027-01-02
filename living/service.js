import * as T from 'three'
import { resources } from './transport.js'

// The tool meshes were exported around the bench in Bay 04. Keep their basis,
// including KHR_mesh_quantization, so the spanners still fit over the rail.
// Every station uses the same metric bench height and a different work order.
const stations = [
  ['metal_tool_chest', 'combination_wrench', 'ratchet_wrench', 'pliers', 'tool_cart'],
  ['metal_toolbox', 'Vulcanised', 'EPDM', 'screwdriver', 'industrial_wall_lamp'],
  ['Gunmetal', 'Hose', 'metal_toolbox', 'tool_cart', 'pliers'],
  [
    'Gunmetal',
    'Hose',
    'metal_tool_chest',
    'combination_wrench',
    'metal_toolbox',
    'ratchet_wrench',
    'screwdriver',
    'pliers',
    'industrial_wall_lamp',
    'tool_cart',
  ],
  ['metal_tool_chest', 'metal_toolbox', 'ratchet_wrench', 'screwdriver', 'tool_cart'],
  ['Gunmetal', 'Hose', 'Vulcanised', 'EPDM', 'combination_wrench', 'industrial_wall_lamp'],
]

function locate(name, origin, index) {
  if (name === 'tool_cart') return [origin - 4.68, 0.091, 4.89 + [0.24, 0, -0.23, 0.61, -0.71, 0][index]]
  if (name === 'Vulcanised' || name === 'EPDM') return [origin - 5.32, 0.064, 3.02]
  if (name.startsWith('industrial_wall_lamp')) return [origin + 5.4, 0.091, -0.934]
  return [origin, 0.091, -0.574]
}

function equip(group, source) {
  const sceneBatches = []
  source.updateMatrixWorld(true)
  source.traverse((o) => {
    if (!o.isMesh) return
    const name = o.material.name
    // Several exported nodes have a shared finish. Filter by the named object.
    if (
      (name === 'EPDM' && !o.name.startsWith('Carcass')) ||
      (name === 'Gunmetal' && !o.name.startsWith('Retractor'))
    )
      return
    const key = name === 'industrial_wall_lamp_glass' ? 'industrial_wall_lamp' : name
    const offsets = []
    stations.forEach((s, i) => {
      if (s.includes(key)) offsets.push({ station: 1 << i, point: locate(key, (i - 2.5) * 5.4, i) })
    })
    if (!offsets.length) return
    if (name === 'industrial_wall_lamp_glass') {
      // Recessed luminaire diffusers need no screen transmission pass.
      o.material.transmission = 0
      o.material.emissive.setRGB(1.7, 1.43, 1.05)
      o.material.opacity = 0.8
    }
    const parts = new T.InstancedMesh(o.geometry, o.material, offsets.length)
    parts.name = 'Service / ' + name
    parts.receiveShadow = true
    parts.userData.equipment = true
    // Strip illumination is local. A single sun shadow shared by the campus
    // cannot resolve the fine tools below the opaque garage roof.
    const copies = offsets.map(({ station, point }) => ({
      station,
      transform: new T.Matrix4().makeTranslation(...point).multiply(o.matrixWorld),
    }))
    group.add(parts)
    sceneBatches.push({ parts, copies })
  })

  // Six side-by-side rooms share materials. A single instanced bounding sphere
  // would otherwise submit the other five stations during a close inspection.
  const volumes = stations.map(
    (_, i) => new T.Box3(new T.Vector3((i - 3) * 5.4, 0, -4.82), new T.Vector3((i - 2) * 5.4, 3.28, 4.24)),
  )
  const eye = new T.Vector3(),
    localClip = new T.Matrix4(),
    frustum = new T.Frustum()
  const bounds = new T.Sphere()
  for(const {parts} of sceneBatches) if(!parts.geometry.boundingSphere) parts.geometry.computeBoundingSphere()
  return (pit, camera) => {
    pit.updateWorldMatrix(true, false)
    localClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(pit.matrixWorld)
    frustum.setFromProjectionMatrix(localClip)
    // Conservative portal rejection. Only cull a bay if even a ray to
    // the opposite rear corner is hidden by the concrete partition. This
    // avoids submitting the adjacent bays while standing in front of one.
    pit.worldToLocal(eye.copy(camera.position))
    const reach = 2.7 + (Math.max(0, eye.z - 4.12) * 5.4) / (4.12 + 4.82)
    let visible = 0
    if (eye.y < 5.45 || eye.z > 4.12) {
      for (let i = 0; i < volumes.length; i++) {
        const x = (i - 2.5) * 5.4
        if (Math.abs(x - eye.x) <= reach && frustum.intersectsBox(volumes[i])) visible |= 1 << i
      }
    }
    for (const batch of sceneBatches) {
      const {parts,copies}=batch
      let mask=0
      for(const {station, transform} of copies) {
        if(!(visible & station))continue
        bounds.copy(parts.geometry.boundingSphere).applyMatrix4(transform)
        if (!frustum.intersectsSphere(bounds))continue
        // At the front jamb, reject tools wholly behind the neighbouring wall.
        const centerX=(Math.log2(station)-2.5)*5.4
        const t=Math.max(0,eye.z-4.2)/Math.max(.001,eye.z-bounds.center.z)
        const x=eye.x+(bounds.center.x-eye.x)*t
        if(eye.z>4.2 && t<1 && Math.abs(centerX-x)>2.57+bounds.radius)continue
        mask|=station
      }
      if(batch.mask===mask)continue
      batch.mask=mask
      parts.userData.stationMask=mask
      parts.count=0
      for (const { station, transform } of copies)
        if (mask & station) parts.setMatrixAt(parts.count++, transform)
      parts.visible = parts.count > 0
      if (parts.visible) {
        parts.instanceMatrix.needsUpdate = true
        parts.computeBoundingSphere()
      }
    }
  }
}

function free(layer) {
  if (!layer) return
  layer.root.removeFromParent()
  layer.root.traverse(o=>{if(o.isInstancedMesh)o.dispose()})
  layer.resources?.dispose()
}

// One shared set of tools, independently culled by station and projected
// footprint. The industrial floor now uses the packed UV2 receiver's surface
// channels. Loading three additional 2K textures under it would waste VRAM.
export function service(c, closeups) {
  const pit = c.spaces.studio.group
  let layer, pending, retired=false, retryAfter=0
  async function fetchLayer() {
    const controller=pending=new AbortController()
    c.loadingTools=true
    const next={root:new T.Group()}
    next.root.name='Service / tools'
    try {
      const response=await fetch(c.level>=3?'fidelity/service.glb':'fidelity/service-lod.glb',
        {signal:controller.signal})
      if(!response.ok)throw Error('Missing garage tool set')
      const data=await response.arrayBuffer()
      controller.signal.throwIfAborted()
      const {scene}=await c.loader.parseAsync(data,'')
      next.resources=resources(scene)
      if(retired || controller.signal.aborted)return
      next.update=equip(next.root,scene)
      next.update(pit,c.camera)
      pit.add(next.root)
      layer=next
    } catch (error) {
      if(!controller.signal.aborted) {
        retryAfter=performance.now()+15000
        console.warn('Workshop uses the built-in tools',error)
      }
    } finally {
      if(next!==layer)free(next)
      if(pending===controller){pending=null;c.loadingTools=false}
    }
  }
  function evict() {
    pending?.abort()
    free(layer)
    layer=null
  }
  const eye=new T.Vector3(), local=new T.Matrix4(), frustum=new T.Frustum()
  const portals=stations.map((_,i)=>new T.Box3(
    new T.Vector3((i-3)*5.4,.08,4.14),new T.Vector3((i-2)*5.4,4.6,4.54)))
  const pools=[]
  c.scene.traverse(o=>{if(o.userData.lightingOnly)pools.push(o)})
  c.archTick = (t,camera) => {
    c.updateStudio?.(camera)
    for (const pool of pools) pool.visible=c.night>.005
    pit.worldToLocal(eye.copy(camera.position))
    local.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(pit.matrixWorld)
    frustum.setFromProjectionMatrix(local)
    let visible=0
    if(eye.z>4.1 || (eye.z> -4.88 && eye.y<5.4)) {
      for(let i=0;i<6;i++) {
        const x=(i-2.5)*5.4
        if(eye.z>4.54 ? frustum.intersectsBox(portals[i]) : Math.abs(x-eye.x)<2.78)visible|=1<<i
      }
    }
    for (const { group, center, range } of closeups) {
      group.visible=camera.position.distanceToSquared(center)<range*range &&
        (group.userData.bay==null || !!(visible & (1<<group.userData.bay)))
    }
    const d=eye.lengthSq()
    const reach=[0,21,32,41,52][c.level]
    const wanted=visible && d<reach*reach && c.view?.interior!=='cars'
    if(wanted) {
      if(!layer && !pending && performance.now()>retryAfter)fetchLayer()
    } else if(d>(reach+26)**2 || c.view?.interior==='cars')evict()
    if(layer) {
      layer.root.visible=!!wanted
      if(wanted)layer.update(pit,camera)
    }
  }
  c.releaseArch = () => {
    c.releaseStudio?.()
    retired=true
    evict()
  }
}
