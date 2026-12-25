import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// The wheel is built facing +Z. Positive depth is outboard. Distances are
// metres measured from the front face of the rim, not the axle midpoint.
const pi = Math.PI
const cache = new Map()
function ring(profile, sides = 80) {
  return new T.LatheGeometry(
    profile.map(([r, z]) => new T.Vector2(r, z)),
    sides,
  ).rotateX(pi / 2)
}
function turned(r, d, z, sides = 24) {
  return new T.CylinderGeometry(r, r, d, sides).rotateX(pi / 2).translate(0, 0, z)
}
function tint(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo
  const rgb = new T.Color(color)
  const data = new Float32Array(3 * g.attributes.position.count)
  for (let i = 0; i < data.length; i += 3) rgb.toArray(data, i)
  g.setAttribute('color', new T.BufferAttribute(data, 3))
  return g
}

// Four rounded corners on each section keep a moving highlight along
// each machined spoke. Split spokes fork as they approach the rim.
function spoke(fork, sport) {
  const positions = [],
    indices = []
  const sections = [
    [0.046, 0, 0.022, -0.038],
    [0.075, 0.001, 0.018, -0.033],
    [0.13, 0.29, 0.012, -0.011],
    [0.19, 0.67, 0.01, -0.004],
    [0.241, 1, 0.014, -0.011],
  ]
  for (const [r, t, w, z] of sections) {
    const x = t * fork,
      b = w * (sport ? 1.24 : 1),
      d = 0.029
    const section = [
      [-b + 0.003, 0],
      [b - 0.003, 0],
      [b, -0.003],
      [b * 0.85, -d + 0.003],
      [b * 0.65, -d],
      [-b * 0.65, -d],
      [-b * 0.85, -d + 0.003],
      [-b, -0.003],
    ]
    const base = positions.length / 3
    for (const [u, v] of section) positions.push(x + u, r, z + v)
    if (base)
      for (let i = 0; i < 8; i++) {
        const a = base + i,
          b = base + ((i + 1) % 8)
        indices.push(a - 8, b - 8, a, b - 8, b, a)
      }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((positions.length * 2) / 3), 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
function compound(id, rear, radius, width) {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 128
  const g = canvas.getContext('2d')
  g.fillStyle = id === 0 ? '#191a1b' : '#242423'
  g.fillRect(0, 0, 2048, 128)
  g.fillStyle = '#575754'
  g.font = 'bold 17px sans-serif'
  for (let i = 0; i < 2; i++) {
    const u = i * 1024
    g.fillText(
      'RADIAL   •   ' + Math.round(width * 100) + ' / ' + Math.round(radius * 200) + ' – 19     TUBELESS',
      u + 95,
      72,
    )
    g.font = 'italic 900 29px sans-serif'
    g.fillStyle = id === 0 ? '#57595a' : '#9e9a86'
    g.fillText('S L I C K   ' + ['C2', 'S1', 'M2'][id], u + 570, 77)
    g.font = 'bold 17px sans-serif'
    g.fillStyle = '#575754'
    for (let n = 0; n < 27; n++) g.fillRect(u + 739 + 3 * n, 57, n % 3 ? 1 : 2, 18)
  }
  g.fillStyle = rear ? '#e98c24' : '#ecd66a'
  g.beginPath()
  g.arc(30, 67, 6, 0, pi * 2)
  g.fill()
  const map = new T.CanvasTexture(canvas)
  map.wrapS = T.RepeatWrapping
  map.anisotropy = 8
  map.colorSpace = T.SRGBColorSpace
  const material = new T.MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: 0.00125,
    roughness: 0.71,
    side: T.DoubleSide,
  })
  const side = radius - 0.019
  const geo = ring([
    [0.232, -width],
    [side, -width],
    [radius - 0.006, -width + 0.008],
    [radius, -width + 0.028],
    [radius, -0.026],
    [radius - 0.003, -0.012],
    [side, 0.004],
    [side - 0.007, 0.007],
    [side - 0.009, 0.005],
    [side - 0.012, 0.007],
    [0.272, 0.01],
    [0.265, 0.008],
    [0.263, 0.005],
    [0.26, 0.007],
    [0.253, 0.003],
    [0.246, 0.002],
    [0.236, -0.007],
  ])
  const { uv, position: p } = geo.attributes
  for (let i = 0; i < uv.count; i++) {
    const r = Math.hypot(p.getX(i), p.getY(i))
    uv.setY(i, p.getZ(i) < -0.005 ? 0 : T.MathUtils.clamp((r - 0.257) / (radius - 0.275), 0, 1))
  }
  return new T.Mesh(geo, material)
}
// Keep a round tyre and a closed hub even when a car is only a few
// pixels tall. One draw call replaces the tread, hardware and caliper.
function distantWheel(radius, width, metal) {
  const outer = ring(
    [
      [0.001, -width],
      [radius - 0.015, -width],
      [radius, -width + 0.018],
      [radius, -0.017],
      [radius - 0.02, 0],
      [0.246, 0.004],
    ],
    24,
  )
  const lip = ring(
    [
      [0.246, 0.004],
      [0.228, 0.002],
      [0.222, -0.023],
    ],
    24,
  )
  const hub = ring(
    [
      [0.222, -0.023],
      [0.076, -0.023],
      [0.058, -0.014],
      [0, -0.014],
    ],
    24,
  )
  const g = mergeGeometries([tint(outer, 0x222225), tint(lip, metal), tint(hub, 0x3d3b39)])
  const m = new T.MeshStandardMaterial({
    roughness: 0.55,
    metalness: 0.18,
    vertexColors: true,
    side: T.DoubleSide,
  })
  const mesh = new T.Mesh(g, m)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
// A cast fixed caliper bridges both faces of the vented disc. Outboard
// cylinders and retainers stay on the knuckle while the disc and bell turn.
export function monobloc(disc, rear) {
  const parts = []
  const red = 0xc51f10,
    foot = -disc + 0.026,
    z = -0.064
  function block(x, y, depth, w, h, d, r, color) {
    parts.push(tint(new RoundedBoxGeometry(w, h, d, 2, r).translate(x, y, depth), color))
  }
  const count = rear ? 2 : 3
  const span = rear ? 0.129 : 0.17
  block(foot, 0, z, 0.058, span, 0.036, 0.012, red)
  block(foot, 0, -0.146, 0.053, span, 0.033, 0.01, 0x732119)
  for (const side of [-1, 1]) {
    const y = side * span * 0.39
    block(-disc - 0.007, y, -0.106, 0.02, 0.036, 0.113, 0.008, red)
    block(foot + 0.004, y, -0.087, 0.041, 0.035, 0.006, 0.002, 0x201e1c)
    parts.push(tint(turned(0.006, 0.009, z + 0.02, 8).translate(foot - 0.015, y, 0), 0xaeb4b9))
  }
  for (let i = 0; i < count; i++) {
    const y = (i - (count - 1) * 0.5) * 0.045
    parts.push(tint(turned(0.022, 0.031, z + 0.006).translate(foot + 0.009, y, 0), red))
    parts.push(tint(turned(0.014, 0.004, z + 0.022).translate(foot + 0.009, y, 0), 0xa3180d))
  }
  block(foot - 0.015, 0, z + 0.02, 0.009, 0.085, 0.006, 0.002, 0x3e3330)
  block(foot - 0.014, 0, z + 0.024, 0.004, 0.063, 0.003, 0.001, 0xb6b0a7)
  return mergeGeometries(parts)
}
function build(id, rear, radius, width) {
  const spin = new T.Group()
  spin.add(compound(id, rear, radius, width))
  const pieces = []
  const metal = [0x7d8184, 0x82858a, 0x535965][id]
  function add(g, c) {
    pieces.push(tint(g, c))
  }
  // Recessed barrel, rolled lip, two-piece ventilated rotor and bell.
  add(
    ring([
      [0.246, -width],
      [0.247, -0.017],
      [0.253, -0.003],
      [0.251, 0.002],
      [0.24, 0.004],
      [0.234, 0.001],
      [0.229, -0.012],
      [0.229, -width],
    ]),
    metal,
  )
  add(new T.TorusGeometry(0.244, 0.00175, 5, 80).translate(0, 0, 0.0045), 0xb5b9ba)
  const disc = rear ? 0.18 : 0.196
  add(
    ring([
      [disc - 0.001, -0.125],
      [disc, -0.121],
      ...(id === 0
        ? [
            [disc, -0.114],
            [disc - 0.014, -0.114],
            [disc - 0.014, -0.102],
            [disc, -0.102],
          ]
        : []),
      [disc, -0.094],
      [disc - 0.004, -0.091],
      [0.095, -0.091],
      [0.095, -0.104],
    ]),
    0x827d75,
  )
  if (id === 0) {
    // Forty-eight bridges leave air channels between the two friction faces.
    for (let i = 0; i < 48; i++) {
      const blade = new T.BoxGeometry(0.016, 0.004, 0.012).rotateZ(0.26)
      add(blade.translate(disc - 0.008, 0, -0.108).rotateZ((i * pi) / 24), 0x4e5053)
    }
    for (const r of [0.119, disc - 0.006, disc - 0.002]) {
      add(new T.TorusGeometry(r, 0.00068, 4, 80).translate(0, 0, -0.0908), 0x464546)
    }
  }
  add(turned(0.105, 0.044, -0.086, 48), 0x292a2b)
  add(turned(0.05, 0.024, -0.056), metal)
  for (let k = 0; k < 12; k++) {
    const a = (pi * k) / 6
    add(turned(0.006, 0.011, -0.085, 7).translate(0.106, 0, 0).rotateZ(a), 0xc0ad8e)
  }
  for (let i = 0; i < 28; i++)
    for (let j = 0; j < 4; j++) {
      const hole = new T.CircleGeometry(0.0036, 6)
      add(hole.translate(disc - 0.012 - 0.018 * j, 0, -0.0903).rotateZ(((i + j * 0.19) * pi) / 14), 0x16171a)
    }
  const count = [7, 10, 5][id]
  for (let i = 0; i < count; i++) {
    const a = (i * 2 * pi) / count
    const span = [0.035, 0, 0.061][id]
    for (const fork of span ? [-span, span] : [0]) add(spoke(fork, id !== 0).rotateZ(a), metal)
  }
  add(
    ring(
      [
        [0.065, -0.063],
        [0.068, -0.04],
        [0.06, -0.032],
        [0.038, -0.03],
        [0.031, -0.032],
        [0.031, -0.05],
      ],
      48,
    ),
    metal,
  )
  add(turned(0.034, 0.009, -0.028, 32), 0x1a1b1b)
  add(turned(0.028, 0.021, -0.016, 6), [0xb08050, 0x932314, 0xb1a58d][id])
  add(turned(0.017, 0.002, -0.005, 18), 0x161616)
  for (let i = 0; i < 5; i++)
    add(
      turned(0.007, 0.005, -0.029, 9)
        .translate(0.049, 0, 0)
        .rotateZ(pi * i * 0.4),
      0x181818,
    )
  add(turned(0.004, 0.012, 0.007, 8).translate(0.24, 0, 0), 0x141619)
  const finish = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.31,
    metalness: 0.69,
  })
  const metalwork = new T.Mesh(mergeGeometries(pieces), finish)
  metalwork.name = 'forged'
  spin.add(metalwork)
  const caliper = new T.Mesh(
    id === 0
      ? monobloc(disc, rear)
      : new RoundedBoxGeometry(0.066, 0.151, 0.068, 2, 0.017).translate(-disc + 0.019, 0, -0.09),
    new T.MeshStandardMaterial({
      vertexColors: id === 0,
      color: [0xffffff, 0xe6391d, 0xc58218][id],
      metalness: 0.31,
      roughness: 0.38,
    }),
  )
  caliper.rotation.z = 0.14
  for (const o of [caliper, ...spin.children]) o.receiveShadow = true
  spin.children[0].castShadow = true
  return { spin, caliper, far: distantWheel(radius, width, metal) }
}

