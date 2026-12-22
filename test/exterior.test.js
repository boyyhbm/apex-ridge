import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { wheelExposure } from '../src/exposure.js'
import { runningGear, flexibleTyre } from '../src/wheels.js'
import { tub } from '../src/tub.js'

// Geometry tests run without WebGL. The sidewall lettering needs a canvas
// only while preparing its texture, which is not read back by these tests.
function assemble(id, rear, side, radius) {
  const noop = () => {}
  const canvas = {
    getContext: () => ({ fillRect: noop, fillText: noop, beginPath: noop, arc: noop, fill: noop }),
  }
  globalThis.document = { createElement: () => canvas }
  try {
    return runningGear(id, rear, side, radius, 0.303)
  } finally {
    delete globalThis.document
  }
}
test('Wheel tread stays circular, points outboard and rotates independently of the caliper', () => {
  for (const [id, radii] of [
    [0.363, 0.363],
    [0.344, 0.365],
    [0.328, 0.328],
  ].entries()) {
    for (const side of [-1, 1])
      for (const rear of [true, false]) {
        const r = radii[+rear]
        const { wheel, brake, far } = assemble(id, rear, side, r)
        const pivot = new Group(),
          spin = new Group()
        pivot.add(brake, spin)
        spin.add(wheel, far)
        const face = new Vector3()
        for (const mesh of [wheel.children[0], far]) {
          const tread = mesh.geometry.attributes.position
          for (const rotation of [0, 0.24, 0.8, 1.35]) {
            spin.rotation.x = rotation
            pivot.updateMatrixWorld()
            mesh.getWorldDirection(face)
            assert.ok(Math.abs(face.x - side) < 1e-6)
            const p = new Vector3()
            let max = 0
            for (let i = 0; i < tread.count; i++) {
              p.fromBufferAttribute(tread, i).applyMatrix4(mesh.matrixWorld)
              max = Math.max(max, Math.hypot(p.y, p.z))
            }
            assert.ok(Math.abs(max - r) < 1e-5)
            assert.equal(brake.parent, pivot)
          }
        }
      }
  }
})
test('Angular exposure follows each individual contact patch and ignores the hidden car', () => {
  const rig = wheelExposure()
  const cam = new PerspectiveCamera()
  const c = { wheels: [10, 0, -12, 50].map((rimSpeed) => ({ rimSpeed })) }
  const hero = { visible: true, wheelFaces: c.wheels.map(() => new Group()) }
  for (const face of hero.wheelFaces) {
    face.position.set(1, 2, -3)
    face.updateMatrixWorld()
  }
  rig.update(cam, hero, c, false)
  const { rolling, axles, centres } = rig.uniforms
  assert.equal(rolling.value, 1)
  assert.equal(axles.value[1].w, 0)
  assert.ok(axles.value[0].w > 0 && axles.value[2].w < 0)
  assert.equal(centres.value[1].z, -3)
  rig.update(cam, hero, c, true)
  assert.equal(rolling.value, 0)
  hero.visible = false
  rig.update(cam, hero, c, false)
  assert.equal(rolling.value, 0)
})
test('Drivers in identical cars can look and steer in opposite directions', () => {
  for (const id of [0, 1, 2]) {
    const a = new Group(),
      b = new Group()
    const first = tub(id, a),
      second = tub(id, b)
    first({ delta: 0.2, roll: 0 }, 0)
    second({ delta: -0.2, roll: 0 }, 5)
    assert.equal(a.children[0].geometry, b.children[0].geometry)
    assert.ok(a.children[1].rotation.y * b.children[1].rotation.y < 0)
    assert.ok(a.children[2].rotation.z * b.children[2].rotation.z < 0)
    second({ delta: 0, roll: 0 }, 115)
    assert.ok(a.children.every((o) => o.visible) && b.children.every((o) => !o.visible))
  }
})

test('Loaded tyres meet the road through wheel rotation and rebound when jacked up', () => {
  for (const side of [-1, 1]) {
    const radius = 0.344
    const { wheel } = assemble(1, false, side, radius)
    const saved = wheel.children[0].geometry
    const flex = flexibleTyre(wheel, side, radius, 0.303, 0.014)
    assert.notEqual(wheel.children[0].geometry, saved)
    const spin = new Group()
    spin.add(wheel)
    function depth(angle, hub, road, lift) {
      flex(angle, hub, road, lift)
      spin.rotation.x = angle
      spin.updateMatrixWorld()
      const p = wheel.children[0].geometry.attributes.position,
        v = new Vector3()
      let low = 0
      for (let i = 0; i < p.count; i++)
        low = Math.min(low, v.fromBufferAttribute(p, i).applyMatrix4(wheel.matrixWorld).y)
      return -low
    }
    for (const angle of [0, 0.28, 1.04, 2.7]) {
      assert.ok(Math.abs(depth(angle, 0, 0, 0) - radius) < 0.00001)
      assert.ok(Math.abs(depth(angle, 0.041, 0.046, 0) - radius + 0.005) < 0.00001)
      assert.ok(Math.abs(depth(angle, 0, 0, 0.095) - radius - 0.014) < 0.0004)
    }
  }
})
