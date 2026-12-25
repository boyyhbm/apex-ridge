import { cabinShadows } from '../src/cabin-shadows.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3, Mesh, MeshStandardMaterial, Matrix4 } from 'three'
import { seatLens, placeEye, mountCabin } from '../src/spa-seat.js'

test('Spa road lens is symmetric, bounded and gradual, including portrait screens', () => {
  for (const aspect of [21 / 9, 16 / 9, 4 / 3, 9 / 16]) {
    const rest = seatLens(0, aspect)
    assert.ok(rest >= 50.5 && rest <= 65.5)
    assert.equal(rest, seatLens(14, aspect))
    assert.equal(rest + 2.75, seatLens(110, aspect))
    let previous = rest
    for (let i = 1; i <= 2000; i++) {
      const v = i / 20,
        f = seatLens(v, aspect)
      assert.equal(f, seatLens(-v, aspect))
      assert.ok(f >= previous && f - previous < 0.0053)
      previous = f
    }
  }
})

test('eye shifts and combined head rotations cannot move the 992 wheel relative to its shaft', () => {
  const shell = new Group(),
    car = new Group()
  car.add(shell)
  car.shell = shell
  const head = new PerspectiveCamera(60, 16 / 9, 0.025, 2000)
  const cabin = new Group()
  head.add(cabin)
  const anchor = new Vector3(-0.334, 1.109, 0.285)
  const point = new Vector3(0.112, -0.216, -0.517)
  const expect = point
    .clone()
    .applyAxisAngle(new Vector3(1, 0, 0), -0.041)
    .add(anchor)
  for (const s of [-1, 0, 1]) {
    car.position.set(-515, 114, 742)
    car.rotation.set(0.16, 0.83 * s, 0.018, 'YXZ')
    shell.rotation.set(0.03 * s, 0, 0.032, 'YXZ')
    shell.position.y = 0.019 * s
    car.updateMatrixWorld()
    for (const turn of [-1, 0, 1]) {
      const c = { heave: shell.position.y, v: 48 }
      head.rotation.set(0.151, 0.82 * s + turn * 0.12, turn * 0.041, 'YXZ')
      placeEye(head, car, { lateral: 0.02 * turn, heave: 0.03 * turn, longitudinal: 0.016 * turn }, c)
      mountCabin(cabin, head, car, c)
      head.updateMatrixWorld()
      const observed = shell.worldToLocal(cabin.localToWorld(point.clone()))
      assert.ok(observed.distanceTo(expect) < 1e-10)
    }
  }
})

test('switching cars also removes nested trim from the light frustum', () => {
  const cabin = new Group(),
    road = new Group(),
    mirror = new Group()
  cabin.add(road)
  road.add(mirror)
  mirror.add(new Mesh(undefined, new MeshStandardMaterial()))
  const pass = cabinShadows(cabin, [], { value: 0 })
  const seen = []
  const renderer = {
    getRenderTarget: () => null,
    setRenderTarget() {},
    render(scene) {
      seen.push(scene.children[0].visible)
    },
  }
  for (const on of [true, false, true]) {
    road.visible = on
    pass.update(renderer, 2, 0, new Vector3(1, 1, 1).normalize(), new Matrix4())
  }
  assert.deepEqual(seen, [true, false, true])
})

test('tachometer labels clear the digital speed and gear window at 640×360', async () => {
  const { dialAngle, dialLabelRadius } = await import('../src/instruments-992.js')
  const scale = 110 / 512 // millimetres per pixel of dial artwork
  for (let i = 0; i < 10; i++) {
    const a = dialAngle(i / 9)
    const x = Math.cos(a) * dialLabelRadius(i) * scale
    const down = Math.sin(a) * dialLabelRadius(i) * scale
    // Include half the width of a 46 px bold digit either side of the mark.
    assert.ok(down < 8 - 5 || Math.abs(x) - 3.5 > 25 + 1.5)
  }
  assert.equal(dialAngle(0), dialAngle(-0.1))
  assert.equal(dialAngle(1), dialAngle(1.1))
  assert.ok(Math.abs(dialAngle(0.5) - 1.5 * Math.PI) < 1e-10)
})