export function runningGear(id, rear, side, radius, width) {
  const key = [id, rear, radius, width].join('/')
  if (!cache.has(key)) cache.set(key, build(id, rear, radius, width))
  const base = cache.get(key)
  const wheel = base.spin.clone(),
    brake = base.caliper.clone(),
    far = base.far.clone()
  for (const part of [wheel, brake, far]) {
    part.position.x = side * width * 0.5
    part.rotateOnWorldAxis(new T.Vector3(0, 1, 0), side * pi * 0.5)
  }
  if (side > 0 !== rear) brake.rotateZ(pi)
  return { wheel, brake, far }
}

// The hub position in ride.js is measured from the statically loaded car.
// Expand the unloaded tread once, then compress it against the road in wheel
// space. Change only this instance's tyre, never the rotating rim or the cache.
export function flexibleTyre(wheel, side, radius, width, sag) {
  const tyre = wheel.children[0]
  const g = (tyre.geometry = tyre.geometry.clone())
  const p = g.attributes.position
  p.setUsage(T.DynamicDrawUsage)
  const base = p.array.slice()
  for (let i = 0; i < base.length; i += 3) {
    const r = Math.hypot(base[i], base[i + 1])
    const expansion = (sag * T.MathUtils.smoothstep(r, 0.254, radius - 0.019)) / r
    base[i] *= 1 + expansion
    base[i + 1] *= 1 + expansion
  }
  g.computeBoundingSphere()
  g.boundingSphere.radius += sag + 0.02
  let lastAngle, lastCompression
  return (angle, hub, road, lift) => {
    const compression = T.MathUtils.clamp(sag + road - hub - lift, 0, 0.043)
    if (angle === lastAngle && compression === lastCompression) return
    lastAngle = angle
    lastCompression = compression
    const downX = -side * Math.sin(angle),
      downY = -Math.cos(angle)
    const extent = radius + sag - compression
    const out = p.array
    out.set(base)
    if (compression > 0)
      for (let i = 0; i < out.length; i += 3) {
        const h = base[i] * downX + base[i + 1] * downY
        if (h < extent - 0.08) continue
        const squeeze = Math.max(h - extent, 0)
        out[i] -= downX * squeeze
        out[i + 1] -= downY * squeeze
        // The rubber displaced by the flat contact patch bulges toward
        // both shoulders. Keep it off the bead and the metal lip.
        const shoulder = T.MathUtils.smoothstep(h, extent - 0.08, extent)
        const bead = T.MathUtils.smoothstep(Math.hypot(base[i], base[i + 1]), 0.257, 0.283)
        out[i + 2] +=
          0.46 * compression * shoulder * bead * T.MathUtils.clamp(1 + (2 * base[i + 2]) / width, -1, 1)
      }
    p.needsUpdate = true
  }
}

