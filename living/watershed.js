import * as T from 'three'
import { rows, slopes } from './ridges.js'
import { streams } from '../src/visual/stream.js'
import { bits, woodland } from '../src/visual/outdoor.js'
import { assetURL } from '../src/asset-url.js'

// The route is fictional. Far relief uses Swiss elevations in decametres.
// Local topography joins this rotated survey through a graded transition.
const elevations = new Int16Array(rows.length * 512)
const encoded = atob(slopes)
for (let i=0; i<elevations.length; i++) {
  const d=encoded.charCodeAt(i)
  elevations[i]=i%512 ? elevations[i-1]+(d<128?d:d-256) : rows[i>>9]
}
const yaw=244*Math.PI/180
const sx=Math.cos(yaw),sz=Math.sin(yaw)
export function ridge(x,z) {
  // Compress only the last, fogged edge to keep the horizon within the tile.
  const scale=Math.min(.15,254/Math.max(1,Math.hypot(x,z)))
  const u=(sx*x-sz*z)*scale+256,v=(sz*x+sx*z)*scale+256
  const p=Math.floor(u),q=Math.floor(v),k=512*q+p
  const a=u-p,b=v-q
  const e=elevations
  return ((e[k]*(1-a)+e[k+1]*a)*(1-b)+(e[k+512]*(1-a)+e[k+513]*a)*b-150)*.50
}

