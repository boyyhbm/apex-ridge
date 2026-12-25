import { spaKerb } from './spa.js'
// In metres, relative to the statically loaded car. Positive hub travel points
// upward. A raised right side produces positive roll.
const limit = (x, bound) => Math.max(-bound, Math.min(bound, x))
export const tyreStiffness = 262000
export const kerbProfile = [
  [6.28, 0.018],
  [6.48, 0.065],
  [7.13, 0.09],
  [7.29, 0],
]
export function kerb(x) {
  const u = Math.abs(x)
  if (u < 6.18 || u >= 7.29) return 0
  let a = 6.18,
    h = 0
  for (const [b, y] of kerbProfile) {
    if (u <= b) return h + ((y - h) * (u - a)) / (b - a)
    a = b
    h = y
  }
  return 0
}
// Use complete periods around a lap, including where the distance wraps.
const phase = (frequency, s, lap) =>
  lap ? (Math.round((frequency * lap) / (2 * Math.PI)) * 2 * Math.PI * s) / lap : frequency * s
export function roadHeight(s, x, apron = false, excitation = 1, lap = 0, sector = false) {
  if (apron && x > 0) return 0
  // Average over the tread. The rear wheel encounters the same bump one
  // wheelbase later, independent of tick rate and speed.
  const curb = (kerb(x - 0.104) + kerb(x) * 2 + kerb(x + 0.104)) * 0.25
  const shoulder = Math.max(0, Math.min(1, (Math.abs(x) - 7.2) * 2.5))
  const rough =
    Math.sin(phase(1.17, s, lap) + 0.54 * x) * 0.48 +
    Math.sin(phase(3.21, s, lap) + x) * 0.34 +
    Math.cos(phase(5.43, s, lap) - 2.8 * x) * 0.18
  return (
    curb * (sector ? spaKerb(s, x) : 1) * (1 + 0.052 * Math.sin(phase(10.3, s, lap))) +
    (0.00095 * excitation + 0.012 * shoulder) * rough -
    0.008 * shoulder
  )
}
export function resetCorner(w) {
  return Object.assign(w, {
    load: 0,
    hub: 0,
    hubV: 0,
    compression: 0,
    damper: 0,
    road: 0,
    force: 0,
    free: true,
    relaxedSlip: 0,
    absScale: 1,
    traction: 1,
    spin: 0,
    abs: false,
    tc: false,
    capacity: 0,
    brakeWork: 0,
    scrub: 0,
  })
}
export function ride(c, spec, mass, dt, grade, verticalCurve, co, si, frontAero, rearAero) {
  const { wheelbase: base, track, frontLoad: share, cg, rideHz, unsprung } = spec
  const bodyMass = mass - 4 * unsprung
  const weight = 9.81 * Math.sqrt(Math.max(0, 1 - grade * grade))
  const lift = limit(verticalCurve * (c.v * c.v - c.dx * c.dx), 6.5)
  const contactX = limit(c.ax + 9.81 * grade * co, 24)
  const contactY = limit(c.ay - 9.81 * grade * si, 24)
  const fz = mass * weight,
    aero = frontAero + rearAero
  const count = Math.ceil(dt * 360 - 1e-8),
    h = dt / count
  for (let i = 0; i < 4; i++) {
    const w = c.wheels[i]
    if (w.hub === undefined) resetCorner(w)
    const x = ((i % 2) - 0.5) * track,
      z = base * ((i < 2 ? 1 : 0) - share)
    w.roadX = c.x + x * co + z * si
    w.roadS = c.s + z * co - x * si
    w.road = roadHeight(w.roadS, w.roadX, c.apron, Math.min(1, c.v / 4), c.circuit, c.spa)
    w.load = 0
  }
  for (let j = 0; j < count; j++) {
    let up = -aero - bodyMass * lift,
      pitch = mass * contactX * cg - base * ((1 - share) * frontAero - share * rearAero),
      roll = mass * contactY * cg
    for (let i = 0; i < 4; i++) {
      const w = c.wheels[i],
        x = ((i % 2) - 0.5) * track,
        z = base * ((i < 2 ? 1 : 0) - share)
      w.compression = w.hub - c.heave - z * c.pitch - x * c.roll
      w.damper = w.hubV - c.heaveV - z * c.pitchV - x * c.rollV
    }
    for (let i = 0; i < 4; i++) {
      const w = c.wheels[i],
        front = i < 2
      const x = ((i % 2) - 0.5) * track,
        z = base * ((front ? 1 : 0) - share)
      const portion = (front ? share : 1 - share) * 0.5
      const resting = fz * portion
      const cornerMass = mass * portion - unsprung
      const k = cornerMass * (2 * Math.PI * rideHz[front ? 0 : 1]) ** 2
      const damping = 2 * Math.sqrt(k * cornerMass) * (w.damper > 0 ? 0.39 : 0.55)
      const bar = spec.antiRoll * (front ? spec.rollBalance : 1 - spec.rollBalance)
      const bumpStop =
        420000 * Math.max(0, w.compression - 0.038) + 290000 * Math.min(0, w.compression + 0.053)
      const spring =
        k * w.compression +
        limit(damping * w.damper, 4800) +
        bumpStop +
        bar * (w.compression - c.wheels[i ^ 1].compression)
      // No tensile tyre force. An unloaded tyre can lose contact.
      const tyre = Math.max(0, resting + tyreStiffness * (w.road - w.hub) - 360 * w.hubV)
      w.force = spring
      w.load += tyre / count
      w.hubV += h * ((tyre - resting - spring) / unsprung - lift)
      w.hub += w.hubV * h
      up += spring
      pitch += spring * z
      roll += spring * x
    }
    c.heaveV += (h * up) / bodyMass
    c.pitchV += (h * pitch) / (bodyMass * base * base * 0.226)
    c.rollV += (h * roll) / (bodyMass * 0.37)
    c.heave += h * c.heaveV
    c.pitch += h * c.pitchV
    c.roll += h * c.rollV
  }
  const front = c.wheels[0].load + c.wheels[1].load
  const total = front + c.wheels[2].load + c.wheels[3].load
  c.load = total > 1 ? front / total : share
  c.verticalG = total / (mass * 9.81)
}
