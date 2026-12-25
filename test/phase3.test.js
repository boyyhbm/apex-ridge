import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { projectors } from '../src/projectors.js'
import { monobloc } from '../src/wheels.js'
import { TorqueMonitor, steeringTorque } from '../src/steering-torque.js'
import { fixture } from '../scripts/validation/driving.mjs'
import { chassis, dynamics } from '../src/dynamics.js'
test('Low beam uses the same sprung frame as the GLB through crest and roll', () => {
  const lights = projectors(),
    g = new Group()
  g.model = 0
  g.shell = new Group()
  g.add(g.shell)
  g.position.set(12, 9, 92)
  g.rotation.set(0.16, 2.1, -0.04, 'YXZ')
  g.shell.rotation.set(0.02, 0, 0.03)
  g.shell.position.y = -0.022
  g.updateMatrixWorld()
  lights.update({ heave: 0.012 }, g, 1, true, true)
  for (const x of [-0.736, 0.736]) {
    const lamp = new Vector3(x, 0.756, -1.769)
    const pt = lamp.clone().applyMatrix4(g.shell.matrixWorld).applyMatrix4(lights.uniforms.worldToLamp.value)
    assert.ok(pt.distanceTo(lamp) < 1e-8)
  }
  assert.ok(lights.uniforms.beamGain.value > 0)
  lights.update({}, g, 1, false, false)
  assert.equal(lights.uniforms.beamGain.value, 0)
})
test('C4S caliper clears the rotating disc and inner barrel', () => {
  for (const rear of [true, false]) {
    const disc = rear ? 0.18 : 0.196
    const geo = monobloc(disc, rear)
    const v = geo.attributes.position
    for (let i = 0; i < v.count; i++) {
      const r = Math.hypot(v.getX(i), v.getY(i)),
        z = v.getZ(i)
      assert.ok(r < 0.229)
      if (z >= -0.125 && z <= -0.091) assert.ok(r > disc, 'bridge must not cross the rotating friction face')
    }
  }
})
test('Wheel estimates oppose loaded cornering, telemetry limiter ramps, expires and stops', () => {
  const c = { ...chassis(), v: 18, model: 0, x: 0, s: 0, dx: 0 }
  for (let i = 0; i < 60; i++) dynamics(c, 1 / 120, { roadAngle: 0.05, steer: 0.1, gas: 0.1, brake: 0 }, 0, 0)
  assert.ok(steeringTorque(c) < 0)
  const monitor = new TorqueMonitor()
  assert.equal(monitor.update(20, 0, true), 0)
  assert.equal(monitor.update(20, 10, true), 0.015)
  for (let t = 20; t < 500; t += 10) monitor.update(20, t, true)
  assert.equal(monitor.value, 0.32)
  assert.equal(monitor.update(-20, 595, true), 0)
  assert.equal(monitor.update(3, 600, false), 0)
  assert.equal(monitor.update(NaN, 605, true), 0)
})
test('A disconnected pinned device releases inputs and permits emergency keyboard braking', () => {
  const { manager, prefs, feed, pad } = fixture('gamepad'),
    c = { model: 0, v: 13 }
  prefs.hardwareProfiles = { '["gamepad","Xbox"]': { dead: 0.25 } }
  feed(0.2, 0.8, 0)
  assert.equal(manager.tick(prefs, c, 1 / 120, [pad]).steer, 0)
  manager.keyboard.enqueue('KeyS', true, 1)
  const u = manager.tick(prefs, c, 1 / 120, [], 5)
  assert.equal(u.kind, 'keyboard')
  assert.equal(u.gas, 0)
  assert.ok(u.brake > 0)
})