// Secondary maps are refinements. A lost connection should never prevent
// menu navigation or leave an incomplete sampler in the material.
export function catchment(c) {
  const owned=new Set()
  // Beyond the local shadow frustum, rasterize crown cover once in metric
  // terrain coordinates. Project samples towards the current solar direction
  // instead of painting a fixed directional shadow into the terrain albedo.
  const extent = 1560
  const side = c.eco?384:[512,896,1280,1792,2304][c.level]
  const grid = new Uint8Array(side*side)
  const footprint = new T.DataTexture(grid,side,side,T.RedFormat)
  footprint.minFilter = T.LinearMipMapLinearFilter
  footprint.magFilter = T.LinearFilter
  footprint.generateMipmaps=true
  owned.add(footprint)
  c.shadeStand=trees=>{
    for(const {p:[x,,z],h,type} of trees) {
      if(x*x+z*z<36*36)continue
      const x0=(.5+x/extent)*side-.5,z0=(.5+z/extent)*side-.5
      const r=Math.max(1.2,side/extent*h*(type==='oak'?.62:.47))
      const inv=1/(r*r)
      for(let j=Math.max(0,Math.floor(z0-r));j<=Math.min(side-1,z0+r);j++){
        const d=(j-z0)**2
        for(let i=Math.max(0,Math.floor(x0-r));i<=Math.min(side-1,x0+r);i++){
          const a=Math.max(0,1-((i-x0)**2+d)*inv)
          const k=j*side+i
          grid[k]=Math.max(grid[k],(a*(2-a)*255)|0)
        }
      }
    }
    footprint.needsUpdate=true
    bankDetails(c,trees)
  }
  let disposed=false
  const loader=new T.TextureLoader()
  c.releaseGround=()=>{
    disposed=true
    for(const t of owned)t.dispose()
    owned.clear()
  }
  function detail(path,initial,colour=true,limit=1){
    const uniform={value:initial}
    if (c.level>=limit)
      loader.load(assetURL(path), t=>{
        if(disposed) {t.dispose();return}
        t.wrapS=t.wrapT=T.RepeatWrapping
        if(colour)t.colorSpace=T.SRGBColorSpace
        t.anisotropy=4
        owned.add(t)
        uniform.value=t
      },undefined,()=>{})
    return uniform
  }
  const strata=detail('rock_face_04Diffuse.jpg', c.tex.stone)
  const pit=detail('asphalt_pit_laneDiffuse.webp',c.tex.asphalt)
  const ballast=detail('gravel_ground_01Diffuse.jpg',c.tex.stone,true,2)
  const ground=detail('grass_groundDiffuse.jpg', c.tex.turf)
  const aggregate=detail('asphalt_track_disp_2k.jpg',c.tex.wear||c.tex.stone,false,2)
  // Matching metre-based coordinates keep colour, tangents and wear
  // continuous at changes in curvature, across the pit lane and trail.
  for(const [m,track] of [[c.m.road,true],[c.m.apron,false]]){
    m.color.setRGB(.89,1.08,1.26)
    if(!c.level)m.color.multiplyScalar(1.37)
    m.customProgramCacheKey=()=>track?'track-dry':'service-dry'
    m.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{ pitScan:pit,depthScan:aggregate })
      s.fragmentShader=bits+'\nuniform sampler2D pitScan,depthScan;\n'+s.fragmentShader.replace('#include <map_fragment>',track?`
      vec2 pq=vMapUv/.104;
      float abrasion=patchNoise(pq*vec2(.65,.04));
      float pathOffset=2.25*sin(pq.y*.048);
      float tyreBand=abs(abs(pq.x-pathOffset)-.86);
      float rubber=exp(-tyreBand*tyreBand*1.41)*(.21+.55*abrasion);
      float braking=smoothstep(.15,.90,sin(pq.y*.083));
      float streaks=1.-smoothstep(.105,.23,tyreBand+.083*patchNoise(pq*vec2(8.,.47)));
      rubber+=.74*braking*streaks;
      float roadDust=smoothstep(4.58,6.35,abs(pq.x)+.62*(abrasion-.5));
      float chip=texture2D(depthScan,vMapUv).r;
      float edgeFleck=patchNoise(pq*6.);
      vec3 worn=mottled(map,vMapUv)*(3.22+.48*chip+.58*abrasion);
      vec3 stripe=mix(worn,texture2D(pitScan,pq*.125).rgb,roadDust*.41);
      float patchLength=max(abs(pq.x+2.8)*1.13,abs(pq.y-134.)*.206);
      patchLength=min(patchLength,max(abs(pq.x-3.1)*1.28,abs(pq.y-305.)*.36));
      float repair=1.-smoothstep(.85,1.,patchLength+.19*edgeFleck);
      diffuseColor.rgb*=stripe*(1.-rubber*.34-.17*repair)*(1.+.25*roadDust);
      `:`
      vec2 pq=vMapUv/.15;
      vec3 worn=mottled(map,vMapUv)*3.35;
      vec3 paving=mottled(pitScan,pq*.118);
      float old=patchNoise(pq*.142);
      diffuseColor.rgb*=mix(worn,paving*1.73,.46+.32*old)*(.9+.22*old);
      `)
      if(track&&m.roughnessMap)s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(1.-.19*rubber),.57,.96);')
    }
  }
  c.m.grass.color.setRGB(.245,.611,.325)
  c.m.grass.onBeforeCompile=s=>{
    s.uniforms.ballast=ballast
    s.fragmentShader=bits+'\nuniform sampler2D ballast;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 lawnP=vMapUv/.09;
      float meadow=patchNoise(lawnP*.11);
      float mow=abs(fract(lawnP.x*.17+lawnP.y*.08)-.5);
      float striping=1.-smoothstep(.20,.29,mow);
      float seed=smoothstep(.70,1.08,meadow+.21*patchNoise(lawnP*1.8));
      vec3 cut=mottled(map,vMapUv)*mix(vec3(.84,.9,.91),vec3(1.37,1.1,1.),meadow);
      diffuseColor.rgb*=mix(cut,texture2D(ballast,vMapUv*2.85).rgb,seed*.18)*(1.+.042*striping);
    `)
  }
  return (m)=>{
    m.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{canopyCover:{value:footprint},outcrop:strata,sod:{value:c.tex.turf},lawn:{value:c.m.grass.color},rawGrass:ground,gravel:ballast})
      s.vertexShader='varying vec3 plot;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nplot=position;')
      s.fragmentShader=bits+'\nvarying vec3 plot; uniform sampler2D sod,rawGrass,gravel,outcrop,canopyCover; uniform vec3 lawn;\n'+s.fragmentShader.replace('#include <map_fragment>',`
        vec2 mids=plot.xz;
        vec3 surface=abs(inverseTransformDirection(normalize(vNormal),viewMatrix));
        vec3 weight=surface*surface;
        float steep=1.-surface.y;
        float rain=patchNoise(mids*.041);
        float peat=patchNoise(mids*.133+.05);
        float bandU=plot.y*.073+.074*rain+.018*peat+.008*mids.x;
        float strata=texture2D(map,vec2(dot(mids,vec2(.032,.015)),bandU)).g;
        float flake=smoothstep(.085,.29,strata+.041*peat);
        vec3 deposits=texture2D(outcrop,vec2(plot.z*.029,bandU)).rgb*weight.x
          +texture2D(outcrop,vec2(plot.x*.026,bandU)).rgb*weight.z
          +texture2D(outcrop,mids*.041).rgb*weight.y;
        float granite=smoothstep(.022,.137,steep+.074*(rain-.5)+.058*(flake-.5));
        float treeline=smoothstep(86.,153.,plot.y+rain*19.);
        float slopeMask=max(granite,treeline);
        float cover=dot(texture2D(map,vMapUv).rgb,vec3(.30,.57,.13));
        vec3 loam=mix(vec3(.12+cover*1.19),deposits*(1.9+1.65*flake),slopeMask);
        loam*=mix(vec3(.75,.86,.92),vec3(.98,1.,1.02),rain);
        // Cut the reflectance of broken scree with the same scan used on
        // the foreground rock. No regularly spaced bands on the hillside.
        float escarpment=mix(1.,${c.level===0?'.68':'.90'}+.66*(peat-.5)+.37*(rain-.5),granite);
        float basinShade=(.73+.36*rain+.21*peat)*escarpment;
        diffuseColor.rgb*=loam*basinShade;
      `).replace('#include <color_fragment>',`
        #include <color_fragment>
        float d=length(mids);
        float macro=patchNoise(mids*.0107+peat*.1);
        vec2 district=mids*mat2(.93,.367,-.367,.93);
        float land=smoothstep(84.,196.,d+39.*(rain-.5)+26.*(macro-.5));
        float engineered=1.-smoothstep(72.,137.,d+19.*(rain-.5));
        float mow=abs(fract(mids.x*.192+mids.y*.071)-.5);
        float row=1.-smoothstep(.20,.29,mow);
        float crop=patchNoise(district*.083);
        float thatch=patchNoise(mids*.89+.24*rain);
        float worn=smoothstep(.77,1.08,crop*.51+thatch*.29+peat*.27+.13*macro);
        vec3 grass=texture2D(sod,mids*.09+.06*macro).rgb*lawn;
        grass*=mix(vec3(.79,.76,.83),vec3(1.47,1.09,.92),crop);
        grass*=.86+row*.069*engineered+.21*macro+.08*thatch;
        vec3 wild=texture2D(rawGrass,district*.176).rgb*vec3(.62,.85,.61);
        grass=mix(grass,wild,.18+.38*(1.-engineered)*rain);
        vec3 alluvium=texture2D(gravel,mids*.214).rgb;
        grass=mix(grass,alluvium,.36*worn);
        float ditch=smoothstep(.07,.38,-plot.y-.04)*(1.-smoothstep(115.,152.,d));
        grass=mix(grass,alluvium*.72,ditch*.68);
        // Widen the exposed rock on eroded cuts. A softer boundary runs
        // through the pasture rather than around a disc beneath the park.
        // A cliff has its own reflectance. Do not multiply the dark woodland
        // vertex colour into sRGB-decoded stone, particularly on cut banks.
        // Vary the exposed bedding plane with the scale of the foothills.
        float exposureMask=land*max(granite,.72*treeline);
        float strataNoise=patchNoise(vec2(mids.x*.24+mids.y*.08,plot.y*.84)+.53*peat);
        float broken=smoothstep(.22,.74,.50*strataNoise+.36*peat+.26*thatch);
        vec3 schist=mix(deposits,alluvium,.18+.21*thatch);
        vec3 cutFace=schist*vec3(.86,.84,.83)*(.52+.70*broken+.22*flake)*basinShade;
        vec3 fields=mix(diffuseColor.rgb,cutFace,exposureMask*.87);
        fields=mix(fields,grass*vec3(1.18,1.,.73),.52*(1.-granite)*(1.-treeline));
        diffuseColor.rgb=mix(grass,fields,max(land,granite*.7*(1.-engineered)));
        // Fresh gravel in the tributary and straw-coloured rough at its margins.
        float z=mids.y;
        float tributary=-61.+13.*sin(.038*z)+9.*sin(.015*z)+4.*sin(.091*z)+17.*exp(-pow(abs(z+185.)/77.,2.));
        float bank=abs(mids.x-tributary)+peat*1.7+.51*thatch;
        float reach=smoothstep(130.,167.,-z)*(1.-smoothstep(478.,590.,-z));
        float riparian=reach*(1.-smoothstep(3.,16.,bank));
        float gravelBed=reach*(1.-smoothstep(1.7,3.8,bank));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.67,.89,.76),riparian);
        diffuseColor.rgb=mix(diffuseColor.rgb,alluvium*vec3(.68,.65,.58),gravelBed*.76);
        // North-facing concavities retain snow past the tree line.
        float snowLine=218.+12.*rain+12.*peat+43.*steep;
        float snow=smoothstep(snowLine,snowLine+12.,plot.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.53,.60,.68),snow);
        vec2 coverUv=mids/1560.+.5;
        float contact=texture2D(canopyCover,coverUv).r;
        float conifer=smoothstep(.1,.78,contact);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.74,.59,.52),conifer);
        #if NUM_DIR_LIGHTS > 0
          vec3 beam=inverseTransformDirection(directionalLights[0].direction,viewMatrix);
          vec2 offset=beam.xz/max(.24,beam.y)*(4./1560.);
          float canopyMask=max(contact,texture2D(canopyCover,coverUv+offset).r);
          canopyMask=max(canopyMask,texture2D(canopyCover,coverUv+offset*2.).r*.72)*smoothstep(29.,64.,d);
        #endif
      `).replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse*=1.-canopyMask*.77;
          reflectedLight.directSpecular*=1.-canopyMask*.77;
        #endif
      `)
    }
  }
}

