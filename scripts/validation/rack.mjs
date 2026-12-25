import { chassis, dynamics, along } from '../../src/dynamics.js'
import * as controls from '../../src/input.js'
import { execFileSync } from 'node:child_process'
const outcomes = []
const dt = 1 / 120
for (const kmh of [25, 50, 80, 120, 200])
  for (const ms of [50, 250, 1000]) {
    const v = kmh / 3.6,
      c = {
        ...chassis(),
        v,
        dx: 0,
        x: 0,
        s: 0,
        ratio: kmh > 165 ? 4 : kmh > 105 ? 3 : kmh > 70 ? 2 : 1,
        model: 0,
      }
    for (const w of c.wheels) w.rimSpeed = v
    const manager = controls.InputManager ? new controls.InputManager() : null
    const prefs = { tc: true, abs: true, assist: false, stability: false }
    let maxDelta = 0,
      maxSlip = 0,
      maxG = 0,
      maxYaw = 0,
      peakStep = 0
    const samples = []
    for (let i = 0; i < 240; i++) {
      const held = i < ms * 0.12
      const keys = manager ? manager.keyboard.keys : controls.keys
      if (held) keys.add('ArrowRight')
      else keys.delete('ArrowRight')
      const u = manager ? manager.tick(prefs, c, dt, []) : controls.input(prefs)
      const d = c.delta
      dynamics(c, dt, u, 0, 0)
      c.x += dt * c.dx
      c.s += dt * along(c)
      let deg = (c.delta * 180) / Math.PI
      maxDelta = Math.max(maxDelta, Math.abs(deg))
      peakStep = Math.max(peakStep, (Math.abs(c.delta - d) * 180) / Math.PI)
      maxSlip = Math.max(maxSlip, (Math.abs(c.frontSlip) * 180) / Math.PI)
      maxG = Math.max(maxG, Math.abs(c.ay / 9.81))
      maxYaw = Math.max(maxYaw, (Math.abs(c.omega) * 180) / Math.PI)
      if ([0, 5, 11, 29, 59, 119, 155, 239].includes(i))
        samples.push({
          tick: i + 1,
          held,
          steer: u.steer,
          deltaDeg: deg,
          speed: c.v,
          slip: c.frontSlip,
          yaw: c.omega,
          ay: c.ay,
          x: c.x,
        })
    }
    outcomes.push({
      kmh,
      ms,
      maxDelta,
      maxSlip,
      maxG,
      maxYaw,
      peakStep,
      finalHeading: (c.heading * 180) / Math.PI,
      samples,
    })
  }
console.log(
  JSON.stringify(
    { revision: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), dt, outcomes },
    (k, v) => (typeof v === 'number' ? +v.toFixed(7) : v),
    2,
  ),
)
