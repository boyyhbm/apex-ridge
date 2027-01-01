import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three'
import { park, overview } from '../../living/registry.js'
import { place } from '../../living/scene.js'
import { grounds } from '../../living/grounds.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

test('All survey positions use park destinations and finite metre-based camera coordinates', () => {
  const shots = JSON.parse(fs.readFileSync('living/shots.json'))
  assert.equal(shots.length, 20)
  assert.equal(new Set(shots.map(([key])=>key)).size,20)
  assert.deepEqual(new Set(shots.map(k=>k[2])), new Set([0,1,2,3]))
  assert.deepEqual(new Set(shots.map(k=>k[3])), new Set(park.map(x=>x.id)))
  assert.deepEqual(shots[0][1], overview)
  // Keep the RC.2 lens and position for a controlled comparison after reframing the hub.
  assert.deepEqual(shots[1][1], [-1.4, 9.25, -4, 182, -0.216, 10.6])
  const camera = new T.PerspectiveCamera(32, 1, 0.5, 3350)
  for (const [, pose, time, space] of shots) {
    assert(park.some((item) => item.id === space))
    assert([0, 1, 2, 3].includes(time))
    place(camera, pose, 1920, 1080)
    assert(Math.abs(camera.position.distanceTo(new T.Vector3(...pose)) - pose[3]) < 1e-4)
    assert(camera.fov > 31 && camera.fov < 32)
    assert(camera.position.y > 1.5)
  }
})
test('Blender profiles use metres, indexed geometry and finite normals', async () => {
  const src = fs.readFileSync('living/media/fittings.glb')
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(src).buffer, '')
  for (const [part, w, h] of [
    ['Slick', 0.71, 0.295],
    ['Shell', 0.45, 0.42],
    ['FanRing', 1.08, 0.095],
    ['Receiver', 0.438, 1.292],
    ['Planter', 1.15, 0.59],
  ]) {
    const node = scene.getObjectByName(part)
    const size = new T.Box3().setFromObject(node, true).getSize(new T.Vector3())
    assert(Math.abs(size.x - w) < 0.035 && Math.abs(size.y - h) < 0.04, part + ': ' + size.toArray())
    assert(node.geometry.index.count > 0)
    assert(node.geometry.attributes.normal.array.every(Number.isFinite))
  }
})
test('Track and safety shoulder are free of relief, service car clears the workshop', () => {
  const m = new Proxy({}, { get: (target, k) => (target[k] ??= new T.MeshStandardMaterial()) })
  const c = {
    q: { density: 0 },
    level: 0,
    scene: new T.Scene(),
    m,
    plant() {},
    car() {},
    tex: { alpine: new T.Texture() },
  }
  grounds(c)
  const garage = park.find((s) => s.id === 'studio')
  const [x, , z] = garage.position
  const local = new T.Matrix4().makeRotationY(-garage.rotation)
  let gap = Infinity
  for (let s = 0; s < c.road.L; s += 0.2) {
    const a = new T.Vector3(...c.road.at(s, -1.34))
    const b = new T.Vector3(...c.road.at(s + 0.32, -1.34)).sub(a).normalize()
    for (const forward of [-2.68, 0, 2.68])
      for (const side of [-1.12, 1.12]) {
        const v = a
          .clone()
          .addScaledVector(b, forward)
          .add(new T.Vector3(b.z * side - x, 0, -b.x * side - z))
          .applyMatrix4(local)
        gap = Math.min(gap, Math.max(Math.abs(v.x) - 16.55, Math.abs(v.z) - 5.35))
      }
  }
  assert(gap > 0, 'minimum clearance ' + gap)
  for (let s = 0; s < c.track.L; s += 0.5)
    for (let w = -11; w <= 11; w++) {
      const [u, , v] = c.track.at(s, w)
      assert(c.shoulder(u, v) < -0.045)
    }
})
