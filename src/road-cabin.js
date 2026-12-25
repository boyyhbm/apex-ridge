import * as T from 'three'
import { texture } from './car.js'
import { frame, length, activeTrack } from './race.js'

// Authoring coordinates in metres, relative to the neutral driver eye.
// Section curves are estimated from the C4S interior view in the report.
function rail(section, steps, place) {
  const shape = new T.CatmullRomCurve3(section.map(([x, y]) => new T.Vector3(x, y, 0)))
  const geo = new T.PlaneGeometry(1, 1, steps, 32)
  const { position, uv } = geo.attributes
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i)
    const { x, y } = shape.getPointAt(v)
    position.setXYZ(i, ...place(u, x, y))
  }
  geo.computeVertexNormals()
  return geo
}
export function sideTrim(side) {
  // Wider foot, recessed weather strip, radiused return against the glass.
  return rail(
    [
      [-0.066, -0.031],
      [-0.062, -0.018],
      [-0.053, -0.017],
      [-0.045, 0.002],
      [-0.029, 0.015],
      [0.008, 0.021],
      [0.04, 0.018],
      [0.053, 0.009],
      [0.055, -0.002],
      [0.064, -0.011],
      [0.063, -0.032],
    ],
    40,
    (t, x, h) => {
      const y = -0.204 + 0.554 * t
      const width = 0.7 + 0.48 * (1 - t) ** 4 + 0.2 * t * t
      const dx = 0.49 - 0.145 * t + 0.014 * Math.sin(Math.PI * t)
      return [
        side < 0 ? -dx + x * width : 0.55 + dx - x * width,
        y - h * 0.6,
        -0.971 + 0.64 * t + 0.018 * Math.sin(Math.PI * t) + h * 0.8,
      ]
    },
  )
}
export function binnacleCover() {
  // The rolled front edge follows the tach brow, then sinks into the dash.
  return rail(
    [
      [0.003, -0.012],
      [0.009, -0.005],
      [0.009, 0.003],
      [-0.002, 0.008],
      [-0.024, 0.008],
      [-0.086, 0.006],
      [-0.14, -0.013],
      [-0.19, -0.049],
      [-0.226, -0.103],
    ],
    64,
    (u, z, h) => {
      const t = 2 * u - 1
      return [0.225 * t, -0.056 - 0.045 * t * t - 0.024 * t ** 10 + h, -0.59 + 0.01 * t * t + z]
    },
  )
}

function clockFace() {
  return texture(
    (g, w) => {
      g.translate(w / 2, w / 2)
      g.fillStyle = '#121519'
      g.fillRect(-128, -128, 256, 256)
      g.strokeStyle = g.fillStyle = '#f8f6ec'
      g.font = '20px Arial'
      g.textAlign = 'center'
      for (let i = 0; i < 60; i++) {
        const a = (i * Math.PI) / 30,
          x = Math.sin(a),
          y = -Math.cos(a)
        g.beginPath()
        g.moveTo(117 * x, 117 * y)
        const r = i % 5 ? 111 : 101
        g.lineTo(r * x, r * y)
        g.lineWidth = i % 5 ? 1.5 : 3
        g.stroke()
        if (!(i % 5)) g.fillText(String(i || 60), 82 * x, 82 * y + 7)
      }
    },
    256,
    256,
  )
}

function navDisplay(road, add) {
  const map = texture(() => {}, 512, 224)
  map.anisotropy = 8
  const mat = new T.MeshStandardMaterial({
    color: 0x1e2025,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.55,
    roughness: 0.18,
  })
  const glass = new T.PlaneGeometry(0.2, 0.079)
  add(road, glass, mat, 0.351, -0.221, -0.514, -0.085)
  const g = map.image.getContext('2d')
  let track, project, path, previous
  return (car) => {
    const station = Math.floor(car.s / 10)
    if (track !== activeTrack) {
      track = activeTrack
      const points = Array.from({ length: 400 }, (_, i) => frame((i * length) / 400).p)
      const bounds = new T.Box3().setFromPoints(points)
      const centre = bounds.getCenter(new T.Vector3())
      const size = bounds.getSize(new T.Vector3())
      const k = Math.min(210 / size.x, 163 / size.z)
      project = (p) => [138 + (p.x - centre.x) * k, 116 + (p.z - centre.z) * k]
      path = new Path2D()
      for (const p of points) path.lineTo(...project(p))
      path.closePath()
      previous = null
    }
    if (previous === station) return
    previous = station
    g.fillStyle = '#11161b'
    g.fillRect(0, 0, 512, 224)
    g.fillStyle = '#1f262e'
    g.fillRect(5, 5, 259, 214)
    g.strokeStyle = '#c7c9ce'
    g.lineWidth = 4
    g.stroke(path)
    g.fillStyle = '#f14a29'
    g.beginPath()
    g.arc(...project(frame(station * 10).p), 10, 0, 2 * Math.PI)
    g.fill()
    g.fillStyle = '#bbc2cb'
    g.font = '17px Arial'
    g.fillText('TRACK', 281, 55)
    g.font = '21px Arial'
    g.fillStyle = '#f2f1e8'
    g.fillText(track.name, 281, 94, 219)
    const sector = track.sectors?.findLast(([s]) => s <= car.s)?.[1]
    if (sector) g.fillText(sector, 281, 165, 218)
    map.needsUpdate = true
  }
}

