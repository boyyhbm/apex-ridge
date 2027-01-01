import * as T from 'three'
import { park } from './registry.js'
import { residency, storage } from './transport.js'

// Direct sun is dynamic. Each basis is a separate Cycles diffuse transport
// solve without albedo, including the occlusion of the permanent fixtures.
const balance = [
  [1.01, .834, .682, .53],
  [1.29, 1.31, 1.32, .42],
  [.72, .433, .267, .63],
  [.048, .057, .104, .81]
]
const root='living/media/rooms/'

function receiver(atlas, finish, grain, mixLight) {
  const mat = new T.MeshStandardMaterial({
    vertexColors:true, envMapIntensity:.22, normalMap:grain,
    normalScale:new T.Vector2(.19,.19),
    polygonOffset:true, polygonOffsetFactor:-.45, polygonOffsetUnits:-1,
  })
  // Enumerated by the park's texture counter and released on entering a race.
  mat.bakedWindow = atlas
  mat.surfaceData = finish
  mat.name = 'Architectural irradiance'
  mat.customProgramCacheKey = () => 'studio/uv2/dual'
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      skyAndLed:{value:atlas}, finishData:{value:finish}, roomBalance:mixLight,
    })
    shader.vertexShader = 'attribute vec2 irradianceUv; attribute vec4 _finish; varying vec4 vSite; varying vec3 coating;\n' +
      shader.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\nvSite=vec4(uv,irradianceUv); coating=vec3(_finish.xy,255.*_finish.z);')
    shader.fragmentShader = `
      varying vec4 vSite;
      varying vec3 coating;
      uniform sampler2D skyAndLed,finishData;
      uniform vec4 roomBalance;
      vec3 loadLux(float shift) {
        vec2 p=vec2(vSite.z,.5*vSite.w+shift);
        return (exp2(9.0*texture2D(skyAndLed,p).rgb)-1.)*.125;
      }
    ` + shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      vec2 uvM=vSite.xy;
      vec3 relief=texture2D(finishData,uvM*.32).rgb;
      float weather=(relief.b-.325);
      float roughnessFactor=coating.y+weather*.59;
      diffuseColor.rgb*=1.+weather*.86;
      // Surface ID from partition.mjs, constant across each triangle.
      if(abs(coating.z-2.)<.1) {
        // Cast resin at 3.125 m per scan, with trowel marks and wheel wear.
        diffuseColor.rgb*=.79+1.63*(relief.r-.433);
        roughnessFactor=.394+(relief.g-.53)*1.32;
      } else if(coating.z>4.5) {
        // 2 mm movement joint, faded below a screen pixel.
        vec2 mortar=abs(fract(uvM/1.2+.5)-.5)*1.2;
        float px=max(.0001,max(fwidth(uvM.x),fwidth(uvM.y)));
        float joint=(1.-smoothstep(.0008,.001+px,min(mortar.x,mortar.y)))*min(.5,.002/px);
        roughnessFactor=mix(roughnessFactor,.81,joint);
        diffuseColor.rgb*=1.-joint;
      } else if(coating.z>3.5) {
        float fade=1.-smoothstep(.014,.12,fwidth(uvM.x));
        float section=fract(uvM.x*5.5);
        float grain=texture2D(finishData,uvM*vec2(.9,.085)).r;
        diffuseColor.rgb*=mix(1.,.72+.35*grain+.13*section,fade);
      } else if(coating.z>2.5) {
        // Honed slate has a subtle warm mineral streak under the grazing light.
        diffuseColor.rgb*=vec3(1.05,1.,.93)*(.92+1.32*weather);
      }
      roughnessFactor=clamp(roughnessFactor,.22,.93);
    `).replace('#include <metalnessmap_fragment>', 'float metalnessFactor=coating.x;')
      .replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        vec3 transport=loadLux(0.)*roomBalance.rgb+loadLux(.5)*roomBalance.w;
        reflectedLight.indirectDiffuse=diffuseColor.rgb*transport*(1.-metalnessFactor);
        reflectedLight.indirectSpecular*=clamp(.17+.5*dot(transport,vec3(.2126,.7152,.0722)),.22,.81);
      `)
  }
  return mat
}

async function parse(c,file,signal,report) {
  const response=await fetch(root+file+'.glb',{signal})
  if(!response.ok)throw Error('Missing architectural sector '+file)
  const data=await response.arrayBuffer()
  signal.throwIfAborted()
  const then=performance.now()
  const {scene}=await c.loader.parseAsync(data,'')
  report?.(data.byteLength,performance.now()-then)
  return scene
}

