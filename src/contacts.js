import { along, velocity } from './dynamics.js'
import { models } from './models.js'
import { strike } from './condition.js'

const clamp = (x, low, high) => Math.max(low, Math.min(x, high))
// Oriented footprints in the local track plane. All normal velocities are
// measured at the contact, so glancing blows cost less than head-on impacts.
const axes = (c) => {
  const cos = Math.cos(c.heading),
    sin = Math.sin(c.heading)
  return [
    [cos, sin],
    [-sin, cos],
  ]
}
function extent(basis, s, x) {
  return (
    2.25 * Math.abs(s * basis[0][0] + x * basis[0][1]) + 1.025 * Math.abs(s * basis[1][0] + x * basis[1][1])
  )
}
function zone(c, ds, dx) {
  const cos = Math.cos(c.heading),
    sin = Math.sin(c.heading)
  const forward = ds * cos + dx * sin,
    side = dx * cos - ds * sin
  return Math.abs(forward) > Math.abs(side) ? (forward > 0 ? 'nose' : 'tail') : side > 0 ? 'right' : 'left'
}
function inertia(c) {
  const m = models[c.model]
  return m.mass * m.wheelbase ** 2 * m.inertia
}

export function barrier(c, wall, slope, damage) {
  const side = Math.sign(c.x)
  const ns = -slope / Math.hypot(slope, 1),
    nx = side / Math.hypot(slope, 1)
  const basis = axes(c)
  const depth = (Math.abs(c.x) - wall) * Math.abs(nx) + extent(basis, ns, nx)
  if (depth <= 0) return 0
  c.x -= side * (depth / Math.abs(nx) + 0.002)
  const vs = along(c),
    vx = c.dx
  const speed = vs * ns + vx * nx
  const e = ns * basis[0][0] + nx * basis[0][1],
    l = ns * basis[1][0] + nx * basis[1][1]
  const arm = clamp(e * 12, -1, 1) * 2.25 * l - clamp(l * 12, -1, 1) * 1.025 * e
  const mass = models[c.model].mass,
    inertiaPerKg = inertia(c) / mass
  const approach = Math.max(0, speed + c.omega * arm)
  const impulse = (1.13 * approach) / (1 + (arm * arm) / inertiaPerKg)
  const slide = vs * nx - vx * ns
  const friction = clamp(slide, -impulse * 0.27, impulse * 0.27)
  velocity(c, vs - ns * impulse - nx * friction, vx - nx * impulse + ns * friction)
  c.omega -= (arm * impulse) / inertiaPerKg
  strike(c, zone(c, ns, nx), impulse, damage)
  return impulse
}

export function contact(a, b, ds, dx, damage) {
  if (ds * ds + dx * dx > 25) return 0
  const aa = axes(a),
    bb = axes(b)
  let ns = 0,
    nx = 0,
    depth = Infinity
  for (const [s, x] of [...aa, ...bb]) {
    const projection = ds * s + dx * x
    const overlap = extent(aa, s, x) + extent(bb, s, x) - Math.abs(projection)
    if (overlap <= 0) return 0
    if (overlap < depth) {
      const sign = projection < 0 ? -1 : 1
      ns = s * sign
      nx = x * sign
      depth = overlap
    }
  }
  const ma = models[a.model].mass,
    mb = models[b.model].mass,
    ia = inertia(a),
    ib = inertia(b)
  const arm = 0.5 * (ds * nx - dx * ns)
  const va = along(a),
    vb = along(b)
  const closing = ns * (va - vb) + nx * (a.dx - b.dx) + arm * (a.omega + b.omega)
  const impulse = (1.11 * Math.max(0, closing)) / (1 / ma + 1 / mb + arm * arm * (1 / ia + 1 / ib))
  const deltaA = impulse / ma,
    deltaB = impulse / mb
  velocity(a, va - deltaA * ns, a.dx - deltaA * nx)
  velocity(b, vb + deltaB * ns, b.dx + deltaB * nx)
  a.omega -= (arm * impulse) / ia
  b.omega -= (arm * impulse) / ib
  // Position correction is separate from the impulse, with no free progress
  // for the leading car when another car overlaps its rear.
  if (ns >= 0) a.s -= depth * ns
  else b.s += depth * ns
  a.x -= (depth * nx * mb) / (ma + mb)
  b.x += (depth * nx * ma) / (ma + mb)
  strike(a, zone(a, ns, nx), deltaA, damage)
  strike(b, zone(b, -ns, -nx), deltaB, damage)
  return deltaA
}
