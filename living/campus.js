import * as T from 'three'
import { Workshop, mesh, standard, v, PI, tau, cos, sin, polar } from './fabric.js'
import { park } from './registry.js'

// The crescent follows two different radii. Its tapered leading edge, clerestory,
// curved parapet and exposed trusses are actual surfaces, including their underside.
function pavilion(w, a) {
  const N = 108,
    theta = (i) => 0.67 + ((tau - 1.34) * i) / N
  const P = (i, r, h) => polar(r, theta(i), h)
  w.disc('tiles', 0, 0.055, 0, 38, 120)
  for (const r of [9.25, 9.54, 16.9, 17.1, 22.2, 36.8])
    for (let i = 0; i < 96; i++) {
      const A = (tau * i) / 96,
        B = (tau * (i + 1)) / 96
      w.face(
        'steel',
        polar(r + 0.085, A, 0.075),
        polar(r + 0.085, B, 0.075),
        polar(r, B, 0.075),
        polar(r, A, 0.075),
      )
    }
  for (let j = 0; j < 20; j++) {
    const t = 0.52 + j * 0.277
    const [x, , z] = polar(18.9, t)
    w.box('truss', x, 0.28, z, 3, 0.32, 0.82, t)
    w.box('warm', x, 0.5, z, 3.35, 0.17, 0.88, t)
    w.box('gold', x, 0.19, z, 3.1, 0.045, 0.84, t)
    w.spot(x, z, 5, 4, 0.09)
  }
  for (let i = 0; i < N; i++) {
    const h = 10.4 + 1.6 * cos(theta(i) * 2),
      H = 10.4 + 1.6 * cos(theta(i + 1) * 2)
    const span = (k, r, y, s, z, Y = y, Z = z) => {
      w.face(k, P(i, r, y), P(i + 1, r, Y), P(i + 1, s, Z), P(i, s, z))
    }
    for (const [r, y, s, z] of [
      [37, 0, 21, 0],
      [36, 4.65, 22, 4.65],
      [36, 4.92, 22, 4.92],
    ]) {
      span('titanium', r, y, s, z)
      span('truss', r, y, r, y + 0.29)
    }
    for (const r of [23, 34.4]) {
      span('glazing', r, 0.24, r, 9.1)
      for (const y of [0, 2.52, 4.86, 7.66, 8.95])
        span('thin', r + (r === 23 ? -0.05 : 0.05), y, r + (r === 23 ? -0.05 : 0.05), y + 0.115)
      w.beam('truss', P(i, r, 0.2), P(i, r, 9.12), 0.086)
    }
    span('smoked', 29, 0, 29, 9.15)
    if (i % 4 === 0) {
      w.beam('titanium', P(i, 34.92, 0), P(i, 34.92, 9.15), 0.19, 8)
      w.beam('curb', P(i, 22.64, 0), P(i, 22.64, 9.15), 0.16, 8)
      w.beam('steel', P(i, 23, 8.8), P(i, 36.8, h - 0.4), 0.14)
      w.beam('steel', P(i, 23, 7.6), P(i, 35, h - 0.45), 0.09)
      w.beam('gold', P(i, 32, 4.35), P(i + 3, 32, 4.35), 0.084)
    }
    if (i % 5 === 0) {
      const [x, , z] = P(i, 31, 0)
      a.car(w, x, z, theta(i) + 1.2, 0.25)
      const [X, , Z] = P(i, 36.1, 0)
      w.spot(X, Z, 12, 10, 0.078)
      w.spot(X, Z, 6, 6, 0.086, 'pool')
    }
    // Seam standing zinc roof follows the changing cross section.
    span('truss', 21, 9, 36.8, h - 0.48, 9, H - 0.48)
    span('roof', 37, h, 32, 10.7, H, 10.7)
    span('smoked', 32, 10.65, 28, 10.4)
    span('roof', 28, 10.4, 20.8, 9.55)
    span('titanium', 37, h - 0.56, 37, h, H - 0.56, H)
    span('titanium', 20.8, 9.55, 20.8, 9)
    w.beam('steel', P(i, 37, h + 0.03), P(i, 32, 10.74), 0.033, 4)
    w.beam('steel', P(i, 32, 10.74), P(i, 28, 10.48), 0.075, 4)
    w.beam('titanium', P(i, 28, 10.45), P(i, 20.8, 9.58), 0.035, 4)
    span(a.strip, 36.99, h - 0.61, 36.99, h - 0.49, H - 0.61, H - 0.49)
    if (i % 2 === 0) {
      w.beam('warm', P(i, 34.55, 0.24), P(i, 34.55, 8.95), 0.11, 4)
      w.beam('gold', P(i, 24, 8.3), P(i + 1, 24, 8.3), 0.062)
    }
  }
  for (const i of [0, N]) {
    w.face('glazing', P(i, 22, 0), P(i, 35, 0), P(i, 35, 9.6), P(i, 22, 9.1))
    for (let r = 22; r <= 35; r++) w.beam('steel', P(i, r, 0), P(i, r, 9.6), 0.07)
    for (const [r, s, y, Y] of [
      [21, 28, 9.55, 10.4],
      [28, 32, 10.4, 10.7],
      [32, 37, 10.7, 10.75],
    ])
      w.face('titanium', P(i, r, 9), P(i, s, 9), P(i, s, Y), P(i, r, y))
  }
  // Entry bridge, silver portal and circular arrival court.
  w.box('truss', 0, 4.7, -21.6, 16, 0.47, 5)
  w.sign('APEX  RIDGE', 0, 5.9, -20.4, 14, 2)
  w.disc('steel', 0, 0.097, 0, 8.2)
  w.disc('smoked', 0, 0.11, 0, 7.86)
  for (let i = 0; i < 32; i++)
    w.beam('curb', polar(8.15, (i * tau) / 32, 0.18), polar(8.15, ((i + 1) * tau) / 32, 0.18), 0.12)
  for (let i = 0; i < 3; i++)
    w.beam('titanium', [-2 + i * 1.35, 0.2, 0.4], [0.88 + i * 1.4, 4 + i * 0.86, -0.45], 0.52, 4, 0.22)
  for (const x of [-11, 11])
    for (const z of [13, 24, 33]) {
      w.disc('truss', x, 0.13, z, 2.6)
      w.disc('hedge', x, 0.18, z, 2.39)
      a.plant(w, x, z, 6.6, 'oak')
    }
  w.box('tiles', 0, 0.015, 35, 18, 0.065, 17)
}
function pit(w, a) {
  w.box('apron', 0, 0.02, 3, 34, 0.12, 21)
  w.box('concrete', 0, 2.65, -4.88, 33, 5.3, 0.25)
  w.box('roof', 0, 5.64, 0, 33.6, 0.32, 11.4)
  w.box('red', 0, 5.02, 5, 33.7, 1.02, 1.15)
  w.box(a.strip, 0, 4.56, 5.6, 33, 0.108, 0.13)
  w.sign('APEX   /   SERVICE', 0, 5.1, 5.59, 8, 0.78, '#b4140d')
  for (const s of [-1, 1]) {
    w.box('steel', s * 16.42, 2.75, 0, 0.32, 5.45, 10.7)
    for (let j = 0; j < 21; j++) w.box('truss', s * 16.62, 2.8, -5 + j * 0.5, 0.1, 5, 0.095)
  }
  for (const s of [-1, 1]) {
    w.box('steel', 16.12 * s, 2.35, 7, 0.135, 4.68, 0.135)
    w.box('titanium', 16.12 * s, 4.68, 6.34, 0.16, 0.13, 1.55)
  }
  for (let i = -3; i <= 3; i++) {
    const x = i * 5.4
    w.box('red', x, 2.36, 5, 0.33, 4.7, 1.15)
    w.box('steel', x, 2.36, 0, 0.15, 4.7, 9)
    w.box('white', x, 0.088, 9.25, 0.098, 0.014, 7.5)
    if (i === 3) continue
    const c = x + 2.7
    w.box('gold', c, 4.32, 0.5, 4, 0.12, 1)
    w.box('red', c, 0.57, -4.42, 4, 1.13, 0.91)
    // The bay numbers live below the fascia, clear of the service lettering.
    w.box('truss', x, 3.54, 5.63, 0.69, 0.78, 0.12)
    w.sign('0' + (i + 4), x, 3.55, 5.71, 0.66, 0.55, '#191a1c')
    w.box('truss', x, 0.53, 5.62, 0.36, 1.02, 0.16)
    w.box('white', x, 1.02, 5.71, 0.32, 0.11, 0.08)
    w.box('steel', c, 0.092, 4.78, 4.9, 0.015, 0.29)
    for (const d of [-1, 1]) {
      const rail = c + 2.42 * d
      w.box('truss', rail, 2.1, 4.21, 0.102, 4.14, 0.093)
      w.box('lamp', rail, 3.42, 1.28, 0.092, 0.084, 5)
      w.box('thin', rail, 0.7, 0.45, 0.11, 0.092, 7.7)
      w.box('red', rail, 2.01, 0.45, 0.11, 0.124, 7.7)
      w.box('steel', rail, 3.91, 0.45, 0.065, 0.09, 7.7)
    }
    const mobile = c - 1.79
    w.box('red', mobile, 0.55, 2.8, 0.78, 0.82, 1.06)
    w.box('truss', mobile, 1.02, 2.8, 0.82, 0.112, 1.13)
    for (let n = 0; n < 5; n++) w.box('titanium', mobile, 0.32 + n * 0.14, 3.343, 0.63, 0.03, 0.046)
    for (const d of [-1, 1]) w.box('thin', mobile + 0.23 * d, 0.149, 3.14, 0.102, 0.164, 0.16)
    if (i === -2 || i === 1) {
      for (let j = 0; j < 3; j++) {
        const y = 0.1 + 0.33 * j
        w.beam('thin', [c + 1.86, y, 3.03], [c + 1.86, y + 0.31, 3.03], 0.395, 18)
        w.beam('steel', [c + 1.86, y + 0.3, 3.03], [c + 1.86, y + 0.319, 3.03], 0.23, 12)
      }
    }
    w.box('white', c, 0.095, 12.58, 4.9, 0.011, 0.086)
    for (const d of [-1, 1]) w.box('white', c + d * 1.07, 0.095, 11.02, 0.58, 0.01, 0.05)

    w.spot(c, 4.8, 8, 16, 0.102)
    w.spot(c, 6, 6, 8, 0.104, 'pool')
    const gate = new Workshop(w.group, w.m, c, 4.27)
    for (let j = 0; j < 16; j++)
      gate.box(j === 14 ? a.strip : 'titanium', 0, -0.132 - j * 0.252, 0, 5, 0.232, 0.11)
    const door = gate.finish()
    door.position.y = 4.5
    a.gates.push(door)
    a.car(w, c, i === 1 || i === -2 ? 7.9 : 1.55, PI + 0.05 * i, 0.09)
  }
  for (let j = 0; j < 49; j++) w.box('titanium', j * 0.68 - 16.32, 5.83, 0, 0.035, 0.065, 11)
  for (let j = 0; j < 4; j++) {
    const c = j * 6 - 9
    w.box('steel', c, 6.13, -2.8, 3, 0.6, 1.7)
    w.box('thin', c, 6.45, -2.8, 2.6, 0.07, 1.4)
    for (let k = 0; k < 8; k++) w.box('steel', c, 6.51, -3.42 + k * 0.18, 2.68, 0.04, 0.063)
  }
}
function tower(w, a) {
  w.disc('tiles', 0, 0.08, 0, 13)
  w.beam('concrete', [0, 0, 0], [0, 30, 0], 4.6, 36, 3.8)
  w.box('red', 4, 17, -1, 2.7, 34, 5)
  w.box('truss', -3.63, 10, 1.3, 1.3, 19, 3)
  for (let i = 0; i < 32; i++) {
    const ang = (i * tau) / 32,
      t = ((i + 1) * tau) / 32
    if (i % 2 === 0) w.beam('steel', polar(4.62, ang, 0.1), polar(4.12, ang, 20), 0.065, 5)
    for (const y of [18.5, 23, 27.5]) {
      const r = (y - 18.5) * 0.24 + 5.52
      w.face(
        'smoked',
        polar(r, ang, y),
        polar(r, t, y),
        polar(r + 0.5, t, y + 4.4),
        polar(r + 0.5, ang, y + 4.4),
      )
      w.beam('titanium', polar(r + 0.04, ang, y), polar(r + 0.58, ang, y + 4.4), 0.068)
      w.beam('gold', polar(r + 0.18, ang, y + 1), polar(r + 0.18, t, y + 1), 0.072)
    }
  }
  for (let j = 0; j <= 3; j++) {
    const r = j * 1.08 + 6.6,
      y = 18.5 + j * 4.5
    w.beam('roof', [0, y - 0.48, 0], [0, y, 0], r - 0.4, 48, r)
    w.beam(a.strip, [0, y - 0.58, 0], [0, y - 0.49, 0], r - 0.41, 48)
  }
  w.sign('R A C E   C O N T R O L', 0, 25.25, 7.95, 12.5, 1.94)
  for (let i = 0; i < 5; i++) {
    w.box(i % 2 ? 'steel' : 'red', -5 + i * 0.44, 22.58, 7.33, 0.39, 0.61, 0.16)
  }
  for (let j = -2; j < 3; j++) {
    const y = 36 + ((j + 2) % 3) * 2
    w.beam('truss', [j, 32, -1], [j, y, -1], 0.11, 6, 0.048)
    w.box('tail', j, y, -1, 0.19, 0.3, 0.19)
  }
  for (let i = -2; i <= 2; i++) {
    w.box('thin', i * 0.78, 1.9, 4.95, 0.71, 3.62, 0.21)
  }
  for (let j = 0; j < 18; j++) {
    const a = (j * tau) / 18,
      b = ((j + 1) * tau) / 18
    for (const z of [5, 9, 13, 17]) {
      const r = 4.66 - 0.026 * z
      w.face('steel', polar(r, a, z), polar(r, b, z), polar(r, b, z + 0.12), polar(r, a, z + 0.12))
    }
  }
  w.box('smoked', 0, 2, 4.3, 4, 4, 0.98)
  w.box('roof', 0, 4.25, 5.6, 6, 0.36, 4)
  w.spot(0, 0, 23, 20, 0.102)
}
function museum(w, a) {
  w.box('tiles', 0, 0.02, 0, 45, 0.28, 14)
  w.box('concrete', 0, 2.7, -5.51, 42, 5.4, 0.33)
  for (const s of [-1, 1]) w.box('glazing', s * 20.8, 2.78, 0, 0.08, 5.5, 11)
  w.face('glazing', [-21, 0.2, 5.5], [21, 0.2, 5.5], [21, 5.6, 5.5], [-21, 5.6, 5.5])
  for (let i = 0; i <= 28; i++) {
    const x = -21 + i * 1.5
    w.box(i % 4 ? 'truss' : 'warm', x, 2.85, 5.6, 0.1, 5.7, i % 4 ? 0.18 : 0.61)
    if (i < 10 || i > 21) w.box('warm', x, 3, 5.9, 0.09, 5.75, 0.65, 0.49)
  }
  for (let i = 0; i < 7; i++) {
    const x = i * 5.9 - 17.7
    a.car(w, x, 1, -2.29, 0.29)
    w.disc('steel', x, 0.275, 1, 2.52)
    w.box('warm', x, 2.9, -5.19, 5.6, 5, 0.3)
    w.box('gold', x, 4.96, -1, 4, 0.12, 0.43)
    w.spot(x, 2, 7, 9, 0.31, 'pool')
  }
  for (const s of [-1, 1]) w.box('roof', 0, 5.85, s * 4.27, 44, 0.51, 4.7)
  w.box('smoked', 0, 5.67, 0, 43, 0.13, 4)
  w.box('tiles', 0, 0.042, 8, 44, 0.083, 3.88)
  for (let i = -5; i <= 5; i++) {
    w.box('steel', i * 3.8, 0.47, 9.62, 0.13, 0.95, 0.13)
    w.box('lamp', i * 3.8, 0.98, 9.62, 0.146, 0.11, 0.146)
    w.spot(i * 3.8, 9.62, 3.67, 3.67, 0.11, 'pool')
  }
  for (let j = -21; j <= 21; j++) w.box('titanium', j, 6, 0, 0.085, 0.36, 12.7)
  w.box(a.strip, 0, 5.59, 6.63, 44, 0.106, 0.1)
  w.sign('G A L L E R Y', 12, 5.96, 6.65, 7, 1)
}
function grandstand(w, a) {
  for (let j = 0; j < 18; j++) {
    w.box('concrete', 0, j * 0.48 + 0.4, 7 - 0.83 * j, 93, 0.52, 0.86)
    for (let i = 0; i < 9; i++) {
      w.box(
        j % 5 === 0 ? 'red' : i % 2 ? 'steel' : 'truss',
        i * 10.2 - 40.8,
        j * 0.48 + 0.78,
        6.9 - 0.83 * j,
        9.1,
        0.38,
        0.49,
      )
    }
  }
  w.box('concrete', 0, 4, -7.33, 93, 8, 0.45)
  w.box('roof', 0, 14.4, 0, 96, 0.49, 20)
  w.box('thin', 0, 14.22, 10, 96, 0.19, 0.31)
  for (let i = 0; i <= 16; i++) {
    const x = i * 5.82 - 46.56
    w.beam('steel', [x, 0, -8.1], [x, 14.2, -6.8], 0.26)
    w.beam('titanium', [x, 7.8, -7.4], [x, 14.2, 3], 0.22)
    w.beam('truss', [x, 14.2, -10], [x, 13.87, 9.9], 0.19)
    w.box(a.pitLight, x, 13.88, 9.4, 3.55, 0.25, 0.3)
    w.box('titanium', x, 14.74, 0, 0.09, 0.19, 20)
  }
  w.box('truss', -6, 5, 27.8, 1, 10, 1)
  w.box('truss', -6, 5, 49, 1, 10, 1)
  w.box('thin', -6, 8.65, 38.5, 1.1, 2.22, 22)
  w.sign('APEX RIDGE', -5.4, 8.7, 38.5, 17, 2, undefined, undefined, PI / 2)
  w.box('white', -6, 0.085, 38.5, 0.4, 0.035, 12)
  for (let j = 0; j < 8; j++) {
    const x = 1 + j * 6.45,
      z = 38 + (j % 2 ? 2 : -2)
    w.box('white', x, 0.075, z, 0.13, 0.025, 2.8)
    for (const s of [-1, 1]) w.box('white', x + 1, 0.076, z + 1.4 * s, 2, 0.024, 0.1)
    w.box(a.strip, x, 0.072, z - 0.3, 0.35, 0.01, 1.9)
  }
}
function engineering(w, a) {
  for (let j = 0; j < 2; j++) {
    const x = j * 4,
      y = j * 4.41
    w.box(j ? 'smoked' : 'glazing', x, y + 2.31, 0, 26, 4.2, 10)
    w.box('roof', x, y + 4.51, 0, 29, 0.46, 12.7)
    for (let side of [-1, 1])
      for (let k = -4; k <= 4; k++) {
        w.box('thin', x + side * 13.04, y + 2.21, k, 0.19, 4.16, 0.83)
        w.box('steel', x + side * 13.22, y + 2.21, k - 0.46, 0.61, 4.2, 0.09)
      }
    for (let i = 0; i < 34; i++) {
      const h = x + i * 0.8 - 13
      if (j === 1 && i % 2 === 0) {
        const slat = mesh(w.group, new T.BoxGeometry(0.27, 4.32, 1.08), w.m.thin)
        slat.position.set(h, y + 2.4, 5.49)
        a.fins.push(slat)
      } else w.box('thin', h, y + 2.4, 5.49, 0.27, 4.32, 1.08, -0.42)
      if (i % 3 === 0) w.box('gold', h, y + 2, -0.4, 0.46, 3, 0.16)
    }
    w.box(a.strip, x, y + 4.23, 6, 28, 0.12, 0.24)
  }
  w.box('concrete', -10, 4.23, 0, 3.7, 8.46, 10.5)
  w.sign('TECH   /   06', -9, 3.65, 6.43, 8, 1.42)
}
export function campus(c) {
  const builders = { pavilion, pit, tower, museum, engineering, grandstand }
  for (const s of park) {
    const [x, , z] = s.position,
      w = new Workshop(c.scene, c.m, x, z, s.rotation)
    const strip = standard(0xe4c49e, 0.24, 0.31, { emissive: 0xffe6c1 })
    builders[s.geometry](w, { ...c, strip })
    const group = w.finish()
    group.name = s.geometry
    for (const node of group.children) {
      if (node.material === c.m.gold) node.userData.cutoff = 2
      if (node.material === c.m.warm && s.id === 'drive') node.userData.cutoff = 2
      if (node.material === c.m.thin && s.id === 'settings') node.userData.cutoff = 2
    }
    c.spaces[s.id] = { strip, group }
  }
}