const focus = {drive:116,studio:67,cars:77,online:102,settings:79,circuits:113}
function restream(c) {
  // Hull and irradiance remain present at every distance. Only the bevels,
  // louvers, lamp diffusers and other fine profiles enter this cache.
  const pool = residency((c.eco?5:[7,9,12,16,20][c.level])*1048576,c.eco?1:2)
  const scale=c.eco?.48:[.65,.85,1,1.16,1.28][c.level]
  const rooms = Object.entries(c.spaces).map(([id,{group}])=>{
    async function acquire(signal, report) {
      const layer=await parse(c,id,signal,report)
      const part=layer.children[0]
      part.material.dispose()
      part.material=c.m.profiles
      part.receiveShadow=true
      part.castShadow=c.level>1
      part.name='Profiles / '+id
      part.visible=false
      group.add(part)
      return {part,bytes:storage([part.geometry]),dispose(){
        part.removeFromParent()
        part.geometry.dispose()
      }}
    }
    const show = item => {item.part.visible=true}
    // Bounds include the cantilevered roof and two metres of crop margin.
    const sector=park.find(s=>s.id===id)
    const size=new T.Vector3(...sector.bounds).addScalar(5)
    const bounds=new T.Box3().setFromCenterAndSize(
      new T.Vector3(0,sector.bounds[1]*.5,0),size)
    group.updateWorldMatrix(true,false)
    bounds.applyMatrix4(group.matrixWorld)
    return {id,group,limit:focus[id]*scale,acquire,show,bounds}
  })
  c.studioState=pool.state
  c.updateStudio = camera => {
    pool.begin()
    let pending=false
    for (const {id,group,limit,acquire,show,bounds} of rooms) {
      const d=camera.position.distanceTo(group.position)
      const active=(!c.view?.interior || c.view.interior===id) && group.visible && d<limit &&
        (!c.view?.frustum || c.view.frustum.intersectsBox(bounds))
      const item=active ? pool.demand(id,limit/(d+1),acquire,show) : pool.peek(id)
      if(item) item.part.visible=active
      if(active && !item && !pool.failed(id)) pending=true
    }
    pool.commit()
    c.loadingStudio=pending
  }
  c.releaseStudio=()=>{
    pool.dispose()
    c.m.profiles.dispose()
  }
}

export async function studio(c) {
  restream(c)
  const low = c.level<2
  const mixLight = { value:new T.Vector4() }
  const loader = new T.TextureLoader()
  const results=await Promise.allSettled([
    parse(c,'shell',c.signal),
    loader.loadAsync(root+'transfer-'+(low?512:1024)+'.webp'),
    loader.loadAsync(root+'finish-'+(low?256:512)+'.webp'),
    loader.loadAsync(low?'living/media/formwork.webp':'fidelity/painted_concrete_02_nor_gl.webp')
  ])
  const [building,atlas,finish,grain]=results.map(r=>r.value)
  if (c.signal.aborted || results.some(r=>r.status==='rejected') || building?.children.length!==6) {
    for(const t of [atlas,finish,grain]) t?.dispose()
    building?.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
    if (!c.signal.aborted) console.warn('Using the structural building layer',results.find(r=>r.reason)?.reason)
    return
  }
  atlas.flipY = false
  atlas.colorSpace = T.NoColorSpace
  atlas.generateMipmaps = false
  atlas.minFilter = T.LinearFilter
  for (const t of [finish,grain]) {
    t.flipY = false
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.anisotropy=Math.min(1<<c.level,c.renderer.capabilities.getMaxAnisotropy())
  }
  grain.repeat.set(.364,.364)
  const m=receiver(atlas,finish,grain,mixLight)
  for(const part of [...building.children]) {
    const group=c.spaces[part.name].group
    part.geometry.setAttribute('irradianceUv',part.geometry.attributes.uv1)
    part.material.dispose()
    part.material=m
    part.castShadow=false // Slabs, partitions and roof shells carry the sun shadow.
    part.receiveShadow=true
    part.name='Irradiance / '+part.name
    group.add(part)
    for (const node of group.children) {
      if(node.material===c.m.lining || node.material===c.m.service)node.visible=false
    }
  }
  c.studioLight = period => {
    mixLight.value.fromArray(balance[period])
    c.m.profiles.stripGain.value=[2.5,1.7,3.2,4.6][period]
  }
  c.studioLight(1)
}
