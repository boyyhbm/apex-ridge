// Exercise the shipping Meshopt decoder and architecture lifetime without WebGL.
// Canvas and texture stubs supply dimensions only. This is not a GPU benchmark.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { campus } from '../../living/campus.js'
import { studio } from '../../living/studio.js'
import { palette } from '../../living/fabric.js'
import { park } from '../../living/registry.js'

const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const ctx={fillText(){},fillRect(){},strokeRect(){},createRadialGradient:()=>({addColorStop(){}})}
globalThis.document={createElement:()=>({getContext:()=>ctx})}
globalThis.fetch=async(path,{signal})=>{
  const data=await readFile(path)
  signal.throwIfAborted()
  return new Response(data)
}
T.TextureLoader.prototype.loadAsync=async path=>{
  const bytes=await readFile(path)
  assert.equal(bytes.subarray(8,12).toString(),'WEBP')
  return new T.Texture()
}

const source=await readFile('living/media/fittings.glb')
const {scene:fittings}=await loader.parseAsync(
  source.buffer.slice(source.byteOffset,source.byteOffset+source.byteLength),'')
const mockKeys=['stone','turf','asphalt','formwork','aggregate']
const sample=Object.fromEntries(mockKeys.map(k=>[k,new T.Texture()]))
const shots=JSON.parse(await readFile('living/shots.json','utf8'))
for(const level of [0,2]) {
  const controller=new AbortController()
  const c={
    level, eco:!level, signal:controller.signal, loader,
    renderer:{capabilities:{getMaxAnisotropy:()=>8}},scene:new T.Scene(),
    m:palette(sample),library:{fittings},spaces:{},gates:[],fins:[],night:0,
    camera:new T.PerspectiveCamera(32,16/9,.06,3300),view:{interior:null,frustum:new T.Frustum()},
    car(){},plant(){}, fit(w,key,finish,x,y,z,yaw,tilt,scale,color){
      if(key!=='Shell')return
      if(!this.rows) {
        this.rows=new T.InstancedMesh(fittings.getObjectByName('Shell').geometry,this.m.seating,2754)
        w.group.add(this.rows)
        this.rows.count=0
      }
      this.rows.setMatrixAt(this.rows.count,new T.Matrix4().makeTranslation(x,y,z))
      this.rows.setColorAt(this.rows.count++,new T.Color(color))
    },
  }
  c.fit=c.fit.bind(c)
  c.pitLight=c.m.lamp.clone()
  campus(c)
  await studio(c)
  assert(c.studioLight)
  assert.equal(c.fins.length,17)
  assert.equal(c.gates.length,6)
  assert.equal(c.rows.count,2754)
  assert.equal(c.closeups.filter(b=>Number.isInteger(b.group.userData.bay)).length,6)
  for(const z of park) {
    const mesh=c.spaces[z.id].group.getObjectByName('Irradiance / '+z.id)
    assert(mesh)
    const a=mesh.geometry.attributes
    for(let i=0;i<a.position.count;i++) {
      assert(a.uv1.getX(i)>0 && a.uv1.getX(i)<1)
      assert(a.uv1.getY(i)>0 && a.uv1.getY(i)<1)
      assert(a._finish.getZ(i)*255<=5)
    }
  }
  let triangles=0
  c.scene.traverse(o=>{
    if(!o.isMesh)return
    const a=o.geometry.attributes
    const n=a.position.count
    for(const attr of Object.values(a)) {
      assert.equal(attr.count,n)
      assert(attr.array.every(Number.isFinite))
    }
    const index=o.geometry.index
    if(index) {
      assert(index.array.every(id=>id<n))
      triangles+=index.count/3
    }
  })
  async function visit(id) {
    const [,[x,y,z,d,t,f]]=shots[id-1], cam=c.camera
    const e=f*Math.PI/180
    cam.position.set(x+Math.sin(t)*d*Math.cos(e),y+d*Math.sin(e),z+Math.cos(t)*d*Math.cos(e))
    cam.lookAt(x,y,z)
    cam.updateMatrixWorld()
    c.view.frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
    c.view.interior=id===19?'cars':id===18?'studio':null
    for(let i=0;i<200;i++) {
      c.archTick(i,cam)
      c.updateFins(.53,i)
      c.updateRows(cam)
      if(!c.loadingStudio&&!c.loadingTools)return
      await wait(10)
    }
    assert.fail('Failed to settle '+id)
  }
  await visit(2)
  assert.deepEqual(c.studioState().resident,[])
  await visit(7)
  assert(c.rows.visible && c.rows.count>0 && c.rows.count<2754)
  const visibleSeats=c.rows.count
  await visit(19)
  assert.deepEqual(c.studioState().requested,['cars'])
  assert(c.spaces.cars.group.getObjectByName('Profiles / cars')?.visible)
  await visit(2)
  assert(!c.spaces.cars.group.getObjectByName('Profiles / cars')?.visible)
  const state=c.studioState()
  assert(!state.failures.length)
  c.releaseArch()
  controller.abort()
  assert.equal(c.studioState().bytes,0)
  assert.equal(c.studioState().pending.length,0)
  console.log({level,triangles,visibleSeats,profileDownloads:state.downloaded,cachePeak:state.peak})
}
