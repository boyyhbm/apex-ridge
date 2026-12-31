import * as T from 'three'

// Metric origins from Poly Haven. Weld rigs occupy the side strips of the
// fabrication and prep bays. The modules facing the pit lane sit in the
// missing part of the continuous guardrail at the paddock openings.
export function equipment(c) {
  const pit=c.spaces.studio.group
  const kits=[
    ['portable_welding_cart',pit,[[-4.43,.096,-.4,1.3],[6.46,.096,.11,.44]]],
    ['industrial_storage_cart',pit,[[-8.23,.096,.25,.16],[13.62,.096,.5,-.05]]],
    ['concrete_road_barrier_02',c.scene,[-32,-24,-16,-8,0,8,16,24,32].flatMap(x=>
      [-1,1].map(s=>[x+s*.82,.033,-76.25+(x+s*.82)*.132,-.13]))]
  ].map(([file,parent,poses])=>({file,parent,poses,center:parent===pit?pit.position:new T.Vector3(0,0,-76)}))
  async function load(x){
    x.busy=true
    try{
      const data=await c.loader.loadAsync('living/media/kit-'+x.file+'.glb')
      const base=data.scene
      if(c.signal.aborted){dispose(base);return}
      base.updateMatrixWorld()
      const group=new T.Group()
      group.name=x.file
      base.traverse(o=>{
        if(!o.isMesh)return
        const batch=new T.InstancedMesh(o.geometry,o.material,x.poses.length)
        batch.receiveShadow=true
        batch.castShadow=!o.material.transparent
        x.poses.forEach(([a,y,z,yaw],i)=>{
          const mat=new T.Matrix4().makeRotationY(yaw).setPosition(a,y,z).multiply(o.matrixWorld)
          batch.setMatrixAt(i,mat)
        })
        batch.computeBoundingSphere()
        group.add(batch)
      })
      x.group=group
      x.parent.add(group)
    } catch(e) {x.failed=true;console.warn('Equipment unavailable',x.file,e)}
    finally{x.busy=false}
  }
  function dispose(group){
    group.removeFromParent()
    const used=new Set()
    group.traverse(o=>{
      if(!o.isMesh)return
      if(o.isInstancedMesh)o.dispose()
      used.add(o.geometry); used.add(o.material)
      for(const value of Object.values(o.material))if(value?.isTexture)used.add(value)
    })
    for(const obj of used)obj.dispose()
  }
  return camera=>{
    for(const kit of kits) {
      const d=camera.position.distanceTo(kit.center)
      const reach=(kit.parent===pit?42:77)+c.level*4
      if(!kit.group && !kit.failed && !kit.busy && d<reach)load(kit)
      if(!kit.group)continue
      kit.group.visible=d<reach+6
      if(d>reach+36){dispose(kit.group);kit.group=null}
    }
  }
}
