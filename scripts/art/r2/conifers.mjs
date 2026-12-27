// Build six mature specimens directly from Poly Haven geometry. Retain the
// measured bole and branches. Resample needle density on a 3D grid in metres.
import { readFileSync as read, openSync, readSync, closeSync } from 'node:fs'
import { join } from 'node:path'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions'
import { meshopt, prune, weld, join as joinMeshes } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const separate = !process.argv.includes('--atlas')
const fine = process.argv.includes('--fine')
const root = process.argv[2],
  output = process.argv[3]
const file = (path) => join(root, path)
const doc = new Document()
const scene = doc.createScene('Ardennes')
const buf = doc.createBuffer()
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready])
doc.createExtension(EXTTextureWebP).setRequired(true)
let seed = 3391
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
function normalize(v) {
  const n = Math.hypot(...v) || 1
  return v.map((t) => t / n)
}
const attr = (type, array) => doc.createAccessor().setBuffer(buf).setType(type).setArray(array)
function prim(mesh, mat, xyz, normals, uv, idx) {
  const p = doc.createPrimitive().setMaterial(mat)
  for (const [role, data, width] of [
    ['POSITION', xyz, 3],
    ['NORMAL', normals, 3],
    ['TEXCOORD_0', uv, 2],
  ]) {
    if (data.length !== (xyz.length / 3) * width || !data.every(Number.isFinite)) throw Error(role)
    p.setAttribute(role, attr('VEC' + width, new Float32Array(data)))
  }
  p.setIndices(attr('SCALAR', new Uint32Array(idx)))
  mesh.addPrimitive(p)
}
// The pine atlas packs an opaque bark island right against the needle
// UVs. Mip filtering a rectangle of that atlas introduced brown solids.
// Flood the shoot at 1:1, keep its one-pixel transition and give it a
// separate padded texture. Transparent areas receive the nearest RGB.
function isolate(color, pine) {
  const N = 1024,
    size = N * N
  const visited = new Uint8Array(size)
  const queue = new Int32Array(size)
  let head = 0,
    end = 0
  function enlist(i) {
    if (i < 0 || i >= size || visited[i] || color[4 * i + 3] <= 64) return
    visited[i] = 1
    queue[end++] = i
  }
  const [x0, y0, w, h] = pine ? [26, 35, 209, 428] : [303, 399, 367, 405]
  // Sample the base of the selected shoot, away from adjacent islands.
  const y = y0 + h - 15
  for (let x = x0; x < x0 + w; x++)
    if (color[4 * (y * N + x) + 3] > 64 && Math.abs(x - (x0 + w / 2)) < 18) enlist(y * N + x)
  while (head < end) {
    const current = queue[head++]
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) enlist(current + dx + dy * N)
  }
  const expected = pine ? 22571 : 28467
  if (Math.abs(end - expected) > expected * 0.005)
    throw Error('needle island changed ' + end + ' != ' + expected)
  const out = Buffer.alloc(w * h * 4)
  const ok = new Uint8Array(w * h)
  head = 0
  end = 0
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = (y0 + j) * N + x0 + i,
        b = j * w + i
      if (visited[k]) {
        if (i < 8 || j < 8 || w - i < 8 || h - j < 8) throw Error('short gutter')
        ok[b] = 1
        queue[end++] = b
        color.copy(out, 4 * b, 4 * k, 4 * k + 4)
      }
    }
  while (head < end) {
    const k = queue[head++]
    for (const offset of [1, -1, w, -w]) {
      const b = k + offset
      if (b < 0 || b >= w * h || ok[b] || Math.abs((b % w) - (k % w)) > 1) continue
      queue[end++] = b
      color.copy(
        out,
        4 * b,
        4 * ((y0 + Math.floor(b / w)) * N + x0 + (b % w)),
        4 * ((y0 + Math.floor(b / w)) * N + x0 + (b % w)) + 4,
      )
      const alpha = out[4 * b + 3]
      out[4 * b + 3] = ok[k] === 1 && alpha <= 64 ? alpha : 0
      ok[b] = 2
      for (let c = 0; c < 3; c++) out[4 * b + c] = out[4 * k + c]
    }
  }
  return sharp(out, { raw: { width: w, height: h, channels: 4 } })
}
async function finish(species, needle) {
  const id = species + (needle ? '_twig' : '_bark')
  const label = needle ? 'needles' : 'bark'
  let rgb = sharp(file(id + '_diff_1k.jpg'))
  if (needle) {
    const alpha = await sharp(file(species + '-alpha'))
      .greyscale()
      .raw()
      .toBuffer()
    const color = await rgb.ensureAlpha().raw().toBuffer()
    if (alpha.length * 4 !== color.length || alpha.length !== 1024 ** 2) throw Error('invalid mask ' + id)
    for (let i = 0; i < alpha.length; i++) color[4 * i + 3] = alpha[i]
    rgb = separate
      ? isolate(color, species.startsWith('pine'))
      : sharp(color, { raw: { width: 1024, height: 1024, channels: 4 } })
  }
  const tex = doc
    .createTexture(id)
    .setImage(
      await rgb
        .resize(needle && separate ? 384 : 768)
        .webp({ quality: 87, alphaQuality: 96 })
        .toBuffer(),
    )
    .setMimeType('image/webp')
  const m = doc
    .createMaterial(label + '_' + species)
    .setBaseColorTexture(tex)
    .setMetallicFactor(0)
    .setRoughnessFactor(0.93)
  if (needle) m.setAlphaMode('MASK').setAlphaCutoff(0.09).setDoubleSided(true)
  return m
}
function crown(xyz, mesh, mat, pine) {
  const cells = new Map(),
    pitch = fine ? (pine ? 0.79 : 0.69) : pine ? 1.14 : 0.96
  for (let i = 0; i < xyz.length; i += 3) {
    const x = xyz[i],
      y = xyz[i + 1],
      z = xyz[i + 2]
    const key = Math.floor(x / pitch) + 256 * Math.floor(z / pitch) + 65536 * Math.floor(y / pitch)
    let cell = cells.get(key)
    if (!cell) {
      cell = [0, 0, 0, 0]
      cells.set(key, cell)
    }
    cell[0] += x
    cell[1] += y
    cell[2] += z
    cell[3]++
  }
  const points = [],
    normals = [],
    uv = [],
    indices = []
  for (const [x, y, z, count] of cells.values()) {
    if (count < 100) continue
    const center = [x / count, y / count, z / count]
    const radial = Math.atan2(z, x)
    const size = pitch * Math.min(1.46, Math.max(0.66, (count / 4200) ** 0.25))
    const countShoots = fine && pine ? 3 : 2
    for (let j = 0; j < countShoots; j++) {
      const a = radial + (rand() - 0.5) * 1.6,
        tilt = rand() * 0.95 - (pine ? 0.31 : 0.57),
        roll = j * 1.57 + rand() - 0.6
      const c = Math.cos(a),
        s = Math.sin(a),
        slope = Math.sin(tilt),
        cone = Math.cos(tilt)
      const forward = [cone * c, slope, cone * s]
      const tangent = [-s, 0, c],
        up = [-slope * c, cone, -slope * s]
      const side = tangent.map((v, k) => v * Math.cos(roll) + up[k] * Math.sin(roll))
      const span = size * (1.79 + 0.59 * rand()),
        w = pine ? 0.285 : 0.465
      const start = points.length / 3
      for (let row = 0; row < 3; row += fine ? 1 : 2)
        for (const lr of [-1, 1]) {
          points.push(
            ...center.map(
              (v, k) =>
                v + span * ((row - 1) * forward[k] * 0.5 + w * lr * side[k] - 0.115 * (row - 1) ** 2 * up[k]),
            ),
          )
          normals.push(...normalize([c + 0.26 * side[0] * lr, 0.63 + 0.24 * row, s + 0.26 * side[2] * lr]))
          if (separate) uv.push(0.5 + 0.5 * lr, 1 - row * 0.5)
          else if (pine) uv.push(0.119 + 0.091 * lr, 0.445 - 0.207 * row)
          else uv.push(0.477 + 0.176 * lr, 0.787 - 0.191 * row)
        }
      for (const i of fine ? [start, start + 2] : [start]) indices.push(i, i + 2, i + 1, i + 1, i + 2, i + 3)
    }
  }
  prim(mesh, mat, points, normals, uv, indices)
}
for (const name of ['fir_tree_01', 'pine_tree_01']) {
  const gltf = JSON.parse(read(file(name + '.gltf'))),
    fd = openSync(file(name + '.bin'), 'r')
  function data(id) {
    const a = gltf.accessors[id],
      v = gltf.bufferViews[a.bufferView]
    const Type = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType]
    const t = new Type(a.count * { VEC2: 2, VEC3: 3, SCALAR: 1 }[a.type])
    if (
      v.byteStride ||
      readSync(fd, t, 0, t.byteLength, (v.byteOffset || 0) + (a.byteOffset || 0)) !== t.byteLength
    )
      throw Error('buffer view ' + id)
    return t
  }
  const leaf = await finish(name, true),
    bark = await finish(name, false)
  for (const [variant, src] of gltf.meshes.entries()) {
    const mesh = doc.createMesh(name + '_' + variant)
    scene.addChild(doc.createNode(mesh.getName()).setMesh(mesh))
    for (const p of src.primitives) {
      const type = gltf.materials[p.material].name
      const xyz = data(p.attributes.POSITION)
      if (type.endsWith('_twig')) {
        crown(xyz, mesh, leaf, name.startsWith('pine'))
        continue
      }
      const wood = type.includes('trunk')
      const idx = new Uint32Array(data(p.indices))
      const [reduced] = MeshoptSimplifier.simplify(
        idx,
        xyz,
        3,
        fine ? (wood ? 720 : 1350) : wood ? 390 : 360,
        fine ? 0.02 : 0.052,
        ['Prune'],
      )
      // One fir bole has no UVs in the source. Map azimuth and height in metres.
      let uv
      if (p.attributes.TEXCOORD_0 !== undefined) uv = data(p.attributes.TEXCOORD_0)
      else {
        uv = new Float32Array((xyz.length * 2) / 3)
        for (let j = 0; j < xyz.length / 3; j++) {
          uv[2 * j] = 0.5 + Math.atan2(xyz[3 * j], xyz[3 * j + 2]) / (2 * Math.PI)
          uv[2 * j + 1] = xyz[3 * j + 1] / 2.8
        }
      }
      prim(mesh, bark, xyz, data(p.attributes.NORMAL), uv, reduced)
    }
  }
  closeSync(fd)
}
await doc.transform(
  prune({ keepAttributes: true }),
  ...(fine ? [] : [joinMeshes({ keepNamed: true })]),
  weld(),
  meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14 }),
)
await io.write(output, doc)
const check = (await io.read(output)).getRoot()
for (const m of check.listMeshes()) {
  let tri = 0
  for (const p of m.listPrimitives()) {
    const n = p.getAttribute('POSITION').getCount(),
      idx = p.getIndices().getArray()
    if (!idx.length || idx.length % 3 || idx.some((i) => i >= n)) throw Error('bad index')
    for (const role of ['POSITION', 'NORMAL', 'TEXCOORD_0']) {
      const a = p.getAttribute(role)
      if (!a || a.getCount() !== n || !a.getArray().every(Number.isFinite)) throw Error(role)
    }
    if (
      p.getMaterial().getAlphaMode() === 'MASK' &&
      !(await sharp(p.getMaterial().getBaseColorTexture().getImage()).metadata()).hasAlpha
    )
      throw Error('no alpha')
    tri += idx.length / 3
  }
  console.log(m.getName(), tri)
}
