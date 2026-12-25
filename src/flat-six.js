import * as T from 'three'
import { texture } from './car.js'

// Unbranded 992 layout. Distances are in the same camera-space metres as
// the existing hands. Static scale prints and dynamic readouts are separate.
const pi = Math.PI
const sweep = (t) => pi * (0.74 + 1.52 * t)
function scale(kind) {
  return texture(
    (g, w, h) => {
      g.translate(w / 2, h / 2)
      const shade = g.createLinearGradient(0, -256, 0, 256)
      shade.addColorStop(0, '#2d323a')
      shade.addColorStop(0.55, '#121418')
      shade.addColorStop(1, '#080a0d')
      g.fillStyle = shade
      g.fillRect(-256, -256, 512, 512)
      const n = kind === 0 ? 45 : kind === -1 ? 32 : kind === 1 ? 10 : 12
      const major = kind === 0 ? 5 : kind === -1 ? 4 : kind === 1 ? 5 : 3
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = 'bold 43px Arial'
      const text =
        kind === 0
          ? '1/min × 1000'
          : kind === -1
            ? 'km/h'
            : kind === 1
              ? 'FUEL'
              : kind === 2
                ? 'LAP'
                : 'BRAKE'
      for (let i = 0; i <= n; i++) {
        const a = sweep(i / n),
          x = Math.cos(a),
          y = Math.sin(a)
        g.strokeStyle = i > 37 ? '#ff3e23' : '#ece9e1'
        g.lineWidth = i % major ? 3 : 7
        g.beginPath()
        g.moveTo(x * 235, y * 235)
        const stop = i % major ? 220 : 205
        g.lineTo(x * stop, y * stop)
        g.stroke()
        if (kind === 0 && i >= 38) {
          g.strokeStyle = '#e12216'
          g.lineWidth = 14
          g.beginPath()
          g.arc(0, 0, 244, a - sweep(1 / n) + sweep(0), a)
          g.stroke()
        }
        if (!(i % major) && Math.abs(kind) <= 1) {
          g.fillStyle = '#fffcf4'
          g.fillText(
            kind === 1 ? ['0', '½', '1'][i / 5] : String(kind === 0 ? i / 5 : i * 10),
            x * 170,
            y * 170,
          )
        }
      }
      g.fillStyle = '#e0e1e4'
      g.font = 'bold 23px Arial'
      g.fillText(text, 0, -80)
    },
    512,
    512,
  )
}

