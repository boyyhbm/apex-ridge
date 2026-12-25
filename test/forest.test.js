import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { bankRows, rootElevation, branchGeometry, woodland } from '../src/forest.js'
import { spaGround } from '../src/spa.js'

test('Roots follow the mesh edges, runoff width and interpolated heights on both sides', () => {
  for (const s of [0, 605, 820, 952, 1200, 1431, 3521]) {
    for (const side of [-1, 1]) {
      for (const extra of [0, 7.6, 11]) {
        const cap = 49
        const knots = bankRows.map(([x, h]) => {
          const u = Math.min(cap, x + extra)
          return [u, spaGround(s, side * u, h)]
        })
        for (let i = 1; i < knots.length; i++) {
          const [a, y] = knots[i - 1],
            [b, z] = knots[i]
          const root = rootElevation(s, side, (a + b) / 2, extra, cap)
          assert.ok(Math.abs(root - (y + z) / 2) < 1e-8)
        }
      }
    }
  }
})

test('All three branch meshes have finite, normalized, repeatable 3D surfaces within the texture', () => {
  for (const k of [0, 1, 2]) {
    const g = branchGeometry(k)
    const { position, normal, uv, hinge, color } = g.attributes
    for (const a of [normal, uv, hinge, color]) {
      assert.equal(a.count, position.count)
      assert.ok(a.array.every(Number.isFinite))
    }
    assert.ok(uv.array.every((v) => v >= 0 && v <= 1))
    assert.ok(g.index.array.every((v) => v < position.count))
    assert.ok(g.index.count / 3 <= 360)
    for (let i = 0; i < normal.count; i++) {
      const n = new T.Vector3().fromBufferAttribute(normal, i)
      assert.ok(Math.abs(n.length() - 1) < 1e-6)
    }
    g.computeBoundingBox()
    const size = g.boundingBox.getSize(new T.Vector3())
    assert.ok(size.x > 0.3 && size.z > 0.3 && size.y > 0.3 && size.y < 1)
    assert.deepEqual(position.array, branchGeometry(k).attributes.position.array)
  }
})

test('Local canopy batching filters distant trees and follows camera cuts and quality changes', () => {
  const scene = new T.Group()
  const trees = woodland(
    scene,
    [0, 1, 2].map(() => new T.Texture()),
    { value: 0 },
  )
  const eye = new T.Vector3()
  for (const x of [6, 59, 160]) trees.plant(0, new T.Vector3(x, 0, 0), 20, 1, 1)
  trees.plant(1, new T.Vector3(180, 0, 0), 15, 1, 1)
  trees.update(eye, 2)
  const [fir, deciduous, empty] = scene.children
  assert.equal(fir.count, 2)
  assert.ok(fir.visible && !deciduous.visible && !empty.visible)
  assert.ok(fir.layers.isEnabled(4) && !fir.layers.isEnabled(0))
  const version = fir.instanceMatrix.version
  trees.update(eye.setX(1), 2)
  assert.equal(fir.instanceMatrix.version, version)
  trees.update(eye.setX(174), 2)
  assert.equal(fir.count, 1)
  assert.equal(deciduous.count, 1)
  trees.update(eye, 1)
  assert.ok(scene.children.every((mesh) => !mesh.visible))
  trees.update(eye, 2)
  assert.ok(fir.visible && deciduous.visible)
})

test('In-place changes to camera heading recull the far side of the spatial grid', () => {
  const scene = new T.Group()
  const trees = woodland(scene, [new T.Texture()], { value: 0 })
  const camera = new T.PerspectiveCamera(54, 16 / 9, 0.1, 420)
  const pose = new T.Matrix4()
  for (const z of [-75, 75]) trees.plant(0, new T.Vector3(0, 0, z), 18, 0, 1)
  for (const z of [-75, 75]) {
    camera.lookAt(0, 0, z)
    trees.update(camera.position, 2, camera)
    const fir = scene.children[0]
    assert.equal(fir.count, 1)
    fir.getMatrixAt(0, pose)
    assert.equal(pose.elements[14], z)
  }
})
