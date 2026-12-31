// CC0 Poly Haven 1k GLTF exports. CLI dependencies match scripts/art/r2/pack.mjs.
// node canopy-pack.mjs cache_dir living/media
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions'
import { weld, simplify, meshopt, prune, dedup } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
const cache = path.resolve(process.argv[2])
const store = path.resolve(process.argv[3])
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready, MeshoptDecoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
for(const [id, ratio, error] of [['searsia_lucida',.024,.066],['fir_sapling',.065,.024],['shrub_04',.16,.031],['tree_stump_01',.14,.005]]){
  const dir=path.join(cache,id)
  const get=async (name,spec)=>{
    const dest=path.join(dir,name)
    await fs.mkdir(path.dirname(dest),{recursive:true})
    const bytes=await fs.readFile(dest).catch(()=>execFileSync('curl',['-fsSL','--retry','3','-A','APEX-RIDGE-Build/2.0 (github.com/boyyhbm/apex-ridge)',spec.url],{maxBuffer:48*1024*1024}))
    if(spec.md5 && createHash('md5').update(bytes).digest('hex')!==spec.md5)throw new Error(name)
    await fs.writeFile(dest,bytes)
    return bytes
  }
  const api=JSON.parse(await get(id+'.catalog.json',{url:'https://api.polyhaven.com/files/'+id}))
  const gltf=api.gltf['1k'].gltf
  for(const [name,spec]of Object.entries({...gltf.include,[id+'.gltf']:gltf}))await get(name,spec)
  const doc=await io.read(path.join(dir,id+'.gltf'))
  const root=doc.getRoot()
  root.getAsset().copyright='CC0 1.0 / Poly Haven https://polyhaven.com/a/'+id
  doc.createExtension(EXTTextureWebP).setRequired(true)
  const masked=new Set()
  for(const m of root.listMaterials()){
    if(m.getAlphaMode()!=='OPAQUE'||m.getName().endsWith('_twigs')){
      masked.add(m.getBaseColorTexture().getURI())
      m.setAlphaMode('MASK').setAlphaCutoff(.35)
    }
    m.setMetallicFactor(0)
    if(id!=='tree_stump_01')m.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null)
  }
  await doc.transform(prune({keepAttributes:true}),dedup())
  for(const t of root.listTextures()){
    let p=sharp(t.getImage())
    if(masked.has(t.getURI())){
      const source=(api.Alpha||api.twigs_alpha)['1k'].png
      const mask=await get(id+'-alpha.png',source)
      const alpha=await sharp(mask).greyscale().raw().toBuffer({resolveWithObject:true})
      p=p.joinChannel(alpha.data,{raw:alpha.info})
    }
    t.setImage(await p.webp({quality:86,alphaQuality:94}).toBuffer()).setURI('').setMimeType('image/webp')
  }
  await doc.transform(weld(),simplify({simplifier:MeshoptSimplifier,ratio,error}),meshopt({encoder:MeshoptEncoder,level:'high',quantizePosition:15}))
  const out=path.join(store,'forest-'+id+'.glb')
  await io.write(out,doc)
  const check=(await io.read(out)).getRoot()
  console.log(id,check.listMeshes().map(m=>m.listPrimitives().map(p=>p.getIndices().getCount()/3)),(await fs.stat(out)).size)
}
