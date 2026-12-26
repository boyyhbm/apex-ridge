import { sectorApron, sectorPaving } from './spa.js'
import { apron, station } from './pit.js'
import * as T from 'three'
import { frame, length, wrap, activeTrack, runoff } from './race.js'

// Roadside clumps share one low-poly mesh. A vertex-color ramp gives individual leaves
// dark roots and translucent sunlit tips. Only nearby sectors submit blades.
export function verge(scene, rock, planted = false) {
  const real = activeTrack.id !== 'alpine'
  let seed = 327
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  let local = 1701
  const sectorRandom = () => (local = (local * 16807) % 2147483647) / 2147483647
  const tuft = new T.BufferGeometry(),
    verts = [],
    colors = [],
    indices = []
  for (let i = 0; i < 18; i++) {
    const a = random() * Math.PI * 2,
      x = Math.cos(a),
      z = Math.sin(a),
      w = 0.008 + random() * 0.014,
      h = 0.102 + random() * 0.21
    const spread = random() * 0.18,
      lean = spread + 0.025 + random() * 0.11
    const j = verts.length / 3
    // A folded blade with a stiff base, slender tip and two-sided lighting.
    for (const t of [0, 0.62]) {
      const mid = spread + (lean - spread) * t * t
      const half = w * (1 - 0.64 * t)
      for (const side of [-1, 1]) verts.push(x * mid + side * z * half, t * h, z * mid - side * x * half)
    }
    verts.push(x * lean, h, z * lean)
    indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3, j + 2, j + 3, j + 4)
    const k = 0.48 + random() * 0.56
    colors.push(
      0.052,
      0.05,
      0.01,
      0.07,
      0.07,
      0.02,
      k * 0.21,
      k * 0.26,
      k * 0.051,
      k * 0.29,
      k * 0.31,
      k * 0.088,
      k * 0.61,
      k * 0.59,
      k * 0.2,
    )
  }
  tuft.setIndex(indices)
  tuft.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  tuft.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const normal = new Float32Array(verts.length)
  for (let i = 1; i < normal.length; i += 3) normal[i] = 1
  tuft.setAttribute('normal', new T.BufferAttribute(normal, 3))
  const wind = { value: 0 }
  const grass = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true, emissive: 0x151811 })
  grass.onBeforeCompile = (shader) => {
    shader.uniforms.wind = wind
    shader.vertexShader =
      'uniform float wind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   vec3 anchor=instanceMatrix[3].xyz;
   float fade=1.-smoothstep(44.,74.,distance(anchor,cameraPosition));
   float wave=sin(anchor.x*.78+anchor.z*.56+wind*2.)+.5*sin(anchor.z*2.7+wind*3.);
   float gust=.66+.42*sin(wind*1.6+.18*anchor.x+.11*anchor.z);
   transformed.x+=wave*gust*.94*position.y*position.y;
   transformed.z+=gust*.096*position.y;
   vColor.rgb*=1.+.82*position.y*pow(max(0.,dot(normalize(anchor-cameraPosition),vec3(.49,.35,-.797))),3.);

   transformed.y*=fade;
  `,
      )
  }
  const rockShape = new T.DodecahedronGeometry(1, 2)
  const p = rockShape.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = p.getY(i)
    p.setXYZ(
      i,
      x + 0.133 * Math.sin(y * 4 + z * 0.91),
      y + 0.12 * Math.cos(x * 7 + z * 2.1),
      z + 0.21 * Math.sin(x * 3 + y * 2.6),
    )
  }
  // Retain broad fracture planes but soften their hard triangular edges.
  const radial = rockShape.getAttribute('normal').clone()
  rockShape.computeVertexNormals()
  const face = rockShape.getAttribute('normal')
  const nrm = new T.Vector3(),
    smooth = new T.Vector3()
  for (let i = 0; i < face.count; i++) {
    nrm.fromBufferAttribute(face, i).lerp(smooth.fromBufferAttribute(radial, i), 0.56).normalize()
    face.setXYZ(i, nrm.x, nrm.y, nrm.z)
  }
  const dummy = new T.Object3D(),
    groups = []
  for (let start = 0; start < length; start += 48) {
    const n = Math.min(48, length - start)
    const hill = new T.InstancedMesh(rockShape, rock, 80)
    const blades = new T.InstancedMesh(tuft, grass, 2 * Math.ceil(n * 36))
    let count = 0,
      boulders = 0
    for (const side of [-1, 1]) {
      for (let j = 0; j < n * 36; j++) {
        const s = start + j / 36,
          f = frame(s)
        if (side > 0 && apron(station(s, length))) continue
        if (activeTrack.id === 'spa' && s >= 640 && s < 1280) {
          // Respect the actual apron. The shorter mown blades taper into
          // patchier tufts towards the guardrail on BOTH grassy verges.
          if (sectorPaving(s, side) || j % 4 || (planted && side > 0 && s >= 792)) continue
          const edge = sectorApron(s, side),
            width = 9.16 + runoff(s, side) - edge
          const u = sectorRandom() ** 1.65
          const seed = sectorRandom()
          const x = edge + 0.08 + width * u
          const variation = 0.64 + 0.14 * Math.sin(0.28 * s + 0.84 * x) + 0.13 * Math.sin(0.5 * s - 1.6 * x)
          dummy.position.copy(f.at(x * side, -0.026))
          dummy.rotation.set(0, sectorRandom() * 6.28, 0)
          dummy.scale.set(1.05, (0.19 + 0.27 * u + 0.19 * seed) * variation, 1.05)
          dummy.updateMatrix()
          blades.setMatrixAt(count, dummy.matrix)
          const light = variation * (0.79 + 0.41 * seed)
          blades.setColorAt(count++, new T.Color(light * 0.77, light, light * 0.74))
          continue
        }
        const x = real
          ? (activeTrack.id === 'monza' ? 8.41 : 8.03) + random() ** 1.8 * 1.11
          : 7.47 + random() ** 1.8 * 2.15
        const scale = 0.45 + random() * 0.72 + 0.2 * Math.sin(s * 3 + x)
        const h = (x - 7.22) * 0.012 - 0.038
        dummy.position.copy(f.at(x * side, h))
        dummy.rotation.set(0, random() * 6.28, 0)
        dummy.scale.set(1, scale * (0.44 + (x - 7.4) * 0.69), 1)
        dummy.updateMatrix()
        blades.setMatrixAt(count, dummy.matrix)
        const t = 0.52 + random() * 0.43
        blades.setColorAt(count++, new T.Color(t * (1 + 0.29 * Math.sin(s * 0.42)), t + 0.08, 0.8 * t))
      }
      if (real) continue
      for (let j = 0; j < n; j += 1.38) {
        const s = start + j,
          f = frame(s)
        const steep = Math.max(0, Math.sin((8 * Math.PI * s) / length + side) * 0.82 + 0.21)
        if (s < 98 || s > length - 90 || (side > 0 && apron(station(s, length)))) continue
        const x = steep > 0.29 ? 15.6 + random() * 5 : 11 + random() * 10
        const scale = Math.min((x - 10.55) * 0.57, steep > 0.29 ? 1.8 + 3 * random() : 0.3 + random() * 0.9)
        dummy.position.copy(f.at(side * x, steep * scale * 0.72 - 0.13))
        dummy.rotation.set(random() * 0.6, random() * 6.28, random() * 0.42)
        dummy.scale.set(Math.min(scale, x - 10.4), scale * (1 + steep * 0.71), scale * 1.25)
        dummy.updateMatrix()
        hill.setMatrixAt(boulders, dummy.matrix)
        const t = random() * 0.46 + 0.42
        hill.setColorAt(boulders++, new T.Color(t, t * 1.045, t * 1.1))
      }
    }
    blades.count = count
    blades.receiveShadow = true
    blades.layers.set(4) // Skip individual blades in the small rear-view monitor.
    hill.count = boulders
    hill.receiveShadow = true
    hill.castShadow = true
    if (boulders) scene.add(hill)
    groups.push([blades, start + 24])
    scene.add(blades)
  }
  return (s, t, q) => {
    wind.value = t
    for (const [mesh, at] of groups) {
      mesh.visible = q > 0 && Math.abs(wrap(at - s + length / 2, length) - length / 2) < 100
    }
  }
}
