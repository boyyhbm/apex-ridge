import { readFileSync, readdirSync } from 'node:fs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Box3, Vector3 } from 'three'
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const audit = {}
for (const name of readdirSync('assets').filter((f) => f.endsWith('.glb'))) {
  const a = readFileSync('assets/' + name)
  const { scene } = await loader.parseAsync(a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength), '')
  const box = new Box3().setFromObject(scene)
  const stats = (audit[name] = {
    bytes: a.length,
    span: box.getSize(new Vector3()).toArray(),
    meshes: 0,
    triangles: 0,
    uv: 0,
    tangents: 0,
    badNormals: 0,
    verts: 0,
    minNormal: Infinity,
    maxNormal: 0,
    groups: [],
  })
  scene.traverse((m) => {
    if (!m.isMesh) return
    const g = m.geometry
    const { position, normal, uv, tangent } = g.attributes
    stats.meshes++
    stats.groups.push(m.name)
    stats.triangles += (g.index?.count || position.count) / 3
    stats.verts += position.count
    stats.uv += Number(!!uv)
    stats.tangents += Number(!!tangent)
    for (let i = 0; i < position.count; i++) {
      const n = normal ? Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) : 0
      stats.minNormal = Math.min(stats.minNormal, n)
      stats.maxNormal = Math.max(stats.maxNormal, n)
      if (!Number.isFinite(n) || Math.abs(n - 1) > 0.02) stats.badNormals++
    }
  })
}
console.log(JSON.stringify(audit, null, 2))
