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
export function chassis() {
  return {
    ...condition(),
    pressure: 0,
    gas: 0,
    driveSpin: 0,
    backward: false,
    reverse: false,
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
const wheelRadius = 0.362
export const rpm = (c) =>
  Math.max(
    1050,
    (Math.abs((c.bodySpeed ?? c.v) + c.driveSpin) * ratios[c.ratio] * 3.89 * 60) /
      (2 * Math.PI * wheelRadius),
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
    (Math.abs((c.bodySpeed ?? c.v) + c.driveSpin) * ratios[next] * 3.89 * 60) / (2 * Math.PI * wheelRadius) >
      8180
  )
    return false
  c.ratio = next
  c.shift = models[c.model].shiftTime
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
  const ratio = ratios[c.ratio] * 3.89
  const health =
    1 - (c.damageEnabled ? c.damage.engine * 0.68 : 0) - 0.16 * saturation((c.coolant - 110) / 20)
  const cut = rev > 8180 || c.fuel <= 0 || (reverse && c.v > 11) ? 0 : c.shift ? 0.1 : 1
  const power = throttle * Math.max(0, torque) * spec.power * health * cut
  const drag = (1 - throttle) * (0.0038 * rev + 6) * saturation((c.bodySpeed - 3) / 6)
  c.power = (power * rev * Math.PI) / 30
  return ((power * (reverse ? -1 : 1) - drag) * ratio * 0.935) / wheelRadius
}

function steering(c, dt, u, spec, bend) {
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
export function dynamics(c, dt, u, bend, grade) {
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
  const drive = drivetrain(c, spec, dt, c.gas, c.reverse, u.manual)
  const downforce = v2 * spec.aero
  const transfer = (mass * clip(c.ax, -16, 11) * spec.cg) / base
  const frontLoad = mass * g * spec.frontLoad - transfer + downforce * 0.43 * (1 - 0.52 * (d?.nose || 0))
  const rearLoad = mass * g * (1 - spec.frontLoad) + transfer + downforce * 0.57 * (1 - 0.64 * (d?.tail || 0))
  c.load = frontLoad / (frontLoad + rearLoad)
  const sideTransfer = (mass * clip(c.ay, -17, 17) * spec.cg) / spec.track
  const trail = u.assist && !hand ? Math.sqrt(1 - 0.7 * saturation(Math.abs(c.ay) / 12) ** 2) : 1
  const pedal = mass * c.pressure * 14.25 * trail
  const dynamic = saturation((speed - 3) / 5)
  c.driveSpin = 0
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
    const roadX = c.x + x * co + z * si
    const water = c.surfaceWet ? film(station(c, z * co - x * si), roadX) : 0
    const dirt = c.apron && roadX > 0 ? 0 : saturation((Math.abs(roadX) - 6.48) * 1.6)
    off += dirt * 0.25
    wet += water * 0.25
    const load = isFront ? frontLoad : rearLoad
    const lateralLoad = sideTransfer * (isFront ? spec.rollBalance : 1 - spec.rollBalance)
    w.load = clip(0.5 * load - side * lateralLoad, load * 0.025, load * 0.975)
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
    const loadScale = clip(1 - 0.095 * (w.load / (mass * g * 0.25) - 1), 0.83, 1.09)
    const mu =
      (1.49 - dirt * 1.04) * loadScale * gripFactor(w) * (1 - water * (0.21 + 0.145 * saturation(speed / 53)))
    const capacity = w.load * mu * (1 - (d?.suspension || 0) * 0.24)
    const split = isFront ? spec.frontDrive : 1 - spec.frontDrive
    const driveForce = 0.5 * drive * split
    const bias = isFront ? spec.brakeBias : 1 - spec.brakeBias
    const brake = 0.5 * pedal * bias * brakeFactor(w)
    const lock = hand && !isFront
    const brakeDir = clip(rolling / 1.35, -1, 1)
    const cornering = (isFront ? 63000 : 73500) * (w.load / 3300) ** 0.68
    const latDemand = Math.sin(1.52 * Math.atan((w.slip * cornering) / (1.52 * capacity)))
    const absLimit = capacity * Math.sqrt(1 - 0.59 * latDemand ** 2) * 0.975
    const tcLimit = capacity * Math.sqrt(1 - 0.78 * latDemand ** 2) * 0.97
    const abs = u.abs !== false && !lock
    const tc = u.tc !== false && !lock
    const locked = (lock || (!abs && brake > capacity)) && Math.abs(rolling) > 1.4
    const spinning = !tc && Math.abs(driveForce) > capacity
    if (abs && brake > absLimit && speed > 3) c.absActive = true
    if (tc && Math.abs(driveForce) > tcLimit) c.tcActive = true
    const motive = tc ? clip(driveForce, -tcLimit, tcLimit) : driveForce
    const braking = lock ? capacity : abs ? Math.min(brake, absLimit) : brake
    const desired = motive - braking * brakeDir
    const cap = capacity * (locked ? 0.79 : spinning ? 0.86 : 1)
    w.fx = clip(desired, -cap * 0.99, cap * 0.99)
    const available = Math.sqrt(Math.max(0, cap * cap - w.fx * w.fx))
    w.fy = latDemand * available
    if (locked) {
      const velocity = Math.max(1, Math.hypot(rolling, cross))
      w.fx = (-cap * rolling) / velocity
      w.fy = (-cap * cross) / velocity
    }
    // With traction control, an axle is torque-limited by its less loaded
    // wheel. ABS allows a small split across the axle on mixed surfaces.
    if (i % 2 && !locked) {
      const other = c.wheels[i - 1]
      if (w.fx * other.fx > 0) {
        const pulling = w.fx * rolling > 0
        const cap =
          Math.min(Math.abs(w.fx), Math.abs(other.fx)) + (pulling ? 0 : 96 + 650 * dirt + 650 * other.dirt)
        if ((pulling && tc) || (!pulling && abs)) {
          const change = clip(other.fx, -cap, cap) - other.fx
          forceX += change * Math.cos(other.angle)
          forceY += change * Math.sin(other.angle)
          moment += change * (z * Math.sin(other.angle) + x * Math.cos(other.angle))
          other.fx += change
          other.utilization = Math.hypot(other.fx, other.fy) / other.capacity
          w.fx = clip(w.fx, -cap, cap)
        }
      }
    }
    w.dirt = dirt
    w.capacity = capacity
    const fx = w.fx * cos - w.fy * sin,
      fy = w.fy * cos + w.fx * sin
    forceX += fx
    forceY += fy
    moment += fy * z - fx * x
    w.utilization = Math.hypot(w.fx, w.fy) / capacity
    // Below the traction limit invert the brush curve to estimate elastic
    // tread slip. Beyond breakaway, integrate excess axle torque against
    // the wheel and reflected driveline inertia until the tyre hooks up.
    const elastic = 0.115 * (1 - Math.cbrt(1 - Math.abs(w.fx) / capacity)) * Math.sign(w.fx)
    const inertiaWheel = 1.48 + split * (0.55 + 0.021 * ratios[c.ratio] ** 2 * 3.89 ** 2)
    const gain = (dt * wheelRadius ** 2) / inertiaWheel
    if (locked) w.spin = 0
    else if (spinning && Math.sign(desired) === Math.sign(driveForce)) {
      w.spin = clip(w.spin + gain * (desired - w.fx), -38, 38)
    } else {
      const recovery = gain * Math.max(0.1 * capacity, capacity - Math.abs(w.fx))
      w.spin -= clip(w.spin, -recovery, recovery)
    }
    c.driveSpin += 0.5 * split * w.spin
    const rotation = locked ? 0 : rolling + elastic * Math.abs(rolling) + w.spin
    w.rimSpeed = rotation
    w.slipRatio = (rotation - rolling) / Math.max(1.4, Math.abs(rolling))
    w.rotation = (w.rotation - (rotation * dt) / wheelRadius) % (2 * Math.PI)
    slip = Math.max(
      slip,
      locked || spinning
        ? 1
        : Math.max(saturation((Math.abs(w.slip) - 0.078) * 5), saturation(Math.abs(w.spin) / 5)),
    )
    heatWheel(
      w,
      dt,
      speed,
      Math.min(braking, capacity) * Math.abs(rotation),
      Math.abs(cross * w.fy) + Math.abs((rolling - rotation) * w.fx),
      water,
    )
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
    g * grade * co
  const ay = forceY / mass - (resistance * lateral) / Math.max(speed, 0.1) + g * grade * si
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
    c.wet = c.surfaceWet ? film(station(c), c.x) : 0
    c.ay = c.v * c.v * bend
    c.ax = -c.brake * 10
    c.delta = Math.atan(models[c.model || 0].wheelbase * bend)
    c.heading = Math.atan2(c.dx, Math.max(3, c.v))
  }
  const curb = (x) =>
    c.apron && x > 0 ? 0 : Math.abs(x) > 6.26 && Math.abs(x) < 7.27 ? 0.053 + 0.016 * Math.sin(c.s * 6) : 0
  const l = curb(c.x - 0.9),
    r = curb(c.x + 0.9)
  const rough = (0.0018 + c.off * 0.015) * Math.sin(c.s * 3.71) * Math.cos(c.s * 1.37)
  spring(c, 'heave', 0.5 * (l + r) + rough - 0.000004 * c.v * c.v, 4.3, 0.57, dt)
  spring(c, 'pitch', clip(c.ax * 0.00175, -0.028, 0.021), 3.1, 0.64, dt)
  spring(c, 'roll', clip(c.ay * 0.0026 + (r - l) * 0.42, -0.057, 0.057), 3.6, 0.59, dt)
  c.wheelAngle = (c.wheelAngle - (c.v * dt) / 0.376) % (Math.PI * 2)
}
