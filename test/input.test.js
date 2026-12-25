import test from 'node:test'
import assert from 'node:assert/strict'
import { InputManager, identifyDevice, curve } from '../src/input.js'
import { chassis, dynamics } from '../src/dynamics.js'
import { models } from '../src/models.js'
import { fixture, run, cases } from '../scripts/validation/driving.mjs'
const dt = 1 / 120
const car = (v = 20) => ({ ...chassis(), v, dx: 0, x: 0, s: 0, model: 0 })
test('Digital pulses retain subframe events and have bounded attack, release and reversal', () => {
  for (const fps of [30, 60, 120, 144]) {
    const m = new InputManager(),
      c = car(33.33)
    m.keyboard.enqueue('KeyD', true, 1)
    m.keyboard.enqueue('KeyD', false, 2)
    m.keyboard.enqueue('KeyA', true, 80)
    m.keyboard.enqueue('KeyD', true, 400)
    m.keyboard.enqueue('KeyA', false, 400)
    m.keyboard.enqueue('KeyD', false, 750)
    let tick = 0,
      last = 0,
      left = 0,
      right = 0
    for (let f = 1; f <= fps; f++)
      while (tick < Math.floor((f * 120) / fps + 1e-8)) {
        const u = m.tick({}, c, dt, [], (++tick * 1000) / 120)
        if (tick === 1) assert.ok(u.steer > 0)
        assert.ok(Math.abs(last - u.roadAngle) < 0.0013)
        left = Math.min(left, u.steer)
        right = Math.max(right, u.steer)
        last = u.roadAngle
      }
    assert.equal(last, 0)
    assert.ok(left < -0.5 && right > 0.25)
  }
})
test('Dry high speed rack stays below excessive slip without ESC or TC', () => {
  for (const model of [0, 1, 2])
    for (const v of [13.89, 22.2, 33.33, 55.55]) {
      const c = car(v),
        m = new InputManager()
      c.model = model
      for (const w of c.wheels) w.rimSpeed = v
      m.keyboard.keys.add('KeyD')
      for (let i = 0; i < 120; i++) {
        const u = m.tick({ tc: false, stability: false }, c, dt, [])
        dynamics(c, dt, u, 0, 0)
        assert.ok(Math.abs(c.frontSlip) < 0.13 && Math.abs(c.rearSlip) < 0.13, [
          model,
          v,
          c.frontSlip,
          c.rearSlip,
        ])
      }
    }
})
test('USB wheel is linear in degrees from the first tick. Clutch opens driveline and unplug cannot leave throttle latched', () => {
  const { manager, prefs, feed, pad } = fixture('wheel')
  const c = car()
  prefs.autoClutch = false
  pad.buttons[2].value = 1
  feed(0.5, 1, 0)
  prefs.profiles = { wheel: { dead: 0 } }
  const u = manager.tick(prefs, c, dt, [pad])
  dynamics(c, dt, u, 0, 0)
  assert.equal(c.power, 0)
  assert.ok(Math.abs((c.delta * models[0].lock * 180) / Math.PI - 135) < 1e-8)
  assert.equal(manager.tick(prefs, c, dt, []).gas, 0)
  assert.equal(manager.tick(prefs, c, dt, []).roadAngle, 0)
  feed(-0.5, 0, 1)
  assert.equal(manager.tick(prefs, c, dt, [pad]).brake, 1)
})
test('No blending across active devices, dead zones, endpoints and hot-plug', () => {
  const { manager, prefs, feed, pad, p } = fixture('gamepad'),
    c = car()
  prefs.device = 'auto'
  for (const id of ['MOZA R3', 'MOZA R5', 'MOZA R9', 'Logitech G29', 'G923', 'Thrustmaster', 'Fanatec'])
    assert.equal(identifyDevice({ id }), 'wheel')
  for (const id of ['Xbox', 'DualSense', 'DualShock'])
    assert.equal(identifyDevice({ id, mapping: 'standard' }), 'gamepad')
  assert.equal(curve(0.04, p), 0)
  assert.equal(curve(1, p), 1)
  feed(0.6, 0.9, 0)
  for (let i = 0; i < 50; i++) manager.tick(prefs, c, dt, [pad])
  assert.ok(manager.last.steer > 0.3 && manager.last.steer < 0.6)
  manager.keyboard.keys.add('KeyA')
  const u = manager.tick(prefs, c, dt, [pad])
  assert.equal(u.kind, 'keyboard')
  assert.equal(u.gas, 0)
  manager.reset()
  manager.touch.enqueue('ArrowUp', true, 0)
  assert.equal(manager.tick(prefs, c, dt, [pad]).kind, 'touch')
  manager.reset()
  assert.equal(manager.tick(prefs, c, dt, []).gas, 0)
})
for (const name of Object.keys(cases))
  test('Spa / ' + name + ' / 3 input profiles / 4 frame schedules', () => {
    for (const kind of ['keyboard', 'gamepad', 'wheel']) {
      let reference
      for (const fps of [30, 60, 120, 144]) {
        const r = run(name, kind, fps)
        assert.ok(r.maxOffset < (name === 'lane' ? 3.2 : 1.6) && r.impact === 0, JSON.stringify(r))
        assert.ok(r.maxUtil <= 1.00001)
        if (name === 'stop') assert.ok(r.stopM > 30 && r.stopM < 47 && r.v === 0)
        if (name === 'exit') assert.ok(r.v > 43)
        if (name === 'lane') assert.ok(r.x > 2.2)
        if (name === 'recovery') assert.ok(Math.abs(r.yaw) < 0.06)
        if (name === 'raidillon' || name === 'wet') assert.ok(r.s > 1100)
        if (name === 'straight') assert.ok(r.s > -15)
        const trajectory = [r.s, r.x, r.v, r.yaw, r.maxOffset, r.maxSlipDeg, r.stopM]
        reference ??= trajectory
        assert.deepEqual(trajectory, reference)
      }
    }
  })
