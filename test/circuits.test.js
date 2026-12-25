import test from 'node:test'
import assert from 'node:assert/strict'
import { Race, setTrack, frame, length, curvature, clamp, limit, runoff } from '../src/race.js'
import { driverView, interpolator } from '../src/driver.js'
const near = (x, y, tolerance = 1e-6) => assert.ok(Math.abs(x - y) < tolerance, x + ' vs ' + y)

for (const [id, metres, height] of [
  ['spa', 7004, 102],
  ['monza', 5793, 12],
  ['spielberg', 4318, 65],
]) {
  test(id + ' lap geometry, relief, seam and guard rails', () => {
    setTrack(id)
    assert.equal(length, metres)
    near(frame(-2).p.distanceTo(frame(length - 2).p), 0)
    near(frame(0).dir.distanceTo(frame(length).dir), 0)
    let min = 0,
      max = 0,
      distance = 0
    for (let i = 0; i < length; i++) {
      const f = frame(i)
      min = Math.min(min, f.p.y)
      max = Math.max(max, f.p.y)
      distance += f.p.distanceTo(frame(i + 1).p)
      // SPW MNT samples at Raidillon rise by 6.08 m over 40 m.
      assert.ok(Math.abs(f.dir.y) < (id === 'spa' && i > 952 && i < 1110 ? 0.159 : 0.14))
      assert.ok(Math.abs(curvature(i)) < 0.085)
      for (const side of [-1, 1]) {
        assert.ok(runoff(i, side) >= 0)
        assert.ok(Math.abs(runoff(i, side) - runoff(i + 1, side)) <= 0.18001)
      }
    }
    near(distance, length, 0.5)
    near(max - min, height, 0.35)
  })
  test(id + ' timed lap with assisted steering and braking before the corners', () => {
    setTrack(id)
    const r = new Race(1, 0, 1),
      c = r.me
    while (!r.finished && r.time < 310) {
      const throttle = limit(c.s, 9.5) > c.v
      const steer = clamp((curvature(c.s + 6) * c.v ** 2 * 0.37 - c.x * 1.2 - c.dx * 0.4) / 20, -1, 1)
      r.step(1 / 120, { gas: +throttle, brake: +!throttle, steer, hand: false, assist: true })
      assert.equal(r.impact, 0)
      assert.ok(Math.abs(c.x) < 6.5)
    }
    assert.equal(r.splits.length, 1)
    assert.ok(c.s >= metres)
  })
}
test('interpolation leaves the current physics tick untouched and wraps wheel rotation', () => {
  const r = new Race(1, 1, 1)
  r.me.wheelAngle = -6.27
  const view = interpolator(r)
  view.save()
  const start = r.me.s
  r.me.s += 2
  r.me.wheelAngle = -0.02
  r.cars[1].delta = 0.2
  const pose = view.sample(0.25)
  near(pose.me.s, start + 0.5)
  near(pose.cars[1].delta, 0.05)
  near(pose.me.wheelAngle, -6.27, 0.01)
  near(r.me.s, start + 2)
})
test('driver head follows a steering input with the same damping at 30, 60 and 144 Hz', () => {
  setTrack('spa')
  const trial = (hz) => {
    const r = new Race(1, 0, 1)
    r.me.s = 245
    r.me.v = 12
    const head = driverView()
    const original = head(r, 0).yaw
    r.me.delta = 0.14
    r.me.heading = 0.1
    let pose
    for (let i = 0; i < hz / 6; i++) pose = head(r, 1 / hz)
    assert.ok(pose.yaw < original && pose.yaw > original - 0.12)
    return [pose.yaw, pose.steer]
  }
  const expected = trial(60)
  for (const hz of [30, 144]) trial(hz).forEach((value, i) => near(value, expected[i]))
})
test('yaw follows the shortest arc through the world angle seam', () => {
  setTrack('monza')
  const r = new Race(1, 0, 1),
    head = driverView()
  r.me.s = 0
  r.me.heading = frame(0).yaw - Math.PI + 0.02
  const before = head(r, 0).yaw
  r.me.heading += 2 * Math.PI - 0.04
  const next = head(r, 1 / 60).yaw
  assert.ok(next > before && next < before + 0.04)
})

test('Spa grade, banking and lateral surface agree with the SPW sections', () => {
  setTrack('spa')
  const a = frame(1000),
    b = frame(1040)
  near(b.p.y - a.p.y, 6.08, 0.14)
  near(b.at(4).y - b.at(-4).y, -0.39, 0.015)
  assert.ok(frame(880).bank > 0 && frame(1040).bank < 0 && frame(1160).bank > 0)
  for (let i = 0; i < length; i++) {
    const here = frame(i)
    assert.ok(Math.abs(here.bank) < 0.052)
    assert.ok(Math.abs(here.bank - frame(i + 1).bank) < 0.003)
  }
  near(frame(0).bank, 0)
  setTrack('monza')
  near(frame(1040).bank, 0)
})
