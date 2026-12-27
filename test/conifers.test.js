import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

test('the six crown LODs preserve bark, branch masks and finite UVs in the shipped GLB', async () => {
  const b = readFileSync(new URL('../assets/r2-conifers.glb', import.meta.url))
  const manifest = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString())
  assert.equal(manifest.scenes[0].nodes.length, 6)
  assert.equal(manifest.images.length, 4)
  for (const image of manifest.images) assert.equal(image.mimeType, 'image/webp')
  for (const m of manifest.materials) {
    const tex = manifest.textures[m.pbrMetallicRoughness.baseColorTexture.index]
    const img = manifest.images[tex.extensions.EXT_texture_webp.source]
    if (m.name.startsWith('needles')) {
      assert.equal(m.alphaMode, 'MASK')
      assert.equal(m.doubleSided, true)
      const off = 28 + b.readUInt32LE(12) + (manifest.bufferViews[img.bufferView].byteOffset || 0)
      assert.equal(b.toString('ascii', off + 12, off + 16), 'VP8X')
      assert.ok(b[off + 20] & 16, 'needles must have alpha')
    }
    // Node has no DOM image decoder. The browser test checks the actual
    // textures. Parse the original compressed vertex and index buffers here.
    delete m.pbrMetallicRoughness.baseColorTexture
  }
  const data = JSON.stringify(manifest)
  assert.ok(data.length <= b.readUInt32LE(12))
  b.write(data.padEnd(b.readUInt32LE(12)), 20)
  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(Uint8Array.from(b).buffer, '')
  for (const tree of scene.children) {
    const roles = new Set()
    let triangles = 0
    tree.traverse((o) => {
      if (!o.isMesh) return
      const g = o.geometry
      roles.add(o.material.name.split('_')[0])
      assert.ok(g.index.array.every((i) => i < g.attributes.position.count))
      for (const key of ['position', 'normal', 'uv']) {
        assert.equal(g.attributes[key].count, g.attributes.position.count)
        assert.ok(g.attributes[key].array.every(Number.isFinite))
      }
      triangles += g.index.count / 3
    })
    assert.deepEqual(roles, new Set(['bark', 'needles']))
    assert.ok(triangles >= 800 && triangles <= 2000)
  }
})
