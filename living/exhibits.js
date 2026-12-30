import * as T from 'three'
import { standard, v, sequence } from './fabric.js'

// Meshopt source vertices are quantised. Apply each node's basis before joining
// submeshes by finish, including inverse transpose for the wheel normals.
function parts(source) {
  const finishes = {
    paint: new T.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.49,
      roughness: 0.27,
      clearcoat: 1,
      clearcoatRoughness: 0.095,
    }),
    rubber: standard(0x1e2022, 0, 0.81),
    trim: standard(0x27292a, 0.44, 0.38),
    lens: standard(0xc0ccd0, 0.77, 0.15),
    rotor: standard(0x747579, 0.69, 0.36),
    brake: standard(0xa41f0e, 0.32, 0.4),
    glass: standard(0x233541, 0.48, 0.088),
  }
  const packets = {}
  source.updateMatrixWorld(true)
  source.traverse((m) => {
    if (!m.isMesh) return
    const name = m.name
    const k = /paint/.test(name)
      ? 'paint'
      : /^tyre/.test(name)
        ? 'rubber'
        : /red|caliper|brake/.test(name)
          ? 'brake'
          : /glass/.test(name)
            ? 'glass'
            : /steel/.test(name)
              ? 'rotor'
              : /rim|chrome|lamp|lens/.test(name)
                ? 'lens'
                : 'trim'
    const { p, n, f } = (packets[k] ??= { p: [], n: [], f: [] })
    const { position, normal } = m.geometry.attributes,
      base = p.length / 3,
      basis = new T.Matrix3().getNormalMatrix(m.matrixWorld),
      a = v()
    for (let i = 0; i < position.count; i++) {
      a.fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld).toArray(p, p.length)
      a.fromBufferAttribute(normal, i).applyNormalMatrix(basis).toArray(n, n.length)
    }
    const index = m.geometry.index
    for (let i = 0; i < index.count; i += 3)
      f.push(base + index.getX(i), base + index.getX(i + 1), base + index.getX(i + 2))
  })
  return Object.entries(packets).map(([k, { p, n, f }]) => {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
    g.setIndex(f)
    const mat = finishes[k]
    mat.side = T.DoubleSide
    return { g, mat, tint: k === 'paint' }
  })
}

export function displays(c, inst, group, model) {
  const src = c.library[model]
  if (!src) return () => {}
  const objects = parts(src).map(({ g, mat, tint }) => {
    const batch = new T.InstancedMesh(g, mat, group.length)
    batch.frustumCulled = false
    batch.castShadow = batch.receiveShadow = true
    batch.count = 0
    batch.userData.body = tint
    c.scene.add(batch)
    if (tint || mat.roughness < 0.1) c.reflect.push(mat)
    return batch
  })
  const rows = [],
    empty = new T.Matrix4().makeScale(0, 0, 0)
  group.forEach((car, i) => {
    if (!car.p || car.role === 'heritage') return
    const pose = new T.Matrix4(),
      color = new T.Color()
    inst.getMatrixAt(i, pose)
    inst.getColorAt(i, color)
    rows.push({ i, pose, color, location: v(...car.p), high: false })
  })
  let last = ''
  return () => {
    const visible = []
    for (const entry of rows) {
      const dist = entry.location.distanceTo(c.camera.position)
      const high = dist < (c.level === 3 ? 59 : c.level === 2 ? 47 : 32) + (entry.high ? 4 : 0)
      if (high !== entry.high) {
        entry.high = high
        inst.setMatrixAt(entry.i, high ? empty : entry.pose)
        inst.instanceMatrix.needsUpdate = true
      }
      if (high) visible.push(entry)
    }
    const key = visible.map((e) => e.i).join(',')
    if (last === key) return
    last = key
    for (const obj of objects) {
      obj.count = visible.length
      visible.forEach(({ pose, color }, j) => {
        obj.setMatrixAt(j, pose)
        if (obj.userData.body) obj.setColorAt(j, color)
      })
      obj.instanceMatrix.needsUpdate = true
      if (obj.instanceColor) obj.instanceColor.needsUpdate = true
    }
  }
}

// Parametric furniture from the Blender shop drawings. Batch by workshop,
// material and component so each building has its own bounds.
export function fittingShop(c) {
  const list = new Map()
  const mount = new T.Object3D()
  c.fit = (w, key, finish, x, y, z, yaw = 0, tilt = 0, scale = 1, tint = 0xffffff) => {
    const source = c.library.fittings?.getObjectByName(key)
    if (!source) return
    if (!list.has(w)) list.set(w, new Map())
    const sets = list.get(w)
    const part = sets.get(key + finish) ?? { source, finish, items: [] }
    sets.set(key + finish, part)
    mount.position.set(x, y, z)
    mount.rotation.set(tilt, yaw, 0, 'YXZ')
    mount.scale.setScalar(scale)
    mount.updateMatrix()
    part.items.push([mount.matrix.clone(), new T.Color(tint)])
  }
  c.install = () => {
    for (const [w, sets] of list)
      for (const { source, finish, items } of sets.values()) {
        const b = new T.InstancedMesh(source.geometry, c.m[finish], items.length)
        items.forEach(([m, color], i) => {
          b.setMatrixAt(i, m)
          b.setColorAt(i, color)
        })
        b.receiveShadow = true
        b.castShadow = finish !== 'seating'
        b.name = source.name
        if (finish === 'seating') c.rows = b
        w.group.add(b)
      }
    list.clear()
  }
}

