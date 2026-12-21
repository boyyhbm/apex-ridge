import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { mirrorEye } from '../src/windscreen.js'
import { shutter } from '../src/optics.js'
import { dashCap } from '../src/fittings.js'

const near = (a, b, tolerance = 1e-6) => assert.ok(Math.abs(a - b) < tolerance, `${a} vs ${b}`)

test('Windscreen eye is reflected in the moving glass after a head turn and chassis roll', () => {
  const eye = new PerspectiveCamera(60, 16 / 9, 0.1, 420)
  eye.position.set(55.2, 12, -133)
  eye.rotation.set(-0.03, 1.81, 0.033, 'YXZ')
  eye.updateMatrixWorld()
  const mirror = new PerspectiveCamera()
  const frame = eye.matrixWorld.clone().multiply(new Matrix4().makeRotationY(0.145))
  const centre = new Vector3(0, 0, -0.946).applyMatrix4(frame)
  const normal = new Vector3(0, -0.91, 1).transformDirection(frame)
  mirrorEye(eye, frame, mirror)
  const direct = eye.position.clone().sub(centre),
    bounce = mirror.position.clone().sub(centre)
  near(bounce.length(), direct.length())
  near(normal.dot(bounce), -normal.dot(direct))
  const reflected = eye.getWorldDirection(new Vector3()).reflect(normal)
  near(reflected.dot(mirror.getWorldDirection(new Vector3())), 1)
  near(mirror.aspect, eye.aspect)
  near(mirror.fov, eye.fov)
})

function movement(hz, depth) {
  const cam = new PerspectiveCamera(60, 16 / 9, 0.1, 420)
  const capture = shutter()
  cam.updateMatrixWorld()
  capture(cam, 1, 44, 0)
  cam.position.z -= 44 / hz
  cam.updateMatrixWorld()
  const { matrix, scale } = capture(cam, 1 + 1 / hz, 44, 0)
  const point = new Vector3(depth * 0.51, 0, -depth).applyMatrix4(cam.projectionMatrix)
  const old = point.clone().applyMatrix4(matrix)
  return (point.x - old.x) * scale
}

test('At speed the roadside moves more than the horizon with comparable shutter length at 30 and 144 Hz', () => {
  const verge = movement(144, 16)
  assert.ok(verge > 0.008 && verge < 0.016)
  assert.ok(verge > 9 * movement(144, 160))
  near(verge, movement(30, 16), 0.001)
})
test('Stationary frames, rewinding and teleports reject stale camera movement', () => {
  const cam = new PerspectiveCamera()
  const capture = shutter()
  for (const time of [0, 0.025, 0.025, 1, 0.016, 0.034]) {
    if (time === 0.016 || time === 0.034) cam.position.z += 120
    cam.updateMatrixWorld()
    const { matrix } = capture(cam, time, 0, 0)
    const p = new Vector3(0.3, -0.23, 0.7)
    near(p.clone().applyMatrix4(matrix).distanceTo(p), 0)
  }
})
test('The dash brow stays behind the rotating wheel and the instrument display', () => {
  const geometry = dashCap()
  const p = geometry.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    assert.ok(Number.isFinite(p.getY(i)))
    if (Math.abs(x) < 0.1) assert.ok(p.getZ(i) < -0.586)
    if (Math.abs(x) < 0.18) assert.ok(p.getZ(i) < -0.565)
  }
  geometry.dispose()
})

test('A small camera cut resets optical flow even when the timecode continues', () => {
  const cam = new PerspectiveCamera()
  const capture = shutter()
  cam.updateMatrixWorld()
  capture(cam, 1, 0, 0)
  cam.rotation.y = 0.12
  cam.updateMatrixWorld()
  const { matrix } = capture(cam, 1.015, 0, 0, true)
  const p = new Vector3(0.3, -0.23, 0.7)
  near(p.clone().applyMatrix4(matrix).distanceTo(p), 0)
})
