import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { weld, prune, simplify } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
await MeshoptSimplifier.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(process.argv[2])
for (const mesh of doc.getRoot().listMeshes())
  for (const p of mesh.listPrimitives()) {
    p.setAttribute('COLOR_0', null)
    // Re-weld split lighting seams and tiny hardware on sub-150px models.
    p.setAttribute('NORMAL', null)
  }
await doc.transform(
  prune(),
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: +process.argv[4], error: +process.argv[5] }),
)
for (const mesh of doc.getRoot().listMeshes())
  for (const p of mesh.listPrimitives()) {
    const pos = p.getAttribute('POSITION'),
      v = pos.getArray(),
      id = p.getIndices().getArray(),
      n = new Float32Array(v.length)
    for (let i = 0; i < id.length; i += 3) {
      const a = 3 * id[i],
        b = 3 * id[i + 1],
        c = 3 * id[i + 2]
      for (let j = 0; j < 3; j++) {
        const k = (j + 1) % 3,
          l = (j + 2) % 3
        const x =
          (v[b + k] - v[a + k]) * (v[c + l] - v[a + l]) - (v[b + l] - v[a + l]) * (v[c + k] - v[a + k])
        n[a + j] += x
        n[b + j] += x
        n[c + j] += x
      }
    }
    for (let i = 0; i < n.length; i += 3) {
      let mag = Math.hypot(n[i], n[i + 1], n[i + 2])
      if (!mag) n[i + 1] = 1
      else for (let j = i; j < i + 3; j++) n[j] /= mag
    }
    p.setAttribute('NORMAL', doc.createAccessor().setBuffer(pos.getBuffer()).setType('VEC3').setArray(n))
  }
await io.write(process.argv[3], doc)
