import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { decodePart } from '../src/car.js'
import { fit992 } from '../src/grip.js'
import { driverArms, gripStep } from '../src/driver-arm.js'
import { atlasSHA, coverage } from '../src/crown-coverage.js'
import { crown } from '../src/ardennes.js'
import { models } from '../src/models.js'

// Rigid wheel-frame samples in the default grip, independent of the fit code.
function intersections(g) {
  const pos = g.attributes.position
  const p = new Vector3(),
    q = new Vector3()
  let inside = 0,
    touching = 0,
    faces = 0,
    spoke = 0
  function section({ x, y, z }) {
    const r = Math.hypot(x, y)
    const pad = Math.exp(-((y / r - 0.28) ** 2) / 0.022)
    return Math.hypot((r - 0.166 + 0.004 * pad) / (0.0165 + 0.0045 * pad), z / (0.02 + 0.003 * pad))
  }
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    const radius = section(p)
    if (radius < 1) inside++
    if (Math.abs(radius - 1) < 0.8 / 18) touching++
    if (Math.abs(p.x) < 0.145 && Math.abs(p.y - 0.01) < 0.024 && p.z > -0.031 && p.z < 0.014) spoke++
  }
  for (let i = 0; i < g.index.count; i += 3) {
    p.set(0, 0, 0)
    for (let k = 0; k < 3; k++) p.add(q.fromBufferAttribute(pos, g.index.getX(i + k)))
    if (section(p.multiplyScalar(1 / 3)) < 1) faces++
  }
  return { inside, touching, faces, spoke }
}

test('Both hands clear the 992 rim and central spoke while retaining near contact', async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { scene } = await loader.parseAsync(Uint8Array.from(readFileSync('assets/cockpit.glb')).buffer, '')
  scene.updateMatrixWorld(true)
  const original = decodePart(scene.getObjectByName('gloves'), 'cockpit.glb')
  const fitted = fit992(original)
  const old = intersections(original),
    now = intersections(fitted)
  console.log('992 neutral contact samples', { old, now })
  assert.equal(old.inside, 5080, 'base asset changed, check the hand pose')
  assert.equal(now.inside + now.faces + now.spoke, 0)
  assert.ok(now.touching > 1000)
  assert.ok(fitted.attributes.normal.array.every(Number.isFinite))
  assert.deepEqual(fitted.attributes.uv.array, original.attributes.uv.array)
  const a = original.attributes.position,
    b = fitted.attributes.position
  for (let i = 0; i < a.count; i++)
    if (a.getZ(i) >= 0.104)
      for (let j = 0; j < 3; j++) assert.equal(a.getComponent(i, j), b.getComponent(i, j))
})

test('Continuous hand transfers leave one hand on the wheel, and preserve the wrist joint', () => {
  const rig = driverArms()
  const u = rig.uniforms
  const last = [null, null]
  const rad = Math.PI / 180
  const limit = Math.max(...models.map((m) => m.lock * m.maxLock))
  for (let n = -Math.ceil((limit / rad) * 10); n <= Math.ceil((limit / rad) * 10); n++) {
    const angle = (n * rad) / 10
    rig.update(angle)
    let planted = 0
    for (const side of [-1, 1]) {
      const arm = gripStep(angle, side)
      const idx = (side + 1) / 2
      if (last[idx] != null) assert.ok(Math.abs(arm.angle - last[idx]) < 0.31 * rad)
      if (!arm.release && (last[idx] == null || Math.abs(arm.angle - last[idx] - 0.1 * rad) < 1e-8)) planted++
      last[idx] = arm.angle
      assert.ok(Math.abs(arm.angle) < 96 * rad)
      if (Math.abs(angle) < 49 * rad) assert.equal(arm.angle, angle)
      const hand = (side < 0 ? u.leftPalm : u.rightPalm).value
      const sleeve = (side < 0 ? u.leftCuff : u.rightCuff).value
      const wrist = new Vector3(side * 0.2, -0.016, 0.081)
      assert.ok(wrist.clone().applyMatrix4(hand).distanceTo(wrist.applyMatrix4(sleeve)) < 1e-6)
      assert.ok(Math.abs(sleeve.determinant() - 1) < 1e-6)
    }
    assert.ok(planted > 0)
  }
})

test('Trim only empty cells from the matching near atlas, without changing either fallback', () => {
  assert.equal(createHash('sha256').update(readFileSync('assets/ardennes.webp')).digest('hex'), atlasSHA)
  for (const [row, masks] of coverage.entries()) {
    assert.equal(masks.length, 60)
    const geom = crown(row, false, true)
    let triangles = 0
    for (const mask of masks) {
      assert.ok(Number.isInteger(mask) && mask >= 0 && mask <= 63)
      triangles += 2 * mask.toString(2).replaceAll('0', '').length
    }
    assert.equal(geom.index.count, 3 * triangles)
    assert.ok(triangles >= 300 && triangles < 720)
    assert.equal(crown(row, true, true).index.count, 12)
    assert.equal(crown(row, false, false).index.count, 36)
  }
})
