import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { Race, setTrack, frame, circuits, length } from '../src/race.js'
import { PIT, station, estimate } from '../src/pit.js'
import { recorder } from '../src/replay.js'
import { cameraRig, broadcast } from '../src/broadcast.js'
import { sample } from '../src/instruments.js'

const dt = 1 / 120
const neutral = { steer: 0, gas: 0, brake: 0 }
const plan = { tyres: true, fuel: true, repair: true }

test('A new race starts dry. The surface changes tyre forces, the line, spray readings and braking', () => {
  setTrack('spa')
  const stop = []
  for (const wet of [false, true]) {
    const r = new Race(2, 1, 1)
    r.line = r.ideal
    if (wet) r.setSurface(true)
    else r.line.update(r.me, 0)
    const speed = r.line.speed(242)
    const c = r.me
    c.v = 28
    c.ratio = 2
    c.s = 60
    c.heading = 0
    for (let i = 0; i < 420 && c.v > 0; i++) {
      r.step(dt, { ...neutral, brake: 1 })
      assert.equal(sample(r)[14] > 0, wet)
      assert.equal(r.cars[1].wet > 0, wet)
    }
    assert.equal(c.v, 0)
    stop.push({ s: c.s, speed })
    r.setSurface(false)
    assert.ok(r.cars.every((c) => c.wet === 0))
  }
  assert.ok(stop[0].s < stop[1].s)
  assert.ok(stop[0].speed > stop[1].speed)
})

for (const track of circuits)
  test('Pit entry, service, timing line and release at ' + track.name, () => {
    setTrack(track.id)
    for (const wet of [false, true])
      for (const id of [0, 1, 2]) {
        const r = new Race(2, 0, 1, id),
          c = r.me
        c.s = length - 228
        c.x = 2
        c.v = 32
        c.heading = 0
        c.ratio = 2
        c.fuel = 42
        c.damage.nose = 0.3
        c.wheels[1].wear = 0.52
        r.setSurface(wet)
        r.pit.request(plan)
        let serviced = 0
        for (let i = 0; i < 5400; i++) {
          r.step(dt, neutral)
          assert.equal(r.impact, 0)
          if (r.pit.phase === 'service') {
            if (!serviced) r.reset()
            serviced++
            assert.ok(Math.abs(station(c.s, length) - PIT.box) < 0.3)
            assert.ok(Math.abs(c.x - PIT.stall) < 0.3)
            assert.ok(c.v < 0.7)
            assert.equal(c.damage.nose, 0.3)
          }
          const s = station(c.s, length)
          if (s >= PIT.fork && s <= PIT.endWall) {
            assert.ok(c.v <= PIT.limit + 0.05)
            assert.ok(c.x > 10 && c.x < 17)
            assert.equal(c.off, 0)
          }
          if (!r.pit.active && r.pit.stops) break
        }
        assert.ok(serviced * dt >= 8)
        assert.equal(r.pit.stops, 1)
        assert.equal(r.pit.active, false)
        assert.ok(c.x > 2 && c.x < 4)
        assert.ok(c.fuel > 65.4 && c.wheels[1].wear < 0.01)
        assert.equal(c.damage.nose, 0)
        assert.equal(r.splits.length, 1)
        assert.equal(c.lap, 2)
        assert.ok(!r.finished)
      }
  })

test('Unrequested racing stays on track. A manual entry accepts selected work and applies a speeding penalty', () => {
  setTrack('monza')
  const r = new Race(1, 0, 1),
    c = r.me
  c.s = length - 122
  c.v = 23
  c.ratio = 1
  c.x = 2
  r.step(dt, neutral)
  assert.equal(r.pit.active, false)
  c.x = 11.6
  c.fuel = 33
  c.wheels[2].wear = 0.6
  c.damage.tail = 0.3
  r.pit.plan = { tyres: true, repair: false, fuel: false }
  const time = estimate(c, r.pit.plan)
  for (let i = 0; i < 4000 && !r.pit.stops; i++) r.step(dt, neutral)
  assert.equal(r.pit.penalty, 5)
  assert.equal(r.pit.duration, time + 5)
  assert.equal(r.pit.stops, 1)
  assert.equal(c.damage.tail, 0.3)
  assert.ok(c.fuel < 33 && c.wheels[2].wear < 0.001)
})
test('Starting inside the pit does not credit a full lap', () => {
  setTrack('spa')
  const r = new Race(1, 5, 1)
  r.pit.startInside(r.me)
  for (let i = 0; i < 3900 && r.pit.active; i++) r.step(dt, neutral)
  assert.equal(r.pit.stops, 1)
  assert.equal(r.pit.active, false)
  assert.equal(r.splits.length, 0)
  assert.equal(r.me.lap, 1)
  assert.ok(!r.finished)
})
test('TV cameras have fixed positions, track framing and finite focus on all circuits', () => {
  const camera = new PerspectiveCamera(45, 16 / 9, 0.1, 420)
  for (const track of circuits) {
    setTrack(track.id)
    const r = new Race(1, 0, 1)
    const initial = cameraRig(r).position.clone()
    r.me.s += 2
    assert.ok(initial.equals(cameraRig(r).position))
    for (let i = 0; i < length; i += 7) {
      r.me.s = i
      r.me.x = 4 * Math.sin(i * 0.05)
      r.me.v = 62
      const lens = broadcast(camera, r)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      const pos = frame(i).at(r.me.x, 0.7).project(camera)
      assert.ok(Math.abs(pos.x) < 0.45 && Math.abs(pos.y) < 0.45 && pos.z < 1)
      assert.ok(lens.focus > 2.9 && Number.isFinite(lens.panX))
    }
  }
})
test('Replay retains one minute of poses without changing car state or current timing', () => {
  setTrack('monza')
  const r = new Race(3, 1, 1),
    tape = recorder()
  for (let n = 0; n < 8000; n++) {
    r.step(dt, neutral)
    r.sunset = n >= 2000
    if (n === 2000) r.me.damage.tail = 0.6
    tape.tick(r)
  }
  assert.ok(Math.abs(tape.duration - 60) < 0.01)
  const live = sample(r),
    early = tape.sample(0),
    last = tape.sample(tape.duration)
  assert.equal(early.sunset, false)
  assert.equal(last.sunset, true)
  assert.equal(early.me.damage.tail, 0)
  assert.equal(last.me.damage.tail, 0.6)
  assert.equal(last.cars.length, 2)
  assert.ok(Math.abs(tape.sample(0.0125).time - early.time - 0.0125) < 1e-10)
  assert.deepEqual(sample(r), live)
})
