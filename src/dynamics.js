import { spaKerb, sectorDirt } from './spa.js'
import { ride } from './ride.js'
import { tyre } from './tyre.js'
import { condition, gripFactor, brakeFactor, heatWheel, service } from './condition.js'
// Planar four-wheel model. Distances in m, forces in N, positive yaw is right.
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
// Accelerated drying after showers. Water clears from the driven corridor
// first. The same time constants drive tyre grip and the road material.
export function moisture(seconds, offset) {
  if (!seconds) return 1
  const channel = saturation((Math.abs(offset) - 0.95) / 1.3)
  return Math.exp(-seconds / (78 + 192 * channel * channel * (3 - 2 * channel)))
}
function waterAt(c, s, x) {
  return c.surfaceWet ? film(s, x) * moisture(c.dryTime, x - c.groove) : 0
}
export function chassis() {
  return {
    ...condition(),
    bank: 0,
    pressure: 0,
    verticalG: 1,
    gas: 0,
    driveSpin: 0,
    backward: false,
    reverse: false,
    wet: 0,
    dryTime: 0,
    groove: 0,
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
function gearing(c, gear = c.ratio) {
  const spec = models[c.model || 0]
  return spec.ratios[gear] * spec.finalDrive
}
const wheelRadius = 0.362
export const rpm = (c) =>
  Math.max(
    1050,
    (Math.abs((c.bodySpeed ?? c.v) + c.driveSpin) * gearing(c) * 60) / (2 * Math.PI * wheelRadius),
  )
function spring(c, key, target, hz, damping, dt) {
  const rate = key + 'V',
    w = hz * 2 * Math.PI
  c[rate] += dt * (w * w * (target - c[key]) - 2 * w * damping * c[rate])
  c[key] += c[rate] * dt
}
export function along(c) {
  return (c.backward ? -1 : 1) * Math.sqrt(Math.max(0, c.v * c.v - c.dx * c.dx))
}
export function velocity(c, tangent, lateral) {
  c.backward = tangent < 0
  c.v = Math.hypot(tangent, lateral)
  c.dx = lateral
}
export function changeGear(c, direction) {
  if (c.reverse || c.shift > 0) return false
  const next = c.ratio + direction
  if (
    next < 1 ||
    next > 6 ||
    (Math.abs((c.bodySpeed ?? c.v) + c.driveSpin) * gearing(c, next) * 60) / (2 * Math.PI * wheelRadius) >
      8180
  )
    return false
  c.ratio = next
  c.shift = models[c.model || 0].shiftTime
  return true
}
function drivetrain(c, spec, dt, throttle, reverse, manual) {
  c.shift = Math.max(0, c.shift - dt)
  if (!c.shift) {
    if (reverse) c.ratio = 1
    else if (!manual && Math.abs(c.driveSpin) < 1.8 && rpm(c) > 7910 && c.ratio < 6) {
      c.ratio++
      c.shift = spec.shiftTime
    } else if (!manual && rpm(c) < 4510 && c.ratio > 1) {
      c.ratio--
      c.shift = spec.shiftTime * 0.86
    }
  }
  const rev = rpm(c)
  const torque = spec.torque * (1 - 0.28 * ((rev - spec.peak) / 4500) ** 2)
  const ratio = gearing(c)
  const health =
    1 - (c.damageEnabled ? c.damage.engine * 0.68 : 0) - 0.16 * saturation((c.coolant - 110) / 20)
  const cut = rev > 8180 || c.fuel <= 0 || (reverse && c.v > 11) ? 0 : c.shift ? 0.1 : 1
  const power =
    throttle *
    Math.min(Math.max(0, torque) * spec.power, (spec.maximumKW * 30000) / (Math.PI * rev)) *
    health *
    cut
  const drag = (1 - throttle) * (0.0038 * rev + 6) * saturation((c.bodySpeed - 3) / 6)
  c.power = (power * rev * Math.PI) / 30
  return ((power * (reverse ? -1 : 1) - drag) * ratio * 0.935) / wheelRadius
}

function steering(c, dt, u, spec, bend) {
  c.directRack = !!u.direct
  if (Number.isFinite(u.roadAngle)) {
    c.steer = u.steer
    c.delta = clip(u.roadAngle, -spec.maxLock, spec.maxLock)
    c.yawGoal = 0
    return
  }
  const rate = u.direct ? 34 : u.analog ? 16 : u.steer ? 5.4 : 9
  c.steer += (u.steer - c.steer) * -Math.expm1(-dt * rate)
  const v2 = c.v * c.v
  // The default rack responds only to driver input. Speed sensitivity is
  // limited to keyboard and thumbstick travel, never the USB wheel.
  let requested = c.steer * 0.535
  c.yawGoal = 0
  if (!u.direct) {
    const reach = 0.47 / (1 + v2 * 0.0055) + 0.011
    requested = reach * c.steer
    if (u.assist && !u.hand && !c.reverse) {
      const required = (bend * v2) / clip(1 - bend * c.x, 0.65, 1.35)
      const command =
        c.steer * (u.analog ? 21 : 18) +
        0.69 * required -
        clip(c.x * 0.52, -2.8, 2.8) * (1 - Math.abs(c.steer))
      const request = command - 2.36 * c.dx
      const ideal = clip(
        command * 0.0058 - (command * spec.wheelbase * spec.frontLoad) / Math.max(49, v2),
        -0.07,
        0.095,
      )
      const drift = c.heading - Math.atan2(c.dx, along(c))
      const counter = clip(Math.atan2(Math.sin(drift), Math.cos(drift)) * 0.75 - ideal * 0.23, -0.36, 0.36)
      requested = Math.atan((spec.wheelbase * request) / Math.max(90, v2)) + 0.00165 * request - counter
      c.yawGoal = clip(request, -12, 12) / Math.max(7, c.v)
    }
  }
  c.delta += (clip(requested, -0.535, 0.535) - c.delta) * -Math.expm1(-dt * (u.direct ? 48 : 23))
}

// Four contact patches. Velocities are projected onto each wheel's heading.
// Longitudinal demand and lateral slip share the same friction ellipse.
export function dynamics(c, dt, u, bend, grade, verticalCurve = 0) {
  const spec = models[c.model || 0],
    base = spec.wheelbase,
    rear = base * spec.frontLoad,
    front = base - rear
  const mass = spec.mass + (c.fuel - 66) * 0.744,
    inertia = mass * base * base * spec.inertia
  const speed = c.v,
    v2 = speed * speed
  const co = Math.cos(c.heading),
    si = Math.sin(c.heading)
  const tangent = along(c)
  const longitudinal = tangent * co + c.dx * si,
    lateral = c.dx * co - tangent * si
  c.bodySpeed = longitudinal
  c.damageEnabled = u.damage !== false
  const d = c.damageEnabled ? c.damage : null
  const hand = !!u.hand
  c.reverse = !!u.reverse && (longitudinal < 1 || c.reverse)
  c.gas = c.reverse ? 1 : u.gas
  c.brake = Math.max(u.brake, +hand, u.reverse && !c.reverse ? 1 : 0)
  const brakeRequest = hand ? u.brake : c.brake
  c.pressure += (brakeRequest - c.pressure) * -Math.expm1(-dt * 36)
  steering(c, dt, u, spec, bend)
  const engagement = 1 - saturation(u.clutch || 0)
  const drive = drivetrain(c, spec, dt, c.gas, c.reverse, u.manual) * engagement
  c.power *= engagement
  const downforce = v2 * spec.aero
  const frontAero = downforce * 0.43 * (1 - 0.52 * (d?.nose || 0))
  const rearAero = downforce * 0.57 * (1 - 0.64 * (d?.tail || 0))
  ride(c, spec, mass, dt, grade, verticalCurve, co, si, frontAero, rearAero)
  const trail = u.assist && !hand ? Math.sqrt(1 - 0.7 * saturation(Math.abs(c.ay) / 12) ** 2) : 1
  const pedal = mass * c.pressure * 17.95 * trail
  const dynamic = saturation((speed - 3) / 5)
  // Brake the outside front wheel on excess yaw. The same combined slip,
  // thermal and ABS limits as the driver brake still apply.
  const yawTarget = clip(
    (longitudinal * Math.tan(c.delta)) / base,
    -11 / Math.max(1, speed),
    11 / Math.max(1, speed),
  )
  const excess = Math.sign(c.omega) * (c.omega - yawTarget)
  const intervene =
    u.stability && !hand && longitudinal > 6
      ? saturation((excess - 0.14) * 3) * saturation((Math.abs(lateral) - 0.55) / 1.4)
      : 0
  c.escActive = intervene > 0
  c.driveSpin = 0
  let biasTorque = 0
  let forceX = 0,
    forceY = 0,
    moment = 0,
    wet = 0,
    off = 0,
    slip = 0
  c.absActive = c.tcActive = false
  c.frontSlip = c.rearSlip = 0
  for (let i = 0; i < 4; i++) {
    const w = c.wheels[i],
      isFront = i < 2,
      side = i % 2 ? 1 : -1
    const z = isFront ? front : -rear,
      x = side * spec.track * 0.5
    const roadX = w.roadX
    const water = waterAt(c, station(c, z * co - x * si), roadX)
    const local = c.spa && w.roadS >= 640 && w.roadS < 1280
    const curb = local
      ? spaKerb(w.roadS, roadX) *
        saturation((Math.abs(roadX) - 6.18) * 6) *
        saturation((7.29 - Math.abs(roadX)) * 6)
      : c.apron && roadX > 0
        ? 0
        : saturation((Math.abs(roadX) - 6.18) * 6)
    const dirt = local
      ? sectorDirt(w.roadS, roadX, c.leftWall ?? 32)
      : c.apron && roadX > 0
        ? 0
        : saturation((Math.abs(roadX) - 7.07) * 4.3) * (c.paved ? 0.12 : 1)
    off += dirt * 0.25
    wet += water * 0.25
    const toe = d ? (d.left - d.right) * 0.013 * (isFront ? 1 : -0.33) : 0
    w.angle = (isFront ? Math.atan2(Math.tan(c.delta) * base, base - x * Math.tan(c.delta)) : 0) + toe
    const cos = Math.cos(w.angle),
      sin = Math.sin(w.angle)
    const vx = longitudinal - c.omega * x,
      vy = lateral + c.omega * z
    const rolling = vx * cos + vy * sin
    const cross = vy * cos - vx * sin
    w.slip = Math.atan2(-cross, Math.max(6, Math.abs(rolling)))
    if (isFront) c.frontSlip += w.slip * 0.5
    else c.rearSlip += w.slip * 0.5
    const loadScale = clip(1 - 0.112 * (w.load / (mass * g * 0.25) - 1), 0.77, 1.11)
    const hydro = saturation((speed - 31) / 33) * saturation((water - 0.65) / 0.35)
    const mu =
      spec.friction *
      (1 - dirt * 0.67 - curb * (1 - dirt) * (0.09 + water * 0.17)) *
      loadScale *
      gripFactor(w) *
      (1 - water * (0.28 + 0.17 * saturation(speed / 53)) - 0.18 * hydro)
    w.capacity = w.load * mu * (1 - (d?.suspension || 0) * 0.24)
    w.dirt = dirt
    const split = isFront ? spec.frontDrive : 1 - spec.frontDrive
    const driveForce = 0.5 * drive * split
    // Limited slip differential: equal and opposite bias, computed from the
    // same pre-step axle velocities, bounded by the torque at that axle.
    if (i % 2 === 0) {
      const right = c.wheels[i + 1]
      const maxBias = split > 0 ? (0.37 * Math.abs(driveForce) + 145) * spec.differential : 0
      biasTorque = w.free || right.free ? 0 : clip((right.rimSpeed - w.rimSpeed) * 390, -maxBias, maxBias)
    }
    const bias = isFront ? spec.brakeBias : 1 - spec.brakeBias
    const escBrake = isFront && side * c.omega < 0 ? intervene * 1800 : 0
    const brake = (0.5 * pedal * bias + escBrake) * brakeFactor(w)
    const cornering = (isFront ? 63500 : 74300) * (w.load / 3300) ** 0.68
    const relaxation = (isFront ? 0.285 : 0.34) * (1 + 0.4 * water + 0.45 * w.wear)
    w.relaxedSlip +=
      (w.slip - w.relaxedSlip) * -Math.expm1((-dt * Math.max(5, Math.abs(rolling))) / relaxation)
    const latDemand = Math.sin(
      1.56 * Math.atan((w.relaxedSlip * cornering) / (1.56 * Math.max(w.capacity, 1))),
    )
    const wheelMass = (1.44 + split * (0.44 + 0.009 * gearing(c) ** 2)) / wheelRadius ** 2
    tyre(
      w,
      dt,
      driveForce - side * biasTorque,
      brake,
      hand && !isFront,
      u.abs !== false,
      u.tc !== false,
      rolling,
      cross,
      latDemand,
      wheelMass,
      water,
    )
    c.absActive ||= w.abs
    c.tcActive ||= w.tc
    c.driveSpin += 0.5 * split * w.spin
    const fx = w.fx * cos - w.fy * sin,
      fy = w.fy * cos + w.fx * sin
    forceX += fx
    forceY += fy
    moment += fy * z - fx * x
    w.rotation = (w.rotation - (w.rimSpeed * dt) / wheelRadius) % (2 * Math.PI)
    slip = Math.max(
      slip,
      saturation((Math.abs(w.slip) - 0.078) * 5),
      saturation((Math.abs(w.slipRatio) - 0.102) * 3.2),
    )
    heatWheel(w, dt, speed, w.brakeWork, w.scrub, water)
  }
  c.wet = wet
  c.off = off
  const drag = (spec.drag + 0.055 * wet + 0.25 * (d?.nose || 0) + 0.16 * (d?.tail || 0)) * v2
  const resistance = (drag / mass + 0.17 + off * (0.49 + 0.063 * speed)) * Math.min(1, speed)
  const correcting = u.assist && !hand && !u.direct && !c.reverse
  const esc = correcting
    ? clip(
        ((c.yawGoal - c.omega) * 6 + Math.atan2(lateral, Math.max(4, longitudinal)) * 22) * inertia,
        -5100,
        5100,
      ) *
      (1 - 0.79 * off)
    : 0
  const yaw = (longitudinal * Math.tan(c.delta)) / base
  c.omega +=
    dt * (dynamic * ((moment + esc) / inertia - 0.48 * c.omega) - (1 - dynamic) * 17 * (c.omega - yaw))
  const ax =
    forceX / mass -
    ((resistance + (Math.abs(esc) * dynamic * (1 - off)) / (mass * 0.93)) * longitudinal) /
      Math.max(speed, 0.1) -
    g * (grade * co + (c.bank || 0) * si)
  const ay =
    forceY / mass - (resistance * lateral) / Math.max(speed, 0.1) + g * (grade * si - (c.bank || 0) * co)
  let nextX = longitudinal + ax * dt,
    nextY = lateral + ay * dt
  // At walking speed tyre slip is ill-conditioned. Blend towards rolling
  // constraints, leaving the wheelbase and steering angle in control.
  nextY += (1 - dynamic) * (rear * c.omega - nextY)
  if (speed < 0.35 && !c.gas && (!u.reverse || brakeRequest)) {
    nextX = nextY = 0
  }
  const ds = tangent / clip(1 - c.x * bend, 0.45, 1.75)
  const turn = dt * ds * bend
  const a = c.heading - turn
  velocity(c, nextX * Math.cos(a) - nextY * Math.sin(a), nextX * Math.sin(a) + nextY * Math.cos(a))
  c.heading += dt * c.omega - turn
  c.slip = slip * saturation(speed / 6)
  c.ax += (ax - c.ax) * dt * 14
  c.ay += (ay - c.ay) * dt * 14
  service(c, dt, c.power, off)
}
export function suspension(c, dt, bend) {
  if (c.i) {
    c.wet = waterAt(c, station(c), c.x)
    c.ay = c.v * c.v * bend
    c.ax = -c.brake * 10
    c.delta = Math.atan(models[c.model || 0].wheelbase * bend)
    c.heading = Math.atan2(c.dx, Math.max(3, c.v))
  }
  if (!c.i) return
  const curb = (x) =>
    c.apron && x > 0
      ? 0
      : Math.abs(x) > 6.26 && Math.abs(x) < 7.27
        ? (c.spa ? spaKerb(c.s, x) : 1) * (0.053 + 0.016 * Math.sin(c.s * 6))
        : 0
  const l = curb(c.x - 0.9),
    r = curb(c.x + 0.9)
  const rough = (0.0018 + c.off * 0.015) * Math.sin(c.s * 3.71) * Math.cos(c.s * 1.37)
  spring(c, 'heave', 0.5 * (l + r) + rough - 0.000004 * c.v * c.v, 4.3, 0.57, dt)
  spring(c, 'pitch', clip(c.ax * 0.00175, -0.028, 0.021), 3.1, 0.64, dt)
  spring(c, 'roll', clip(c.ay * 0.0026 + (r - l) * 0.42, -0.057, 0.057), 3.6, 0.59, dt)
  c.wheelAngle = (c.wheelAngle - (c.v * dt) / 0.376) % (Math.PI * 2)
}
