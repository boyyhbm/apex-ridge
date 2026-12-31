// Exercise the shipping decoder and verify UV2 in the compressed asset.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const buffer = await readFile('living/media/studio.glb')
const {scene} = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength), '')
const surfaces = new Set(), charts = []
let triangles=0
scene.traverse(o=>{
  if (!o.isMesh) return
  const mesh=o.geometry
  triangles+=mesh.index.count/3
  const uv=mesh.attributes.uv1
  if(!uv) return
  surfaces.add(o.material.name)
  const ids = mesh.index.array
  const grid = new Map(), locations = new Map()
  const key=i=>{
    const xy=[uv.getX(i),uv.getY(i)].map(n=>Math.round(n*65535))
    const addr=xy.join(',')
    locations.set(addr,xy)
    if(!grid.has(addr))grid.set(addr,new Set())
    return addr
  }
  for(let i=0;i<ids.length;i+=3) {
    const [a,b,c]=[key(ids[i]),key(ids[i+1]),key(ids[i+2])]
    for(const [x,y] of [[a,b],[b,c],[c,a]]) {
      grid.get(x).add(y)
      grid.get(y).add(x)
    }
  }
  for(const [node] of grid) {
    const stack=[node], chart=[1,1,0,0]
    while(stack.length) {
      const current=stack.pop()
      if(!grid.has(current))continue
      stack.push(...grid.get(current))
      const [x,y]=locations.get(current).map(q=>q/65535)
      grid.delete(current)
      chart[0]=Math.min(chart[0],x)
      chart[1]=Math.min(chart[1],y)
      chart[2]=Math.max(chart[2],x)
      chart[3]=Math.max(chart[3],y)
    }
    const [l,t,r,b]=chart
    assert(l>0&&t>0&&r<1&&b<1&&l<r&&t<b)
    for(const [x,y,u,v] of charts)assert(x-r>.007||l-u>.007||y-b>.007||t-v>.007,'insufficient guard band')
    charts.push(chart)
  }
})
assert.equal(surfaces.size,6)
assert.equal(charts.length,118)
console.log({triangles,materials:[...surfaces],charts:charts.length})
