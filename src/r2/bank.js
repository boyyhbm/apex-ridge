import * as T from 'three'
import { frame, clearance, runoff } from '../race.js'
import { rootElevation } from '../forest.js'
import { sectorApron } from '../spa.js'
import { service } from '../raidillon.js'

// Local planting plan. Each clump uses the source species, branches, leaf UVs
// and cutout, including the transforms used to dequantize the glTF mesh.
export function bank(group, media, roots, skyLight) {
  let seed = 10533
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const catalog = new Map()
  const packets = new Map()
  const mount = new T.Object3D()
  function specimen(name, index) {
    const key = name + index
    if (catalog.has(key)) return catalog.get(key)
    const root = media[name].children[index]
    root.updateWorldMatrix(true, true)
    const bounds = new T.Box3().setFromObject(root, true)
    const foot = bounds.getCenter(new T.Vector3())
    foot.y = bounds.min.y
    if (name === 'tree_small_02' || name === 'conifers') foot.x = foot.z = 0
    if (name === 'fir_sapling_medium') {
      foot.x = 5 * index
      foot.z = 0
    }
    const parts = []
    root.traverse((o) => {
      if (!o.isMesh) return
      let mat = o.material.clone()
      mat.side = T.DoubleSide
      if (mat.alphaTest) {
        // The needle masks cover many subpixel normals. Conserve the average
        // diffuse flux instead of resolving a separate GGX peak per needle.
        const crown = name === 'conifers'
        const fir = name === 'fir_sapling_medium' || crown
        const grass = name === 'grass_medium_02'
        mat = new T.MeshLambertMaterial({
          name: mat.name,
          map: mat.map,
          side: T.DoubleSide,
          // Grass occupies 10.1% of its atlas, so clipping at .27 removes the entire
          // patch after minification. Keep the fractional mask for MSAA instead.
          alphaTest: grass ? 0.065 : fir ? 0.122 : 0.27,
          alphaToCoverage: !fir,
        })
        // Art-directed needle albedo for the mix of green and dry shoots. Leave the
        // separate bark material and direct light unchanged.
        if (crown) mat.color.setRGB(0.76, 1.14, 0.89)
        mat.customProgramCacheKey = () => (grass ? 'meadow' : 'branch')
        mat.onBeforeCompile = (shader) => {
          if (grass)
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <alphatest_fragment>',
              `
            float coverage=diffuseColor.a;
            if(coverage<.012) discard;
            diffuseColor.rgb=clamp(diffuseColor.rgb/max(coverage,.18),vec3(.008),vec3(.104,.129,.058));
            diffuseColor.a=min(1.,coverage*1.35);
            #ifndef ALPHA_TO_COVERAGE
              if(coverage<.095) discard;
            #endif
          `,
            )
          shader.uniforms.crownLight = { value: skyLight }
          shader.vertexShader =
            'varying float canopyY;\n' +
            shader.vertexShader.replace(
              '#include <begin_vertex>',
              `
         #include <begin_vertex>
         canopyY=position.y;
       `,
            )
          shader.fragmentShader =
            'varying float canopyY;uniform vec3 crownLight;\n' +
            shader.fragmentShader.replace(
              '#include <opaque_fragment>',
              `
       // Partial skylight occlusion deep in the canopy. Transmitted and
       // reflected light share the same photographed needle albedo.
       float cover=smoothstep(-.86,.94,canopyY);
       vec3 skyFill=mix(vec3(.24,.25,.28),vec3(.69,.78,.88),cover);
       float luma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
       vec3 scattered=mix(diffuseColor.rgb,vec3(.062,.078,.035),.21);
       outgoingLight=outgoingLight*(.31+.27*cover)/(1.+2.8*luma)+scattered*skyFill*(.64+.91*crownLight);
       ${
         grass
           ? `vec3 blade=mix(vec3(.031,.054,.013),diffuseColor.rgb,.19);
         outgoingLight=blade*(.58*crownLight+.25+cover*.48)+.22*reflectedLight.directDiffuse;`
           : ''
       }
       #include <opaque_fragment>`,
            )
        }
      }
      const local = new T.Matrix4().makeTranslation(-foot.x, -foot.y, -foot.z).multiply(o.matrixWorld)
      parts.push({ mat, local, geometry: o.geometry })
    })
    const info = { parts, height: bounds.max.y - foot.y }
    catalog.set(key, info)
    return info
  }
  function plant(name, s, x, h, height, range, yaw = random() * 6.283) {
    const index = Math.floor(random() * media[name].children.length)
    const span = name === 'conifers' ? 104 : 52
    const key = [name, index, Math.floor(s / span)].join(':')
    const src = specimen(name, index)
    const scale = height / src.height
    const dim = name === 'concrete_road_barrier'
    const f = frame(s)
    mount.position.copy(f.at(x, h))
    mount.rotation.set(0, yaw, dim ? Math.asin(f.dir.y) : 0, 'YXZ')
    mount.scale.setScalar(scale)
    if (!dim) mount.scale.x *= 0.88 + 0.27 * random()
    if (name === 'grass_medium_02') mount.scale.multiply(new T.Vector3(1.65, 1, 1.74))
    mount.updateMatrix()
    if (!dim) roots.add(mount.position, height)
    const tone = dim ? 1 : 0.62 + random() * 0.48
    const tint = new T.Color(tone * (0.86 + 0.25 * random()), tone, tone * (0.91 + 0.26 * random()))
    if (!packets.has(key))
      packets.set(key, {
        src,
        range,
        center: span * (0.5 + Math.floor(s / span)),
        rows: [],
        span,
        reflect: dim || name === 'conifers',
      })
    packets.get(key).rows.push({ matrix: mount.matrix.clone(), tint })
  }
  // Keep the rise beside the service lane open. The opposite bank has
  // secondary growth only between the catch fence and the grandstand.
  for (const side of [-1, 1]) {
    const lo = side < 0 ? 788 : 936,
      hi = side < 0 ? 1038 : 1156
    for (let s = lo; s < hi; s += 6 + random() * 8) {
      const edge = 9.42 + runoff(s, side)
      const begin = side < 0 ? edge + 2 : Math.max(32, service(s) + 12)
      const at = (d) => rootElevation(s, side, d, runoff(s, side), clearance(s, side))
      const trunk = begin + 2.6 + random() * 4
      if (trunk >= clearance(s, side) - 1) continue
      plant('tree_small_02', s, side * trunk, at(trunk) - 0.24, 5.7 + random() * 4.7, 66)
      for (let i = 0; i < 2; i++) {
        const d = trunk + 3 + i * 4 + random() * 4
        plant(
          'fir_sapling_medium',
          s - 5 + i * 4,
          side * d,
          at(d) - 0.43,
          5.6 + 7.5 * Math.pow(random(), 1.7) + 3.6 * (1 + Math.sin(s * 0.081)),
          153,
        )
      }
      for (let i = 0; i < 4; i++) {
        const d = begin + 0.3 + random() * 5.6
        const pine = i % 3 === 0
        plant(
          pine ? 'pine_sapling_small' : 'shrub_02',
          s + random() * 4,
          side * d,
          at(d) - 0.18,
          pine ? 1.6 + random() * 2.9 : 1 + random() * 1.7,
          113,
        )
      }
      for (let i = 0; i < 4; i++) {
        const d = begin - 0.68 + random() * 1.8
        plant('fern_02', s + random() * 2, side * d, at(d) - 0.08, 0.38 + random() * 0.34, 63)
      }
    }
  }
  // The cut immediately beside the asphalt is kept short. Use all five
  // source clumps along the mown shoulder with taller growth at the rail.
  for (let s = 792; s < 1120; s += 0.18 + 0.16 * random()) {
    const start = sectorApron(s, 1) + 0.14
    const span = 9.42 + runoff(s, 1) - start - 0.13
    const u = random()
    const bank = u > 0.5
    const x = bank ? start + span - (1 - u) * Math.min(span, 1.66) : start + span * (2 * u) ** 1.37
    const h = bank ? 0.16 + 0.15 * random() : 0.095 + 0.097 * random()
    plant('grass_medium_02', s, x, -0.021, h, 36)
  }
  // Concrete protection along the unused access spur behind the steel rail.
  for (let s = 944; s < 963; s += 1.51) {
    const x = service(s) + 2.02
    const forward = frame(s + 0.5)
      .at(service(s + 0.5) + 2.02)
      .sub(frame(s - 0.5).at(service(s - 0.5) + 2.02))
    plant('concrete_road_barrier', s, x, -0.06, 0.827, 140, Math.atan2(-forward.z, forward.x))
  }
  // Mature crowns follow both overlapping terrain meshes. Keep the service
  // road, the open run-off, building footprint and back of the stand clear.
  const surfaces = group.children.filter((o) => o.userData.slope || o.name === 'Spa valley')
  const ray = new T.Raycaster()
  const down = new T.Vector3(0, -1, 0)
  ray.layers.enable(1)
  group.updateMatrixWorld(true)
  for (const [side, begin, end, depth] of [
    [-1, 918, 1032, 14],
    [1, 1006, 1370, 9],
    [-1, 1218, 1370, 9],
    [1, 1186, 1370, 3],
    [-1, 1226, 1370, 3],
  ]) {
    for (let s = begin; s < end; s += 4.5 + random() * 5.2) {
      const rail = 9.42 + runoff(s, side)
      const edge = side > 0 ? Math.max(rail, service(s) + 2.4) : rail
      const x = side * (edge + depth + random() * (depth < 6 ? 4 : 9))
      if (Math.abs(x) > clearance(s, side) - 1) continue
      const f = frame(s),
        p = f.at(x)
      ray.set(p.clone().setY(p.y + 70), down)
      const [hit] = ray.intersectObjects(surfaces, false)
      if (!hit) continue
      const base = hit.point.y - p.y - 0.32
      plant('conifers', s, x, base, depth < 6 ? 9 + random() * 7 : 15 + random() * 12, 460)
    }
  }
  const batches = []
  for (const { src, center, range, rows, span, reflect } of packets.values()) {
    for (const { geometry, mat, local } of src.parts) {
      const chunk = new T.InstancedMesh(geometry, mat, rows.length)
      rows.forEach(({ matrix, tint }, i) => {
        chunk.setMatrixAt(i, new T.Matrix4().multiplyMatrices(matrix, local))
        chunk.setColorAt(i, tint)
      })
      chunk.userData.sector = true
      chunk.userData.landmark = range >= 140
      if (!reflect) chunk.layers.set(4)
      chunk.receiveShadow = true
      chunk.castShadow = range >= 65
      chunk.name = 'Spa / ' + mat.name
      group.add(chunk)
      batches.push({ chunk, center, range: range + span / 2 })
    }
  }
  return (s) => {
    for (const { chunk, center, range } of batches) chunk.visible = Math.abs(s - center) < range
  }
}