export function flatSix({ steering, cluster, add, box, knob, pipe, black, steel, rubber, anodized }) {
  const wheel = new T.Group()
  steering.add(wheel)
  const hide = rubber.clone()
  hide.color.setHex(0x303137)
  hide.roughness = 0.53
  hide.normalScale.set(0.27, 0.27)
  const alloy = steel.clone()
  alloy.color.setHex(0xbabdc0)
  alloy.roughness = 0.35
  // Oval-section leather with thumb swells on the inside, fading into the upper rim.
  const hoop = new T.PlaneGeometry(1, 1, 128, 24)
  const { position, uv } = hoop.attributes
  for (let i = 0; i < position.count; i++) {
    const a = uv.getX(i) * 2 * pi,
      b = uv.getY(i) * 2 * pi
    const pad = Math.exp(-((Math.sin(a) - 0.28) ** 2) / 0.022)
    const r = 0.166 + (0.0165 + 0.0045 * pad) * Math.cos(b) - 0.004 * pad
    position.setXYZ(i, r * Math.cos(a), r * Math.sin(a), (0.02 + 0.003 * pad) * Math.sin(b))
    uv.setXY(i, a * 1.7, b * 0.23)
  }
  hoop.computeVertexNormals()
  add(wheel, hoop, hide)
  for (const s of [-1, 1]) {
    for (const a of [0.61, -0.77]) {
      const x = s * Math.cos(a),
        y = Math.sin(a)
      add(
        wheel,
        new T.TorusGeometry(0.017, 0.0009, 6, 36).scale(1, 1.2, 1),
        black,
        0.166 * x,
        0.166 * y,
        0,
        pi / 2,
        0,
        Math.atan2(y, x),
      )
    }
    // Brushed paddle behind the stalk. Recessed rollers and paired thumb switches.
    box(wheel, alloy, s * 0.108, 0.004, -0.048, 0.033, 0.107, 0.008, 0.004, 0, 0.32 * s, -0.15 * s)
    box(wheel, hide, s * 0.094, 0.005, -0.011, 0.108, 0.053, 0.041, 0.013, 0, 0, s * 0.088)
    box(wheel, alloy, s * 0.09, 0.005, 0.009, 0.088, 0.041, 0.009, 0.004, 0, 0, s * 0.088)
    box(wheel, black, s * 0.09, 0.005, 0.013, 0.082, 0.036, 0.009, 0.004, 0, 0, s * 0.088)
    for (const x of [0.074, 0.103]) {
      box(wheel, anodized, s * x, 0.006, 0.018, 0.022, 0.021, 0.005, 0.002)
      for (const y of [-0.001, 0.012]) box(wheel, alloy, s * x, y, 0.021, 0.006, 0.001, 0.001, 0)
    }
    add(wheel, new T.CylinderGeometry(0.005, 0.005, 0.018, 20), steel, s * 0.074, 0.006, 0.022, 0, 0, pi / 2)
    for (let k = -4; k <= 4; k++)
      add(
        wheel,
        new T.TorusGeometry(0.005, 0.00055, 5, 16),
        black,
        s * 0.074 + 0.0018 * k,
        0.006,
        0.022,
        0,
        pi / 2,
      )
    box(wheel, black, s * 0.025, -0.093, -0.012, 0.014, 0.124, 0.021, 0.005, 0, 0, -s * 0.145)
    box(wheel, alloy, s * 0.018, -0.093, -0.002, 0.003, 0.121, 0.005, 0.001, 0, 0, -s * 0.145)
  }
  for (const [r, z, d, m] of [
    [0.06, -0.01, 0.058, black],
    [0.058, 0.014, 0.024, hide],
    [0.048, 0.026, 0.004, black],
    [0.045, 0.028, 0.004, alloy],
    [0.043, 0.031, 0.005, hide],
  ]) {
    add(wheel, new T.CylinderGeometry(r * 0.96, r, d, 72), m, 0, 0, z, pi / 2)
  }
  add(wheel, new T.TorusGeometry(0.052, 0.00065, 6, 72), anodized, 0, 0, 0.026)
  // The horn switch is moulded with a concave outer shoulder.
  const pad = new T.LatheGeometry(
    [
      [0, 0.037],
      [0.022, 0.0362],
      [0.032, 0.035],
      [0.039, 0.0346],
      [0.041, 0.0337],
      [0.042, 0.031],
    ].map(([r, z]) => new T.Vector2(r, z)),
    72,
  )
  // The lathe's default longitudinal UV collapses into a spoke at the axis.
  // Cut the leather from one flat piece before bending its outer shoulder.
  const padXYZ = pad.attributes.position
  for (let i = 0; i < padXYZ.count; i++) {
    pad.attributes.uv.setXY(i, 0.97 + 5 * padXYZ.getX(i), 0.5 - 9.6 * padXYZ.getZ(i))
  }
  add(wheel, pad, hide, 0, 0, 0, pi / 2)
  for (const s of [-1, 1]) {
    pipe(wheel, anodized, 0.00064, [
      [0.032 * s, 0.0005, 0.035],
      [0.035 * s, 0.0005, 0.035],
      [0.037 * s, 0.002, 0.035],
      [0.037 * s, -0.002, 0.035],
      [0.035 * s, -0.0005, 0.035],
      [0.032 * s, -0.0005, 0.035],
    ])
  }
  // Recessed central tachometer and two pairs of smaller auxiliary instruments.
  const needles = []
  const needle = new T.MeshBasicMaterial({ color: 0xff4326 })
  const y = -0.128
  box(cluster, black, 0, y, -0.624, 0.446, 0.113, 0.063, 0.029)
  const brow = []
  for (let j = -12; j <= 12; j++) {
    const t = j / 12
    brow.push([0.222 * t, y + 0.072 - 0.045 * t * t - 0.024 * t ** 10, -0.59 + 0.01 * t * t])
  }
  pipe(cluster, hide, 0.007, brow)
  for (let i = -2; i <= 2; i++) {
    const r = [0.062, 0.047, 0.034][Math.abs(i)],
      x = Math.sign(i) * [0, 0.108, 0.187][Math.abs(i)],
      cy = y - 0.006 * Math.abs(i),
      z = -0.579 - 0.004 * Math.abs(i)
    add(cluster, new T.CylinderGeometry(r + 0.005, r + 0.006, 0.021, 64), black, x, cy, z - 0.011, pi / 2)
    add(cluster, new T.TorusGeometry(r, 0.0017, 8, 64), alloy, x, cy, z + 0.0002)
    add(
      cluster,
      new T.CircleGeometry(r, 64),
      new T.MeshBasicMaterial({ map: scale(i), toneMapped: false }),
      x,
      cy,
      z,
    )
    const pivot = new T.Group()
    pivot.position.set(x, cy, z + 0.001)
    cluster.add(pivot)
    needles.push(pivot)
    box(pivot, needle, 0.39 * r, 0, 0, 0.99 * r, 0.003, 0.001, 0)
    knob(cluster, steel, x, cy, z + 0.002, 0.005, 0.002)
  }
  const screen = texture(() => {}, 256, 96)
  screen.generateMipmaps = false
  screen.minFilter = T.LinearFilter
  add(
    cluster,
    new T.PlaneGeometry(0.074, 0.028),
    new T.MeshBasicMaterial({ map: screen, toneMapped: false }),
    0,
    y - 0.023,
    -0.575,
  )
  let last
  return {
    wheel,
    hide,
    update(c, rev, lapTime) {
      const speed = Math.round(c.v * 3.6),
        gear = c.reverse ? 'R' : c.ratio
      const values = [c.brake, speed / 320, rev / 9000, c.fuel / 66, (lapTime % 60) / 60]
      needles.forEach((pivot, i) => (pivot.rotation.z = -sweep(T.MathUtils.clamp(values[i], 0, 1))))
      const key = speed + '/' + gear
      if (key === last) return
      last = key
      const g = screen.image.getContext('2d')
      g.fillStyle = '#111318'
      g.fillRect(0, 0, 256, 96)
      g.textAlign = 'center'
      g.font = 'bold 72px Arial'
      g.fillStyle = '#f8fbff'
      g.fillText(speed, 105, 66)
      g.font = 'bold 25px Arial'
      g.fillText('km/h', 105, 91)
      g.font = 'bold 58px Arial'
      g.fillStyle = '#ff5634'
      g.fillText(gear, 211, 60)
      screen.needsUpdate = true
    },
  }
}
