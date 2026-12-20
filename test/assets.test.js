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
