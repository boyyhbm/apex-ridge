import { TorqueMonitor } from './steering-torque.js'
import { clamp } from './race.js'
export function devices() {
  try {
    return Array.from(navigator.getGamepads?.() || []).filter(Boolean)
  } catch {
    return []
  }
}
// Capture both physical axes and analog buttons. Pedals may appear as another USB device.
export function snapshot(pads) {
  const result = {}
  pads.forEach((pad, i) => {
    const prefix = JSON.stringify([pad.id, pads.slice(0, i).filter((p) => p.id === pad.id).length])
    pad.axes.forEach((v, j) => (result[prefix + 'a' + j] = v))
    pad.buttons.forEach((v, j) => (result[prefix + 'b' + j] = v.value))
  })
  return result
}
export function identify(rest, current, ignore = []) {
  const key = Object.keys(rest)
    .filter((k) => current[k] != null && !ignore.includes(k))
    .sort((a, b) => Math.abs(current[b] - rest[b]) - Math.abs(current[a] - rest[a]))[0]
  if (!key || Math.abs(current[key] - rest[key]) < 0.24) return null
  return { key, rest: rest[key], max: current[key] }
}
function normalized(binding, v) {
  if (v == null) return 0
  return clamp((v - binding.rest) / (binding.max - binding.rest), 0, 1)
}
export function wheel(mapping, values) {
  const { left, right, gas, brake } = mapping
  const read = (b) => normalized(b, values[b.key])
  const x = read(right) - read(left)
  return {
    steer: (Math.sign(x) * Math.max(0, Math.abs(x) - 0.006)) / 0.994,
    gas: read(gas),
    brake: read(brake),
  }
}
import { models } from './models.js'
export const InputProfiles = {
  keyboard: {
    sensitivity: 1,
    speed: 2.1,
    returnSpeed: 4.2,
    speedSensitivity: 1,
    gasRise: 2.35,
    brakeRise: 6,
    gamma: 1.28,
  },
  touch: {
    sensitivity: 1,
    speed: 2.4,
    returnSpeed: 4.8,
    speedSensitivity: 1,
    gasRise: 2.6,
    brakeRise: 6,
    gamma: 1.2,
  },
  gamepad: {
    sensitivity: 1,
    speed: 6,
    returnSpeed: 8,
    speedSensitivity: 1,
    dead: 0.075,
    pedalDead: 0.025,
    gamma: 1.55,
    rumble: false,
    buttons: { gas: 7, brake: 6, hand: 0, reverse: 1, up: 5, down: 4, clutch: 2 },
  },
  wheel: {
    travel: 540,
    dead: 0.003,
    pedalDead: 0.01,
    gamma: 1,
    buttons: { up: 5, down: 4, hand: 0, reverse: 1, clutch: 2 },
  },
}
export const profile = (prefs, kind, id) => ({
  ...InputProfiles[kind],
  ...prefs.profiles?.[kind],
  ...prefs.hardwareProfiles?.[JSON.stringify([kind, id])],
})
const unit = (x) => clamp(Number.isFinite(x) ? x : 0, 0, 1)
export function curve(x, p) {
  const dz = p.dead || 0
  return Math.sign(x) * unit((Math.abs(x) - dz) / (1 - dz)) ** p.gamma
}
const approach = (x, target, step) => x + clamp(target - x, -step, step)
const released = () => ({ steer: 0, gas: 0, brake: 0, clutch: 0 })
const active = (u) =>
  u && (Math.abs(u.steer) > 0.001 || u.gas || u.brake || u.clutch || u.hand || u.up || u.down || u.reverse)
