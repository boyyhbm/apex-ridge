import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
for (const number of [91, 28, 46]) {
  test(
    'Compressed vehicle ' +
      number +
      ' preserves the complete body and four animated wheels in both resolutions',
    async () => {
      let maximum = 0
      for (const suffix of ['', '-lod']) {
        const data = readFileSync(new URL('../assets/ar-' + number + suffix + '.glb', import.meta.url))
        const model = await loader.parseAsync(
          data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
          '',
        )
        assert.match(model.asset.extras.license, /CC-BY-4.0/)
        assert.ok(model.asset.extras.author && model.asset.extras.source)
        const names = new Set()
        let count = 0
        model.scene.traverse((mesh) => {
          if (!mesh.isMesh) return
          assert.ok(mesh.geometry.attributes.normal)
          if (!suffix)
            assert.equal(mesh.geometry.attributes.color.count, mesh.geometry.attributes.position.count)
          assert.ok(!names.has(mesh.name))
          names.add(mesh.name)
          count += mesh.geometry.index.count / 3
        })
        for (const name of [
          'paint',
          'glass',
          'carbon',
          'red',
          'tyreFL',
          'tyreFR',
          'tyreRL',
          'tyreRR',
          'rimFL',
          'rimFR',
          'rimRL',
          'rimRR',
        ])
          assert.ok(names.has(name), name)
        if (!suffix) maximum = count
        else assert.ok(count < maximum * 0.4)
      }
    },
  )
}

test('Steering wheel and posed gloves retain UVs, normals and attribution', async () => {
  const bytes = readFileSync(new URL('../assets/cockpit.glb', import.meta.url))
  const model = await loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  )
  const sources = model.asset.extras.sources
  assert.equal(sources.length, 2)
  for (const source of sources) assert.match(source.license, /CC-BY-4.0/)
  for (const name of ['twill', 'gloves', 'grip', 'rubber']) {
    const geometry = model.scene.getObjectByName(name).geometry
    assert.ok(geometry.index.count > 0)
    assert.equal(geometry.attributes.position.count, geometry.attributes.color.count)
    if (name === 'gloves') {
      const c = geometry.attributes.color
      let min = 1,
        max = 0
      for (let i = 0; i < c.count; i++) {
        min = Math.min(min, c.getX(i))
        max = Math.max(max, c.getX(i))
      }
      assert.ok(min < 0.12 && max > 0.9)
    }
    assert.equal(geometry.attributes.position.count, geometry.attributes.uv.count)
    assert.equal(geometry.attributes.position.count, geometry.attributes.normal.count)
  }
})
