// Survey geometry headlessly. No changes to the production renderer or simulation.
import * as T from 'three'
import { strict as assert } from 'node:assert'
import { grounds } from './grounds.js'
import { approach } from './approach.js'
import { quality } from './registry.js'
import { readFileSync } from 'node:fs'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
await MeshoptDecoder.ready
for (const name of ['tree_stump_01','searsia_lucida','fir_sapling','shrub_04','deciduous']) {
  const b=readFileSync('living/media/forest-'+name+'.glb')
  const n=b.readUInt32LE(12)
  const json=JSON.parse(b.subarray(20,n+20))
  const bytes=b.subarray(n+28)
  for(const view of json.bufferViews){
    const e=view.extensions?.EXT_meshopt_compression
    if(!e)continue
    const dst=new Uint8Array(e.count*e.byteStride)
    MeshoptDecoder.decodeGltfBuffer(dst,e.count,e.byteStride,bytes.subarray(e.byteOffset||0,(e.byteOffset||0)+e.byteLength),e.mode,e.filter)
  }
  console.log(name,b.length)
}
globalThis.window={}
T.TextureLoader.prototype.load=()=>{}
for (const [level,q] of quality.entries()) {
  const mat=new T.MeshStandardMaterial(),trees=[]
  const c={scene:new T.Scene(),level,q, signal:new AbortController().signal,
    tex:{stone:new T.Texture(),alpine:new T.Texture(),turf:new T.Texture()},
    m:new Proxy({}, {get:(obj,key)=>typeof key==='string' && key!=='[object Object]'?(obj[key]??=mat.clone()):undefined}),
    plant:(w,x,z,h,k,y)=>trees.push([x,z,h,k,y]),
    car:()=>{}}
  grounds(c)
  let min=0,max=-1,tri=0
  c.scene.traverse(o=>{
    if(!o.isMesh)return
    for(const a of Object.values(o.geometry.attributes))assert(a.array.every(Number.isFinite))
    if(o.geometry.index)tri+=o.geometry.index.count/3
  })
  for(let i=0;i<c.track.L;i+=.3)for(const d of [-6.4,0,6.4]){
    const [x,,z]=c.track.at(i,d)
    const gap=c.forestFloor(x,z)
    min=Math.min(min,gap);max=Math.max(max,gap)
  }
  const route=approach(c)
  const buried=route.filter(p=>p.s<700&&c.forestFloor(p.x,p.z)>p.y)
  const clearance=route.filter(p=>p.s<250&&Math.abs(c.track.curve.getSpacedPoints(400).reduce((a,v)=>Math.min(a,Math.hypot(p.x-v.x,p.z-v.z)),Infinity))<7)
  const roof=Math.min(...clearance.map(p=>p.y-1.31))
  const illegal=trees.filter(([x,z])=>c.serviceLane(x,z)).length
  console.log(q.label, JSON.stringify({tri,trees:trees.length,min,max,buried:buried.length,roof,illegal,length:route.at(-1).s}))
  assert(roof>4.5)
  assert(min>-.10&&max<0)
  assert(illegal===0)
}
