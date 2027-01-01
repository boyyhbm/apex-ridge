import { Workshop, standard, v, PI, tau, cos, sin, polar } from './fabric.js'
import { park } from './registry.js'
import {
  detail,
  treeWell,
  atrium,
  workstation,
  serviceRoof,
  controlRoom,
  gallery,
  offices,
  grandstandDeck,
  paddock,
} from './architecture.js'
import { coatingsFor, curtainWall, roofing } from './alloys.js'
import { stand, fins } from './stand.js'
import { service } from './service.js'

// The crescent follows two different radii. Its tapered leading edge, clerestory,
// curved parapet and exposed trusses are actual surfaces, including their underside.
function pavilion(w, a) {
  const joints=detail(w,a,68)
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
      const d=Math.abs(r-s)
      w.face(k, P(i, r, y), P(i + 1, r, Y), P(i + 1, s, Z), P(i, s, z),
        k==='zinc'?[i,0,i+1,0,i+1,d,i,d]:undefined)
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
      for (const [lo, hi] of [
        [0.14, 2.58],
        [2.58, 4.76],
        [4.92, 7.7],
        [7.7, 9.1],
      ])
        span('glazing', r, lo, r, hi)
      const [x, , z] = P(i, r, 0)
      w.box('steel', x, 4.54, z, 0.069, 8.98, 0.235, theta(i))
      for (const y of [0, 2.52, 4.86, 7.66, 8.95])
        span('thin', r + (r === 23 ? -0.05 : 0.05), y, r + (r === 23 ? -0.05 : 0.05), y + 0.115)
      w.beam('truss', P(i, r, 0.2), P(i, r, 9.12), 0.086)
    }
    if (i > 2 && i < N - 3 && i % 13 !== 0) span(i % 9 < 3 ? 'warm' : 'concrete', 29, 0.12, 29, 9.1)
    if (i % 2 === 0) {
      for (const r of [26, 31])
        for (const y of [4.45, 8.59]) w.beam('lamp', P(i, r, y), P(i + 1.57, r, y), 0.052, 5)
    }
    if (i % 9 === 4) {
      const ang = theta(i)
      for (const r of [25.2, 32.3]) {
        const [x, , z] = P(i, r, 0)
        w.box('truss', x, 5.23, z, 2.83, 0.64, 0.59, ang)
        w.box('warm', x, 5.6, z, 3.38, 0.11, 0.82, ang)
        const [u, , v] = P(i, r + (r < 29 ? 1.24 : -1.24), 0)
        w.box('truss', u, 5.14, v, 2.9, 0.45, 0.67, ang)
      }
    }
    if (i % 12 === 5) {
      const [x, , z] = P(i, 34.4, 0)
      w.beam('steel', [x, 0, z], [x, 9.45, z], 0.148, 8)
      for (const r of [30.51, 31.72]) {
        const [p, , q] = P(i, r, 0)
        a.fit(w, 'FanRing', 'steel', p, 10.75, q, 0, 0, 0.91)
        a.fit(w, 'Impeller', 'titanium', p, 10.8, q, 0, 0, 0.91)
      }
      const [p, , q] = P(i, 31, 0)
      w.box('truss', p, 10.6, q, 1.44, 0.37, 2.57, theta(i))
    }
    if (i % 4 === 0) {
      w.beam('titanium', P(i, 34.92, 0), P(i, 34.92, 9.15), 0.19, 8)
      w.beam('curb', P(i, 22.64, 0), P(i, 22.64, 9.15), 0.16, 8)
      w.beam('steel', P(i, 23, 8.8), P(i, 36.8, h - 0.4), 0.14)
      w.beam('steel', P(i, 23, 7.6), P(i, 35, h - 0.45), 0.09)
      w.beam('gold', P(i, 32, 4.35), P(i + 3, 32, 4.35), 0.084)
    }
    if (i % 5 === 2) {
      const [x, , z] = P(i, 31, 0)
      w.box('floor', x, 0.119, z, 5.12, 0.166, 2.71, theta(i))
      a.car(w, x, z, theta(i) + PI / 2, 0.206)
      const [X, , Z] = P(i, 36.1, 0)
      w.spot(X, Z, 12, 10, 0.078)
      w.spot(X, Z, 6, 6, 0.086, 'pool')
    }
    // Seam standing zinc roof follows the changing cross section.
    span('truss', 21, 9, 36.8, h - 0.48, 9, H - 0.48)
    span('zinc', 37, h, 32, 10.7, H, 10.7)
    span('skylight', 32, 10.65, 28, 10.4)
    span('zinc', 28, 10.4, 20.8, 9.55)
    span('titanium', 37, h - 0.56, 37, h, H - 0.56, H)
    span('titanium', 20.8, 9.55, 20.8, 9)
    joints.beam('steel', P(i, 37, h + 0.03), P(i, 32, 10.74), 0.033, 4)
    if(i%2===0)w.beam('steel', P(i, 32, 10.74), P(i, 28, 10.48), 0.059, 4)
    joints.beam('titanium', P(i, 28, 10.45), P(i, 20.8, 9.58), 0.035, 4)
    span(a.strip, 36.99, h - 0.61, 36.99, h - 0.49, H - 0.61, H - 0.49)
    if (i % 2 === 0) {
      w.beam('warm', P(i, 34.55, 0.24), P(i, 34.55, 8.95), 0.11, 4)
      w.beam('gold', P(i, 24, 8.3), P(i + 1, 24, 8.3), 0.062)
    }
  }
  for (const i of [0, N]) {
    w.face('glazing', P(i, 22, 0), P(i, 35, 0), P(i, 35, 9.6), P(i, 22, 9.1))
    for (let r = 22; r <= 35; r++) w.beam('steel', P(i, r, 0), P(i, r, 9.6), 0.07)
    const [ex, , ez] = P(i, 26.5, 0),
      yaw = theta(i) + ((i === 0 ? -1 : 1) * PI) / 2
    const entry = new Workshop(w.group, w.m, ex, ez, yaw)
    for (let n = 0; n < 3; n++) entry.box('concrete', 0, 0.08 + n * 0.112, 1.74 - 0.42 * n, 5.3, 0.16, 1.77)
    for (const x of [-1.52, 0, 1.52]) entry.box('truss', x, 1.62, 0.26, 0.095, 2.68, 0.22)
    for (const x of [-0.21, 0.21]) entry.beam('steel', [x, 1.09, 0.45], [x, 1.89, 0.45], 0.043)
    entry.box('steel', 0, 2.99, 1.08, 4.2, 0.19, 2.46)
    entry.box('lamp', 0, 2.88, 2, 3.8, 0.044, 0.15)
    for (const sign of [-1, 1]) {
      entry.beam('truss', [sign * 2.39, 0.38, 1.1], [sign * 2.39, 1.45, 1.1], 0.047)
      entry.beam('truss', [sign * 2.39, 1.47, 1.1], [sign * 2.39, 1.09, 2.66], 0.047)
      entry.beam('truss', [sign * 2.39, 0.1, 2.66], [sign * 2.39, 1.1, 2.66], 0.047)
    }
    entry.join(w)
    for (const [r, s, y, Y] of [
      [21, 28, 9.55, 10.4],
      [28, 32, 10.4, 10.7],
      [32, 37, 10.7, 10.75],
    ])
      w.face('titanium', P(i, r, 9), P(i, s, 9), P(i, s, Y), P(i, r, y))
  }
  joints.finish()
  atrium(w, a, theta, P, N)
  // Entry bridge, silver portal and circular arrival court.
  w.box('truss', 0, 4.7, -21.6, 16, 0.47, 5)
  w.sign('APEX  RIDGE', 0, 5.9, -20.4, 14, 2)
  w.disc('steel', 0, 0.097, 0, 8.2)
  w.disc('basin', 0, 0.11, 0, 7.86,96)
  w.disc('truss',0,.127,0,3.54,64)
  w.disc('titanium',0,.139,0,3.46,64)
  w.disc('steel',0,.156,0,3.33,64)
  for(let n=0;n<64;n++) {
    const t=n*tau/64,u=(n+1)*tau/64
    w.face('truss',polar(7.86,t,.113),polar(7.86,u,.113),polar(7.72,u,.113),polar(7.72,t,.113))
    if(n%4===0)w.beam('gold',polar(7.79,t,.157),polar(7.79,u,.157),.037,4)
  }
  for (let i = 0; i < 32; i++)
    w.beam('curb', polar(8.15, (i * tau) / 32, 0.18), polar(8.15, ((i + 1) * tau) / 32, 0.18), 0.12)
  for (let i = 0; i < 3; i++)
    w.beam('titanium', [-2 + i * 1.35, 0.2, 0.4], [0.88 + i * 1.4, 4 + i * 0.86, -0.45], 0.52, 4, 0.22)
  for (const x of [-11, 11])
    for (const z of [13, 24, 33]) {
      treeWell(w,x,z)
      a.plant(w, x, z, 6.6, 'oak')
    }
  w.box('tiles', 0, 0.015, 35, 18, 0.065, 17)
  for (const d of [-1, 1]) {
    for (let i = 0; i < 8; i++) a.fit(w, 'Bollard', 'steel', d * 6.37, 0.063, 17 + i * 3)
    for (let i = 0; i < 5; i++) {
      const x = d * (13 + i * 0.72),
        z = 5 - 3.1 * i
      a.fit(w, 'Planter', 'concrete', x, 0.065, z)
      w.disc('dark', x, 0.58, z, 0.48)
      a.plant(w,x,z,1.39+.22*sin(x*z),'oak',.56)
    }
  }
}
function pit(w, a) {
  serviceRoof(w, a)
  w.box('apron', 0, 0.02, 3, 34, 0.12, 21)
  w.box('concrete', 0, 2.65, -4.88, 33, 5.3, 0.25)
  w.box('zinc', 0, 5.64, 0, 33.6, 0.32, 11.4)
  w.box('fascia', 0, 5.02, 5, 33.7, 1.02, 1.15)
  for (let i = -9; i <= 9; i++) if (Math.abs(i) > 2) w.box('thin', i * 1.72, 5.02, 5.579, 0.015, 1.0, 0.016)
  for (let j = 0; j < 20; j++) {
    const x = (j - 9.5) * 1.6
    w.box('thin', x, 0.092, 6.12, 1.57, 0.013, 0.21)
    for (let k = 0; k < 15; k++) w.box('steel', x - 0.73 + 0.1 * k, 0.1, 6.12, 0.037, 0.006, 0.207)
  }
  w.box(a.strip, 0, 4.56, 5.6, 33, 0.108, 0.13)
  w.sign('APEX   /   SERVICE', 0, 5.1, 5.59, 8, 0.78, '#571f1f')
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
    w.box('fascia', x, 2.36, 5, 0.33, 4.7, 1.15)
    w.box('concrete', x, 1.18, -0.35, 0.15, 2.36, 8.67)
    w.box('truss', x, 3.54, 0, 0.138, 2.4, 8.85)
    w.box('steel', x, 4.87, 0, 0.22, 0.35, 9.82)
    w.box('white', x, 0.088, 9.25, 0.098, 0.014, 7.5)
    if (i === 3) continue
    const c = x + 2.7
    w.box('service', c, 0.081, 0, 5.23, 0.019, 9.49)
    for (const dir of [-1, 1]) {
      w.box('lamp', c + dir * 1.46, 4.24, -0.26, 0.24, 0.085, 7.77)
      w.box('thin', c + dir * 1.46, 4.34, -0.26, 0.34, 0.15, 7.84)
      w.box('steel', c + dir * 2.35, 4.02, -0.31, 0.085, 0.12, 8.98)
      w.box('white', c + dir * 1.46, 0.096, 0.2, 0.068, 0.008, 7.6)
      w.beam('steel', [c + dir * 2, 4.67, 4.1], [c + dir * 2, 4.67, -4.55], 0.15, 12)
    }
    for (let n = 0; n < 4; n++) {
      w.box('truss', c, 4.83, 2.98 - n * 1.96, 5.17, 0.23, 0.14)
      w.box('steel', c, 4.66, 2.98 - n * 1.96, 5.17, 0.06, 0.22)
    }
    workstation(w, a, c, i + 3)
    if (i === -3 || i === 0) {
      for (const d of [-1, 1]) {
        const post = c + d * 1.71
        w.box('tool', post, 1.97, 0.94, 0.33, 3.78, 0.48)
        w.box('thin', post, 0.19, 0.94, 0.59, 0.22, 0.64)
        w.box('steel', post - d * 0.17, 1.78, 0.94, 0.04, 3.04, 0.23)
        w.box('truss', post, 0.62, 1.21, 0.17, 0.32, 0.08)
        w.box('white', post, 0.715, 1.255, 0.108, 0.058, 0.015)
        w.beam('red', [post, 0.559, 1.25], [post, 0.559, 1.285], 0.039, 10)
        w.box('steel', post, 3.78, 0.94, 0.372, 0.096, 0.513)
        w.box('steel', post + d * 0.139, 1.89, 1.192, 0.043, 3.47, 0.036)
        w.box('steel', post - d * 0.139, 1.89, 1.192, 0.043, 3.47, 0.036)
        w.box('thin', post, 2.279, 1.18, 0.124, 2.835, 0.072)
        w.beam('titanium', [post, 0.88, 1.222], [post, 3.62, 1.222], 0.028, 8)
        for (const z of [0.74, 1.14])
          for (const x of [-0.23, 0.23]) w.beam('steel', [post + x, 0.298, z], [post + x, 0.339, z], 0.031, 6)
        for (const z of [0.32, 2.41]) w.beam('tool', [post, 0.18, 0.94], [c + d * 0.74, 0.16, z], 0.081, 4)
      }
      w.box('tool', c, 3.854, 0.94, 3.83, 0.113, 0.42)
      w.box('steel', c, 3.908, 0.94, 3.88, 0.056, 0.444)
      w.beam('thin', [c - 1.66, 3.737, 1.035], [c + 1.66, 3.737, 1.035], 0.025, 8)
    } else if (i === -2 || i === 2) {
      for (let j = 0; j < 2; j++)
        for (let d = 0; d < 4; d++) a.fit(w, 'Slick', 'rubber', c + 1.86, 0.24 + 0.302 * d, 2.95 - j * 1.33)
    } else {
      a.fit(w, 'Receiver', 'tool', c + 1.88, 0.55, 2.1, 0, PI / 2)
      w.box('steel', c + 1.88, 0.28, 2.1, 0.52, 0.32, 1.2)
      w.beam('thin', [c + 1.88, 0.89, 1.9], [c + 1.88, 0.89, 2.28], 0.133, 12)
    }
    // The bay numbers live below the fascia, clear of the service lettering.
    w.box('steel', x, 3.54, 5.52, 0.22, 0.43, 0.22)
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
    const parked = i === 1 || i === -2 ? 8.23 : 1.55
    a.car(w, c, parked, PI + 0.05 * i, 0.1, i === 0 ? 'heritage' : undefined)
    w.spot(c, parked, 3.8, 5.82, 0.152)
  }
  const ribs=detail(w,a,52)
  for (let j = 0; j < 33; j++) ribs.box('steel', j-16, 5.824, 0, .032, .052, 11)
  ribs.finish()
  for (let j = 0; j < 4; j++) {
    const c = j * 6 - 9
    w.box('steel', c, 6.13, -2.8, 3, 0.6, 1.7)
    w.box('thin', c, 6.45, -2.8, 2.6, 0.07, 1.4)
    for (const d of [-1, 1]) {
      a.fit(w, 'Impeller', 'steel', c + d * 0.68, 6.49, -2.8)
      a.fit(w, 'FanRing', 'titanium', c + d * 0.68, 6.49, -2.8)
      for (let k = -3; k <= 3; k++) w.box('truss', c + d * 0.68 + k * 0.135, 6.59, -2.8, 0.021, 0.028, 1)
    }
  }
}
function tower(w, a) {
  controlRoom(w, a)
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
        'glazing',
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
  gallery(w, a)
  w.box('tiles', 0, 0.02, 0, 45, 0.28, 14)
  for (let k = -13; k <= 13; k++) {
    const x = k * 1.52
    w.box('truss', x, 5.29, 0, 0.065, 0.24, 10.73)
    w.box('lamp', x, 5.15, 0.85, 0.063, 0.055, 7.4)
  }
  for (const z of [-3.6, 4.13]) {
    w.box('gold', 0, 5.07, z, 41, 0.066, 0.09)
    w.box('steel', 0, 5.24, z, 41, 0.26, 0.155)
  }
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
    a.car(w, x, 1, i===4 ? 2.92 : -2.29, 0.29, i===4 ? 'museum' : undefined)
    w.disc('steel', x, 0.275, 1, 2.52)
    w.spot(x, 1, 3.83, 6.14, 0.323)
    w.spot(x, 1, 6.09, 6.09, .185)
    w.beam('truss', [x, 0.16, 1], [x, 0.27, 1], 2.47, 42)
    w.box('truss', x + 2.35, 0.6, -2.9, 0.18, 0.84, 0.21)
    w.box('titanium', x + 2.35, 1.06, -2.9, 0.55, 0.06, 0.36)
    w.box('warm', x, 2.9, -5.19, 5.6, 5, 0.3)
    w.box('gold', x, 4.96, -1, 4, 0.12, 0.43)
    w.spot(x, 2, 7, 9, 0.31, 'pool')
  }
  for (const s of [-1, 1]) w.box('zinc', 0, 5.85, s * 4.27, 44, 0.51, 4.7)
  w.box('skylight', 0, 5.67, 0, 43, 0.13, 4)
  w.box('tiles', 0, 0.042, 8, 44, 0.083, 3.88)
  for (let i = -5; i <= 5; i++) {
    w.box('steel', i * 3.8, 0.47, 9.62, 0.13, 0.95, 0.13)
    w.box('lamp', i * 3.8, 0.98, 9.62, 0.146, 0.11, 0.146)
    w.spot(i * 3.8, 9.62, 3.67, 3.67, 0.11, 'pool')
  }
  for (let j = -21; j <= 21; j+=2) w.box('steel', j, 5.836, 0, .092, .202, 4.12)
  w.box(a.strip, 0, 5.59, 6.63, 44, 0.106, 0.1)
  w.sign('G A L L E R Y', 12, 5.96, 6.65, 7, 1)
}
function grandstand(w, a) {
  grandstandDeck(w, a)
  for (let j = 0; j < 18; j++) {
    w.box('concrete', 0, j * 0.48 + 0.4, 7 - 0.83 * j, 93, 0.52, 0.86)
    for (let i = 0; i < 9; i++) {
      const center = i * 10.2 - 40.8,
        tread = j * 0.48 + 0.66,
        z = 6.9 - 0.83 * j
      for (let k = -8; k <= 8; k++)
        a.fit(
          w,
          'Shell',
          'seating',
          center + k * 0.53,
          tread,
          z,
          0,
          0,
          1,
          j===4 || j===13
            ? ((j+k+i)%3===0?0x9c382e:0xa43c32)
            : ((i+j*3+k*5+50)%4===0 ? 0x354752 : i%2 ? 0x445561 : 0x30414d),
        )
      w.box('steel', center, tread + 0.23, z, 9.01, 0.12, 0.19)
      if (i < 8) {
        w.box('concrete', center + 5.1, tread + 0.12, z - 0.19, 1.05, 0.24, 0.415)
        w.box('white', center + 5.1, tread + 0.246, z - 0.017, 0.94, 0.015, 0.05)
      }
      w.box(
        a.library.fittings ? 'bench' : 'steel',
        i * 10.2 - 40.8,
        j * 0.48 + 0.78,
        6.9 - 0.83 * j,
        9.1,
        0.38,
        0.49,
      )
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = i * 10.2 - 40.8
    w.sign(String.fromCharCode(i + 65), x, 13.13, 9.5, 1.5, 1.39)
    for (const d of [-1, 1]) {
      const edge = x + d * 4.44
      w.beam('steel', [edge, 1.59, 7.2], [edge, 9.77, -7], 0.047)
      for (let j = 0; j < 18; j += 3)
        w.beam('truss', [edge, 0.56 + j * 0.48, 7 - j * 0.83], [edge, 1.53 + j * 0.48, 7 - j * 0.83], 0.04)
    }
  }
  w.box('concrete', 0, 4, -7.33, 93, 8, 0.45)
  w.box('zinc', 0, 14.4, 0, 96, 0.49, 20)
  w.box('thin', 0, 14.22, 10, 96, 0.19, 0.31)
  for (let i = 0; i <= 16; i++) {
    const x = i * 5.82 - 46.56
    w.beam('steel', [x, 0, -8.49], [x, 14.2, -7.48], 0.242)
    w.beam('titanium', [x, 12.31, -7.4], [x, 14.2, 3], 0.192)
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
  offices(w, a)
  // Access to the instrument shop. The thresholds are 238 mm above datum.
  // Three landings, two risers and a ramp to the north car park.
  w.box('tiles', 0, -.04, 6.84, 27.1, .225, 3.62)
  w.box('concrete', -10, .086, 6.39, 5.41, .287, 2.24)
  w.box('tiles', -10, .067, 7.72, 5.41, .154, .46)
  for(const z of [7.485,7.925])w.box('steel',-10,z<7.6?.224:.144,z,5.43,.017,.05)
  for(const s of [-1,1]){
    w.box('lamp',-10+s*2.39,3.28,6.42,.053,.041,1.82)
    w.beam('titanium',[-10+s*.22,1.08,5.61],[-10+s*.22,1.84,5.61],.035,8)
    for(const y of [1.08,1.84])w.beam('steel',[-10+s*.22,y,5.5],[-10+s*.22,y,5.61],.022)
    w.box('truss',s*13.53,.042,6.85,.064,.13,3.69)
  }
  for(const x of [-5.4,1.8,9.3]){
    a.fit(w,'Planter','concrete',x,.08,7.8)
    a.plant(w,x,7.8,1.67+.12*cos(x),'fir',.61)
    w.spot(x,7.8,2.38,1.68,.083)
  }
  for(let i=0;i<13;i++)w.box('steel',-12+i*2,.081,6.9,.016,.012,3.4)
  // Building end wall: rain-screen cassettes with a recessed vertical joint.
  for(let j=0;j<2;j++)for(let i=0;i<7;i++){
    const y=2.31+j*4.41, z=-4.5+1.5*i, x=j*4-13.36
    w.box('truss',x,y,z,.135,4.14,1.495)
    for(let n=0;n<3;n++) w.box('titanium',x-.09,y+1.37*(n-1),z,.068,1.334,1.459)
  }
  for (let j = 0; j < 2; j++) {
    const x = j * 4,
      y = j * 4.41
    w.box('glazing', x, y + 2.31, 0, 26, 4.2, 10)
    w.box('zinc', x, y + 4.51, 0, 29, 0.46, 12.7)
    for (let side of [-1, 1])
      for (let k = -4; k <= 4; k++) {
        w.box('thin', x + side * 13.04, y + 2.21, k, 0.19, 4.16, 0.83)
        w.box('steel', x + side * 13.22, y + 2.21, k - 0.46, 0.61, 4.2, 0.09)
      }
    for (let i = 0; i < 34; i++) {
      const h = x + i * 0.8 - 13
      if (!j && Math.abs(h+10)<1.9) continue
      if (j === 1 && i % 2 === 0) {
        a.fins.push(v(h,y+2.4,5.49))
      } else w.box('titanium', h, y + 2.4, 5.49, 0.103, 4.32, .83, -.28)
      if (i % 3 === 0) w.box('gold', h, y + 2, -0.4, 0.46, 3, 0.16)
    }
    w.box(a.strip, x, y + 4.23, 6, 28, 0.12, 0.24)
  }
  w.box('concrete', -10, 4.23, 0, 3.7, 8.46, 10.5)
  // Mount the lettering on the entrance fascia, clear of the roof lip.
  w.box('truss',-10,3.8,7.88,5.08,.94,.096)
  w.sign('TECH   /   06', -10, 3.8, 7.934, 4.93, .88)
}
export function campus(c) {
  c.m.service = c.m.floor.clone()
  c.m.service.color.setHex(0xb7b9b8)
  c.m.service.roughness = 0.72
  c.m.lining = c.m.concrete.clone()
  c.m.lining.color.setHex(0xa6acb1)
  c.m.lining.roughness = 0.56
  c.m.lining.normalScale?.setScalar(0.07)
  // Brushed enamel on folds instead of the glossier lacquer on signal panels.
  c.m.fascia = c.m.red.clone()
  c.m.fascia.color.setHex(0x78211d)
  c.m.fascia.roughness = 0.46
  c.m.fascia.metalness = 0.3
  coatingsFor(c)
  roofing(c)
  curtainWall(c.m.glazing)
  c.closeups = []
  paddock(c)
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
  stand(c)
  fins(c)
  service(c, c.closeups)
}
