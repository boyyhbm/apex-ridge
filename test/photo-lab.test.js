import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Raycaster, Vector3, Mesh, MeshBasicMaterial, DoubleSide } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { crown } from '../src/ardennes.js'
import { branchDepth } from '../src/branch-depth.js'
import { clusterPane } from '../src/instruments-992.js'
import { channels } from '../src/lab/channels.js'
import { decodePart } from '../src/car.js'

test('Blender parcel retains its visibility bake, scale and free view of the instruments', async () => {
  const bytes = readFileSync('assets/parcel.glb')
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
  scene.updateMatrixWorld(true)
  const panels = []
  const mat = new MeshBasicMaterial({ side: DoubleSide })
  scene.traverse((m) => {
    if (!m.isMesh) return
    const g = decodePart(m, 'parcel.glb')
    const { position, normal, color, uv } = g.attributes
    for (const a of [normal, color, uv]) {
      assert.equal(a.count, position.count)
      assert.ok(a.array.every(Number.isFinite))
    }
    assert.ok(
      color.array.some((c) => c < 241),
      m.name,
    )
    g.computeBoundingBox()
    assert.ok(g.boundingBox.max.z < -0.075 && g.boundingBox.min.z > -1.2)
    panels.push(new Mesh(g, mat))
  })
  assert.equal(panels.length, 7)
  const eye = new Vector3(0, 0.018, 0.079)
  for (const [x, y, z] of [
    [0, 0, -200],
    [0, -0.133, -0.575],
    [-0.187, -0.144, -0.587],
    [0.187, -0.144, -0.587],
    [0.344, -0.096, -0.774],
    [0.344, -0.128, -0.774],
  ]) {
    const v = new Vector3(x, y, z).sub(eye)
    const l = v.length()
    const hit = new Raycaster(eye, v.normalize(), 0, l).intersectObjects(panels)
    assert.equal(hit.length, 0, 'panel overlaps ' + [x, y, z])
  }
})
test('Cluster silhouette clears the falling shoulders, and the atlas remains centred', () => {
  const g = clusterPane()
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    if (Math.abs(x) > 0.212) assert.ok(position.getY(i) < 0.032)
    assert.ok(Math.abs((uv.getX(i) - 0.5) * 0.448 - x) < 1e-6)
  }
})
test('Near foliage relief follows six finite, separated strata in both projections', () => {
  for (const row of [0, 1, 3, 4, 5]) {
    const { position: p } = crown(row, false, true).attributes
    assert.equal(branchDepth[row].length, p.count)
    for (let i = 0; i < p.count; i++) {
      const depth = i < 231 ? p.getZ(i) : p.getX(i)
      assert.ok(Math.abs(1000 * depth - branchDepth[row][i]) < 0.001)
      if (i % 231 < 154) assert.ok(branchDepth[row][i] <= branchDepth[row][i + 77])
    }
  }
  assert.equal(new Set(channels).size, 11)
})
