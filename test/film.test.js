import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, WebGLRenderTarget } from 'three'
import { brakeGlow } from '../src/wheels.js'
import { moisture } from '../src/dynamics.js'
import { Race } from '../src/race.js'
import { recorder } from '../src/replay.js'
import { blade, sweep } from '../src/rain.js'
import { jitter, temporalResolve } from '../src/temporal.js'
import { skyTable, integrateSky } from '../src/sky-light.js'

test('Wiper stays parked on a dry track and follows the pane during both strokes', () => {
  const root = new Group()
  const wipe = blade(root)
  assert.equal(sweep(10, false), sweep(0))
  assert.ok(Math.abs(sweep(1.52) - sweep(0)) < 1e-10)
  for (let i = 0; i < 101; i++) {
    const t = i * 0.0152
    wipe(t, true)
    assert.ok(Math.abs(sweep(t) - sweep(1.52 - t)) < 1e-8)
    for (const segment of root.children.slice(0, 6)) {
      const { x, y, z } = segment.position
      assert.ok(x > -0.515 && x < 1.075 && y > -0.173 && y < 0.307)
      const depth = -0.946 + 0.91 * y + 0.078 * (x - 0.28) ** 2 - z
      assert.ok(depth > 0.005 && depth < 0.007)
    }
  }
})

test('Street temperature rotors emit no light and brake glow saturates', () => {
  assert.equal(brakeGlow(175), 0)
  assert.ok(brakeGlow(670) > brakeGlow(470))
  assert.ok(brakeGlow(900) > brakeGlow(670))
  assert.equal(brakeGlow(950), brakeGlow(1400))
})

test('The sky integration fallback preserves both solar elevations', async () => {
  assert.equal(await integrateSky(null), null)
  const standard = skyTable()
  const reference = skyTable(96, 24)
  assert.equal(standard.length, 192 * 2 * 4)
  assert.ok(standard.some((x) => x > 185))
  assert.ok(standard[0] > standard[191 * 4])
  assert.notDeepEqual(standard.slice(0, 768), standard.slice(768))
  const error = reference.reduce((a, x, i) => a + Math.abs(x - standard[i]), 0) / reference.length
  assert.ok(error < 5, error)
})

test('After rain, grip recovers earlier on line. A replay retains its water film and settings.', () => {
  assert.equal(moisture(0, 0), 1)
  assert.ok(moisture(120, 0) < moisture(120, 3))
  assert.ok(moisture(180, 0) < moisture(120, 0))
  const race = new Race(3, 2, 1),
    tape = recorder()
  assert.equal(race.wet, false)
  race.setSurface(true, true)
  const controls = { gas: 0, brake: 0, steer: 0, assist: true }
  race.step(1 / 120, controls)
  const value = race.me.wet
  race.time = 140
  race.setSurface(true, true)
  race.step(1 / 120, controls)
  assert.ok(race.me.dryTime >= 140)
  assert.ok(race.me.wet < value)
  tape.tick(race)
  race.setSurface(false)
  assert.equal(race.me.wet, 0)
  const past = tape.sample(0)
  assert.equal(past.drying, true)
  assert.ok(past.me.dryTime >= 140)
  assert.ok(past.me.wet > 0)
  race.setSurface(true)
  assert.equal(race.me.dryTime, 0)
  assert.equal(race.drying, false)
})

test('Temporal resolve alternates buffers, restores the lens and rejects history on cuts', () => {
  const samples = Array.from({ length: 16 }, (_, i) => [jitter(i, 2), jitter(i, 3)])
  assert.ok(samples.every((p) => p.every((x) => Math.abs(x) <= 0.5)))
  assert.equal(new Set(samples.map(String)).size, 16)
  const cam = new PerspectiveCamera(60, 1.7, 0.1, 420)
  const target = new WebGLRenderTarget(440, 260),
    car = new Group(),
    track = new Group()
  const saved = cam.projectionMatrix.clone()
  let active = null,
    weight = null,
    prev = null
  const resolve = temporalResolve({
    setRenderTarget(buf) {
      active = buf
    },
    render(scene) {
      if (scene === track) return
      const u = scene.children[0].material.uniforms
      if (!u.retention) return
      weight = u.retention.value
      prev = u.history.value
      assert.notEqual(active.texture, prev)
    },
  })
  function draw(mode, dt) {
    cam.updateMatrixWorld()
    const result = resolve(track, cam, target, car, mode, false, dt)
    assert.ok(saved.equals(cam.projectionMatrix))
    assert.equal(active, null)
    return result.source
  }
  const a = draw(2, 0)
  assert.equal(weight, 0)
  cam.position.z -= 1.1
  const b = draw(2, 1 / 60)
  assert.ok(weight > 0)
  assert.equal(prev, a)
  assert.notEqual(a, b)
  cam.position.z += 55
  draw(2, 1 / 60)
  assert.equal(weight, 0)
  draw(3, 1 / 60)
  assert.equal(weight, 0)
  draw(3, 1 / 60)
  assert.ok(weight > 0.75)
  draw(3, 0)
  assert.equal(weight, 0)
  assert.equal(draw(1, 1 / 60), target.texture)
})

test('A car moving with the chase camera has no screen velocity after reprojection', async () => {
  const { driverOptics } = await import('../src/optics.js')
  const view = driverOptics(),
    cam = new PerspectiveCamera(60, 1.8, 0.05, 420)
  const cars = [new Group(), new Group()]
  const race = { me: { v: 60, heading: 0, omega: 0 }, cars: [{}, { v: 60, heading: 0 }] }
  cars[0].position.z = -6
  cars[1].position.z = -17
  for (const time of [2, 2 + 1 / 60]) {
    cam.position.z--
    cam.updateMatrixWorld()
    for (const car of cars) {
      car.position.z--
      car.updateMatrixWorld()
    }
    view.update(cam, time, race, cars, false)
  }
  const prev = view.uniforms.trafficClip.value[0].elements
  assert.ok(prev.every((v, i) => Math.abs(v - cam.projectionMatrix.elements[i]) < 1e-6))
  assert.ok(Math.abs(view.uniforms.objectTime.value - 0.5) < 1e-6)
  view.update(cam, 2.1, race, cars, true)
  assert.equal(view.uniforms.objectTime.value, 0)
})
test('Resetting a car during drying keeps the water film on the track', () => {
  const race = new Race(3, 0, 1)
  race.setSurface(true, true)
  race.time = 132
  race.step(1 / 120, { gas: 0, brake: 0, steer: 0, assist: true })
  const before = race.me.dryTime
  race.reset()
  assert.equal(race.me.dryTime, before)
  assert.ok(before >= 132)
  assert.ok(race.me.surfaceWet)
})