export class KeyboardInput {
  keys = new Set()
  events = []
  enqueue(code, down, time) {
    this.events.push({ code, down, time })
  }
  sample(time) {
    // Retain a press for at least one substep when down and up share a frame.
    const pressed = new Set()
    this.eventTime = undefined
    while (this.events.length && this.events[0].time <= time) {
      const { code, down, time: stamp } = this.events.shift()
      this.eventTime = stamp
      if (down) {
        this.keys.add(code)
        pressed.add(code)
      } else this.keys.delete(code)
    }
    const key = (...codes) => codes.some((k) => this.keys.has(k) || pressed.has(k))
    return {
      stamp: this.eventTime,
      steer: +key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft'),
      gas: +key('KeyW', 'ArrowUp'),
      brake: +key('KeyS', 'ArrowDown'),
      up: key('KeyE'),
      down: key('KeyQ'),
      hand: key('Space'),
      reverse: key('KeyB'),
      clutch: +key('ShiftLeft'),
    }
  }
  reset() {
    this.keys.clear()
    this.events.length = 0
  }
}
export class TouchInput extends KeyboardInput {
  pointer(code, down, e) {
    this.enqueue(code, down, e.timeStamp)
  }
}
function buttons(pad, p) {
  const b = (k) => unit(pad?.buttons[p.buttons[k]]?.value)
  return {
    up: b('up') > 0.5,
    down: b('down') > 0.5,
    hand: b('hand') > 0.5,
    reverse: b('reverse') > 0.5,
    clutch: b('clutch'),
    gas: b('gas'),
    brake: b('brake'),
  }
}
const pedal = (x, p) => unit((x - p.pedalDead) / (1 - p.pedalDead))
export class GamepadInput {
  sample(pad, p) {
    const u = buttons(pad, p)
    const raw = { ...u, steer: pad.axes[0] || 0 }
    return { ...u, raw, steer: curve(raw.steer, p), gas: pedal(u.gas, p), brake: pedal(u.brake, p) }
  }
}
export class InputCalibration {
  static connected(m, v) {
    return (
      m &&
      ['left', 'right', 'gas', 'brake'].every(
        (k) => m[k] && Number.isFinite(v[m[k].key]) && Math.abs(m[k].max - m[k].rest) > 0.01,
      )
    )
  }
  static save(prefs, mapping) {
    prefs.wheel = mapping
    prefs.wheels = { ...prefs.wheels, [mapping.left.key]: mapping }
  }
}
export class SteeringWheelInput {
  sample(mapping, values, pad, p) {
    const read = (b) => normalized(b, values[b.key])
    const raw = {
      steer: read(mapping.right) - read(mapping.left),
      gas: read(mapping.gas),
      brake: read(mapping.brake),
    }
    return {
      ...buttons(pad, p),
      raw,
      steer: curve(p.invert ? -raw.steer : raw.steer, p),
      gas: pedal(raw.gas, p),
      brake: pedal(raw.brake, p),
      ...(mapping.clutch ? { clutch: read(mapping.clutch) } : {}),
    }
  }
}
export function identifyDevice(p) {
  if (/moza|fanatec|thrustmaster|g29\b|g923|wheel|pedals/i.test(p.id)) return 'wheel'
  return p.mapping === 'standard' ? 'gamepad' : 'unknown'
}
export class DeviceManager {
  pad = new GamepadInput()
  wheel = new SteeringWheelInput()
  reset() {
    this.owner = null
    this.device = null
  }
  select(prefs, pads, keyboard, touch) {
    const readings = { keyboard, touch }
    const sources = {}
    if (pads.length) {
      const values = snapshot(pads)
      const m = [prefs.wheel, ...Object.values(prefs.wheels || {})].find((m) =>
        InputCalibration.connected(m, values),
      )
      if (m) {
        const p = pads.find((pad, i) =>
          m.left.key.startsWith(
            JSON.stringify([pad.id, pads.slice(0, i).filter((q) => q.id === pad.id).length]),
          ),
        )
        sources.wheel = p
        readings.wheel = this.wheel.sample(m, values, p, profile(prefs, 'wheel', p?.id))
      }
      for (const pad of pads) {
        if (identifyDevice(pad) !== 'gamepad' || sources.wheel === pad) continue
        const u = this.pad.sample(pad, profile(prefs, 'gamepad', pad.id))
        if (!readings.gamepad || active(u)) {
          readings.gamepad = u
          sources.gamepad = pad
        }
      }
    }
    const locked = prefs.device && prefs.device !== 'auto' && readings[prefs.device]
    const requested = locked
      ? prefs.device
      : ['touch', 'keyboard', this.owner, 'wheel', 'gamepad'].find((k) => active(readings[k]))
    // Never sum steering from one source with pedals from another.
    const kind = requested || (readings[this.owner] ? this.owner : 'keyboard')
    this.device = sources[kind]
    this.owner = kind
    return { kind, reading: readings[kind] || released(), missing: !readings[kind] }
  }
}
export function steeringLimit(c, p, assisted) {
  const spec = models[c.model || 0]
  const lock = spec.maxLock
  // Bicycle feed-forward with a small compliance allowance. No racing-line,
  // bend, heading or lateral offset input enters the driver's rack command.
  const v2 = c.v * c.v
  const ay = (assisted ? 8.2 : 9.1) * (c.surfaceWet ? 0.72 : 1)
  return Math.min(
    lock,
    (Math.atan2(spec.wheelbase * ay, Math.max(1, v2 * p.speedSensitivity)) + 0.00045 * ay) * p.sensitivity,
  )
}
export class SteeringProcessor {
  value = 0
  process(x, c, kind, p, assist, dt) {
    const spec = models[c.model || 0]
    if (kind === 'wheel') {
      this.value = x
      return clamp((x * p.travel * Math.PI) / 360 / spec.lock, -spec.maxLock, spec.maxLock)
    }
    const opposite = x * this.value < 0
    const returning = Math.abs(x) < Math.abs(this.value) || opposite
    this.value = approach(this.value, opposite ? 0 : x, dt * (returning ? p.returnSpeed : p.speed))
    const cmd = kind === 'gamepad' ? this.value : curve(this.value, p)
    return cmd * steeringLimit(c, p, assist)
  }
}
export class PedalProcessor {
  gas = 0
  brake = 0
  process(r, p, kind, dt) {
    for (const field of ['gas', 'brake']) {
      if (kind === 'wheel') this[field] = r[field]
      else if (kind === 'gamepad') this[field] += (r[field] - this[field]) * -Math.expm1(-dt * 55)
      else this[field] = approach(this[field], r[field], dt * (r[field] ? p[field + 'Rise'] : 9))
    }
    return { gas: this.gas, brake: this.brake }
  }
}
export class InputTelemetry {
  record(raw, u, dt) {
    this.sample = {
      rawSteer: raw.steer,
      rawGas: raw.gas,
      rawBrake: raw.brake,
      steer: u.steer,
      device: ['keyboard', 'touch', 'gamepad', 'wheel'].indexOf(u.kind),
      dt,
    }
  }
}
export class ForceFeedbackInterface {
  monitor = new TorqueMonitor()
  reset() {
    this.monitor.stop()
    try {
      this.motor?.reset?.()?.catch?.(() => {})
    } catch {}
    this.motor = null
    this.last = -Infinity
  }
  update(race, prefs, devices, time) {
    const actuator =
      devices.owner === 'gamepad' &&
      profile(prefs, 'gamepad', devices.device?.id).rumble &&
      devices.device?.vibrationActuator
    if (actuator !== this.motor) {
      this.reset()
      this.motor = actuator
    }
    if (!actuator?.playEffect || time - this.last < 52) return
    this.last = time
    const c = race.me
    const kerb = Math.max(...c.wheels.map((w) => Math.abs(w.road)))
    const weakMagnitude = unit((kerb - 0.01) * 7 + c.slip * 0.44 + (c.absActive ? 0.25 : 0))
    const strongMagnitude = unit(race.impact + (c.tcActive ? 0.16 : 0))
    if (weakMagnitude || strongMagnitude)
      try {
        actuator.playEffect('dual-rumble', { duration: 75, weakMagnitude, strongMagnitude })?.catch(() => {})
      } catch {}
  }
}
export class InputManager {
  keyboard = new KeyboardInput()
  touch = new TouchInput()
  devices = new DeviceManager()
  telemetry = new InputTelemetry()
  feedback = new ForceFeedbackInterface()
  constructor() {
    this.reset()
  }
  reset() {
    this.keyboard.reset()
    this.touch.reset()
    this.devices.reset()
    this.feedback.reset()
    this.resetFilters()
  }
  resetFilters() {
    this.steering = new SteeringProcessor()
    this.pedals = new PedalProcessor()
    this.last = released()
  }
  tick(prefs, c, dt, pads = devices(), time = Infinity) {
    const old = this.devices.owner
    const oldId = this.devices.device?.id
    const {
      kind,
      reading: r,
      missing,
    } = this.devices.select(prefs, pads, this.keyboard.sample(time), this.touch.sample(time))
    if (missing || old !== kind || oldId !== this.devices.device?.id) this.resetFilters()
    const p = profile(prefs, kind, this.devices.device?.id)
    const roadAngle = this.steering.process(r.steer, c, kind, p, prefs.assist, dt)
    const u = {
      ...r,
      ...this.pedals.process(r, p, kind, dt),
      steer: this.steering.value,
      roadAngle,
      kind,
      direct: kind === 'wheel',
      manual: prefs.manual,
      clutch: prefs.autoClutch === false ? r.clutch : 0,
      stability: prefs.stability ?? kind !== 'wheel',
      abs: prefs.abs,
      tc: prefs.tc,
      damage: prefs.damage,
    }
    this.telemetry.record(r.raw || r, u, dt)
    const stamp = r.stamp ?? this.devices.device?.timestamp
    this.telemetry.sample.sourceMs = stamp > 0 ? stamp : 0
    return (this.last = u)
  }
}
