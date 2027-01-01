import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { car, vehicleAssets } from '../car.js'
import { models } from '../models.js'
import { Race } from '../race.js'
import { materialLibrary, bayReflection } from '../visual/materials.js'
import { streams } from '../visual/stream.js'
import { period } from '../../living/registry.js'
import { menuProfile } from '../../living/adaptive.js'
import { load } from '../../atelier/services.js'
import { lacquer } from '../../fidelity/optical.js'
import poses from '../../fidelity/cameras.json' with { type: 'json' }
import { bayLens, lightBay, planar } from './bay04.js'

// A selected racing car and the museum piece share the real workshop, but
// never their selection state, technical data, cockpit or physics.
async function raceCar(id,library,signal) {
  const assets = await vehicleAssets([id],undefined,{display:true,signal})
  signal.throwIfAborted()
  const mesh = car(models[id].color, true, id, undefined, assets)
  const state = new Race(1,0,1,id).me
  mesh.update(state,state,0,2)
  mesh.rotation.y = Math.PI / 2
  mesh.position.y = .008
  const blob = mesh.children.find(o=>o.isMesh && o.material.transparent && o.material.map)
  if (blob) blob.visible = false
  const [paint, glass, carbon, lens, red] = mesh.coat
  paint.clearcoatRoughness = .064
  paint.roughness = .244
  paint.envMapIntensity = .91
  // The driving rig clones each rotor material for heat. Its coordinates
  // distinguish the machined face, spokes and recessed barrel. Attenuate
  // the open-room probe behind the spokes without darkening the rim lip.
  for (const wheel of mesh.wheelFaces) {
    const metal=wheel.getObjectByName('forged').material
    const base=metal.onBeforeCompile
    metal.customProgramCacheKey=()=> 'workshop-forged'
    metal.onBeforeCompile=function(s,r){
      base.call(this,s,r)
      library.world(s)
      s.fragmentShader=s.fragmentShader.replace('#include <envmap_physical_pars_fragment>',bayReflection)
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          float recessed=1.-smoothstep(-.092,-.041,hub.z);
          float turned=smoothstep(.103,.116,length(hub.xy))*recessed;
          roughnessFactor=mix(.22,.39,turned);
        `)
        .replace('#include <opaque_fragment>',`
          outgoingLight*=mix(1.,.36,recessed);
          #include <opaque_fragment>`)
    }
  }
  // Preserve the cockpit and molded lens surfaces. Project the reflection
  // against the local walls instead of rotating a distant environment.
  glass.name = 'Laminated'
  library.vehicleMaterial(glass)
  if (id === 0) {
    lens.name = 'Optic'
    library.vehicleMaterial(lens)
  }
  for(const part of [paint, carbon, red]) {
    const setUp = part.onBeforeCompile
    const key = part.customProgramCacheKey()
    part.customProgramCacheKey = () => 'show.' + key
    part.onBeforeCompile = function(s,r) {
      setUp.call(this,s,r)
      library.world(s)
      s.fragmentShader = s.fragmentShader.replace('#include <envmap_physical_pars_fragment>',bayReflection)
      if(part === paint) s.fragmentShader = s.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>', '{\n'+lacquer+'\n}')
    }
  }
  return mesh
}

// The car on the ground-light bake is the exhibit. For other chassis use
// the unobstructed floor map and put the tyre contacts under their actual hubs.
function variableContact(mesh,foot) {
  const m=mesh.material
  const before=m.onBeforeCompile
  m.onBeforeCompile = function(s,r) {
    before.call(this,s,r)
    s.uniforms.axles=foot
    s.fragmentShader='uniform vec4 axles;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      if(noCar){
        vec2 hub = mix(axles.xy,axles.zw,step(0.,bayP.x));
        vec2 offset = vec2(abs(bayP.z)-hub.x, bayP.x+hub.y)*vec2(4.6,4.);
        vec2 chassis = max(abs(bayP.xz)-vec2(1.56,.655),vec2(0.))*vec2(2.4,3.8);
        outgoingLight*=(1.-.96*exp(-dot(offset,offset)))*(1.-.76*exp(-dot(chassis,chassis)));
      }
      #include <opaque_fragment>`)
  }
}

