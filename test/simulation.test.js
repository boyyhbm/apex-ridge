import test from 'node:test'
import assert from 'node:assert/strict'
import { Race, setTrack, circuits, frame, limit, clamp, length } from '../src/race.js'
import { along, chassis, changeGear, dynamics, rpm } from '../src/dynamics.js'
import { models } from '../src/models.js'
import { barrier, contact } from '../src/contacts.js'
import { brakeFactor, gripFactor, strike } from '../src/condition.js'
import { logger, sample, csv } from '../src/instruments.js'

const dt = 1 / 120
const input = { gas: 0, brake: 0, steer: 0, hand: false, assist: false, analog: true, direct: true }
const car = (v = 30, model = 0) => ({ ...chassis(), v, dx: 0, x: 0, s: 0, model, ratio: v > 25 ? 2 : 1 })
test('Steering does not follow the track when assistance is disabled', () => {
  const c = car()
  dynamics(c, dt, { ...input, direct: false }, 0.04, 0)
  assert.equal(c.delta, 0)
  assert.ok(c.dx < 0 && c.heading < 0)
  const r = car()
  for (let i = 0; i < 240; i++) dynamics(r, dt, { ...input, steer: 0.09, hand: true }, 0, 0)
  assert.ok(Math.abs(r.heading) > 1)
})
test('Throttle on the Monza start straight needs no corrective steering', () => {
  setTrack('monza')
  models.forEach((_, model) => {
    const r = new Race(1, 0, 1, model)
    for (let i = 0; i < 12 / dt; i++) r.step(dt, { ...input, gas: 1 })
    assert.ok(r.me.s > 350 && Math.abs(r.me.x) < 4)
    assert.ok(!r.impact)
  })
})
test('Wheel loads shift outside in a right turn and each patch obeys its friction limit', () => {
  const c = car()
  for (let i = 0; i < 95; i++) dynamics(c, dt, { ...input, steer: 0.035 }, 0, 0)
  const [fl, fr, rl, rr] = c.wheels
  assert.ok(fl.load > fr.load && rl.load > rr.load)
  assert.ok(fr.angle > fl.angle)
  assert.ok(c.wheels.every((w) => w.utilization <= 1.00001 && w.load > 0))
  assert.notEqual(fl.temp, fr.temp)
  assert.ok(c.wheels.every((w) => w.wear > 0))
})
test('Brake heat, cold tyres and wear change available grip', () => {
  const c = car(48)
  for (let i = 0; i < 120; i++) dynamics(c, dt, { ...input, brake: 1 }, 0, 0)
  assert.ok(c.wheels[0].brakeTemp > 200)
  assert.ok(brakeFactor({ brakeTemp: 900 }) < brakeFactor(c.wheels[0]))
  assert.ok(gripFactor({ temp: 25, wear: 0 }) < gripFactor({ temp: 85, wear: 0 }))
  assert.ok(gripFactor({ temp: 85, wear: 0.8 }) < gripFactor({ temp: 85, wear: 0 }))
})
test('ABS avoids locked front tyres and TC controls spin under power', () => {
  function run(abs, tc) {
    const brake = car(37),
      launch = car(11, 1)
    brake.surfaceWet = launch.surfaceWet = true
    for (let i = 0; i < 32; i++) {
      dynamics(brake, dt, { ...input, brake: 1, abs }, 0, 0)
      dynamics(launch, dt, { ...input, gas: 1, tc }, 0, 0)
    }
    return { brake, launch }
  }
  const on = run(true, true),
    off = run(false, false)
  assert.ok(on.brake.absActive && !off.brake.absActive)
  assert.ok(on.launch.tcActive && !off.launch.tcActive)
  assert.ok(on.brake.v < off.brake.v)
  assert.ok(off.launch.slip > on.launch.slip)
})
test('Only normal impact velocity causes damage. Disabling it retains physical contacts', () => {
  const parallel = car(44)
  parallel.x = 8.5
  barrier(parallel, 9.42, 0, true)
  assert.equal(parallel.damage.right, 0)
  for (const enabled of [true, false]) {
    const c = car(30),
      other = car(2)
    contact(c, other, 4.35, 0, enabled)
    assert.ok(c.v < 20 && other.v > 8)
    assert.equal(c.damage.nose > 0, enabled)
    assert.equal(other.damage.tail > 0, enabled)
  }
})
test('Recovery retains damage and temperature. A new race starts fresh', () => {
  const r = new Race(1, 0, 1, 2),
    m = r.me
  strike(m, 'nose', 19, true)
  m.wheels[2].temp = 111
  m.fuel = 48
  r.reset()
  assert.ok(m.damage.engine > 0.5)
  assert.equal(m.fuel, 48)
  assert.equal(m.wheels[2].temp, 111)
  const fresh = new Race(1, 0, 1, 2).me
  for (const c of [fresh, m]) dynamics(c, dt, { ...input, gas: 1 }, 0, 0)
  assert.ok(fresh.power > m.power && fresh.v > m.v)
  assert.equal(fresh.damage.nose, 0)
})
test('Reverse travels backwards and the manual gearbox rejects over-revving', () => {
  const r = new Race(1, 0, 1)
  const initial = r.me.s
  for (let i = 0; i < 80; i++) r.step(dt, { ...input, reverse: true })
  assert.ok(r.me.s < initial && r.me.reverse)
  const m = car(41)
  assert.equal(changeGear(m, -1), false)
  assert.equal(changeGear(m, 1), true)
  assert.equal(changeGear(m, 1), false)
  for (let i = 0; i < 120; i++) dynamics(m, dt, { ...input, manual: true, brake: 1 }, 0, 0)
  assert.equal(m.ratio, 3)
})
test('The telemetry file contains real readings, a steady clock and four independent contact patches', () => {
  const r = new Race(1, 0, 1),
    log = logger()
  for (let i = 0; i < 240; i++) {
    r.step(dt, { ...input, gas: 1 })
    log.tick(r)
  }
  assert.equal(log.rows.length, 21)
  const [header, ...data] = csv(log.rows).split('\r\n')
  assert.ok(data.every((line) => line.split(',').length === header.split(',').length))
  assert.ok(log.rows.every((row) => row.every(Number.isFinite)))
  assert.equal(log.rows.at(-1)[4], r.me.v * 3.6)
  assert.equal(log.rows.at(-1)[19], r.me.wheels[0].load)
  assert.ok(sample(r)[17] < 66)
})
test('Racing line joins at the seam, stays in bounds, uses the apex and responds to worn tyres', () => {
  setTrack('spa')
  const r = new Race(1, 0, 1),
    l = r.ideal
  l.update(r.me, 0)
  assert.ok(l.offset(242) > 2 && l.offset(182) < -2)
  assert.equal(l.offset(0), l.offset(length))
  assert.equal(l.speed(0), l.speed(length))
  assert.equal(l.cue(180, 45, 0), 'brake')
  assert.ok(l.speed(140) > l.speed(242))
  for (let i = 0; i < length; i++) {
    assert.ok(Math.abs(l.offset(i)) <= 4.63)
    assert.ok(Number.isFinite(l.speed(i)) && l.speed(i) > 0)
  }
  const normal = l.speed(242)
  r.me.wheels[1].wear = 0.9
  l.update(r.me, 1)
  assert.ok(l.speed(242) < normal)
})

