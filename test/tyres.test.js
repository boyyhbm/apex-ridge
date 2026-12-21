import test from 'node:test'
import assert from 'node:assert/strict'
import { tyre } from '../src/tyre.js'
import { ride, kerb, kerbProfile, roadHeight } from '../src/ride.js'
import { chassis, dynamics, along } from '../src/dynamics.js'
import { models } from '../src/models.js'
import { Race } from '../src/race.js'
import { recorder } from '../src/replay.js'
import { sample, csv } from '../src/instruments.js'

const dt = 1 / 120
const roll = { brake: 0, gas: 0, steer: 0, direct: true }
const fresh = (model = 0, v = 31) => ({ ...chassis(), model, v, x: 0, s: 10, dx: 0, ratio: 2 })

test('The impulse on a driven tyre balances wheel inertia, even beyond breakaway', () => {
  for (const drive of [1300, 8100, 31000]) {
    const w = { free: true, capacity: 4500, dirt: 0, absScale: 1, traction: 1 }
    tyre(w, dt, drive, 0, false, false, false, 20, 0, 0, 18, 0)
    assert.ok(Math.abs((w.rimSpeed - 20) * 18 - (drive - w.fx) * dt) < 1e-6)
    assert.ok(w.fx > 0 && w.fx <= w.capacity)
  }
})
test('Brake torque holds a locked wheel without reversing it, in either direction', () => {
  for (const rolling of [-24, 24]) {
    const w = { free: true, capacity: 4000, dirt: 0 }
    for (let i = 0; i < 12; i++) {
      tyre(w, dt, 0, 16000, false, false, false, rolling, 3, -0.6, 15, 0)
      assert.ok(w.rimSpeed * rolling >= 0)
      assert.ok(Math.hypot(w.fx, w.fy) <= w.capacity)
    }
    assert.equal(w.rimSpeed, 0)
    assert.ok(w.fx * rolling < 0 && w.fy < 0)
    assert.equal(w.brakeWork, 0)
  }
})
test('Front and rear tyres sample one road a wheelbase apart, across the lap seam', () => {
  const lap = 7004
  for (const [x, h] of kerbProfile) for (const side of [-1, 1]) assert.ok(Math.abs(kerb(side * x) - h) < 1e-9)
  assert.equal(roadHeight(10, 6.6, true), 0)
  assert.ok(roadHeight(10, -6.6, true) > 0.055)
  for (const [model, spec] of models.entries()) {
    const c = fresh(model)
    c.circuit = lap
    c.s = lap - 0.1
    c.x = 5.75
    const bounce = () => ride(c, spec, spec.mass, dt, 0, 0, 1, 0, 0, 0)
    bounce()
    const first = c.wheels[1].road
    c.s += spec.wheelbase - lap
    bounce()
    assert.ok(Math.abs(first - c.wheels[3].road) < 1e-10)
  }
})
test('Kerb strike compresses the suspension, lifts a wheel and restores the contact patch', () => {
  const c = fresh()
  c.x = 5.75
  let lifted = false,
    peak = 0
  for (let k = 0; k < 180; k++) {
    dynamics(c, dt, roll, 0, 0)
    c.s += dt * along(c)
    const w = c.wheels[1]
    peak = Math.max(peak, w.compression)
    if (!w.load) {
      lifted = true
      assert.equal(Math.hypot(w.fx, w.fy), 0)
      assert.equal(w.capacity, 0)
    }
  }
  assert.ok(lifted && peak > 0.03)
  assert.ok(c.roll > 0.015 && c.wheels[1].hub > 0.04)
  assert.ok(c.wheels.every((w) => w.load > 0))
})
test('Vertical curvature loads the tyres in a compression and unloads them over a crest', () => {
  const load = (curve) => {
    const c = fresh()
    for (let k = 0; k < 120; k++) ride(c, models[0], models[0].mass, dt, 0, curve, 1, 0, 0, 0)
    return c.verticalG
  }
  assert.ok(load(-0.003) < 0.8 && load(0.003) > 1.2)
  assert.ok(Math.abs(load(0) - 1) < 0.01)
})
test('Dry, wet and locked-wheel stopping tests distinguish every car', () => {
  for (const model of models.keys()) {
    function stop(surfaceWet, abs) {
      const c = fresh(model, 100 / 3.6)
      c.s = 0
      c.surfaceWet = surfaceWet
      for (let k = 0; k < 600 && c.v > 0.05; k++) {
        dynamics(c, dt, { ...roll, brake: 1, abs }, 0, 0)
        c.s += dt * along(c)
      }
      assert.ok(c.v <= 0.05)
      return c.s
    }
    const dry = stop(false, true)
    assert.ok(dry > 20 && dry < 45)
    assert.ok(stop(true, true) > dry + 2)
    assert.ok(stop(false, false) > dry)
  }
})
test('Replay interpolates independent hub travel and CSV reports the underlying forces', () => {
  const race = new Race(1, 0, 1)
  const tape = recorder()
  const c = race.me
  c.v = 30
  c.x = 5.75
  c.s = 400
  tape.tick(race)
  for (let k = 0; k < 4; k++) race.step(dt, roll)
  tape.tick(race)
  const w = c.wheels[1]
  assert.ok(w.hub > 0.01)
  assert.ok(Math.abs(tape.sample(1 / 60).me.wheels[1].hub - w.hub * 0.5) < 1e-8)
  const [header, data] = csv([sample(race)])
    .split('\r\n')
    .map((s) => s.split(','))
  assert.equal(header.length, data.length)
  for (const [field, value] of [
    ['fr_travel_mm', 1000 * w.compression],
    ['fr_fx_n', w.fx],
    ['fr_fy_n', w.fy],
    ['vertical_load_g', c.verticalG],
  ]) {
    assert.ok(Math.abs(+data[header.indexOf(field)] - value) < 0.0001)
  }
  const temp = w.temp
  race.reset()
  assert.equal(w.temp, temp)
  assert.equal(w.hub, 0)
  assert.equal(w.damper, 0)
})
