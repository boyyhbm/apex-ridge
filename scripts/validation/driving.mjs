// Test driver only. This module is never imported into the game.
import { InputManager, profile, steeringLimit, snapshot } from '../../src/input.js'
import { Race, setTrack, curvature, frame, clamp } from '../../src/race.js'
import { models } from '../../src/models.js'
import { fileURLToPath } from 'node:url'
const dt = 1 / 120
export const cases = {
  straight: [-120, 80, 5],
  lane: [-80, 55, 4],
  long: [3580, 82, 18],
  hairpin: [165, 36, 13],
  chicane: [6530, 40, 19],
  stop: [-100, 115, 5],
  exit: [320, 45, 5],
  recovery: [-90, 65, 4],
  raidillon: [730, 108, 14],
  wet: [730, 78, 19],
}
export function fixture(kind) {
  const pad = {
    id: kind === 'wheel' ? 'MOZA R3' : 'Xbox',
    mapping: kind === 'gamepad' ? 'standard' : '',
    axes: [0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ value: 0 })),
  }
  const prefs = { device: kind, tc: true, abs: true, assist: false, stability: false }
  if (kind === 'wheel') {
    const [a, b, c] = Object.keys(snapshot([pad]))
    const axis = (key, max = 1) => ({ key, max, rest: 0 })
    prefs.wheel = { left: axis(a, -1), right: axis(a), gas: axis(b), brake: axis(c) }
  }
  const manager = new InputManager()
  const p = profile(prefs, kind)
  function feed(x, g, b) {
    if (kind === 'keyboard') {
      for (const [code, on] of Object.entries({ KeyD: x > 0, KeyA: x < 0, KeyW: g, KeyS: b }))
        manager.keyboard.keys[on ? 'add' : 'delete'](code)
    } else if (kind === 'wheel') pad.axes = [x, g, b]
    else {
      pad.axes[0] = x
      pad.buttons[7].value = g
      pad.buttons[6].value = b
    }
  }
  return { pad, prefs, p, manager, feed }
}
export function run(name, kind, fps = 60, trace = false) {
  setTrack('spa')
  const race = new Race(3, 0, 1, 0),
    c = race.me
  const [start, kmh, duration] = cases[name]
  race.setSurface(name === 'wet')
  Object.assign(c, { s: start, heading: 0, x: 0, v: kmh / 3.6 })
  if (name === 'recovery') Object.assign(c, { omega: 0.36, dx: -1.55 })
  for (const w of c.wheels) w.rimSpeed = c.v
  const { pad, prefs, p, manager, feed } = fixture(kind)
  let step = 0,
    rack = 0,
    maxOffset = 0,
    maxSlip = 0,
    maxStep = 0,
    maxG = 0,
    maxForce = 0,
    maxUtil = 0,
    impact = 0,
    stopM = null,
    frames = 0
  const samples = []
  while (step < duration * 120) {
    frames++
    const due = Math.min(duration * 120, Math.floor((frames * 120) / fps + 1e-8))
    while (step < due) {
      const t = step * dt
      if (step % 8 === 0) {
        const target = name === 'lane' ? 2.6 * clamp((t - 0.3) / 1.8, 0, 1) : 0
        const accel =
          name === 'exit'
            ? 1
            : name === 'stop'
              ? -1
              : clamp((kmh / 3.6 - c.v) * 0.55 + 0.08 + frame(c.s).dir.y * 1.1, -1, 1)
        const v = Math.max(4, c.v)
        const bend = curvature(c.s + v * (kind === 'keyboard' ? 0.28 : 0.12))
        const y = bend - ((c.x - target) * 2.65 + c.dx * 2.35) / (v * v)
        const wanted = clamp(y * (2.45 + 0.00045 * v * v), -0.5, 0.5)
        let x = 0
        if (kind === 'keyboard') {
          const desired = clamp(wanted / steeringLimit(c, p, false), -1, 1)
          const axis = Math.sign(desired) * Math.abs(desired) ** (1 / p.gamma)
          const held = manager.steering.value
          if ((Math.abs(axis) > 0.07 && Math.abs(held) < Math.abs(axis) + 0.025) || held * axis < 0)
            x = Math.sign(axis)
        } else if (kind === 'gamepad')
          x =
            Math.sign(wanted) *
            (p.dead +
              (1 - p.dead) * Math.min(1, Math.abs(wanted) / steeringLimit(c, p, false)) ** (1 / p.gamma))
        else {
          rack += clamp(wanted - rack, -0.05, 0.05)
          x = clamp((rack * models[0].lock * 360) / (Math.PI * p.travel), -1, 1)
        }
        feed(
          x,
          kind === 'keyboard' ? +(accel > 0.11) : Math.max(0, accel),
          kind === 'keyboard' ? +(accel < -0.25) : Math.max(0, -accel),
        )
      }
      const old = c.delta
      const cmd = manager.tick(prefs, c, dt, [pad])
      race.step(dt, cmd)
      if (!Number.isFinite(c.x + c.s + c.v + c.delta)) throw Error(name)
      maxOffset = Math.max(maxOffset, Math.abs(c.x))
      maxSlip = Math.max(maxSlip, Math.abs(c.frontSlip), Math.abs(c.rearSlip))
      maxStep = Math.max(maxStep, Math.abs(old - c.delta))
      maxG = Math.max(maxG, Math.abs(c.ay) / 9.81)
      impact = Math.max(impact, race.impact)
      maxUtil = Math.max(maxUtil, ...c.wheels.map((w) => w.utilization))
      const brakeN = c.wheels.reduce((f, w) => f + w.brakeN, 0)
      maxForce = Math.max(maxForce, brakeN)
      if (c.v < 0.1 && stopM === null) stopM = c.s - start
      if (trace && step % 12 === 0)
        samples.push({
          t,
          ...manager.telemetry.sample,
          gas: c.gas,
          brake: c.brake,
          brakeN,
          delta: c.delta,
          x: c.x,
          s: c.s,
          v: c.v,
          ay: c.ay,
          yaw: c.omega,
          slip: c.wheels.map((w) => w.slip),
          slipRatio: c.wheels.map((w) => w.slipRatio),
          load: c.wheels.map((w) => w.load),
          frameBudgetMs: 1000 / fps,
        })
      step++
    }
  }
  return {
    name,
    kind,
    fps,
    maxOffset,
    maxSlipDeg: (maxSlip * 180) / Math.PI,
    maxStepDeg: (maxStep * 180) / Math.PI,
    maxG,
    maxUtil,
    maxForce,
    impact,
    stopM,
    s: c.s,
    x: c.x,
    v: c.v,
    yaw: c.omega,
    samples,
  }
}
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const results = []
  for (const name in cases)
    for (const kind of ['keyboard', 'gamepad', 'wheel'])
      for (const fps of [30, 60, 120, 144]) results.push(run(name, kind, fps, fps === 60))
  console.log(JSON.stringify(results, (k, v) => (typeof v === 'number' ? +v.toFixed(5) : v)))
}