// Independent test driver using only accelerator, brake and a steering
// wheel angle. None of the game's course-following assistance is active.
for (const track of circuits)
  test('Direct-input lap for every vehicle at ' + track.name, () => {
    setTrack(track.id)
    models.forEach((spec, id) => {
      const r = new Race(1, 0, 1, id),
        c = r.me
      while (!r.finished && r.time < 320) {
        const v = c.v,
          look = 4 + 0.39 * v,
          here = frame(c.s)
        const target = frame(c.s + look).p.sub(here.at(c.x))
        const error = Math.atan2(target.dot(here.right), target.dot(here.dir)) - c.heading
        const k = (2 * Math.sin(error)) / target.length()
        const slip = Math.atan2(c.dx, along(c)) - c.heading
        const angle = Math.atan(k * spec.wheelbase) + k * v * v * 0.00083 + slip * 0.22
        const goal = Math.min(limit(c.s, 10.5), limit(c.s + v * 0.27, 10.5)) * 0.8
        r.step(dt, {
          ...input,
          gas: clamp((goal - v) * 0.4, 0, 1),
          brake: clamp((v - goal) * 0.55, 0, 1),
          steer: clamp(angle / 0.535, -1, 1),
        })
        assert.ok(Math.abs(c.x) < 6.5)
        assert.equal(r.impact, 0)
      }
      assert.equal(r.splits.length, 1)
    })
  })

test('Wheelspin raises driven wheel speed and engine speed, and dissipates on lift', () => {
  const c = car(11, 1)
  for (let i = 0; i < 36; i++) dynamics(c, dt, { ...input, gas: 1, tc: false }, 0, 0)
  const rpmNoSpin = rpm({ ...c, driveSpin: 0 })
  assert.ok(rpm(c) > rpmNoSpin)
  assert.ok(c.driveSpin > 1)
  assert.ok(c.wheels[2].rimSpeed > c.wheels[0].rimSpeed)
  assert.ok(c.wheels[2].slipRatio > 0.09)
  for (let i = 0; i < 120; i++) dynamics(c, dt, { ...input, tc: false }, 0, 0)
  assert.equal(c.driveSpin, 0)
})
