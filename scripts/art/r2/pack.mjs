import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions'
import { weld, simplify, meshopt, prune, dedup } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready, MeshoptDecoder.ready])
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
const out = process.argv[2] + '/'
for (const name of process.argv.slice(3)) {
  const coupe = name === 'car'
  for (const low of coupe ? [false, true] : [false]) {
    const dest = out + 'r2-' + name + (low ? '-lod' : '') + '.glb'
    const doc = await io.read(coupe ? 'car.glb' : name + '.gltf')
    const root = doc.getRoot()
    if (!coupe) {
      root.getAsset().copyright = 'CC0 — Poly Haven https://polyhaven.com/a/' + name
      doc.createExtension(EXTTextureWebP).setRequired(true)
      for (const m of root.listMaterials()) {
        const color = m.getBaseColorTexture()
        if (m.getAlphaMode() !== 'OPAQUE') {
          const alpha = await sharp(name + '-alpha.png')
            .greyscale()
            .raw()
            .toBuffer({ resolveWithObject: true })
          color.setImage(
            await sharp(color.getImage()).joinChannel(alpha.data, { raw: alpha.info }).png().toBuffer(),
          )
          m.setAlphaMode('MASK').setAlphaCutoff(0.35)
        }
        m.setMetallicFactor(0)
      }
      for (const tex of root.listTextures()) {
        const full = /diff/.test(tex.getURI()) && !name.startsWith('grass')
        const pic = sharp(tex.getImage()).resize(full ? 1024 : 512)
        tex
          .setImage(await pic.webp({ quality: full ? 90 : 78, alphaQuality: 94 }).toBuffer())
          .setURI('')
          .setMimeType('image/webp')
      }
    }
    const dense = name === 'tree_small_02' || name === 'pine_sapling_small'
    const ratio =
      name === 'fir_sapling_medium'
        ? 0.013
        : coupe
          ? low
            ? 0.16
            : 0.93
          : dense
            ? 0.015
            : name === 'concrete_road_barrier'
              ? 0.1
              : 0.45
    const error =
      name === 'fir_sapling_medium' ? 0.018 : coupe ? (low ? 0.005 : 0.00005) : dense ? 0.035 : 0.005
    await doc.transform(
      prune({ keepAttributes: true }),
      ...(coupe ? [] : [dedup()]),
      weld(),
      simplify({ simplifier: MeshoptSimplifier, ratio, error }),
    )
    if (name === 'fir_sapling_medium') {
      for (const m of root.listMeshes()) {
        const p = m.listPrimitives().find((p) => p.getMaterial().getName().endsWith('_twigs'))
        const branch = JSON.parse(fs.readFileSync(m.getName() + '.json'))
        for (const key of ['POSITION', 'NORMAL', 'TEXCOORD_0'])
          p.getAttribute(key).setArray(new Float32Array(branch[key]))
        p.getIndices().setArray(new Uint32Array(branch.indices))
      }
    }
    await doc.transform(
      meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: coupe ? 16 : 14 }),
    )
    await io.write(dest, doc)
    const check = await io.read(dest)
    for (const mat of check.getRoot().listMaterials()) {
      if (mat.getAlphaMode() === 'MASK') {
        const texture = mat.getBaseColorTexture()
        const { hasAlpha } = await sharp(texture.getImage()).metadata()
        if (!hasAlpha) throw Error('Missing opacity in ' + name)
      }
    }
    let count = 0
    for (const m of check.getRoot().listMeshes())
      for (const p of m.listPrimitives()) {
        const idx = p.getIndices().getArray(),
          n = p.getAttribute('POSITION').getCount()
        if (!idx.length || idx.length % 3 || idx.some((i) => i >= n)) throw Error('indices ' + name)
        for (const key of ['POSITION', 'NORMAL', 'TEXCOORD_0']) {
          const a = p.getAttribute(key)
          if (!a || a.getCount() !== n || !a.getArray().every(Number.isFinite))
            throw Error('attribute ' + name + ' ' + key)
        }
        count += idx.length / 3
        console.log(p.getMaterial().getName(), idx.length / 3)
      }
    console.log(
      dest,
      count,
      fs.statSync(dest).size,
      createHash('sha256').update(fs.readFileSync(dest)).digest('hex'),
    )
  }
}