// The braking surface shares a draw call with the rim. Only the player's four
// private materials carry temperature because AI wheels do not simulate heat.
export function brakeGlow(celsius) {
  return 3.25 * T.MathUtils.smoothstep(celsius, 460, 940) ** 2
}
export function thermalRotor(wheel) {
  const mesh = wheel.getObjectByName('forged')
  const mat = (mesh.material = mesh.material.clone())
  const heat = { value: 0 }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.heat = heat
    shader.vertexShader =
      'varying vec3 hub;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n hub=position;')
    shader.fragmentShader =
      'varying vec3 hub; uniform float heat;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float r=length(hub.xy);
      if(hub.z<-.0908 && hub.z>-.0912 && r>.114 && r<.197){
        float fine=1.-smoothstep(.0003,.0013,fwidth(r));
        outgoingLight*=.95+fine*(.08*sin(r*4800.)+.06*sin(r*2242.));
      }
      if(heat>0. && hub.z<=-.0908 && hub.z>=-.126 && r<.197){
        float band=smoothstep(.103,.144,r);
        float turn=.86+.14*cos(r*872.);
        outgoingLight+=heat*turn*band*vec3(1.,.017+.054*heat,.002);
      }
      #include <opaque_fragment>
    `,
      )
  }
  return (celsius) => {
    heat.value = brakeGlow(celsius)
  }
}
