import test from 'node:test'
import assert from 'node:assert/strict'
import { BufferGeometry, Float32BufferAttribute, Uint8BufferAttribute, Vector3, Triangle } from 'three'
import { finishSurface } from '../src/surface.js'
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { decodePart } from '../src/car.js'

function strip(sharp = false) {
  const g = new BufferGeometry()
  // Pair of long triangles with one shared curved edge and four free edges.
  g.setAttribute('position', new Float32BufferAttribute([-0.05, 0, 0, 0.05, 0, 0, 0, 0.1, 0, 0, -0.1, 0], 3))
  const slope = sharp ? 0.78 : 0.055,
    c = Math.sqrt(1 - slope * slope)
  g.setAttribute('normal', new Float32BufferAttribute([-slope, 0, c, slope, 0, c, 0, 0, 1, 0, 0, 1], 3))
  g.setAttribute(
    'color',
    new Uint8BufferAttribute([100, 100, 100, 200, 200, 200, 215, 215, 215, 255, 255, 255], 3, true),
  )
  g.setIndex([0, 1, 2, 1, 0, 3])
  return g
}
test('Neighbouring panels share the Hermite midpoint, interpolated visibility and winding', () => {
  const g = finishSurface(strip())
  const { position: p, normal, color } = g.attributes
  assert.equal(p.count, 5)
  assert.equal(g.index.count, 12)
  assert.equal(color.array[12], 150)
  assert.ok(color.normalized)
  assert.ok(p.getZ(4) > 0.0005 && p.getZ(4) < 0.0025)
  assert.ok(normal.getZ(4) > 0.999)
  for (let i = 0; i < 12; i += 3) {
    const triangle = new Triangle().setFromAttributeAndIndices(p, ...g.index.array.slice(i, i + 3))
    assert.ok(triangle.getNormal(new Vector3()).z > 0.99)
  }
})
test('Creases and open edges keep their vertex positions and remain watertight', () => {
  const g = strip(true)
  const before = g.attributes.position.array.slice()
  finishSurface(g)
  assert.equal(g.index.count, 6)
  assert.deepEqual(g.attributes.position.array, before)
})

test('Degenerate faces are dropped and isolated backward faces follow their normals', () => {
  const g = strip()
  g.setIndex([0, 2, 1, 1, 0, 3, 1, 1, 0])
  finishSurface(g)
  assert.deepEqual([...g.index.array], [0, 1, 2, 1, 0, 3])
})

test('All twelve finished paint, glass and lighting meshes have consistent normals and nonzero area', async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    n = new Vector3(),
    v = new Vector3()
  for (const id of [91, 28, 46]) {
    const file = 'ar-' + id + '.glb'
    const bytes = readFileSync(new URL('../assets/' + file, import.meta.url))
    const { scene } = await loader.parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    )
    scene.updateMatrixWorld(true)
    for (const name of ['paint', 'red', 'lens', 'glass']) {
      const mesh = scene.getObjectByName(name)
      const g = decodePart(mesh, file)
      const idx = g.index.array
      const { position, normal, color } = g.attributes
      assert.ok(idx.length > mesh.geometry.index.count)
      assert.equal(position.count, normal.count)
      assert.equal(position.count, color.count)
      for (let i = 0; i < idx.length; i += 3) {
        a.fromBufferAttribute(position, idx[i])
        b.fromBufferAttribute(position, idx[i + 1]).sub(a)
        c.fromBufferAttribute(position, idx[i + 2]).sub(a)
        b.cross(c)
        n.fromBufferAttribute(normal, idx[i])
          .add(v.fromBufferAttribute(normal, idx[i + 1]))
          .add(v.fromBufferAttribute(normal, idx[i + 2]))
        if (!(b.lengthSq() > 1e-20 && b.dot(n) > 0)) assert.fail(file + ' ' + name + ' triangle ' + i / 3)
      }
    }
  }
})
test('The door return is recessed below the shell with shared intersections and darker occlusion', async () => {
  const { pressJoints } = await import('../src/coachwork.js')
  const g = new BufferGeometry()
  g.setAttribute(
    'position',
    new Float32BufferAttribute([0.9, 0.45, -0.72, 0.9, 0.45, -0.59, 0.9, 0.49, -0.59, 0.9, 0.49, -0.72], 3),
  )
  g.setAttribute('normal', new Float32BufferAttribute(Array(4).fill([1, 0, 0]).flat(), 3))
  g.setAttribute('color', new Uint8BufferAttribute(Array(12).fill(255), 3, true))
  g.setIndex([0, 2, 1, 0, 3, 2])
  pressJoints(g)
  const { position: p, color } = g.attributes
  assert.equal(p.count, 22)
  assert.equal(p.count, color.count)
  let min = 3
  for (let i = 0; i < p.count; i++) {
    // Every sample on this plane has exactly the same normal. A scalar
    // vertex offset instead of a packed vec3 stride would rotate two
    // thirds of the inserted normals and pull them across the groove.
    assert.equal(g.attributes.normal.getX(i), 1)
    assert.equal(g.attributes.normal.getY(i), 0)
    assert.equal(g.attributes.normal.getZ(i), 0)
    min = Math.min(min, p.getX(i))
    if (p.getX(i) < 0.898) assert.ok(color.getX(i) < 0.65)
  }
  assert.ok(Math.abs(min - 0.89718) < 1e-6)
})
test('The shell falls back to the filtered seam below a pixel and avoids chatter near the cut', async () => {
  const { panelDetail } = await import('../src/coachwork.js')
  assert.equal(panelDetail(0.79, true), false)
  assert.equal(panelDetail(1.25, false), false)
  assert.equal(panelDetail(1.25, true), true)
  assert.equal(panelDetail(1.6, false), true)
})