// A showroom visit owns one context, one static light rig and at most one
// drawable car. Switching cars does not recompile or reload the workshop.
export function inspect(canvas, id) {
  const settings = load('apex.world')
  const {level:tier,eco,battery,ceiling} = menuProfile()
  const realtime = tier < 2
  const light = ['cloud','day','evening','evening'][period(settings.time ?? 1)] || 'day'
  const r = new T.WebGLRenderer({canvas,antialias:false,powerPreference:eco || battery ? 'low-power':'high-performance'})
  r.info.autoReset=false
  const scene = new T.Scene()
  const controller = new T.PerspectiveCamera(), eye = new T.PerspectiveCamera(36,1,.04,52)
  eye.layers.enable(1)
  const orbit = new OrbitControls(controller,canvas)
  orbit.minDistance = .46
  orbit.maxDistance = 7
  orbit.maxPolarAngle = Math.PI*.58
  orbit.minPolarAngle = .18
  orbit.screenSpacePanning = true
  orbit.rotateSpeed = .62
  const pose = {mm:28}
  const adjust = bayLens(controller,orbit,eye,canvas,pose)
  const noCar = {value:true}, foot={value:new T.Vector4()}
  const library = materialLibrary(light,noCar)
  const root = 'fidelity/'
  const lifetime=new AbortController()
  const source = streams(r,realtime,root,{signal:lifetime.signal,eco})
  const mirror = realtime || battery ? null : planar(r,scene)
  const file=root+(realtime?'compact':'coupe')+'.glb'
  let choice,loading=false,mirrorPass={}
  let bay,current,shown,resize,pending=0,request=0,gone=false
  const idle = () => gone || !canvas.isConnected
  function paint() {
    pending=0
    if(idle()||document.hidden||loading||!current||!bay)return
    r.info.reset()
    adjust()
    current.selectPanels?.(eye,canvas.height,false)
    mirror?.draw(eye,orbit.target,current)
    mirrorPass={...r.info.render}
    if(bay.blend)bay.blend(scene,eye)
    else r.render(scene,eye)
    canvas.dataset.ready='true'
    canvas.dataset.model=shown==='997'?'997':models[shown].id
    canvas.parentElement.querySelector('small')?.remove()
  }
  function invalidate(){
    if(!pending&&!gone&&!document.hidden)pending=requestAnimationFrame(paint)
  }
  function reset(){
    // Same physical camera and 36 mm film gate as the reference rendering.
    if(shown === '997'){
      const [,p,t,mm]=poses[0]
      controller.position.set(p[0],p[2],-p[1])
      orbit.target.set(t[0],t[2],-t[1])
      pose.mm=mm
    }else{
      controller.position.set(-3.29,1.29,4.35)
      orbit.target.set(-.03,.79,0)
      pose.mm=27.8
    }
    orbit.update()
    invalidate()
  }
  function rotate(a,b=0,z=0){
    const v=controller.position.clone().sub(orbit.target)
    const s=new T.Spherical().setFromVector3(v)
    s.theta+=a
    s.phi=T.MathUtils.clamp(s.phi+b,.18,Math.PI*.58)
    s.radius*=Math.exp(z)
    controller.position.copy(orbit.target).add(v.setFromSpherical(s))
    orbit.update()
  }
  function release(obj){
    const materials=new Set(), geometries=new Set(obj.panelGeometries)
    obj.traverse(o=>{
      if(o.geometry)geometries.add(o.geometry)
      for(const g of o.panelGeometries || [])geometries.add(g)
      if(o.material)for(const m of [o.material].flat())materials.add(m)
    })
    for(const g of geometries)g.dispose()
    for(const m of materials){
      for(const v of Object.values(m))if(v?.isTexture&&!source.images.has(v))v.dispose()
      m.dispose()
    }
  }
  function status(msg){
    let label=canvas.parentElement.querySelector('small')
    if(!label)label=canvas.parentElement.appendChild(document.createElement('small'))
    label.textContent=msg
  }
  const building = Promise.all([
    source.load(root+'shell.glb'),
    source.load(root+(realtime?'service-lod':'service')+'.glb'),
    source.load(root+light+'.hdr'),
    source.load(root+'sky.hdr'),
    source.finish(),
    fetch(window.apexAssets?.[root+'display.rgba'] || root+'display.rgba',{signal:lifetime.signal}).then(res=>res.arrayBuffer())
  ]).then(([building,tools,hdr,sky,maps,transfer])=>{
    if(idle())return
    bay=lightBay({r,scene,mirror,library,light,noCar,realtime,hdr,sky,transfer,building,tools,maps})
    const patched=new Set()
    building.traverse(o=>{
      if(o.material?.name==='Polyaspartic'&&!patched.has(o.material)){
        variableContact(o,foot)
        patched.add(o.material)
      }
    })
  })
  async function select(key){
    const turn=++request
    choice?.abort()
    choice=new AbortController()
    if (shown!=='997') source.forget(file)
    loading=true
    canvas.dataset.ready='false'
    status('Загрузка · '+(key==='997'?'911 GT3 RS 4.0':models[key].short))
    try {
      const exhibit=key==='997'
      const [next] = await Promise.all([
        current && shown===key ? current : exhibit ? source.load(file, choice.signal) : raceCar(key,library,choice.signal),
        building
      ])
      if(idle()||request!==turn)return
      loading=false
      next.visible=true
      if(current && current!==next){
        scene.remove(current)
        release(current)
        if(shown==='997'){
          source.forget(file)
          current.traverse(o=>{if(o.material)for(const m of [o.material].flat())bay.cache.delete(m)})
        }
      }
      if(exhibit)bay.addExhibit(next)
      else{
        scene.add(next)
        foot.value.copy(next.footprint)
      }
      noCar.value=!exhibit
      current=next
      shown=key
      reset()
    } catch(e) {
      if(idle()||request!==turn)return
      loading=false
      console.warn(e)
      canvas.dataset.ready='error'
      if(current)current.visible=false
      status('Не удалось загрузить мастерскую. Проверьте подключение и откройте гараж снова.')
    }
  }
  resize=new ResizeObserver(()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h||idle())return
    const maxPixels = eco ? 960*540 : [1280*720,1920*1080,3600000,8600000,12000000][tier]*ceiling*ceiling
    r.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt(maxPixels/(w*h))))
    r.setSize(w,h,false)
    invalidate()
  })
  resize.observe(canvas)
  document.addEventListener('visibilitychange',invalidate)
  canvas.showroomStats=()=>({model:shown,loading,eco,mirror:mirrorPass,all:{...r.info.render},memory:{...r.info.memory},decode:{...source.decode}})
  orbit.addEventListener('change',invalidate)
  canvas.rotateBy=rotate
  canvas.resetView=reset
  select(id)
  return {
    select,
    dispose(){
      if(gone)return
      gone=true
      choice?.abort()
      lifetime.abort()
      resize.disconnect()
      cancelAnimationFrame(pending)
      orbit.removeEventListener('change',invalidate)
      orbit.dispose()
      document.removeEventListener('visibilitychange',invalidate)
      delete canvas.showroomStats
      delete canvas.rotateBy
      delete canvas.resetView
      release(scene)
      bay?.dispose()
      if(!bay)mirror?.dispose()
      source.dispose()
      r.dispose()
      r.forceContextLoss()
    }
  }
}