export function roadCabin({ road, add, box, knob, pipe, steel, leather, black, fleece, anodized }) {
  for (const s of [-1, 1]) add(road, sideTrim(s), fleece)
  add(road, binnacleCover(), leather)
  // Cloth headliner rolls down into the upper windshield seal. The windscreen
  // reflection uses the same opaque shell as the primary camera.
  add(
    road,
    rail(
      [
        [-0.12, 0.071],
        [-0.068, 0.022],
        [-0.043, 0.005],
        [-0.025, -0.002],
        [0.006, 0.002],
        [0.049, 0.008],
        [0.162, 0.034],
      ],
      48,
      (t, z, h) => [
        -0.535 + 1.55 * t,
        0.252 - 0.035 * (2 * t - 1) ** 4 + h,
        -0.601 + z + 0.041 * (2 * t - 1) ** 2,
      ],
    ),
    fleece,
  )
  const seal = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    seal.push([-0.535 + 1.55 * t, 0.249 - 0.035 * (2 * t - 1) ** 4, -0.625 + 0.041 * (2 * t - 1) ** 2])
  }
  pipe(road, black, 0.004, seal)
  // Upholstered reveal above the door speaker, running into the mirror foot.
  pipe(road, leather, 0.019, [
    [-0.489, -0.159, -0.878],
    [-0.472, -0.142, -0.72],
    [-0.482, -0.129, -0.467],
    [-0.486, -0.122, -0.16],
  ])
  pipe(road, steel, 0.0025, [
    [-0.47, -0.172, -0.86],
    [-0.451, -0.159, -0.72],
    [-0.461, -0.146, -0.467],
    [-0.465, -0.139, -0.16],
  ])
  const lip = steel.clone()
  lip.color.setHex(0xb7bdbe)
  lip.roughness = 0.42
  // Continuous padded lower instrument shelf and brushed strip.
  const fascia = [
    [0.003, -0.01],
    [0.021, -0.009],
    [0.026, -0.004],
    [0.025, 0.003],
    [0.018, 0.006],
    [-0.002, 0.006],
  ]
  const section = (u, z, h) => [
    -0.498 + u * 1.52,
    -0.284 + h,
    -0.54 + z + 0.027 * (u - 0.48) ** 2 - 0.034 * (2 * u - 1) ** 12,
  ]
  add(road, rail(fascia, 48, section), lip)
  add(
    road,
    rail(
      [
        [-0.04, -0.09],
        [0.015, -0.03],
        [0.022, -0.012],
        [0.017, -0.008],
        [-0.03, -0.008],
      ],
      48,
      section,
    ),
    leather,
  )
  add(
    road,
    rail(
      [
        [-0.05, -0.005],
        [0.007, -0.004],
        [0.013, 0.003],
        [0.007, 0.085],
        [-0.025, 0.099],
      ],
      48,
      section,
    ),
    black,
  )
  // Instrument pod above centre louvers. Seconds hand tracks lap time.
  const x = 0.344,
    y = -0.096,
    z = -0.797
  add(road, new T.SphereGeometry(1, 40, 24).scale(0.047, 0.048, 0.095), leather, x, y - 0.006, z - 0.071)
  // Raised pod with an uninterrupted arched leather cowl, supported
  // on the dash. Separate glass surround and the recessed face.
  const shroud = new T.CylinderGeometry(0.047, 0.051, 0.094, 64, 1, true, -Math.PI * 0.5, Math.PI)
  shroud.rotateX(-Math.PI * 0.5)
  add(road, shroud, leather, x, y, z - 0.029)
  box(road, leather, x, y - 0.038, z - 0.024, 0.103, 0.044, 0.087, 0.014)
  knob(road, black, x, y, z, 0.041, 0.045)
  add(road, new T.TorusGeometry(0.04, 0.002, 8, 64), lip, x, y, z + 0.022)
  add(road, new T.CircleGeometry(0.038, 64), new T.MeshBasicMaterial({ map: clockFace() }), x, y, z + 0.023)
  const arm = new T.Group()
  arm.position.set(x, y, z + 0.024)
  road.add(arm)
  box(arm, new T.MeshBasicMaterial({ color: 0xf0f0ec }), 0, 0.01, 0, 0.0016, 0.046, 0.001, 0)
  knob(road, steel, x, y, z + 0.025, 0.0033, 0.003)
  // Trapezoidal side vents, five separate slats, recessed lever.
  for (const side of [-1, 1]) {
    const x = side < 0 ? -0.315 : 0.861
    box(road, black, x, -0.229, -0.53, 0.145, 0.081, 0.027, 0.014)
    for (let j = 0; j < 5; j++) {
      const w = 0.12 - 0.006 * j
      box(road, anodized, x - 0.003 * j * side, -0.26 + 0.014 * j, -0.515, w, 0.0037, 0.011, 0.001, -0.24)
    }
    box(road, lip, x, -0.232, -0.506, 0.032, 0.006, 0.009, 0.002)
    pipe(road, steel, 0.002, [
      [x - 0.069 * side, -0.266, -0.514],
      [x - 0.069 * side, -0.202, -0.514],
      [x + 0.033 * side, -0.2, -0.514],
      [x + 0.067 * side, -0.265, -0.514],
    ])
  }
  // Continue the dark instrument strip across the dash. The glass sits
  // inside the rolled lip below the top pad rather than on a tablet stand.
  box(road, anodized, 0.353, -0.226, -0.546, 0.254, 0.104, 0.037, 0.009, -0.085)
  box(road, black, 0.353, -0.222, -0.532, 0.249, 0.098, 0.028, 0.007, -0.085)
  box(road, leather, 0.374, -0.167, -0.545, 0.31, 0.021, 0.055, 0.009, -0.07)
  box(road, anodized, 0.372, -0.178, -0.524, 0.295, 0.004, 0.014, 0.001)
  for (const knobX of [0.238, 0.469]) {
    knob(road, black, knobX, -0.251, -0.513, 0.0085, 0.016)
    add(road, new T.TorusGeometry(0.0075, 0.0009, 8, 36), lip, knobX, -0.251, -0.504)
  }
  // Two rows sunk into the front face of the rolled instrument cowl.
  const thread = leather.clone()
  thread.color.setHex(0x95816f)
  thread.map = thread.normalMap = thread.roughnessMap = null
  for (let i = -35; i <= 35; i++) {
    const u = i / 36,
      x = 0.225 * u
    const y = -0.052 - 0.045 * u * u - 0.024 * u ** 10
    const slope = Math.atan((-0.09 * u - 0.24 * u ** 9) / 0.225)
    for (const offset of [0, 0.0036]) {
      box(road, thread, x, y - offset, -0.58 + 0.01 * u * u, 0.0043, 0.00072, 0.0009, 0, 0, 0, slope)
    }
  }
  // A-pillar seals. Follow the actual pillar sweep at the glass edge.
  for (const side of [-1, 1]) {
    const strip = []
    for (let i = 0; i <= 24; i++) {
      const u = i / 24
      const w = 0.7 + 0.48 * (1 - u) ** 4 + 0.2 * u * u
      const r = 0.49 - 0.145 * u + 0.014 * Math.sin(Math.PI * u) - 0.062 * w
      strip.push([
        side < 0 ? -r : 0.55 + r,
        -0.2 + 0.554 * u,
        -0.965 + 0.64 * u + 0.018 * Math.sin(Math.PI * u),
      ])
    }
    pipe(road, black, 0.0055, strip)
  }
  const drawMap = navDisplay(road, add)
  for (let i = -2; i <= 2; i++) {
    const x = 0.343 + i * 0.032
    box(road, black, x, -0.306, -0.509, 0.031, 0.023, 0.027, 0.004, -0.18)
    box(road, anodized, x, -0.305, -0.495, 0.029, 0.017, 0.007, 0.002, -0.18)
    box(road, lip, x, -0.307, -0.491, 0.014, 0.0013, 0.001, 0.0004)
  }
  return (car, elapsed) => {
    arm.rotation.z = (-Math.PI * elapsed) / 30
    drawMap(car)
  }
}
