import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {captureFaces,faceBits} from '../living/cube-faces.js'

test('cubemap sector masks include all visible directions on box faces, edges and corners',()=>{
  const origin=new T.Vector3(2.5,-1,7)
  const cube=new T.CubeCamera(.11,3300,null)
  cube.position.copy(origin)
  cube.coordinateSystem=T.WebGLCoordinateSystem
  cube.updateCoordinateSystem()
  cube.updateMatrixWorld()
  const lenses=cube.children.map(face=>new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(face.projectionMatrix,face.matrixWorldInverse)))
  const box=new T.Box3()
  for(let i=0;i<2000;i++){
    const c=new T.Vector3(85*Math.sin(i),23*Math.cos(.38*i),62*Math.sin(1.7*i))
    box.setFromCenterAndSize(c,new T.Vector3(i%7+1,i%43+1,i%22+1))
    const bits=faceBits(box,origin)
    for(const [idx,lens] of lenses.entries())if(lens.intersectsBox(box)){
      assert.ok(bits&(2<<idx),'Missing cube face '+idx+' at sample '+i)
    }
  }
  assert.equal(faceBits(box.setFromCenterAndSize(origin,new T.Vector3(1,1,1)),origin),126)
  assert.equal(faceBits(box.translate(new T.Vector3(50,0,0)),origin),2)
  assert.equal(faceBits(box.translate(new T.Vector3(0,0,-50)),origin),66)
})

test('temporary probe layers leave lights, instances and main-camera visibility intact on failure',()=>{
  const scene=new T.Scene(),group=new T.Group(),camera=new T.CubeCamera(.11,3300,null)
  const surface=new T.Mesh(new T.BoxGeometry(1,1,1)), lamp=new T.DirectionalLight()
  const instances=new T.InstancedMesh(surface.geometry,surface.material,35)
  group.add(surface,lamp,instances)
  group.position.set(0,0,8)
  group.rotation.set(.25,.5,.75)
  scene.add(group)
  camera.update=()=>{
    assert.equal(surface.layers.mask,32)
    assert.equal(instances.layers.mask,1)
    assert.equal(lamp.layers.mask,1)
    assert.equal(camera.layers.mask,1)
    for(const [i,lens] of camera.children.entries()){
      assert.equal(lens.layers.test(surface.layers),i===4)
      assert.ok(lens.layers.test(lamp.layers))
    }
    throw new Error('forced capture failure')
  }
  assert.throws(()=>captureFaces(scene,{camera},null),/forced capture failure/)
  assert.equal(surface.layers.mask,1)
})
