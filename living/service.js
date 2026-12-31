import * as T from 'three'
import { streams } from '../src/visual/stream.js'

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
  let previous = -1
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
    if (previous === visible) return
    previous = visible
    for (const { parts, copies } of sceneBatches) {
      parts.count = 0
      for (const { station, transform } of copies)
        if (visible & station) parts.setMatrixAt(parts.count++, transform)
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
  const trash = new Set()
  layer.root.removeFromParent()
  layer.root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose()
  })
  layer.source?.traverse((o) => {
    if (!o.isMesh) return
    trash.add(o.geometry)
    trash.add(o.material)
    for (const t of Object.values(o.material)) if (t?.isTexture) trash.add(t)
  })
  for (const item of trash) item.dispose()
  const images = new Set(Array.from(trash, (t) => t.image).filter(Boolean))
  for (const image of images) image.close?.()
  for (const map of layer.maps) map.dispose()
}

// Enter/leave radii deliberately differ. The app can dispose while the decoder
// runs, so late results are discarded instead of reviving an abandoned scene.
export function service(c, closeups, floor) {
  const pit = c.spaces.studio.group
  let layer,
    pending = false,
    failed = false,
    retired = false,
    wanted = false
  const base = { map: floor.map, normalMap: floor.normalMap, roughnessMap: floor.roughnessMap }
  async function fetchLayer() {
    pending = true
    c.loadingTools=true
    const compressed = [
      'WEBGL_compressed_texture_s3tc',
      'WEBGL_compressed_texture_astc',
      'WEBGL_compressed_texture_etc',
      'EXT_texture_compression_bptc',
    ].some((key) => c.renderer.extensions.has(key))
    const stream = streams(c.renderer, compressed, 'fidelity/')
    const next = { root: new T.Group(), maps: stream.images }
    next.root.name = 'Service / tools'
    try {
      const names = ['Diffuse', 'nor_gl', 'Rough']
      const [service, ...tex] = await Promise.allSettled([
        stream.load(c.level>=3?'fidelity/service.glb':'fidelity/service-lod.glb'),
        ...names.map((k) => {
          const file = 'fidelity/garage_floor_' + k
          const fallback = () => stream.load(file + '.webp')
          return compressed ? stream.load(file + '.ktx2').catch(fallback) : fallback()
        }),
      ])
      next.source = service.value
      if (retired || !wanted) return
      if (!next.source) throw service.reason
      next.update = equip(next.root, next.source)
      next.update(pit, c.camera)
      if (tex.every((r) => r.status === 'fulfilled')) {
        const [map, normalMap, roughnessMap] = tex.map(({ value: t }) => {
          t.wrapS = t.wrapT = T.RepeatWrapping
          t.repeat.setScalar(0.32)
          t.flipY = false
          return t
        })
        map.colorSpace = T.SRGBColorSpace
        Object.assign(floor, { map, normalMap, roughnessMap })
        floor.needsUpdate = true
      }
      pit.add(next.root)
      layer = next
    } catch (error) {
      failed = true
      console.warn('Workshop uses the built-in tools', error)
    } finally {
      stream.disposeDecoder()
      if (next !== layer) free(next)
      pending = false
      c.loadingTools=false
    }
  }
  function evict() {
    if (!layer) return
    Object.assign(floor, base)
    floor.needsUpdate = true
    free(layer)
    layer = null
  }
  c.archTick = (t, camera) => {
    for (const { group, center, range } of closeups) {
      group.visible = camera.position.distanceToSquared(center) < range * range
    }
    const d = camera.position.distanceToSquared(pit.position)
    if (c.level > 0 && d < (c.level === 1 ? 38 : 63) ** 2) {
      wanted = true
      if (!layer && !pending && !failed) fetchLayer()
    } else if (d > 93 ** 2) {
      wanted = false
      evict()
    }
    if (layer) {
      layer.root.visible = d < (c.level === 1 ? 28 : 48) ** 2
      if (layer.root.visible) layer.update(pit, camera)
    }
  }
  c.releaseArch = () => {
    retired = true
    evict()
  }
}
