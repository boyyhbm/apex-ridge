import * as T from 'three'
import { Workshop, mesh, geometry, v, cos, sin, PI, tau, standard, sequence } from './fabric.js'
const clamp = T.MathUtils.clamp
function noise(x, z) {
  const a = Math.floor(x),
    b = Math.floor(z),
    f = (x, z) => (Math.sin(x * 17.53 + z * 79.52) * 4563) % 1
  const u = x - a,
    l = z - b,
    m = u * u * (3 - 2 * u),
    n = l * l * (3 - 2 * l)
  return (1 - n) * ((1 - m) * f(a, b) + m * f(a + 1, b)) + n * ((1 - m) * f(a, b + 1) + m * f(a + 1, b + 1))
}
function height(x, z) {
  const d = Math.hypot(x, z * 0.93),
    h = Math.max(0, d - 163) * (0.52 + 0.54 * Math.min(1, (Math.abs(x) / Math.max(1, d)) * 2.65))
  const peak = 0.41 + 0.35 * cos(Math.atan2(x, -z) * 6) + 0.26 * sin(x * 0.016 - z * 0.013)
  // The park drains into a low central valley. Incise the distant crests into
  // tilted strata above the conifer belt instead of rounding off each peak.
  const rock = Math.max(0, d - 480)
  const strata = x * 0.0071 + z * 0.0026 + 0.34 * noise(x * 0.012, z * 0.009)
  const spine = Math.pow(1 - Math.abs(sin(strata)), 2.3)
  const scree = 1 - Math.abs(noise(x * 0.041 + z * 0.009, z * 0.024))
  return (
    -0.13 +
    h *
      (0.031 +
        peak * 0.079 +
        noise(x * 0.007, z * 0.007) * 0.067 +
        noise(x * 0.012, z * 0.012) * 0.032 +
        noise(x * 0.03, z * 0.03) * 0.04 +
        noise(x * 0.084, z * 0.084) * 0.015) +
    rock * (0.002 + 0.034 * spine + 0.021 * scree + 0.019 * noise(x * 0.059, z * 0.042))
  )
}
function mountains(c) {
  const p = [],
    uv = [],
    indices = [],
    colors = [],
    cols = c.level < 2 ? 380 : 720,
    rows = 98
  const a = new T.Color(),
    b = new T.Color()
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i < cols; i++) {
      const r = 126 + 3 * j + 0.099 * j * j,
        x = sin((i * tau) / cols) * r,
        z = cos((i * tau) / cols) * r,
        y = height(x, z)
      p.push(x, y, z)
      uv.push(x * 0.019, z * 0.019)
      a.set(0x44643f).lerp(b.set(0x948959), 0.25 + 0.23 * noise(x * 0.03, z * 0.03))
      if (r < 620) {
        const windrow = noise(x * 0.082, z * 0.069)
        const canopy = noise(x * 0.21, z * 0.21)
        a.multiplyScalar(0.63 + 0.18 * windrow + 0.29 * canopy)
      }
      if (r > 510) a.lerp(b.set(0x565e72), clamp((r - 510) / 230, 0, 1))
      a.lerp(
        b.setRGB(2.95, 3.2, 3.43),
        clamp((y - 96 + 23 * noise(x * 0.026, z * 0.032) + 19 * noise(x * 0.087, z * 0.063)) / 18, 0, 1),
      )
      colors.push(a.r, a.g, a.b)
      const k = j * cols + i,
        l = j * cols + ((i + 1) % cols)
      if (j) indices.push(k - cols, k, l - cols, l - cols, k, l)
    }
  mesh(
    c.scene,
    geometry(p, uv, indices, colors),
    standard(0xffffff, 0, 1, { map: c.tex.alpine, vertexColors: true }),
    false,
    false,
  )
  c.tex.alpine.wrapS = c.tex.alpine.wrapT = T.RepeatWrapping
  const g = new T.PlaneGeometry(262, 272, 1, 1)
  g.rotateX(-PI / 2)
  const u = g.attributes.uv
  for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 262, u.getY(i) * 272)
  const lawn = mesh(c.scene, g, c.m.grass, false)
  lawn.position.y = -0.088
}
function path(coords, closed = true) {
  const curve = new T.CatmullRomCurve3(
    coords.map(([x, z]) => v(x, 0, z)),
    closed,
  )
  curve.arcLengthDivisions = 1200
  const L = curve.getLength()
  const at = (s, d = 0, h = 0) => {
    s = closed ? ((s % L) + L) % L : clamp(s, 0, L)
    const p = curve.getPointAt(s / L),
      t = curve.getTangentAt(s / L)
    return [p.x + d * t.z, h, p.z - d * t.x]
  }
  return { at, L, curve }
}
function ribbon(w, r, key, a, b, y, s = 0, end = r.L, step = 2) {
  for (let q = s; q < end - 0.001; q += step) {
    const n = Math.min(end, q + step)
    w.face(key, r.at(q, a, y), r.at(n, a, y), r.at(n, b, y), r.at(q, b, y), [a, q, a, n, b, n, b, q])
  }
}
export function grounds(c) {
  mountains(c)
  const w = new Workshop(c.scene, c.m)
  const r = path([
    [-14, 99],
    [-30, 68],
    [-72, 39],
    [-78, 12],
    [-59, -31],
    [-76, -63],
    [-58, -73],
    [-6, -66],
    [57, -58],
    [93, -67],
    [116, -39],
    [106, -4],
    [86, 27],
    [80, 67],
    [50, 88],
    [4, 110],
  ])
  const road = path(
    [
      [1, 42],
      [-24, 34],
      [-43, 9],
      [-39, -13],
      [-24, -35],
      [9, -42],
      [35, -26],
      [44, 1],
      [33, 24],
      [1, 42],
    ],
    false,
  )
  c.track = r
  c.road = road
  const exclude = (road, width) => {
    const P = road.curve.getSpacedPoints(Math.ceil(road.L / 2))
    return (x, z) => P.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < width * width)
  }
  const circuit = exclude(r, 10.7),
    lane = exclude(road, 5.1)
  const plant = c.plant
  c.plant = (g, x, z, h, ...more) => {
    const [u, , t] = g.world(x, z)
    if (
      Math.abs(u) < 140 &&
      Math.abs(t) < 125 &&
      (circuit(u, t) ||
        lane(u, t) ||
        (Math.abs(u) < 7 && t > 33) ||
        (Math.abs(t - 24 + 0.51 * (-44 - u)) < 7 && u < -25 && u > -60))
    )
      return
    plant(g, x, z, h, ...more)
  }
  const accent = standard(0xe9a268, 0.03, 0.6, { emissive: 0xff3605 })
  c.apex = accent
  // Section follows the Frenet frame. Asphalt, flush edge paint, kerb, barrier
  // and runoff use a common arc-length parametrisation.
  ribbon(w, r, 'apron', -9.2, 9.2, -0.045)
  ribbon(w, r, 'road', -6.65, 6.65, 0.002)
  ribbon(w, road, 'apron', -3.85, 3.85, 0.004)
  for (let s = 0; s < road.L; s += 5.5) ribbon(w, road, 'white', -0.066, 0.066, 0.028, s, s + 2.35)
  for (const side of [-1, 1]) {
    const off = (x) => x * side
    ribbon(w, r, 'white', off(6.11) - 0.11, off(6.11) + 0.11, 0.03)
    ribbon(w, road, 'curb', off(3.84) - 0.14, off(3.84) + 0.14, 0.074)
    for (let j = 0; j < r.L; j += 2.9) {
      const p = r.at(j, off(8.76)),
        n = Math.min(j + 2.9, r.L)
      const curve = Math.abs(r.curve.getTangentAt(j / r.L).dot(r.curve.getTangentAt(n / r.L))) < 0.9992
      if (curve || p[0] < -21) {
        ribbon(
          w,
          r,
          Math.round(j / 2.9) % 2 === 0 ? 'red' : 'white',
          off(6.7) - 0.46,
          off(6.7) + 0.46,
          0.06,
          j,
          n,
          1.45,
        )
        if (p[0] < -50 && p[2] < 30) ribbon(w, r, accent, off(7.3) - 0.1, off(7.3) + 0.1, 0.08, j, n)
      }
      if (p[2] > -79 && p[2] < -50 && Math.abs(p[0]) < 52) continue
      for (const y of [0.35, 0.66, 0.97])
        w.face(
          'steel',
          r.at(j, off(8.7), y - 0.125),
          r.at(n, off(8.7), y - 0.125),
          r.at(n, off(8.7), y + 0.125),
          r.at(j, off(8.7), y + 0.125),
        )
      w.box('truss', p[0], 0.48, p[2], 0.14, 1.12, 0.14)
    }
  }
  c.m.steel.side = T.DoubleSide
  for (const [x, z, u, d] of [
    [0, 64, 8, 43],
    [-49, 9, 21, 7],
    [59, 16, 35, 19],
    [61, -27, 34, 14],
    [59, 5, 7, 21],
    [14, -82, 117, 13],
    [37, 32, 8, 18],
    [0, 79, 32, 12],
  ]) {
    w.box('apron', x, -0.05, z, u, 0.12, d)
  }
  for (let i = -6; i <= 6; i++) {
    const h = i * 8
    w.box('concrete', h, 2.18, -84 + h * 0.125, 7.88, 4.32, 8)
    w.box('thin', h, 1.7, -79.94 + h * 0.125, 7.37, 3.38, 0.22)
    w.box(i % 3 ? 'roof' : 'red', h, 4.47, -84 + h * 0.125, 7.99, 0.41, 9.4)
    w.box('lamp', h, 3.66, -79.72 + h * 0.125, 7.68, 0.17, 0.22)
  }
  for (const s of [-1, 1]) {
    w.box('curb', s * 4, 0.08, 58, 0.21, 0.159, 31)
    w.box('curb', s * 5.34, 0.01, 58, 2.52, 0.07, 31)
    w.box('hedge', s * 7, 0.39, 58, 1.09, 0.77, 30)
    for (let i = 0; i < 5; i++) {
      const x = s * 5.49,
        z = 46 + 6 * i
      lamp(x, z, 3.66, 0)
      w.box('white', s * 0.1, 0.052, z, 0.11, 0.016, 2.9)
    }
  }
  for (const s of [-1, 1])
    for (let i = -4; i <= 4; i++) {
      w.box('white', i * 3.1, 0.052, 79 + s * 2.7, 0.065, 0.028, 3)
      if ((i + s) % 3) c.car(w, i * 3.1 + 1.48, 79 + s * 3, s > 0 ? PI : 0, 0.076)
    }
  for (const x of [-15, 15])
    for (let i = 0; i < 4; i++) {
      const z = 42 + i * 6
      w.box('curb', x, 0.13, z, 5.4, 0.36, 4.4)
      w.box('hedge', x, 0.49, z, 5.15, 0.42, 4.14)
      w.spot(x, z, 9, 7, 0.068)
    }
  // Painted grid boxes, kerb joint lines and pit lane apron.
  for (let i = 0; i < 8; i++) {
    const x = -60 + i * 7.9,
      z = -72.8 + i * 1.04
    w.box('apron', x, 0.015, z, 7.99, 0.052, 6, -0.13)
    w.box('white', x, 0.052, z, 0.084, 0.018, 5.8, -0.13)
  }
  for (let i = 0; i < 8; i++) {
    const z = 5 + i * 2.7
    w.box('white', 71, 0.054, z, 2.1, 0.021, 0.13)
  }
  const rand = sequence(148)
  for (const z of [-27, 16])
    for (let i = -5; i <= 5; i++) {
      const x = 58 + i * 3.1
      for (const s of [-1, 1]) {
        w.box('white', x - 1.55, 0.048, z + s * 5.5, 0.076, 0.02, 5)
        if (rand() > 0.36 && Math.abs(x - 59) > 3.4 && x > 46)
          c.car(w, x, z + s * 5.5, s > 0 ? 0.02 : PI, 0.029)
      }
    }
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) w.box('white', s * (4.59 + i * 0.68), 0.054, 42, 0.35, 0.03, 4.3)
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * tau
    const p = road.at((road.L * i) / 18, 4.52)
    lamp(p[0], p[2], 6.1, a)
  }
  for (let s = 0; s < r.L; s += 38) {
    const p = r.at(s, 10.36)
    lamp(p[0], p[2], 11, 0)
  }
  function lamp(x, z, h, a) {
    w.beam('truss', [x, 0, z], [x, h, z], 0.104, 6, 0.067)
    w.box('steel', x, h, z, 1.6, 0.18, 0.65, a)
    w.box('lamp', x, h - 0.116, z, 1.56, 0.075, 0.61, a)
    w.spot(x, z, 1.7, 1.7, 0.109)
    w.spot(x, z, h * 1.7, h * 1.67, 0.113, 'pool')
  }
  // Flags are anchored at the hoist. Ripples run through the free edge.
  const cloth = new T.PlaneGeometry(3.4, 1.95, 12, 4)
  cloth.translate(1.7, 0, 0)
  for (let i = 0; i < 9; i++) {
    const x = i * 3.5 - 16,
      z = -45.7 + i * 0.22
    w.beam('steel', [x, 0, z], [x, 10, z], 0.074)
    const f = mesh(c.scene, cloth, i % 2 ? c.m.white : c.m.red, false)
    f.position.set(x, 8.85, z)
    f.rotation.y = -0.55
  }
  c.flags = cloth
  c.m.red.side = c.m.white.side = T.DoubleSide
  // Hedges, trees, verge gardens. No roots are scattered on asphalt or in buildings.
  for (let i = 0; i < r.L; i += 2.4) {
    const [x, , z] = r.at(i, 13 + rand() * 11)
    if (Math.hypot(x, z) > 65 && !(Math.abs(x) < 53 && z < -68))
      c.plant(w, x, z, 7 + rand() * 11, rand() < 0.52 ? 'fir' : 'oak')
  }
  for (const [x, z, count, h] of [
    [-23, 48, 5, 8],
    [17, 68, 6, 6],
    [-10, 60, 4, 7],
    [80, 9, 13, 9],
    [14, 29, 4, 5],
    [45, -16, 6, 6],
    [12, -33, 4, 7],
    [-48, -18, 8, 10],
    [57, 38, 5, 6],
    [-29, -46, 17, 8],
    [62, 29, 7, 6],
    [70, -12, 5, 10],
    [12, 67, 6, 8],
    [-15, 52, 4, 6],
    [-60, 5, 6, 8],
    [78, -37, 6, 11],
    [53, 59, 6, 8],
    [12, -126, 14, 13],
  ]) {
    for (let i = 0; i < count; i++) {
      const u = x + (rand() - 0.5) * 12,
        b = z + (rand() - 0.5) * 9
      c.plant(w, u, b, h * (0.64 + 0.68 * rand()), rand() < 0.24 ? 'fir' : 'oak')
    }
  }
  for (let i = 0; i < 3200 * c.q.density; i++) {
    const angle = rand() * tau,
      d = 123 + rand() ** 1.5 * 262,
      x = sin(angle) * d,
      z = cos(angle) * d
    if (z > 108 || (Math.abs(x) < 54 && z < -71 && z > -120) || (x > 93 && z < 0 && d < 148)) continue
    c.plant(w, x, z, 8 + rand() * 12, rand() < 0.82 ? 'fir' : 'oak', height(x, z) - 1)
  }
  // Concentrate the far tree line on the exposed upper slopes.
  // Leave lower folds and saddles open instead of a uniform ring.
  const belt = sequence(2770)
  for (let i = 0; i < Math.round(2250 * c.q.density); i++) {
    const angle = (belt() - 0.5) * 2.65
    const radius = 287 + 295 * belt()
    const x = sin(angle) * radius,
      z = -cos(angle) * radius
    const y = height(x, z)
    if (y < 5 || noise(x * 0.027, z * 0.023) < -0.47) continue
    const type = belt() < 0.85 ? 'fir' : 'oak'
    const size = 8 + 9 * belt()
    const count = c.level === 0 ? 1 : 2 + Math.floor(belt() * 4)
    for (let n = 0; n < count; n++) {
      const u = x + (belt() - 0.5) * 17
      const v = z + (belt() - 0.5) * 17
      c.plant(w, u, v, size * (0.87 + 0.26 * belt()), type, height(u, v) - 3)
    }
  }
  w.finish()
}
