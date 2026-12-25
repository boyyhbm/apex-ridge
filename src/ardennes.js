import * as T from 'three'
import { frame, runoff, clearance } from './race.js'
import { rootElevation } from './forest.js'
import { rows, step, x0, z0 } from './valley-data.js'

// Two orthogonal sets of near/middle/far planes per tree, baked from
// individual Poly Haven meshes. No camera rotation or per-frame atlas swaps.
export function crown(row, distant = false) {
  const p = [],
    uv = [],
    norm = [],
    col = [],
    idx = []
  for (let a = 0; a < 2; a++)
    for (let d = -1; d <= 1; d++) {
      if (distant && d !== 0) continue
      const i = p.length / 3
      for (const y of [0, 1])
        for (const x of [-1, 1]) {
          const z = d * 0.113
          p.push(a ? z : x * 0.3, y, a ? -x * 0.3 : z)
          const n = new T.Vector3(a ? d * 0.66 : x, y * 0.46 + 0.23, a ? -x : d * 0.66).normalize()
          norm.push(n.x, n.y, n.z)
          const gain = (d === 0 ? 0.71 : 1) * (0.59 + y * 0.57)
          col.push(gain, gain * 1.03, gain * 0.97)
          if (distant) uv.push((a + 0.5 + x * 0.494) / 2, 1 - (row + 0.996 - y * 0.992) / 5)
          else uv.push((a * 3 + d + 1.5 + x * 0.494) / 6, 1 - (row + 0.996 - y * 0.992) / 6)
        }
      idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2)
    }
  const g = new T.BufferGeometry()
  for (const [k, v, n] of [
    ['position', p, 3],
    ['uv', uv, 2],
    ['normal', norm, 3],
    ['color', col, 3],
  ])
    g.setAttribute(k, new T.Float32BufferAttribute(v, n))
  g.setIndex(idx)
  return g
}
export function ardennes(scene, map, wind, merged, under, normals) {
  map.anisotropy = merged.anisotropy = 1
  const material = new T.MeshLambertMaterial({
    map,
    alphaTest: 0.305,
    alphaToCoverage: true,
    vertexColors: true,
    side: T.DoubleSide,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.wind = wind
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      // Backlit needles pass diffuse light even in the middle layers.
      outgoingLight+=diffuseColor.rgb*vec3(.31,.38,.35);
      #include <opaque_fragment>
    `,
    )
    shader.vertexShader =
      'uniform float wind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
 #include <begin_vertex>
 float w=wind*.86+dot(instanceMatrix[3].xz,vec2(.17,.032));
 transformed.x+=.006*position.y*position.y*(sin(w)+.21*sin(w*3.));`,
      )
  }
  let seed = 1793
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const distant = material.clone()
  distant.map = merged
  distant.onBeforeCompile = material.onBeforeCompile
  // The six projections per near tree share an object-space normal atlas.
  // Avoid the lighting seam caused by flipping a whole plane at once as the
  // camera crosses it. Both sides represent the same cluster of needles.
  normals.anisotropy = 1
  material.onBeforeCompile = (shader) => {
    distant.onBeforeCompile(shader)
    shader.uniforms.clusterNormals = { value: normals }
    shader.vertexShader =
      'varying mat3 treeToEye;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        mat3 basis=mat3(modelViewMatrix)*mat3(instanceMatrix);
        treeToEye=mat3(normalize(basis[0]),normalize(basis[1]),normalize(basis[2]));
        `,
      )
    shader.fragmentShader =
      'varying mat3 treeToEye; uniform sampler2D clusterNormals;\n' +
      shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `
        #include <normal_fragment_begin>
        vec3 cluster=texture2D(clusterNormals,vMapUv).rgb*2.-1.;
        normal=normalize(treeToEye*(cluster+vec3(0.,.04,0.)));
        `,
      )
  }
  const shapes = [0, 1, 3, 4, 5].map((i) => crown(i)).concat([0, 1, 2, 3, 4].map((i) => crown(i, true)))
  const shrub = new T.MeshLambertMaterial({
    color: 0xafb786,
    map: under,
    alphaTest: 0.32,
    alphaToCoverage: true,
    side: T.DoubleSide,
  })
  const plane = new T.PlaneGeometry(1, 1)
  const o = new T.Object3D()
  for (let s0 = 640; s0 < 1280; s0 += 128)
    for (const side of [-1, 1]) {
      const groups = shapes.map(() => [])
      const lower = []
      for (let j = 0; j < 288; j++) {
        const s = s0 + rand() * 128
        const x = 25 + rand() ** 1.18 * 141
        if (
          (side > 0 && s < 935 && x < 74) ||
          (side < 0 && s >= 1036 && s < 1225 && x < 66) ||
          x < runoff(s, side) + 14
        )
          continue
        if ((side < 0 && s < 860 && x < 49) || (side > 0 && x < 34)) continue
        const f = frame(s)
        const pos = f.at(side * x, rootElevation(s, side, x, runoff(s, side), clearance(s, side)))
        if (x > 49) {
          const u = (pos.x - x0) / step,
            v = (pos.z - z0) / step
          const i = Math.floor(u),
            k = Math.floor(v)
          if (!rows[k + 1] || !rows[k] || rows[k][i + 1] === undefined) continue
          const cell = (y) => T.MathUtils.lerp(rows[y][i], rows[y][i + 1], u - i)
          pos.y = 0.1 * T.MathUtils.lerp(cell(k), cell(k + 1), v - k)
        }
        if (x < 85 && j % 2 === 0) {
          // Low branches and young trees fill the gaps below mature pines.
          const h = 3.1 + 4.3 * rand()
          o.position.copy(pos)
          o.position.y += h * 0.37 - 0.24
          o.rotation.y = rand() * Math.PI
          o.scale.set(h * 1.35, h, 1)
          for (let a = 0; a < 2; a++) {
            o.rotation.y += Math.PI / 2
            o.updateMatrix()
            lower.push(o.matrix.clone())
          }
        }
        const id = rand() < 0.22 ? 4 : Math.floor(rand() * 4)
        const height = id === 4 ? 4 + rand() * 5 : 12 + rand() * 12
        o.position.copy(pos)
        o.position.y -= 0.036 * height + 0.35
        o.rotation.y = rand() * Math.PI * 2
        o.scale.set(height * (0.93 + rand() * 0.28), height, height * (0.96 + rand() * 0.26))
        o.updateMatrix()
        const tone = (0.78 + rand() * 0.47) * (x < 58 ? 1.06 : 1.19)
        groups[id + (x > 59 ? 5 : 0)].push([
          o.matrix.clone(),
          new T.Color(tone * (0.84 + 0.27 * rand()), tone, tone * (0.84 + rand() * 0.53)),
        ])
      }
      if (lower.length) {
        const low = new T.InstancedMesh(plane, shrub, lower.length)
        lower.forEach((m, k) => low.setMatrixAt(k, m))
        low.receiveShadow = true
        scene.add(low)
      }
      groups.forEach((g, i) => {
        if (!g.length) return
        const trees = new T.InstancedMesh(shapes[i], i < 5 ? material : distant, g.length)
        g.forEach(([m, c], k) => {
          trees.setMatrixAt(k, m)
          trees.setColorAt(k, c)
        })
        trees.castShadow = trees.receiveShadow = i < 5
        trees.name = 'Ardennes ' + s0
        scene.add(trees)
      })
    }
}
