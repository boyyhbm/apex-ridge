import { panorama } from './panorama.js'
import * as T from 'three'
import {park} from './registry.js'

// World-space broad phase plus the two portal cells with a walk-in camera.
// Scene nodes remain attached. A capture sees its own occluders before the
// primary view mask is installed, and a masked interior has a local sun map.
export function visibility(c) {
  const {camera,scene,sun,renderer}=c
  const frustum=new T.Frustum(), vp=new T.Matrix4(), eye=new T.Vector3(), ray=new T.Vector3()
  const origin=new T.Vector3(), sphere=new T.Sphere()
  const groups=park.map(z=>[z.id,c.spaces[z.id].group,
    new T.Sphere(new T.Vector3(...z.position).setY(z.bounds[1]*.5),Math.hypot(...z.bounds)*.55+5)])
  const hidden=[], restore=[], wide=panorama(c)
  let lastCell, lastSun=-10,oldDetail='',oldPeriod=-1
  const view=c.view={frustum,interior:null,cell:'',bay:null,culled:0}
  const inverse=new T.Matrix4()
  function update(pose) {
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    view.interior=null
    view.bay=null
    view.singleBay=false
    view.cell='outdoor'
    if(camera.position.y>5.6 || pose[3]>19)return
    for(const id of ['studio','cars']){
      const studio=id==='studio'
      const building=c.spaces[id].group
      building.updateWorldMatrix(true,false)
      inverse.copy(building.matrixWorld).invert()
      eye.copy(camera.position).applyMatrix4(inverse)
      if(Math.abs(eye.x)>(studio?16:21)||eye.z< -5||eye.z>(studio?13.25:5.5))continue
      if(studio){
        // The studio owns an opaque apron from z=-7.5 to 13.5, 34 m wide.
        // A ray below the door sill hits this slab before the portal. A ray
        // above the lintel or past either end can see the rest of the park.
        if(eye.y<=.08)continue
        let sealed=true,low=Infinity,high=-Infinity
        for(const y of [-1,1]) for(const x of [-1,1]){
          ray.set(x,y,.5).unproject(camera).applyMatrix4(inverse).sub(eye)
          if(ray.z>=0)sealed=false
          const t=Math.max(0,eye.z-4.9)/Math.max(-ray.z,.001)
          low=Math.min(low,eye.x+t*ray.x)
          high=Math.max(high,eye.x+t*ray.x)
          if(Math.abs(eye.x+t*ray.x)>15.8 || eye.y+t*ray.y>4.8)sealed=false
        }
        if(!sealed)continue
        view.bay=Math.min(6,Math.max(1,Math.floor((low+high)/10.8)+4))
        const x=(view.bay-3.5)*5.4
        view.singleBay=low>x-2.7&&high<x+2.7
      }
      view.interior=id
      view.cell=studio?'bay'+view.bay:'salon'
      return
    }
  }
  function hide(o){if(o.visible){o.visible=false;hidden.push(o)}}
  // A contact map fits the workshop, keeping the gate, roof and all six bays
  // as possible casters. Exterior and exhibition views share the larger map.
  function draw(t,period) {
    const sealed=view.interior==='studio'
    const detail=[view.cell,view.singleBay,c.visibleBays,c.exhibit?.userData.lod,c.galleryCar?.userData.lod,c.loadingStudio,c.loadingTools,c.gates[3]?.scale.y.toFixed(1)].join('/')
    const cell=sealed?'service':view.interior||'park'
    const changed=cell!==lastCell||period!==oldPeriod
    const age=t-lastSun
    if(changed||age<0||detail!==oldDetail||age> (sealed?Infinity:c.idle?1:c.eco?.48:[.25,.17,.1,.06,.033][c.level])){
      if(changed) {
        const half=sealed?25:108
        Object.assign(sun.shadow.camera,{top:half,bottom:-half,left:-half,right:half})
        sun.shadow.camera.updateProjectionMatrix()
        sun.shadow.normalBias=sealed?.019:.069
        sun.shadow.bias=sealed?-.000048:-.00015
      }
      renderer.shadowMap.needsUpdate=true
      lastCell=cell;oldPeriod=period;lastSun=t;oldDetail=detail
    }
    origin.set(0,0,0)
    if(sealed)origin.copy(c.spaces.studio.group.position)
    sun.target.position.copy(origin)
    sun.position.add(origin)
    if(sealed) {
      for(const [id,g] of groups)if(id!=='studio')hide(g)
      for(const o of scene.children){
        if(!o.visible||o===c.exhibit||o===c.spaces.studio.group||o.isLight)continue
        if(o===c.galleryCar||/^(Mountain|Forest|Plant|Trees|Terrain|Ground|Horizon|Understory|Alpine|Ridge|Meadow)/i.test(o.name))hide(o)
        else if(o.isMesh && !o.isInstancedMesh){
          const g=o.geometry
          if(!g.boundingSphere)g.computeBoundingSphere()
          o.updateWorldMatrix(true,false)
          sphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld)
          // The opaque floor and roof block ground, sky and track ribbons.
          if(sphere.radius>90||sphere.distanceToPoint(origin)>24)hide(o)
        }
      }
    } else if(!renderer.shadowMap.needsUpdate) {
      for(const [,g,bounds] of groups)if(!frustum.intersectsSphere(bounds))hide(g)
    }
    view.culled=hidden.length
    wide?.(hide,restore)
    try {renderer.render(scene,camera)}finally{
      for(const o of hidden)o.visible=true
      hidden.length=0
      for(const o of restore)o.visible=false
      restore.length=0
      sun.position.sub(origin)
      sun.target.position.set(0,0,0)
    }
  }
  return {update,draw}
}
