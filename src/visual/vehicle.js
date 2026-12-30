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
export function vehicleLOD(streams, lib, compact) {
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
    for (const m of current.paints) m.envMap = env
    root.userData.lod = name
  }
  let desired = variants[0]
  async function request(name) {
    if (cache.has(name)) return select(name)
    if (loading.has(name)) return
    loading.add(name)
    try {
      const source = await streams.load(name + '.glb')
      const car = mount(source, lib, local)
      root.add(car.root)
      car.root.visible = false
      cache.set(name, car)
      streams.forget(name + '.glb')
      if (desired === name) select(name)
      if (cache.size > 3) {
        for (const [k, a] of cache)
          if (a !== current && k !== variants[0] && k !== name) {
            root.remove(a.root)
            a.root.traverse((m) => {
              if (m.isMesh) {
                m.geometry.dispose()
                m.material.dispose()
              }
            })
            cache.delete(k)
            break
          }
      }
    } finally {
      loading.delete(name)
    }
  }
  root.reflect = (t) => {
    env = t
    for (const x of cache.values()) for (const m of x.paints) m.envMap = t
  }
  return {
    root,
    init: () => request(desired),
    setEnv(t) {
      if (env !== t) root.reflect(t)
    },
    update(c, camera, height, lock = false) {
      root.updateMatrixWorld(true)
      local.value.copy(root.matrixWorld).invert()
      const pixels =
        (4.5 * height * camera.projectionMatrix.elements[5]) /
        (2 * Math.max(0.2, camera.position.distanceTo(root.position)))
      let slot = 0
      while (slot < thresholds.length && pixels < thresholds[slot]) slot++
      if (lock) slot = 0
      if (slot !== last && (lock || Math.abs(pixels / thresholds[Math.min(slot, last)] - 1) > 0.09)) {
        last = slot
        desired = variants[slot]
        request(desired).catch(() => {
          last = variants.indexOf(root.userData.lod)
        })
      }
      current.pose(c)
    },
  }
}
