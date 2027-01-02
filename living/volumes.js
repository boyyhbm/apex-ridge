import * as T from 'three'
import { captureFaces } from './cube-faces.js'

// Oriented finite rooms. Intersect the actual reflected ray with the room in
// metres before GGX filtering. Diffuse irradiance remains unprojected.
const env = T.ShaderChunk.envmap_physical_pars_fragment.replace(
  'vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );',
  `vec3 localEye = cameraPosition - vViewPosition * mat3(viewMatrix);
  vec3 o = worldToRoom * (localEye - probeOrigin);
  vec3 d = worldToRoom * reflectVec;
  vec3 side = mix(probeMin,probeMax,step(vec3(0.),d));
  vec3 t = (side - o) / (d + mix(vec3(-.00001),vec3(.00001),step(vec3(0.),d)));
  float hit = min(t.x,min(t.y,t.z));
  vec3 corrected = normalize(localEye + reflectVec * max(.001,hit) - probeOrigin);
  float project = step(.0,hit)*(1.-smoothstep(.20,.80,roughness));
  vec4 envMapColor = textureCubeUV(envMap,envMapRotation*normalize(mix(reflectVec, corrected, project)),roughness);`
)
export function volume(c) {
  const {scene, renderer, level, m} = c
  const probes = []
  function add(id, frame, xyz, low, high, range, size, receivers = []) {
    const plate = c.spaces[frame].group
    const origin = plate.localToWorld(new T.Vector3(...xyz))
    const local = new T.Matrix3().setFromMatrix4(plate.matrixWorld).invert()
    const delta = v => new T.Vector3(...v).sub(new T.Vector3(...xyz))
    const camera = new T.CubeCamera(.11, 3300, null)
    camera.position.copy(origin)
    const uniforms = {
      probeOrigin:{value:origin},worldToRoom:{value:local},
      probeMin:{value:delta(low)},probeMax:{value:delta(high)}
    }
    const p = {id, camera, range, size, receivers, uniforms, low, high}
    probes.push(p)
    return p
  }
  const compact = c.eco?32:[64,128,256,256,512][level]
  const garages = []
  for (let i=0;i<6;i++) {
    const x = (i-2.5)*5.4
    garages.push(add('bay'+(i+1),'studio',[x,1.08,1.43],[x-2.65,.09,-4.73],[x+2.65,4.32,4.55],i===3?33:15,i===3?compact:Math.min(128,compact)))
  }
  const gallery = add('salon','cars',[5.9,1.4,1],[-20.8,.17,-5.27],[20.8,5.25,5.45],59,compact)
  const rotunda = add('rotunda','drive',[0,2.4,2],[-34,0,-34],[34,8.9,34],68,Math.min(compact,128))
  const bound = new WeakMap()
  c.roomOf = (pos)=>{
    for (const p of [...garages,gallery,rotunda]) {
      const o=pos.clone().sub(p.camera.position).applyMatrix3(p.uniforms.worldToRoom.value)
      if (p.uniforms.probeMin.value.toArray().every((n,i)=>n-.06<=o.getComponent(i)&&p.uniforms.probeMax.value.getComponent(i)+.06>=o.getComponent(i)))return p
    }
    return null
  }
  function apply(mat,p) {
    if (!p.rt) return
    if (!mat.envMap) mat.needsUpdate=true
    mat.envMap=p.rt.texture
    mat.envMapIntensity = (mat.transparent ? 1.02 : .88) * (1.-.26*c.night)
  }
  c.projectRoom=(mat,p)=>{
    if (!p || bound.has(mat)) return
    bound.set(mat,p)
    p.receivers.push(mat)
    const detach=()=>{
      const i=p.receivers.indexOf(mat)
      if(i>=0)p.receivers.splice(i,1)
      mat.removeEventListener('dispose',detach)
    }
    mat.addEventListener('dispose',detach)
    apply(mat,p)
    const base=mat.onBeforeCompile.bind(mat), key=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>key+'-room-v2'
    mat.onBeforeCompile=(s,r)=>{
      base(s,r)
      Object.assign(s.uniforms,p.uniforms)
      s.fragmentShader='uniform mat3 worldToRoom;uniform vec3 probeOrigin,probeMin,probeMax;\n'+s.fragmentShader.replace('#include <envmap_physical_pars_fragment>',env)
    }
    mat.needsUpdate=true
  }
  // Exterior receivers face away from the closed building. Their probes
  // must not share the car probe or sample the underside of the roof.
  for(const [key,loc,reach] of [
    ['drive',[0,4.5,15],236],['online',[0,17,8],98],['studio',[0,2,7],48],
    ['cars',[0,3.55,7.8],74],['settings',[0,4,10],68],['circuits',[0,5,11],57]
  ]){
    const facades=new Map()
    c.spaces[key].group.traverse(o=>{
      const mat=o.material
      if (mat!==m.glazing && mat!==m.smoked)return
      if (!facades.has(mat)) {
        const pane=mat.clone()
        pane.onBeforeCompile=mat.onBeforeCompile
        pane.customProgramCacheKey=mat.customProgramCacheKey
        facades.set(mat,pane)
      }
      o.material=facades.get(mat)
    })
    if(facades.size) add(key+'Glass',key,loc,[-60,0,-60],[60,45,60],reach,Math.min(256,compact),[...facades.values()])
  }
  const fp=renderer.extensions.has('EXT_color_buffer_float')
  // Three r180's automatic conversion of a versioned CubeRenderTarget does
  // not register its derived PMREM for disposal. Own the filtered texture and
  // reuse a single scratch cube. No allocation per camera or per transition.
  let scratch, filter
  c.probeScratch=()=>scratch?.width||0
  c.probeState=()=>probes.filter(p=>p.rt).map(p=>[p.id,p.size,p.period])
  function release(p){
    for(const mat of p.receivers) if(mat.envMap===p.rt.texture){mat.envMap=null;mat.needsUpdate=true}
    p.rt.dispose()
    p.rt=p.period=null
  }
  c.releaseLight=()=>{
    for(const p of probes)if(p.rt)release(p)
    scratch?.dispose()
    filter?.dispose()
  }
  return (period)=>{
    c.capture=null
    let next, score=Infinity
    for(const p of probes) {
      const d=c.camera.position.distanceTo(p.camera.position)
      if(p.rt && (d>p.range+(c.eco?14:46)||(!p.receivers.length&&d>21)))release(p)
      // A doorway can frame more than one bay. Cached off-camera materials
      // must not request the rotunda when the lens only sees the workshop.
      if(p.id.endsWith('Glass')) {
        if(c.view?.interior)continue
      } else if (c.visibleRooms && !c.visibleRooms.has(p))continue
      if(p.id.endsWith('Glass')&&c.camera.position.y<4&&c.camera.position.distanceTo(c.spaces.studio.group.position)<19)continue
      if(p.id==='rotunda'&&c.camera.position.y>16)continue
      if(p.id.endsWith('Glass')&&c.camera.position.y>70)continue
      if(!p.receivers.length || d>p.range || (p.period===period && p.rt))continue
      if(level<2 && p.id.endsWith('Glass')) continue
      const priority=d+(p.id.endsWith('Glass')?15:0)
      if(priority<score){score=priority;next=p}
    }
    if(!next)return
    if (!scratch) scratch=new T.WebGLCubeRenderTarget(next.size,{type:fp?T.HalfFloatType:T.UnsignedByteType})
    else if(scratch.width!==next.size)scratch.setSize(next.size,next.size)
    next.camera.renderTarget=scratch
    c.capture=next.id
    const hidden=[]
    const service=next.id.startsWith('bay')
    const station=service ? 1 << garages.indexOf(next) : 0
    // Exclude other wings from a closed bay, retaining its full enclosure.
    if(service||next.id==='salon'){
      for(const [name,obj] of Object.entries(c.spaces)){
        if(name!==(service?'studio':'cars') && obj.group.visible){
          hidden.push(obj.group)
          obj.group.visible=false
        }
      }
    }
    const skip=new Set(probes.flatMap(p=>p.receivers))
    // Retain walls, roof, fittings, softboxes and the nearby tree line even
    // when an architectural mesh is batched or contains more than 28k vertices.
    const interior=!next.id.endsWith('Glass')
    scene.traverseVisible(o=>{
      if(!o.isMesh)return
      const terrain=/^(Mountain|Terrain|Basin|Ridge|Ground|Alpine)/i.test(o.name)
      const foliage=/^(Forest|Plant|Grass|Understory|Meadow)/i.test(o.name)
      // Atlas leaves and twig clusters cost several thousand samples per
      // output pixel in the rough specular chain. Keep the near canopy.
      const subpixel=o.isInstancedMesh&&o.material.alphaTest&&o.count>(interior?180:490)
      const small=next.size<=128&&o.userData.cutoff===1
      const thinProfiles=o.material===m.profiles && o.parent.position.distanceTo(next.camera.position)>42
      // The opaque partitions separate the work orders. The site's service
      // meshes can span several bays when the eye is out on the apron.
      const wrongBay=service && o.userData.stationMask && !(o.userData.stationMask & station)
      if(wrongBay||o===c.rows||thinProfiles||o.name==='Forest / distant canopy'||skip.has(o.material)||o.userData.car||o.material.transparent||small||subpixel||(service&&foliage)||
        (o.isInstancedMesh && o.material.alphaTest && interior && o.count>360)||
        (o.isInstancedMesh && !o.material.alphaTest && o.userData.fleet)||
        (terrain && interior)) {
        hidden.push(o);o.visible=false
      }
    })
    const benches=c.spaces.circuits.group.children.find(o=>o.material===m.bench)
    const oldBench=benches?.visible
    const terrain=c.probeTerrain, original=terrain?.basin.geometry
    const enabled=renderer.shadowMap.enabled
    const oldSun=c.sun.intensity, oldLamp=m.lamp.emissiveIntensity
    try {
      // The sun must not shine through roofs during shadowless capture.
      renderer.shadowMap.enabled=false
      if(interior) c.sun.intensity=0
      m.lamp.emissiveIntensity=interior ? 6.4+3*c.night : oldLamp
      // A reflection uses the stand's continuous seat rows rather than
      // the active camera's tightly clipped subset of individual buckets.
      if(benches)benches.visible=true
      if(terrain)terrain.basin.geometry=terrain.coarse
      captureFaces(scene,next,renderer)
      filter??=new T.PMREMGenerator(renderer)
      next.rt=filter.fromCubemap(scratch.texture,next.rt||null)
      next.period=period
      for(const mat of next.receivers)apply(mat,next)
    }finally{
      if(benches)benches.visible=oldBench
      if(terrain)terrain.basin.geometry=original
      next.camera.renderTarget=null
      renderer.shadowMap.enabled=enabled
      c.sun.intensity=oldSun
      m.lamp.emissiveIntensity=oldLamp
      for(const o of hidden)o.visible=true
    }
  }
}
