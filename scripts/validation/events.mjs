// Feed DOM timestamps *only once the browser would have received them*.
// Check actual accumulator interpolation boundaries, not only grouped ticks.
import { InputManager } from '../../src/input.js'
import { chassis, dynamics, along } from '../../src/dynamics.js'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
const h = 1 / 120
const sequence = [
  [23, 'KeyD', true],
  [73, 'KeyD', false],
  [311, 'KeyA', true],
  [592, 'KeyA', false],
  [602, 'KeyD', true],
  [864, 'KeyD', false],
  [1222, 'KeyS', true],
  [1601, 'KeyS', false],
  [1805, 'KeyW', true],
  [1960, 'KeyW', false],
]
function sample(fps) {
  const input = new InputManager()
  const c = { ...chassis(), v: 21, x: 0, s: 0, dx: 0, model: 0, ratio: 2 }
  const queue = sequence.slice()
  for (const w of c.wheels) w.rimSpeed = c.v
  let tick = 0,
    previous = 0,
    acc = 0,
    last = 0,
    peakStep = 0
  const states = [],
    age = [],
    edges = []
  for (let f = 1; tick < 240; f++) {
    const t = (f * 1000) / fps
    while (queue.length && queue[0][0] <= t) {
      const [stamp, key, state] = queue.shift()
      input.keyboard.enqueue(key, state, stamp)
    }
    acc += Math.min(0.12, (t - previous) / 1000)
    previous = t
    while (acc >= h && tick < 240) {
      const u = input.tick({ stability: false }, c, h, [], t - acc * 1000 + h * 1000)
      if (u.stamp !== undefined) {
        age.push(t - u.stamp)
        edges.push([tick, u.stamp])
      }
      dynamics(c, h, u, 0, 0)
      c.x += h * c.dx
      c.s += h * along(c)
      peakStep = Math.max(peakStep, Math.abs(c.delta - last))
      last = c.delta
      states.push([c.delta, c.x, c.s, c.omega, c.v, c.gas, c.brake])
      tick++
      acc -= h
    }
  }
  return { fps, states, edges, maxEventAgeMs: Math.max(...age), peakStepDeg: (peakStep * 180) / Math.PI }
}
const results = [30, 60, 120, 144].map(sample)
for (const result of results) {
  assert.equal(result.edges.length, sequence.length)
  assert.deepEqual(result.states, results[0].states)
  assert.ok(result.peakStepDeg < 0.26)
}
console.log(
  JSON.stringify(
    {
      version: execFileSync('git', ['rev-parse', 'HEAD:src/input.js'], { encoding: 'utf8' }).trim(),
      sequence,
      dt: h,
      identical: true,
      results: results.map(({ states, ...r }) => ({ ...r, final: states.at(-1) })),
    },
    null,
    2,
  ),
)
