// Reproduce the input queue and the 264 fixed physics ticks independently of Chromium.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { Race, setTrack } from '../../src/race.js'
import { InputManager } from '../../src/input.js'
import { models } from '../../src/models.js'

setTrack('spa')
const d = JSON.parse(readFileSync('scripts/visual/steer-run.json'))[0]
const capture = JSON.parse(readFileSync('evidence/grip/motion/grip.json'))
assert.deepEqual(d, capture.scene)
const r = new Race(3, 0, 1, 0)
Object.assign(r.me, { v: d.speed, s: d.s, x: -0.48, heading: 0, ratio: 1 })
for (const w of r.me.wheels) w.rimSpeed = d.speed
r.time = 5
r.countdown = 0
r.setSurface(false)
const input = new InputManager()
for (const [stamp, code, down] of d.keys) input.keyboard.enqueue(code, down, stamp)
const samples = capture.samples.filter((s) => s.i >= 0)
assert.equal(samples.length, 33)
let error = 0
for (let t = 1; t <= 264; t++) {
  const cmd = input.tick({ device: 'keyboard', abs: true, tc: true }, r.me, 1 / 120, [], (t * 1000) / 120)
  r.step(1 / 120, cmd)
  if (t % 8) continue
  const row = samples[t / 8 - 1]
  assert.equal(row.tick, t)
  const data = {
    key: input.telemetry.sample.rawSteer,
    command: cmd.steer,
    wheelDegrees: (-r.me.delta * models[r.me.model].lock * 180) / Math.PI,
    lateralM: r.me.x,
    s: r.me.s,
    v: r.me.v,
    impact: r.impact,
  }
  for (const [key, val] of Object.entries(data)) error = Math.max(error, Math.abs(row[key] - val))
}
console.log('Maximum absolute difference from 33 WebGL states:', error)
assert.ok(error < 1e-8)