export function understory(c, trees, actual) {
  const batches = new Map(),
    rand = sequence(2318),
    time = { value: 0 }
  function seed(key, x, y, z, h) {
    const root = c.library[key]
    if (!root) return false
    const plant = root.children[Math.floor(rand() * root.children.length)]
    if (!batches.has(plant)) batches.set(plant, { key, points: [] })
    batches.get(plant).points.push([x, y, z, h, rand() * 6.28, rand()])
    return true
  }
  // Specimens in the arrival court are visible through both levels of the
  // pavilion. Other shade gardens use multi-stem shrubs and understory.
  for (const {
    p: [x, y, z],
    h,
    type,
  } of trees) {
    if (type !== 'oak' || Math.hypot(x, z) > 96 || y > 0.5) continue
    if (h === 6.6) {
      seed('shrub_02', x + 0.94, 0.15, z + 0.7, 0.96)
      seed('shrub_02', x - 0.76, 0.15, z - 0.76, 0.78)
    }
  }
  for (const tree of trees) {
    const [x, y, z] = tree.p
    if (tree.h === 6.6 && z < 28 && tree.type === 'oak' && seed('tree_small_02', x, 0.13, z, tree.h))
      actual.add(tree)
  }
  for (const [x, z, r] of [
    [-19, 51, 3],
    [17, 62, 3],
    [-32, 61, 6],
    [32, 71, 7],
    [59, 66, 8],
    [60, 33, 3],
    [-59, 7, 4],
    [-54, -11, 4],
    [12, -34, 3],
    [73, -38, 3],
    [55, 38, 3],
  ]) {
    seed('pine_sapling_small', x, 0, z, 2.1 + rand() * 2.2)
    for (let i = 0; i < 5; i++) {
      const a = rand() * 6.28,
        d = r * rand(),
        u = x + d * Math.cos(a),
        v = z + d * Math.sin(a)
      if (c.paved(u, v)) continue
      seed(
        i % 2 ? 'grass_medium_02' : 'shrub_02',
        u,
        -0.06,
        v,
        i % 2 ? 0.28 + rand() * 0.32 : 0.76 + rand() * 0.86,
      )
    }
  }
  const groups = []
  for (const [plant, { key, points }] of batches) {
    plant.updateWorldMatrix(true, true)
    const box = new T.Box3().setFromObject(plant, true),
      foot = box.getCenter(v())
    foot.y = box.min.y
    const specimen = key === 'tree_small_02',
      grass = key === 'grass_medium_02'
    if (specimen) foot.x = foot.z = 0
    plant.traverse((o) => {
      if (!o.isMesh) return
      const m = o.material
      const mat = new T.MeshLambertMaterial({
        map: m.map,
        side: T.DoubleSide,
        alphaTest: m.alphaTest ? (grass ? 0.06 : specimen ? 0.117 : 0.21) : 0,
        alphaToCoverage: c.level >= 2 && !!m.alphaTest,
      })
      if (m.alphaTest)
        mat.onBeforeCompile = (s) => {
          s.uniforms.season = time
          s.vertexShader =
            'uniform float season;\n' +
            s.vertexShader.replace(
              '#include <project_vertex>',
              `
       #include <project_vertex>
       mvPosition.x+=sin(season*1.6+instanceMatrix[3].x+position.z*1.8)*.009*max(position.y,0.);
       gl_Position=projectionMatrix*mvPosition;`,
            )
          s.fragmentShader = s.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
       outgoingLight+=diffuseColor.rgb*vec3(.18,.23,.134);
       #include <opaque_fragment>`,
          )
        }
      const batch = new T.InstancedMesh(o.geometry, mat, points.length)
      const matrix = new T.Matrix4().makeTranslation(-foot.x, -foot.y, -foot.z).multiply(o.matrixWorld)
      points.forEach(([x, y, z, h, a, t], i) => {
        const d = new T.Object3D()
        d.position.set(x, y, z)
        d.rotation.y = a
        d.scale.setScalar(h / (box.max.y - box.min.y))
        d.updateMatrix()
        batch.setMatrixAt(i, d.matrix.multiply(matrix))
        batch.setColorAt(i, new T.Color().setRGB(0.76 + t * 0.44, 0.82 + t * 0.31, 0.53 + t * 0.39))
      })
      batch.castShadow = !grass
      batch.receiveShadow = true
      c.scene.add(batch)
      if (!specimen)
        groups.push({
          batch,
          points,
          base: batch.instanceMatrix.array.slice(),
          colors: batch.instanceColor.array.slice(),
          range: grass ? 60 : 135,
        })
    })
  }
  return (camera, t) => {
    time.value = t
    for (const g of groups) {
      const { batch, points, range, base, colors } = g
      let n = 0
      for (let i = 0; i < points.length; i++) {
        const [x, y, z] = points[i],
          dist = Math.hypot(camera.position.x - x, camera.position.y - y, camera.position.z - z)
        if (dist >= range) continue
        const factor = T.MathUtils.smoothstep(range - dist, 0, range * 0.24)
        batch.instanceMatrix.array.set(base.subarray(i * 16, i * 16 + 16), n * 16)
        for (let j = 0; j < 12; j++) batch.instanceMatrix.array[n * 16 + j] *= factor
        batch.instanceColor.array.set(colors.subarray(i * 3, i * 3 + 3), n * 3)
        n++
      }
      batch.frustumCulled = false
      batch.count = n
      if (n) batch.instanceColor.needsUpdate = batch.instanceMatrix.needsUpdate = true
    }
  }
}
