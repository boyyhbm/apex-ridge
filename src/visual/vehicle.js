import * as T from 'three'
import { geometry } from './stream.js'
import { glazing } from '../../fidelity/optical.js'

// Wheel data in the unscaled 997 scan. Steering pivots are not the C4S physics mesh.
export const hubs = [
  [-1.199, 0.353, 0.771],
  [-1.199, 0.353, -0.771],
  [1.2105, 0.353, 0.75],
  [1.2105, 0.353, -0.75],
]
export function mount(source, lib, local) {
  const root = new T.Group(),
    sprung = new T.Group(),
    paints = [],
    lights = []
  root.add(sprung)
  const wheels = hubs.map((p) => {
    const swivel = new T.Group(),
      roll = new T.Group()
    root.add(swivel)
    swivel.add(roll)
    swivel.position.fromArray(p)
    return { swivel, roll }
  })
  source.updateMatrixWorld(true)
  source.traverse((o) => {
    if (!o.isMesh) return
    const geo = geometry(o)
    const m = o.material.clone(),
      part = m.name.split('/')[0]
    m.name = m.name.split('/').pop()
    m.vertexColors = !!geo.attributes.color
    lib.vehicleMaterial(m, local)
    if (m.name === 'Riviera | 2K coat') m.clearcoatRoughness = 0.082
    if (m.name === 'Laminated') m.roughness = 0.064
    if (m.name === 'Dichroic') {
      m.metalness = 0.72
      m.roughness = 0.078
      m.color.setRGB(0.22, 0.31, 0.43)
    }
    if (m.name === 'Ruby') {
      m.emissive.setRGB(1, 0.018, 0.002)
      lights.push(m)
    }
    paints.push(m)
    function add(where, g, offset) {
      const mesh = new T.Mesh(g, m)
      mesh.userData.car = true
      mesh.receiveShadow = true
      mesh.castShadow = !glazing[m.name]
      if (offset) mesh.position.fromArray(offset).negate()
      where.add(mesh)
    }
    if (!['spin', 'hub'].includes(part)) return add(sprung, geo)
    // Reuse the vertex buffers. Split only the index stream for each of the four uprights.
    const chunks = [[], [], [], []],
      p = geo.attributes.position,
      id = geo.index.array
    for (let i = 0; i < id.length; i += 3) {
      const j = id[i],
        slot = (p.getX(j) > 0 ? 2 : 0) + (p.getZ(j) < 0 ? 1 : 0)
      chunks[slot].push(j, id[i + 1], id[i + 2])
    }
    chunks.forEach((v, i) => {
      if (!v.length) return
      const g = new T.BufferGeometry()
      for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a)
      g.setIndex(v)
      add(part === 'spin' ? wheels[i].roll : wheels[i].swivel, g, hubs[i])
    })
  })
  return {
    root,
    paints,
    pose(c) {
      sprung.position.y = c.heave
      sprung.rotation.z = -c.pitch
      sprung.rotation.x = -c.roll
      wheels.forEach(({ swivel, roll }, i) => {
        const w = c.wheels[i]
        swivel.position.y = hubs[i][1] + w.hub
        swivel.rotation.y = -w.angle
        roll.rotation.z = -w.rotation
      })
      for (const m of lights) m.emissiveIntensity = 0.24 + 5 * c.brake
    },
  }
}
export function vehicleLOD(streams, lib, compact, { progressive = false, signal } = {}) {
  const root = new T.Group(),
    local = { value: new T.Matrix4() },
    cache = new Map(),
    loading = new Set()
  let current,
    env = null,
    last = 0
  const variants = compact
    ? ['game', 'middle', 'far', 'traffic']
    : ['coupe', 'game', 'middle', 'far', 'traffic']
  const thresholds = compact ? [260, 125, 52] : [585, 260, 125, 52]
  function select(name) {
    current = cache.get(name)
    for (const x of cache.values()) x.root.visible = x === current
    if (env) for (const m of current.paints) m.envMap = env
    root.userData.lod = name
  }
  function evict(name) {
    const car = cache.get(name)
    if (!car || car === current) return
    root.remove(car.root)
    car.root.traverse(m => {
      if (m.isMesh) {
        m.geometry.dispose()
        m.material.dispose()
      }
    })
    cache.delete(name)
  }
  if (progressive) last = variants.length - 1
  let desired = variants[last]
  async function request(name) {
    if (cache.has(name)) return select(name)
    if (loading.has(name)) return
    loading.add(name)
    try {
      const source = await streams.load(name + '.glb')
      streams.forget(name + '.glb')
      if (signal?.aborted || (progressive && desired !== name)) return
      const car = mount(source, lib, local)
      root.add(car.root)
      car.root.visible = false
      cache.set(name, car)
      if (desired === name) select(name)
      for (const k of cache.keys()) {
        if (cache.size <= (progressive ? 2 : 3)) break
        if (k !== name && k !== variants[0]) evict(k)
      }
    } catch (e) {
      streams.forget(name + '.glb')
      throw e
    } finally {
      loading.delete(name)
    }
  }
  root.reflect = (t) => {
    env = t
    for (const x of cache.values()) for (const m of x.paints) {
      if (Boolean(m.envMap) !== Boolean(t)) m.needsUpdate = true
      m.envMap = t
    }
  }
  async function requestPreferred(name) {
    try {
      await request(name)
    } catch (error) {
      if (!progressive || signal?.aborted || desired !== name || name !== 'coupe') throw error
      // Retain panel and optical geometry if the largest optional file fails.
      // Keep the requested slot to avoid repeating failed fetches every frame.
      desired = 'game'
      await request(desired)
    }
  }
  // Use the very first camera, including a direct link into an interior.
  // Never start a close inspection by requesting the traffic mesh.
  function target(camera, height, lock) {
    const pixels =
      (4.5 * height * camera.projectionMatrix.elements[5]) /
      (2 * Math.max(0.2, camera.position.distanceTo(root.position)))
    let slot = 0
    while (slot < thresholds.length && pixels < thresholds[slot]) slot++
    if (lock) slot = 0
    return { slot, pixels }
  }
  return {
    root,
    async init(camera, height, lock = false) {
      if (progressive && camera) {
        last = target(camera, height, lock).slot
        desired = variants[last]
      }
      await requestPreferred(desired)
    },
    trim() {
      for (const name of cache.keys()) if (name !== desired) evict(name)
    },
    setEnv(t) {
      if (env !== t) root.reflect(t)
    },
    update(c, camera, height, lock = false) {
      root.updateMatrixWorld(true)
      local.value.copy(root.matrixWorld).invert()
      const { slot, pixels } = target(camera, height, lock)
      if (slot !== last && (lock || Math.abs(pixels / thresholds[Math.min(slot, last)] - 1) > 0.09)) {
        last = slot
        desired = variants[slot]
        const wanted = desired
        requestPreferred(wanted).catch(() => {
          if (desired !== wanted) return
          // Keep the resident tier if a single optional file is unavailable.
          if (progressive) return
          last = variants.indexOf(root.userData.lod)
        })
      }
      current.pose(c)
    },
  }
}

