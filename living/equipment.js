import * as T from 'three'
import { resources, transport } from './transport.js'

// Test each module in world space before allocating its textured mesh. The two
// carts in one kit may sit in independently occluded workshops.
export function equipment(c) {
  const pit=c.spaces.studio.group
  const stream=transport(c)
  pit.updateWorldMatrix(true,false)
  const kits=[
    ['portable_welding_cart',pit,[[-4.43,.096,-.4,1.3],[6.46,.096,.11,.44]]],
    ['industrial_storage_cart',pit,[[-8.23,.096,.25,.16],[13.62,.096,.5,-.05]]],
    ['concrete_road_barrier_02',c.scene,[-32,-24,-16,-8,0,8,16,24,32].flatMap(x=>
      [-1,1].map(s=>[x+s*.82,.033,-76.25+(x+s*.82)*.132,-.13]))]
  ].map(([file,parent,poses])=>({
    file, parent, entries:poses.map(([x,y,z,yaw])=>{
      const local = new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z)
      const world = new T.Matrix4().multiplyMatrices(parent.matrixWorld,local)
      return {local,world,position:new T.Vector3().setFromMatrixPosition(world)}
    })
  }))
  async function load(kit, signal, report) {
    const base=await stream.load('living/media/kit-'+kit.file+'.glb',signal,report)
    const group=new T.Group(), data=resources(base)
    group.name=kit.file
    group.visible=false
    base.updateMatrixWorld()
    base.traverse(o=>{
      if(!o.isMesh)return
      const batch=new T.InstancedMesh(o.geometry,o.material,kit.entries.length)
      batch.receiveShadow=true
      batch.castShadow=c.level>0 && !o.material.transparent
      batch.userData.equipment=true
      // Each change of the active instance set recomputes its sphere below.
      // Let the six probe cameras test it separately from the main camera.
      // Quantisation transforms are common to all copies of this component.
      batch.userData.poses=kit.entries.map(e => new T.Matrix4().multiplyMatrices(e.local,o.matrixWorld))
      group.add(batch)
    })
    kit.parent.add(group)
    return {
      group,bytes:data.bytes+64*kit.entries.length*group.children.length,
      dispose(){
        group.removeFromParent()
        for (const obj of group.children) obj.dispose()
        data.dispose()
      }
    }
  }
  return camera=>{
    stream.begin()
    for(const kit of kits) {
      const shop=kit.parent===pit
      const reach=shop ? (stream.eco?14:[20,26,34,41,46][c.level]) : (stream.eco?25:[32,45,57,65,78][c.level])
      let count=0, mask=0, largest=0
      for (const [i,e] of kit.entries.entries()) {
        if (camera.position.distanceToSquared(e.position) > reach*reach) continue
        if (!shop && c.view?.interior) continue
        if (shop && !stream.throughDoor(c.roomOf?.(e.position),e.position,.64)) continue
        const size=stream.coverage(e.world,.84,shop?.8:.45,shop?1.62:1.16)
        if (size < (stream.eco?51:c.level<2?39:28)) continue
        count++
        mask|=1<<i
        largest=Math.max(largest,size)
      }
      const item=count
        ? stream.pool.demand(kit.file,largest*.72,(signal,report)=>load(kit,signal,report))
        : stream.pool.peek(kit.file)
      if(!item)continue
      item.group.visible=!!count
      if(count)stream.record('kit',count)
      if(!count || mask===item.mask) continue
      item.mask=mask
      for (const obj of item.group.children) {
        obj.count=0
        obj.userData.poses.forEach((pose,i)=>{
          if (mask & (1<<i)) obj.setMatrixAt(obj.count++,pose)
        })
        obj.instanceMatrix.needsUpdate=true
        obj.computeBoundingSphere()
      }
    }
  }
}
