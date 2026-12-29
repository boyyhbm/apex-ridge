// Survey actual Meshopt glTF and the matching distant vehicle buffers. No renderer needed.
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import assert from 'node:assert/strict'
import { readFileSync as read } from 'node:fs'
import { park, quality } from '../../living/registry.js'
import { place } from '../../living/scene.js'
import { grounds } from '../../living/grounds.js'

const report = { units: 'metres', vehicles: [], trees: {}, centres: {}, cameras: [] }
const vehicleBuffer = read('living/media/fleet.bin')
let cursor = 0
for (const key of [28, 46, 91]) {
  const id = 'ar-' + key + '-lod'
  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(new Uint8Array(read('assets/' + id + '.glb')).buffer, '')
  const nearBounds = new T.Box3().setFromObject(scene, true)
  const near = nearBounds.getSize(new T.Vector3())
  // Separate the race aerial from the roof. Measure the actual indexed vertices
  // outside the distant mesh's vertical envelope before evaluating LOD drift.
  const body = new T.Box3()
  const above = {}
  const n = vehicleBuffer.readUInt32LE(cursor)
  const count = vehicleBuffer.readUInt32LE(cursor + 4)
  const farBounds = new T.Box3()
  for (let i = 0; i < n; i++) {
    const xyz = [0, 1, 2].map((j) => vehicleBuffer.readInt16LE(cursor + 8 + i * 8 + j * 2) / 10000)
    farBounds.expandByPoint(new T.Vector3(...xyz))
  }
  cursor += 8 + n * 8 + count * 2
  const far = farBounds.getSize(new T.Vector3())
  scene.traverse((node) => {
    if (!node.isMesh) return
    const vertex = new T.Vector3()
    for (const i of new Set(node.geometry.index.array)) {
      vertex.fromBufferAttribute(node.geometry.attributes.position, i).applyMatrix4(node.matrixWorld)
      if (vertex.y > farBounds.max.y + 0.005) {
        const part = (above[node.name] ??= { points: 0, bounds: new T.Box3() })
        part.points++
        part.bounds.expandByPoint(vertex)
      }
      if (
        key === 28 &&
        node.name === 'carbon' &&
        vertex.y > 1.25 &&
        Math.abs(vertex.x) < 0.015 &&
        vertex.z > 0.3 &&
        vertex.z < 0.44
      )
        continue
      body.expandByPoint(vertex)
    }
  })
  const roofChange = body.max.y - farBounds.max.y
  assert(Math.abs(roofChange) < 0.04, id + ' roof moved')
  report.vehicles.push({
    aboveFarByOver5mm: Object.entries(above).map(([name, { points, bounds }]) => ({
      name,
      points,
      min: bounds.min.toArray(),
      max: bounds.max.toArray(),
    })),
    roofChangeExcludingAerial: roofChange,
    id,
    nearXYZ: near.toArray(),
    nearBase: nearBounds.min.y,
    farXYZ: far.toArray(),
    farBase: farBounds.min.y,
    maxDimensionChange: near
      .clone()
      .sub(far)
      .toArray()
      .reduce((a, v) => Math.max(a, Math.abs(v)), 0),
  })
  assert(near.x > 1.5 && near.x < 2.8 && near.y > 1 && near.y < 2 && near.z > 4 && near.z < 5.4)
}
assert.equal(cursor, vehicleBuffer.length)
for (const zone of park) {
  const row = (report.centres[zone.id] = {})
  for (const to of park)
    if (zone !== to) row[to.id] = new T.Vector3(...zone.position).distanceTo(new T.Vector3(...to.position))
}
const trees = {}
const m = new Proxy({}, { get: (target, k) => (target[k] ??= new T.MeshStandardMaterial()) })
const c = {
  level: 2,
  q: quality[2],
  scene: new T.Scene(),
  m,
  plant(w, x, z, h, type) {
    const group = (trees[type] ??= [])
    group.push(h)
  },
  car() {},
  tex: { alpine: new T.Texture() },
}
grounds(c)
for (const [type, heights] of Object.entries(trees)) {
  heights.sort((a, b) => a - b)
  const at = (q) => heights[Math.floor((heights.length - 1) * q)]
  report.trees[type] = {
    source: 'grounds High target heights',
    min: at(0),
    p10: at(0.1),
    median: at(0.5),
    p90: at(0.9),
    max: at(1),
  }
}
report.trackLength = c.track.L
report.serviceRoadLength = c.road.L
const cam = new T.PerspectiveCamera()
for (const [label, pose] of JSON.parse(read('living/shots.json'))) {
  place(cam, pose, 1920, 1080)
  const hf = 2 * Math.atan(Math.tan(T.MathUtils.degToRad(cam.fov / 2)) * cam.aspect)
  report.cameras.push({
    label,
    eye: cam.position.toArray(),
    verticalFov: cam.fov,
    horizontalFov: T.MathUtils.radToDeg(hf),
    fullFrameMm: 18 / Math.tan(hf / 2),
  })
}
console.log(JSON.stringify(report, (_, v) => (typeof v === 'number' ? Number(v.toFixed(4)) : v), 2))
