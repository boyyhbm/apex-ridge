import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { groves, forestBudget } from '../living/canopy.js'
import { terrainSectors } from '../living/terrain-sectors.js'

test('Park canopy exchanges a distant silhouette for one spatial tree and releases it in sealed bays',()=>{
  const geometry=new T.ConeGeometry(2,7,16)
  const forest=new T.Group()
  forest.add(new T.Mesh(geometry,new T.MeshLambertMaterial()))
  const c={scene:new T.Scene(),level:0,eco:true,sun:new T.DirectionalLight(),forest,
    library:{},tex:{forestAtlas:new T.Texture()},signal:new AbortController().signal}
  const tree=z=>({type:'fir',h:7,p:[0,0,z],rotation:1,shade:.52})
  const trees=[tree(-14),tree(-230),tree(120)]
  const update=groves(c,trees,{value:0})
  const cam=new T.PerspectiveCamera(54,1,.1,1000)
  cam.position.y=3
  cam.updateMatrixWorld()
  update(cam)
  const proxy=c.scene.getObjectByName('Forest / distant canopy')
  const near=c.scene.children.find(x=>x.isInstancedMesh)
  assert.equal(near.count,1)
  assert.equal(near.castShadow,false)
  assert.equal(proxy.geometry.instanceCount,1)
  const buffer=proxy.geometry.attributes.origin.data
  const revision=buffer.version
  update(cam)
  assert.equal(buffer.version,revision)
  c.view={interior:'studio'}
  update(cam)
  assert.equal(near.count,0)
  assert.equal(proxy.geometry.instanceCount,0)
  c.view.interior='cars'
  update(cam)
  assert.equal(near.count,1)
  assert.equal(proxy.geometry.instanceCount,1)
  assert.ok(forestBudget(c)<forestBudget({...c,eco:false}))
})

test('Frustum packing restores every survey triangle and leaves stable index data alone',()=>{
  const radii=[0,125,280,500,1300,1600],cols=48,p=[],idx=[]
  for(let j=0;j<radii.length;j++)for(let i=0;i<cols;i++){
    const a=2*Math.PI*i/cols,k=cols*j+i,l=cols*j+(i+1)%cols
    p.push(Math.cos(a)*radii[j],0,Math.sin(a)*radii[j])
    if(j)idx.push(k-cols,k,l-cols,l-cols,k,l)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setIndex(idx)
  const pack=terrainSectors(geo,cols,radii)
  const camera=new T.PerspectiveCamera(60,1,.1,2200)
  camera.position.y=6
  camera.updateMatrixWorld()
  const view={frustum:new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))}
  pack(view)
  assert.ok(geo.drawRange.count>0 && geo.drawRange.count<idx.length)
  const revision=geo.index.version
  pack(view)
  assert.equal(geo.index.version,revision)
  pack({frustum:{intersectsBox:()=>true}})
  assert.equal(geo.drawRange.count,idx.length)
  const triples=data=>Array.from({length:data.length/3},(_,i)=>data.slice(i*3,i*3+3).join()).sort()
  assert.deepEqual(triples(geo.index.array),triples(idx))
})
