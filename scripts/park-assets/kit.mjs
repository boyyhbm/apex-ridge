// Production export of surveyed equipment, keeping the authored albedo, normal
// and occlusion/roughness/metallic channels. See living/credits.txt for authors.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions'
import { meshopt, dedup } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
const cache = path.resolve(process.argv[2])
const store = path.resolve(process.argv[3])
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
for(const id of ['portable_welding_cart','industrial_storage_cart','concrete_road_barrier_02']){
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
  for(const t of root.listTextures()){
    t.setImage(await sharp(t.getImage()).webp({quality:90}).toBuffer()).setURI('').setMimeType('image/webp')
  }
  await doc.transform(dedup(),meshopt({encoder:MeshoptEncoder,level:'high',quantizePosition:15}))
  const out=path.join(store,'kit-'+id+'.glb')
  await io.write(out,doc)
  const check=(await io.read(out)).getRoot()
  console.log(id,check.listMeshes().map(m=>m.listPrimitives().map(p=>p.getIndices().getCount()/3)),(await fs.stat(out)).size)
}