// An exhibit has no suspension or steering animation. Retain the source
// Meshopt attributes and node transforms. Splitting each tyre, brake and rim
// into separate wheel indices would quadruple wheel submissions at rest.
export function stationaryBody(source, lib, local) {
  const body = source.clone()
  body.traverse(mesh => {
    if (!mesh.isMesh) return
    const wheel = /^(spin|hub)\//.test(mesh.material.name)
    const m = mesh.material = mesh.material.clone()
    m.name = m.name.split('/').pop()
    m.vertexColors = !!mesh.geometry.attributes.color
    lib.vehicleMaterial(m, local)
    if (m.name === 'Dichroic') {
      m.metalness = .72
      m.roughness = .078
      m.color.setRGB(.22, .31, .43)
    }
    if (m.name === 'Ruby') {
      m.emissive.setRGB(1, .018, .002)
      m.emissiveIntensity = .24
    }
    // Tread contact and underbody occlusion are already on the ground.
    // The light still needs the exterior silhouette, mirrors and wing.
    mesh.castShadow = ['Riviera | 2K coat','ABS','EPDM','Gunmetal'].includes(m.name) && !wheel
    mesh.receiveShadow = true
    mesh.userData.car = true
    mesh.updateMatrix()
    mesh.matrixAutoUpdate = false
  })
  return body
}
