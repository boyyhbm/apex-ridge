// Offline LOD bake for the park. Sources and vertex-coloured derivatives CC BY 4.0, licenses/cars.txt.
// NODE_PATH can point at an isolated installation of meshoptimizer 1.3.0.
import { createRequire } from 'node:module'
import fs from 'node:fs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import * as T from 'three'
const { MeshoptSimplifier: s } = createRequire(import.meta.url)('meshoptimizer')
await s.ready
const eco = process.argv.includes('--eco')
const output = []
for (const n of [28, 46, 91]) {
  const b = fs.readFileSync('assets/ar-' + n + '-lod.glb')
  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
  scene.updateMatrixWorld()
  const v = [],
    idx = []
  scene.traverse((m) => {
    if (!m.isMesh) return
    const p = m.geometry.attributes.position
    const pos = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++)
      new T.Vector3()
        .fromBufferAttribute(p, i)
        .applyMatrix4(m.matrixWorld)
        .toArray(pos, 3 * i)
    const src = new Uint32Array(m.geometry.index.array)
    const remap = s.generatePositionRemap(pos, 3)
    let [cut] = s.simplify(
      src.map((i) => remap[i]),
      pos,
      3,
      Math.max(30, Math.floor((src.length * (n === 91 ? 0.061 : 0.125)) / 3) * 3),
      0.065,
      ['Prune'],
    )
    if (eco && cut.length > 150) {
      // Preserve silhouettes and all five colour regions; only used past
      // the medium-vehicle threshold at ECO's maximum 590 drawing rows.
      const [lighter] = s.simplifySloppy(src,pos,3,null,
        Math.max(108,Math.floor(cut.length*.031)*3),.15)
      if(lighter.length>=48 && lighter.length<cut.length) cut=lighter
    } else if (cut.length > 1250) {
      const [low] = s.simplifySloppy(
        src,
        pos,
        3,
        null,
        Math.max(1080, Math.floor(cut.length * 0.031) * 3),
        0.15,
      )
      if (low.length > 90) cut = low
    }
    const color = /paint/.test(m.name)
      ? 0
      : /^red/.test(m.name)
        ? 1
        : /rim|chrome|lamp|lens/.test(m.name)
          ? 2
          : /glass/.test(m.name)
            ? 3
            : 4
    const map = new Map()
    for (const a of cut) {
      if (!map.has(a)) {
        map.set(a, v.length / 4)
        v.push(...pos.subarray(3 * a, 3 * a + 3).map((x) => Math.round(x * 10000)), color)
      }
      idx.push(map.get(a))
    }
  })
  console.log(n, v.length / 4, idx.length / 3)
  output.push(
    Buffer.from(new Uint32Array([v.length / 4, idx.length]).buffer),
    Buffer.from(new Int16Array(v).buffer),
    Buffer.from(new Uint16Array(idx).buffer),
  )
}
fs.writeFileSync(eco?'living/media/fleet-eco.bin':'living/media/fleet.bin', Buffer.concat(output))
