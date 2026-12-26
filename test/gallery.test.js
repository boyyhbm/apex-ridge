import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { frame, runoff, setTrack } from '../src/race.js'
import { galleryPlan, installGallery } from '../src/r2/gallery.js'
import { spaGround } from '../src/spa.js'
import { bankRows } from '../src/forest.js'

test('foundations clear the entire safety barrier and the gallery sill stays above the bank', () => {
  setTrack('spa')
  const { a, b, yaw, width, bench } = galleryPlan()
  assert.ok(Math.abs(18 * width - a.distanceTo(b)) < 1e-8)
  const normal = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
  const along = b.clone().sub(a).normalize()
  let samples = 0
  for (let s = 1036; s <= 1226; s += 2) {
    const f = frame(s)
    const extra = runoff(s, -1)
    const p = f.at(-9.42 - extra).sub(a)
    const gap = p.dot(normal) / f.right.dot(normal)
    const distance = p.clone().addScaledVector(f.right, -gap).dot(along)
    if (distance < 0 || distance > a.distanceTo(b)) continue
    samples++
    assert.ok(gap > 5)
    let last
    for (const [x, y] of bankRows) {
      const offset = Math.min(60, x + extra)
      const h = bench(s, -offset, spaGround(s, -offset, y))
      if (last && offset >= gap + 9.42 + extra) {
        const yAtWall =
          T.MathUtils.lerp(last.h, h, (gap + 9.42 + extra - last.offset) / (offset - last.offset)) + p.y
        if (distance <= width * 8) assert.ok(yAtWall < -3.74, 'door sill at ' + s + ' m, ' + yAtWall)
        assert.ok(yAtWall < 1.12 && yAtWall > -12.75, 'footing or windows covered at ' + s + ' m, ' + yAtWall)
        break
      }
      last = { h, offset }
    }
  }
  assert.ok(samples > 65)
  assert.equal(bench(1040, 24, 7), 7)
  assert.equal(bench(1040, -4, 7), 7)
  assert.equal(bench(1036, -36, 7), 7)
  assert.equal(bench(1226, -36, 7), 7)
})

test('Blender gallery has five finite, mapped sections and exact front alignment', async () => {
  setTrack('spa')
  const bytes = readFileSync(new URL('../assets/r2-gallery.glb', import.meta.url))
  const model = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
  const group = new T.Group()
  const plan = installGallery(group, model.scene, {
    concrete_wall_008_Diffuse: new T.Texture(),
    concrete_wall_008_nor_gl: new T.Texture(),
  })
  assert.equal(group.children.length, 5)
  for (const o of group.children) {
    const start = o.material.name === 'Retaining' ? 8 : 0
    assert.equal(o.count, o.material.name === 'Precast' ? 18 : start ? 10 : 8)
    for (const name of ['position', 'normal', 'tangent', 'uv']) {
      const attr = o.geometry.getAttribute(name)
      assert.ok(attr && attr.array.every(Number.isFinite), name)
    }
    const matrix = new T.Matrix4()
    for (const i of [0, o.count - 1]) {
      o.getMatrixAt(i, matrix)
      const expected = plan.a.clone().lerp(plan.b, (i + start + 0.5) / 18)
      assert.ok(expected.distanceTo(new T.Vector3().applyMatrix4(matrix)) < 0.0001)
    }
  }
})
