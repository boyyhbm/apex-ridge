import test from 'node:test'
import assert from 'node:assert/strict'
import { Race, length, frame, clamp, curvature, limit } from '../src/race.js'
import { identify, wheel, snapshot } from '../src/input.js'
const throttle = { gas: 1, brake: 0, steer: 0, hand: false, assist: true }
test('terrain and physics wrap at the timing line', () => {
  assert.ok(frame(-3).p.distanceTo(frame(length - 3).p) < 1e-6)
  assert.ok(frame(length).dir.distanceTo(frame(0).dir) < 1e-6)
})
test('braking, steering and recovery', () => {
  const r = new Race(1, 0, 0)
  for (let i = 0; i < 240; i++) r.step(1 / 120, { ...throttle, steer: -0.5 })
  assert.ok(r.me.x < 0 && r.me.v > 10)
  for (let i = 0; i < 240; i++) r.step(1 / 120, { ...throttle, gas: 0, brake: 1 })
  assert.equal(r.me.v, 0)
  const s = r.me.s
  r.reset()
  assert.equal(r.me.x, 0)
  assert.equal(r.me.s, s)
})
test('a rear collision slows the trailing driver', () => {
  const r = new Race(1, 1, 1)
  r.me.v = 30
  r.me.s = r.cars[1].s - 4.45
  r.me.x = r.cars[1].x
  r.step(1 / 120, throttle)
  assert.ok(r.me.v < 1 && r.impact > 0)
})
for (const level of [0, 1, 2])
  test('timed two-lap race at difficulty ' + level, () => {
    const r = new Race(2, 7, level),
      m = r.me
    assert.equal(r.position, 8)
    while (!r.finished && r.time < 300) {
      const accelerate = limit(m.s, 14) > m.v
      const steer = clamp((curvature(m.s + 6) * m.v ** 2 * 0.37 - m.x * 1.2 - m.dx * 0.4) / 20, -1, 1)
      r.step(1 / 120, { ...throttle, gas: +accelerate, brake: +!accelerate, steer })
    }
    assert.ok(r.finished)
    assert.equal(r.splits.length, 2)
    assert.ok(m.s >= length * 2)
    assert.ok(r.splits.every((t) => t > 40 && t < 145))
    assert.ok(r.cars.every((c) => Number.isFinite(c.x) && Number.isFinite(c.s)))
    const t = r.time
    r.step(1 / 120, throttle)
    assert.equal(r.time, t)
  })
test('calibration supports inverted pedals on a second USB device and neutral on disconnect', () => {
  function read(x, g, b) {
    return snapshot([
      { id: 'Wheel', axes: [0, x], buttons: [] },
      { id: 'Pedals', axes: [g, b], buttons: [] },
    ])
  }
  const center = read(0.025, 1, -1)
  const mapping = {
    left: identify(center, read(1, 1, -1)),
    right: identify(center, read(-1, 1, -1)),
    gas: identify(center, read(0.025, -1, -1)),
    brake: identify(center, read(0.025, 1, 1)),
  }
  assert.deepEqual(wheel(mapping, read(1, 0, -1)), { steer: -1, gas: 0.5, brake: 0 })
  assert.deepEqual(wheel(mapping, read(-1, 1, 1)), { steer: 1, gas: 0, brake: 1 })
  assert.deepEqual(wheel(mapping, {}), { steer: 0, gas: 0, brake: 0 })
  assert.equal(identify(center, read(0.02, 1, -1)), null)
})