// Stream near scans only when the visitor is actually looking towards the
// cut. Picking in the park is restricted to buildings and the circuit, so
// visibility changes never affect hit testing. Woodland shares the layout,
// wind uniforms, material mapping and geometry decoder with the outdoor road.
function bankDetails(c,trees){
  if(c.level<2||!Object.groupBy)return
  const samples=[]
  let seed=298637
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  // Only away from the maintained apron, parking and spectator circulation.
  for(const {p:[x,,z],h} of trees){
    const r=Math.hypot(x,z)
    if(r>122 || r<84 || (Math.abs(x)<74&&z<0) || (Math.abs(x)<25&&z>0) || rand()>.66) continue
    const base=c.shoulder(x,z)
    const grade=Math.abs(c.shoulder(x+2,z)-base)+Math.abs(c.shoulder(x,z-2)-base)
    const rock=grade>.33&&base>.24
    const number=rock?1:2
    for(let i=0;i<number;i++){
      const a=rand()*6.283
      const u=x+Math.sin(a)*h*.26,v=z+Math.cos(a)*h*.26
      if (c.paved(u,v)||Math.hypot(u,v)>123)continue
      const size=rock?.87+rand()*1.14:.45+rand()*.63
      samples.push([rock?'rock_09':'fern_02',rock?0:Math.floor(rand()*4),u,c.shoulder(u,v)-size*(rock?.45:.11),v,size,a,.74+rand()*.42,.63+rand()*.48])
    }
  }
  const time={value:0}, pool=streams(c.renderer,false,'fidelity/')
  let current, frame, loading=false, failed=false
  const sources={load(path){
    return pool.load(path.startsWith('../assets/') ? assetURL(path.slice(10)):'environment/'+path)
  }}
  function clear(){
    current?.removeFromParent()
    current?.traverse(ob=>{
      if(!ob.isMesh)return
      ob.dispose?.()
      ob.material.dispose()
      ob.geometry.dispose()
      for(const value of Object.values(ob.material))if(value?.isTexture)value.dispose()
    })
    for(const path of [assetURL('r2-fern_02.glb'),'environment/rock_09.glb'])pool.forget(path)
    current=frame=undefined
  }
  let last=0
  c.groundTick=(t,camera)=>{
    time.value=t
    if(!samples.length||failed||loading)return
    const p=camera.position
    if(t-last>.3||!last){
      last=t
      const close=samples.some(([, ,x,y,z])=>(x-p.x)**2+(y-p.y)**2+(z-p.z)**2<105*105)
      if(!close&&current&&p.y>85)clear()
      if(close&&!current){
        loading=true
        current=new T.Group()
        woodland(current,sources,samples,time).then(tick=>{
          if(c.signal.aborted){clear();return}
          frame=tick
          frame(camera.position)
          c.scene.add(current)
        }).catch(()=>{
          failed=true
          clear()
        }).finally(()=>{loading=false})
      }
    }
    frame?.(p)
  }
  // Release complete loads now. A pending fetch checks the same signal
  // before attaching its geometry and disposes itself if the screen exited.
  c.signal.addEventListener('abort',()=>{if(!loading)clear()},{once:true})
}
