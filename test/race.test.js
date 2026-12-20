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
  assert.ok(r.me.v < 15 && r.impact > 0)
  assert.ok(r.cars[1].v > r.me.v)
  assert.ok(Math.abs(r.cars[1].v + r.me.v - 30) < 0.25)
})
for (const level of [0, 1, 2])
  test('timed two-lap race at difficulty ' + level, () => {
    const r = new Race(2, 7, level),
      m = r.me
    assert.equal(r.position, 8)
    while (!r.finished && r.time < 300) {
      const accelerate = limit(m.s, 11.6) > m.v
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

import { chassis, dynamics, suspension, film, rpm } from '../src/dynamics.js'
function carAt(v, x = 0) {
  return { ...chassis(), v, dx: 0, x, s: 0, ratio: v > 25 ? 2 : 1 }
}
test('braking transfers load forward, compresses the front suspension and respects tyre limits', () => {
  const stop = (x) => {
    const c = carAt(100 / 3.6, x)
    for (let i = 0; i < 1200 && c.v > 0; i++) {
      dynamics(c, 1 / 120, { ...throttle, gas: 0, brake: 1 }, 0, 0)
      suspension(c, 1 / 120, 0)
      if (i === 46) {
        assert.ok(c.load > 0.5)
        assert.ok(c.pitch < 0)
      }
      c.s += c.v / 120
    }
    assert.equal(c.v, 0)
    return c.s
  }
  const asphalt = stop(0)
  assert.ok(asphalt > 26 && asphalt < 36)
  assert.ok(stop(8) > asphalt * 1.6)
  assert.notEqual(film(2, 0.8), film(7, 0.8))
})
test('direct steering follows wheel lock rather than centring on the track', () => {
  const c = carAt(22)
  for (let i = 0; i < 65; i++)
    dynamics(c, 1 / 120, { ...throttle, direct: true, analog: true, steer: 0.12, assist: false }, 0.01, 0)
  assert.ok(Math.abs(c.delta - 0.12 * 0.535) < 0.001)
  assert.ok(c.omega > 0 && c.ay > 0)
})
test('automatic gearbox and drag limit the speed on a long straight', () => {
  const c = carAt(0)
  for (let i = 0; i < 120 * 55; i++) {
    dynamics(c, 1 / 120, throttle, 0, 0)
    c.s += c.v / 120
    assert.ok(Number.isFinite(rpm(c)))
  }
  assert.ok(c.v > 70 && c.v < 90)
  assert.equal(c.ratio, 6)
})
test('surface moisture repeats at the same spot on later laps', () => {
  const r = new Race(3, 0, 1)
  r.me.s = 17
  r.step(1 / 120, throttle)
  const wet = r.me.wet
  r.me.s = length + 17
  r.step(1 / 120, throttle)
  assert.ok(Math.abs(wet - r.me.wet) < 1e-10)
})
