// The same indexed triangles are consumed by the browser and the Cycles exporter.
import {
  path,
  terrain,
  width,
  noise,
  project,
  rng,
  ease,
  abs,
  cos,
  sin,
  PI,
  max,
  min,
  hypot,
} from './site.js'
import { kerbProfile } from '../src/ride.js'

export function civil() {
  const sets = {}
  function group(name) {
    return (sets[name] ??= { positions: [], uv: [], indices: [], color: [] })
  }
  function grid(name, rows, cols, fn) {
    const g = group(name),
      w = cols + 1
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) {
        const [p, u, v, c = [1, 1, 1]] = fn(i, j)
        const k = g.positions.length / 3
        g.positions.push(...p)
        g.uv.push(u, v)
        g.color.push(...c)
        if (i && j) g.indices.push(k - w - 1, k - w, k, k - w - 1, k, k - 1)
      }
  }
  function strip(name, from, to, profile, step = 1.5) {
    const count = Math.ceil((to - from) / step)
    grid(name, count, profile.length - 1, (i, j) => {
      const s = from + ((to - from) * i) / count
      const [x, y] = profile[j],
        d = typeof x === 'function' ? x(s) : x
      return [path(s, d, y), s / 4, name === 'mesh' ? y / 3.1 : d / 4]
    })
  }
  // Cut through the surveyed valley. Dense near the edge, coarse in the catchment.
  const coords = (lo, hi) => {
    const a = []
    for (let p = -850; p <= 1040;) {
      a.push(p)
      p += p < lo - 90 || p > hi + 90 ? 14 : p < lo || p > hi ? 3 : 1.04
    }
    return a
  }
  const xs = coords(-15, 187),
    zs = coords(-34, 204)
  grid('land', xs.length - 1, zs.length - 1, (i, j) => {
    let x = xs[i],
      z = zs[j],
      y = terrain(x, z)
    const [s, d] = project(x, z),
      r = abs(d) - width(s)
    const c = 0.7 + 0.23 * noise(x, z, 24) + 0.2 * noise(x, z, 3)
    const open = ease(0, 5, r)
    return [[x, y, z], x / 5, z / 5, [c * (1 - 0.28 * open), c * (1 - 0.12 * open), c * (0.82 + 0.07 * open)]]
  })
  grid('apron', 38, 35, (i, j) => [[-13.5 + i, -0.016, -15 + j], i / 4, j / 4])
  strip(
    'road',
    4.58,
    342,
    [
      [(s) => -width(s), 0],
      [(s) => width(s), 0],
    ],
    0.62,
  )
  for (let sign of [-1, 1]) {
    const D = (d) => (s) => sign * (width(s) + d)
    strip(
      'white',
      19,
      342,
      [
        [D(-0.29), 0.01],
        [D(-0.145), 0.01],
      ],
      0.48,
    )
    strip(
      'edge',
      20,
      342,
      [
        [D(-0.024), -0.004],
        [D(0.44), -0.024],
        [D(0.48), -0.18],
      ],
      0.71,
    )
    for (let s = 68; s < 301; s += 1.8) {
      if (sign === 1 && (s < 91 || s > 213)) continue
      const p = [[6.18, 0], ...kerbProfile].map(([d, y]) => [d * sign, y + 0.006])
      // Each module slopes to two recessed transverse chamfers.
      const row = [0, 0.036, 0.68, 1.02, 1.75, 1.795]
      grid(Math.round((s - 68) / 1.8) % 2 ? 'red' : 'ivory', 5, p.length - 1, (i, j) => {
        const [d, y] = p[j]
        return [path(s + row[i], d, y * (i === 0 || i === 5 ? 0.63 : 1)), row[i] * 0.37, d * 0.44]
      })
    }
    // Facing W rails rolled from sheet steel. Three courses, turned lip, setback and flanges.
    const D0 = sign * 10.15
    for (let level = 0; level < 3; level++) {
      const prof = [
        [0.037, -0.007],
        [-0.057, 0.011],
        [-0.076, 0.043],
        [-0.027, 0.126],
        [-0.01, 0.155],
        [-0.03, 0.187],
        [-0.076, 0.26],
        [-0.058, 0.293],
        [0.048, 0.312],
        [0.052, 0.295],
      ]
      strip(
        'rail',
        34,
        323,
        prof.map(([x, h]) => [D0 + sign * x, 0.064 + level * 0.314 + h]),
        0.94,
      )
      strip(
        'dark',
        34,
        323,
        [
          [D0, 0.05 + level * 0.314],
          [D0, 0.07 + level * 0.314],
        ],
        1.2,
      )
    }
    strip(
      'mesh',
      47,
      322,
      [
        [sign * 10.82, 0.11],
        [sign * 10.82, 3.54],
        [sign * 10.31, 4.06],
      ],
      1.4,
    )
    for (const [d, h] of [
      [10.82, 1],
      [10.82, 2.4],
      [10.82, 3.54],
      [10.31, 4.06],
    ]) {
      strip('wire', 47, 322, [
        [sign * d, h],
        [sign * d, h + 0.025],
      ])
    }
    for (let s = 34; s < 321; s += 2.5) {
      const H = 0.98
      // Cold formed flange post with stamped hex heads on each overlap.
      const post = [
        [-0.071, -0.06],
        [-0.071, 0.06],
        [-0.049, 0.06],
        [-0.049, 0.008],
        [0.048, 0.008],
        [0.048, 0.06],
        [0.071, 0.06],
        [0.071, -0.06],
        [0.048, -0.06],
        [0.048, -0.008],
        [-0.049, -0.008],
        [-0.049, -0.06],
        [-0.071, -0.06],
      ]
      grid('rail', 1, 12, (i, j) => [
        path(s + post[j][1], D0 + sign * (0.134 + post[j][0]), i ? H : -0.29),
        j * 0.1,
        i,
      ])
      if ((s - 34) % 5 === 0) {
        for (let k = 0; k < 3; k++) {
          grid('bolt', 2, 6, (i, j) => {
            const r = i === 2 ? 0.003 : 0.027
            return [
              path(
                s + r * cos((j * PI) / 3),
                D0 - sign * (0.018 + i * 0.013),
                0.218 + 0.314 * k + r * sin((j * PI) / 3),
              ),
              i / 3,
              j / 6,
            ]
          })
        }
        if (s >= 47) {
          grid('wire', 2, 8, (i, j) => [
            path(
              s + 0.05 * cos((j * PI) / 4),
              sign * ((i === 2 ? 10.3 : 10.85) + 0.05 * sin((j * PI) / 4)),
              [-0.24, 3.54, 4.11][i],
            ),
            j * 0.2,
            i,
          ])
        }
      }
    }
    // Narrow grass swale and concrete channel.
    strip(
      'channel',
      45,
      306,
      [
        [8.04 * sign, -0.005],
        [8.18 * sign, -0.066],
        [8.33 * sign, -0.09],
        [8.52 * sign, -0.065],
        [8.66 * sign, 0.005],
      ],
      0.84,
    )
  }
  // Chamfered metal extrusions for service compound and building envelope.
  function beam(name, x, y, z, w, h, d, r = 0.012) {
    r = min(w * 0.24, d * 0.24, r)
    let a = w / 2,
      b = d / 2
    const p = [
      [-a + r, -b],
      [a - r, -b],
      [a, -b + r],
      [a, b - r],
      [a - r, b],
      [-a + r, b],
      [-a, b - r],
      [-a, -b + r],
      [-a + r, -b],
    ]
    grid(name, 3, 8, (i, j) => {
      const u = p[j][0],
        v = p[j][1],
        f = i === 0 || i === 3 ? 0.0 : 1
      return [[x + f * u, y + (i >= 2 ? h / 2 : -h / 2), z + f * v], (u + v) / 3, i >= 2 ? h / 3 : 0]
    })
  }
  // Insulated roof edge, standing seams, gutter and slatted intake.
  beam('fascia', -0.37, 4.44, 2.05, 11.63, 0.32, 13.61)
  beam('roof', -0.38, 4.637, 2.05, 11.48, 0.085, 13.42)
  for (let z = -4.53; z < 8.72; z += 0.49) beam('rail', -0.37, 4.691, z, 11.4, 0.039, 0.037)
  for (let z of [-3.1, 3.3, 6.6]) {
    beam('dark', -3.1, 4.91, z, 1.8, 0.51, 1.32)
    for (let k = 0; k < 7; k++) beam('rail', -3.1, 4.72 + 0.068 * k, z, 1.86, 0.027, 1.38)
    beam('fascia', -3.1, 5.21, z, 1.95, 0.11, 1.51)
  }
  for (let z of [-4.6, 8.69]) {
    for (let j = 0; j < 20; j++) beam('siding', -0.31, 0.18 + j * 0.21, z, 10.64, 0.204, 0.12)
    for (let x = -5.4; x < 4.75; x += 1.63) beam('rail', x, 2.16, z + 0.09 * Math.sign(z), 0.055, 4.34, 0.08)
  }
  for (let z of [-3.55, 2.49, 8.33]) {
    const w = z < 0 ? 2.54 : 0.66
    beam('channel', 4.735, 0.37, z, w + 0.14, 0.77, 0.62)
    beam('fascia', 4.72, 2.5, z, w, 3.6, 0.59)
    for (let j = 0; j < 9; j++) beam('rail', 5.022, 0.8 + j * 0.397, z, 0.02, 0.018, w)
    beam('dark', 5.09, 2.94, z, 0.2, 0.26, 0.38)
    beam('lamp', 5.2, 2.966, z, 0.026, 0.13, 0.32)
    beam('red', 5.04, 1.11, z, 0.034, 0.078, w)
  }
  beam('fascia', 4.78, 4.06, 2.05, 0.51, 0.5, 13.73)
  beam('dark', 5.095, 4.014, 2.05, 0.43, 0.108, 13.73)
  for (let z of [-3, 2.74, 8.04]) {
    grid('rail', 4, 12, (i, j) => [
      [
        [5.18, 5.27, 5.27, 5.34, 5.5][i] + 0.068 * sin((j * PI) / 6),
        [4.18, 3.83, 0.24, 0.14, 0.12][i],
        z + 0.068 * cos((j * PI) / 6),
      ],
      j / 12,
      i,
    ])
  }
  for (let z of [-2.26, 2.05, 7.88]) {
    const ys = [-0.06, 0.1, 0.75, 0.91, 1, 1.08, 1.1]
    grid('dark', 6, 16, (i, j) => [
      [6.01 + 0.085 * sin((j * PI) / 8), ys[i], z + 0.085 * cos((j * PI) / 8)],
      i,
      j / 16,
    ])
    beam('ivory', 6.01, 0.87, z, 0.18, 0.11, 0.18, 0.074)
  }
  for (let j = 0; j < 7; j++) {
    const x = -9 + j * 2.7
    beam('ivory', x, -0.01, 15, 0.1, 0.018, 5.2)
    if (j < 6) beam('dark', x + 1.33, 0.034, 16.91, 1.55, 0.105, 0.174)
  }
  for (let i = 0; i < 70; i++) beam('wire', 5.67, -0.003, -2.14 + i * 0.059, 0.29, 0.014, 0.028)
  for (let s = 29; s <= 63; s += 4)
    strip('white', s, s + 1.8, [
      [-0.055, 0.009],
      [0.055, 0.009],
    ])
  return sets
}
