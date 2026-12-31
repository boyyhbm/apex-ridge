import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, dequantize, simplify, prune, weld } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer'
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready, MeshoptDecoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
const doc=await io.read('assets/r2-tree_small_02.glb')
await doc.transform(dequantize(),weld(),simplify({simplifier:MeshoptSimplifier,ratio:.08,error:.05}))
for(const m of doc.getRoot().listMeshes())for(const p of m.listPrimitives()){
 if(p.getMaterial().getAlphaMode()!=='MASK')continue
 const id=p.getIndices().getArray(), xyz=p.getAttribute('POSITION').getArray()
 const parent=Int32Array.from(xyz,(_,i)=>i), components=new Map()
 function root(k){return parent[k]===k?k:(parent[k]=root(parent[k]))}
 for(let i=0;i<id.length;i+=3){
  parent[root(id[i+1])]=root(id[i])
  parent[root(id[i+2])]=root(id[i])
 }
 for(let i=0;i<id.length;i++){
  const k=root(id[i])
  if(!components.has(k))components.set(k,[])
  components.get(k).push(id[i])
 }
 const dest=[]
 let seed=21709
 for(const indices of components.values()){
   if((seed=seed*16807%2147483647)/2147483647>.17)continue
   const vertices=Array.from(new Set(indices))
   for(let j=0;j<3;j++){
    const mean=vertices.reduce((s,i)=>s+xyz[3*i+j],0)/vertices.length
    for(const i of vertices)xyz[3*i+j]=mean+(xyz[3*i+j]-mean)*2.21
   }
   dest.push(...indices)
 }
 p.getIndices().setArray(Uint32Array.from(dest))
}
await doc.transform(weld(),prune({keepAttributes:true}),meshopt({encoder:MeshoptEncoder,level:'high',quantizePosition:15}))
console.log(doc.getRoot().listMeshes().map(m=>m.listPrimitives().map(p=>p.getIndices().getCount()/3)))
await io.write('living/media/forest-deciduous.glb',doc)
