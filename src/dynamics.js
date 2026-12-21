// Planar single-track model. Distances in m, forces in N, positive yaw is right.
import { models } from './models.js'
const g = 9.81
const clip = (x, l, h) => Math.max(l, Math.min(h, x))
const saturation = (x) => clip(x, 0, 1)
// Macro-scale water film in track coordinates. Match pavement.js in metres.
// Local changes in depth affect tyre grip and the intensity of reflected light.
const station = (c, z = 0) => (c.circuit ? (((c.s + z) % c.circuit) + c.circuit) % c.circuit : c.s + z)
export function film(s, x) {
  return saturation(
    0.51 +
      0.28 * Math.sin(0.245 * s + x * 1.43) +
      0.19 * Math.sin(0.565 * s - x * 1.65) +
      0.13 * Math.sin(0.092 * s + 2.6 * x),
  )
}
export function chassis() {
  return {
    wet: 0,
    steer: 0,
    heading: 0,
    omega: 0,
    delta: 0,
    ax: 0,
    ay: 0,
    pitch: 0,
    pitchV: 0,
    roll: 0,
    rollV: 0,
    heave: 0,
    heaveV: 0,
    wheelAngle: 0,
    load: 0,
    frontSlip: 0,
    rearSlip: 0,
    off: 0,
    shift: 0,
    ratio: 1,
  }
}
const ratios = [0, 3.16, 2.1, 1.58, 1.26, 1.04, 0.89]
export const rpm = (c) => Math.max(1050, (c.v * ratios[c.ratio] * 3.89 * 60) / (2 * Math.PI * 0.362))
function spring(c, key, target, hz, damping, dt) {
  const rate = key + 'V',
    w = hz * 2 * Math.PI
  c[rate] += dt * (w * w * (target - c[key]) - 2 * w * damping * c[rate])
  c[key] += c[rate] * dt
}
// Both tyres on an axle share the available contact patch between drive/braking and cornering.
function axle(alpha, load, mu, longitudinal, stiffness) {
  const total = load * mu
  const fx = clip(longitudinal, -total * 0.965, total * 0.97)
  const lateral = Math.sqrt(Math.max(1, total * total - fx * fx))
  const ratio = (stiffness * alpha) / lateral
  const falloff = 1 - 0.16 * saturation((Math.abs(alpha) - 0.14) * 3)
  return { fx, fy: lateral * Math.tanh(ratio) * falloff, use: Math.abs(ratio) }
}
export function dynamics(c, dt, u, bend, grade) {
  const { gas, brake, steer, hand, analog, assist } = u
  const spec = models[c.model || 0],
    mass = spec.mass,
    base = spec.wheelbase,
    rear = base * spec.frontLoad,
    front = base - rear,
    inertia = mass * base * base * 0.21
  c.steer += (steer - c.steer) * (1 - Math.exp(-dt * (analog ? 18 : steer ? 6 : 9)))
  c.brake = Math.max(brake, Number(hand))
  const speed = c.v,
    v2 = speed * speed,
    safe = Math.max(7, speed)
  const required = (bend * v2) / clip(1 - bend * c.x, 0.78, 1.22)
  const off = (c.off =
    (saturation((Math.abs(c.x + 0.88) - 6.48) * 1.6) + saturation((Math.abs(c.x - 0.88) - 6.48) * 1.6)) * 0.5)
  const water = (z) => {
    const s = station(c, z)
    return 0.5 * (film(s, c.x - 0.89) + film(s, c.x + 0.89))
  }
  const waterF = water(front),
    waterR = water(-rear)
  c.wet = (waterF + waterR) * 0.5
  const mu = (1.46 - 1.0 * off) * (1 - 0.035 * Math.min(1, Math.abs(c.ay) / 13))
  const damp = 0.207 + 0.14 * saturation(speed / 53)
  const muF = mu * (1 - damp * waterF),
    muR = mu * (1 - damp * waterR)
  const lift = v2 * spec.aero
  const transfer = (mass * clip(c.ax, -16, 11) * 0.41) / base
  const fz = (mass * g * rear) / base - transfer + lift * 0.43
  const rz = (mass * g * front) / base + transfer + lift * 0.57
  c.load = fz / (fz + rz)
  c.shift = Math.max(0, c.shift - dt)
  if (!c.shift) {
    if (rpm(c) > 7910 && c.ratio < 6) {
      c.ratio++
      c.shift = 0.095
    } else if (rpm(c) < 4510 && c.ratio > 1) {
      c.ratio--
      c.shift = 0.074
    }
  }
  const torque = 494 - 135 * ((rpm(c) - 5200) / 4500) ** 2
  const drive = ((gas * torque * spec.power * ratios[c.ratio] * 3.89 * 0.935) / 0.362) * (c.shift ? 0.16 : 1)
  // Reduce longitudinal demand as both axles need more lateral grip.
  const trail = assist && !hand ? Math.sqrt(1 - 0.7 * saturation(Math.abs(c.ay) / 12) ** 2) : 1
  const braking = mass * brake * 13.65 * trail
  const beta = Math.asin(clip(c.dx / Math.max(1, speed), -0.76, 0.76)) - c.heading
  const vy = speed * Math.sin(beta)
  const target = c.steer * (analog ? 24 : 21)
  // Steering rack with speed-sensitive ratio and optional lane keeping.
  const follow = assist ? 0.69 * required - clip(c.x * 0.52, -2.8, 2.8) * (1 - Math.abs(c.steer)) : 0
  const command = target + follow
  const headingTarget = clip(command * 0.0058 - (command * rear) / (safe * safe), -0.07, 0.095)
  const damping = (assist ? 2.36 : 1.55) * c.dx
  const request = command - damping
  const rack = Math.atan((base * request) / Math.max(90, v2)) + 0.00165 * request
  const counter = clip((c.heading - headingTarget) * 0.23, -0.11, 0.11)
  const delta = u.direct ? c.steer * 0.535 : clip(rack - counter, -0.535, 0.535)
  c.delta += (delta - c.delta) * (1 - Math.exp(-dt * 22))
  c.frontSlip = c.delta - Math.atan2(vy + front * c.omega, safe)
  c.rearSlip = -Math.atan2(vy - rear * c.omega, safe)
  const f = axle(c.frontSlip, fz, muF, -braking * 0.61, 123000)
  // Drive torque is limited progressively as the rear slip angle builds.
  const tc = 1 - 0.54 * saturation(Math.abs(c.rearSlip) * 9)
  const r = axle(c.rearSlip, rz, hand ? muR * 0.42 : muR, hand ? -rz : drive * tc - braking * 0.39, 147000)
  const frontY = f.fy * Math.cos(c.delta) + f.fx * Math.sin(c.delta)
  const dynamic = saturation((speed - 3) / 6)
  // Stability control uses differential braking to damp excess yaw. The
  // correction is torque limited and disengages for the handbrake and direct input.
  const yawGoal = clip(request, -12, 12) / safe
  const correction =
    assist && !hand && !u.direct ? clip((yawGoal - c.omega) * inertia * 8, -4200, 4200) * (1 - off * 0.79) : 0
  const moment = frontY * front - r.fy * rear + correction
  c.omega +=
    dt *
    (dynamic * (moment / inertia - c.omega * 0.85) -
      (1 - dynamic) * 15 * (c.omega - (speed * Math.tan(c.delta)) / base))
  c.omega = clip(c.omega, -1.7, 1.7)
  const lateral = (frontY + r.fy) / mass
  const ay = lateral * dynamic + ((1 - dynamic) * v2 * Math.tan(c.delta)) / base
  const resist =
    (0.495 + 0.055 * c.wet) * v2 + mass * (0.17 + 0.24 * (1 - gas) + off * (0.49 + 0.063 * speed))
  const accel =
    (f.fx * Math.cos(c.delta) + r.fx - f.fy * Math.sin(c.delta) - resist) / mass -
    g * grade -
    (Math.abs(correction) * dynamic * (1 - off)) / (mass * 0.93)
  const scrub = Math.min(6, Math.abs(beta) * Math.abs(ay) * 0.65)
  c.v = clip(speed + (accel - scrub) * dt, 0, 92)
  if (c.v < 0.35 && !gas) c.v = 0
  c.dx = clip(c.dx + (ay - required) * dt, -0.67 * c.v, 0.67 * c.v)
  c.heading += dt * (c.omega - (bend * speed) / clip(1 - bend * c.x, 0.78, 1.22))
  // Stability control limits extreme spins on the constrained circuit.
  const motion = Math.asin(clip(c.dx / Math.max(1, c.v), -0.7, 0.7))
  const slipCap = hand ? 0.42 : 0.185
  c.heading = clip(c.heading, motion - slipCap, motion + slipCap)
  if (speed < 7) c.heading += (motion - c.heading) * dt * 10
  c.slip =
    saturation(Math.max((Math.max(f.use, r.use) - 1.12) * 0.48, Math.abs(beta) * 4 - 0.32, hand ? 0.92 : 0)) *
    saturation(speed / 8)
  c.ax += (accel - c.ax) * dt * 14
  c.ay += (ay - c.ay) * dt * 14
}
export function suspension(c, dt, bend) {
  if (c.i) {
    c.wet = film(station(c), c.x)
    c.ay = c.v * c.v * bend
    c.ax = -c.brake * 10
    c.delta = Math.atan(models[c.model || 0].wheelbase * bend)
    c.heading = Math.atan2(c.dx, Math.max(3, c.v))
  }
  const curb = (x) => (Math.abs(x) > 6.26 && Math.abs(x) < 7.27 ? 0.053 + 0.016 * Math.sin(c.s * 6) : 0)
  const l = curb(c.x - 0.9),
    r = curb(c.x + 0.9)
  const rough = (0.0018 + c.off * 0.015) * Math.sin(c.s * 3.71) * Math.cos(c.s * 1.37)
  spring(c, 'heave', 0.5 * (l + r) + rough - 0.000004 * c.v * c.v, 4.3, 0.57, dt)
  spring(c, 'pitch', clip(c.ax * 0.00175, -0.028, 0.021), 3.1, 0.64, dt)
  spring(c, 'roll', clip(c.ay * 0.0026 + (r - l) * 0.42, -0.057, 0.057), 3.6, 0.59, dt)
  c.wheelAngle = (c.wheelAngle - (c.v * dt) / 0.376) % (Math.PI * 2)
}
