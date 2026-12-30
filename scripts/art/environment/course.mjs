// Test fixture only. Generate real keyboard and standard pad events, never poses.
import { Driver, dt } from '../../../environment/drive.js'
import { start, end, radius, clamp } from '../../../environment/site.js'
import { models } from '../../../src/models.js'
import { steeringLimit, InputProfiles } from '../../../src/input.js'
import { writeFileSync as save } from 'node:fs'
import assert from 'node:assert/strict'
export function pad([steer, gas, brake]) {
  return {
    mapping: 'standard',
    id: 'Virtual test pad',
    axes: [steer, 0, 0, 0],
    buttons: Array.from({ length: 16 }, (_, i) => ({ value: i === 7 ? gas : i === 6 ? brake : 0 })),
  }
}
function course(type) {
  const a = new Driver(),
    c = a.c,
    trace = [],
    keys = new Set()
  let max = 0,
    peak = 0,
    block = 0
  const kb = type === 'keyboard'
  function key(code, pressed, t) {
    if (keys.has(code) !== pressed) {
      if (pressed) keys.add(code)
      else keys.delete(code)
      a.controls.keyboard.enqueue(code, pressed, t)
    }
  }
  for (let i = 0; i < 4200; i++) {
    const t = i * dt
    const seek = c.s + c.v * 0.18
    const turn = seek >= start && seek < end
    const desired =
      c.s < 16 ? 7.2 : c.s < 44 ? 13 : c.s < 211 ? 16 : Math.min(16, Math.sqrt(Math.max(0, 8 * (254 - c.s))))
    const limit = steeringLimit(c, InputProfiles[type], false)
    const target =
      (turn ? models[0].wheelbase / radius + 0.005 : 0) - 0.022 * c.x - 0.047 * c.dx - 0.12 * c.heading
    const cmd = clamp(target / limit, -1, 1)
    const throttle = c.s > 253.6 ? 0 : clamp(0.068 + 0.22 * (desired - c.v), 0, 1)
    const brake = c.s > 253.6 ? 1 : clamp(0.42 * (c.v - desired), 0, 1)
    const raw = [Math.sign(cmd) * (0.075 + 0.925 * Math.abs(cmd) ** (1 / 1.55)), throttle, brake]
    if (kb) {
      if (i % 6 === 0) {
        key('KeyW', desired > c.v + 0.08 && c.s < 253, t)
        key('KeyS', brake > 0.26 || c.s > 253, t)
        key('KeyD', cmd > 0.014 && a.controls.steering.value < Math.abs(cmd) ** 0.78, t)
        key('KeyA', cmd < -0.014 && -a.controls.steering.value < Math.abs(cmd) ** 0.78, t)
      }
    }
    a.tick(kb ? [] : [pad(raw)], t)
    max = Math.max(max, Math.abs(c.x))
    peak = Math.max(peak, c.v)
    if (a.contact) block++
    trace.push({ raw, s: c.s, x: c.x, v: c.v })
    if (c.s > 251 && c.v < 0.07) break
  }
  console.log(
    type,
    trace.length,
    'station',
    c.s,
    'speed',
    c.v,
    'peak',
    peak,
    'offset',
    max,
    'boundary stops',
    block,
  )
  return { trace, max, peak, block }
}
for (const type of ['gamepad', 'keyboard']) {
  const r = course(type)
  if (type === 'gamepad') save(process.env.T + '/signals.json', JSON.stringify(r.trace))
  const last = r.trace.at(-1)
  assert(last.s > 250 && last.v < 0.1 && r.block === 0 && r.max < 3.65)
}
