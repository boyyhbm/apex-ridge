import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { approach } from '../living/approach.js'
import { grounds } from '../living/grounds.js'
import { quality } from '../living/registry.js'

// Exercise the final radial triangles at each road station. The analytic
// height function alone misses triangles straddling a cut in a coarse mesh.
for (const [level,eco] of [[0,true],[0,false],[2,false]]) {
  const name=eco?'ECO':quality[level].label
  test(name+' road shoulders, drainage, valley fill and tree roots', t=>{
    const saved=globalThis.window
    globalThis.window={}
    t.after(()=>{if(saved===undefined)delete globalThis.window;else globalThis.window=saved})
    t.mock.method(T.TextureLoader.prototype,'load',()=>{})
    const trees=[], mat=new T.MeshStandardMaterial()
    const c={
      level,eco,scene:new T.Scene(),
      q:eco?{...quality[level],density:.27}:quality[level],
      tex:{stone:new T.Texture(),alpine:new T.Texture(),turf:new T.Texture()},
      m:new Proxy({}, {get:(obj,key)=>typeof key==='string' && key!=='[object Object]'?(obj[key]??=mat.clone()):undefined}),
      plant:(_g,x,z,_h,_species,y)=>trees.push([x,z,y]),
      car:()=>{},
    }
    grounds(c)
    const route=approach(c)
    const terrainAt=(p,d)=>{
      const [x,,z]=p.at(d)
      return c.forestFloor(x,z)
    }
    const turn=route.reduce((a,b)=>Math.abs(a.s-588)<Math.abs(b.s-588)?a:b)
    const rise=terrainAt(turn,-12)-terrainAt(turn,-19)
    assert.ok(rise>0 && rise<5,'Unnatural fill slope at the bend, rise '+rise+' m over 7 m')
    assert.ok(terrainAt(turn,-46)<turn.y-14,'The fill has closed the valley')
    for(const p of route){
      // Exclude the bridge and the last 46 m that disappear into the mountain.
      if(p.s<95 || p.s>route.at(-1).s-46)continue
      for(const d of [-3.63,0,3.63]){
        assert.ok(terrainAt(p,d)<p.y,'Buried pavement at station '+p.s+', offset '+d)
      }
    }
    assert.ok(trees.length>0)
    for(const [x,z,y] of trees){
      assert.ok(y<=c.forestFloor(x,z)+.02,'Unrooted tree at '+x+', '+z)
      assert.ok(!c.serviceLane(x,z),'Tree inside access road')
    }
    const g=c.scene.getObjectByName('Ridge / jointed outcrops').geometry
    assert.ok(g.attributes.position.array.every(Number.isFinite))
    assert.ok(g.index.count>0 && g.index.count/3<=(eco?6000:14000),'Rock budget')
    c.releaseGround()
  })
}
