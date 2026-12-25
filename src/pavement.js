import { projectors, lowBeams } from './projectors.js'
import * as T from 'three'
import { length, wrap, activeTrack } from './race.js'
// The road follows a graded spline. Reflect around the tangent at the player,
// relinquishing to the distant environment where the grade is no longer valid.
export function pavement(assets) {
  const target = new T.WebGLRenderTarget(1, 1, {
    minFilter: T.LinearMipMapLinearFilter,
    generateMipmaps: true,
  })
  const mirror = new T.PerspectiveCamera()
  mirror.layers.enable(7)
  const lamps = projectors()
  const uniforms = {
    ...lamps.uniforms,
    heightField: { value: assets.asphalt_track_disp_2k },
    reflection: { value: target.texture },
    projection: { value: new T.Matrix4() },
    binder: { value: assets.aerial_asphalt_01_Diffuse },
    abrasion: { value: assets.aerial_asphalt_01_Rough },
    cracked: { value: assets.asphalt_02Diffuse },
    moisture: { value: 0 },
    dryTime: { value: 0 },
    mirrorOn: { value: 0 },
    vehicles: { value: Array.from({ length: 8 }, () => new T.Vector4()) },
    carCount: { value: 0 },
    hubs: { value: Array.from({ length: 8 }, () => new T.Vector4()) },
    rackLift: { value: 0 },
    circuit: { value: length },
    spa: { value: +(activeTrack.id === 'spa') },
  }
  const road = new T.MeshStandardMaterial({
    // Decode the scan as sRGB. Target a dry linear reflectance of
    // ~0.04 before the large-scale wear, based on a mean of 34/29/28.
    color: new T.Color(2.63, 3.18, 3.53),
    map: assets.asphalt_trackDiffuse,
    normalMap: assets.asphalt_tracknor_gl,
    roughnessMap: assets.asphalt_trackRough,
    normalScale: new T.Vector2(0.61, 0.61),
    roughness: 0.5,
  })
  road.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader =
      'varying vec3 pavementWorld; attribute vec2 groove; varying vec2 racing; uniform mat4 projection; varying vec4 projected;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
   #include <project_vertex>
   racing=groove;
   pavementWorld=(modelMatrix*vec4(transformed,1.)).xyz;
   projected = projection * modelMatrix * vec4(transformed,1.);
  `,
      )
    shader.fragmentShader =
      `
  uniform sampler2D reflection, cracked, binder, abrasion, heightField;
  varying vec2 racing;
  uniform float spa,mirrorOn,circuit,moisture,dryTime;
  uniform int carCount;
  uniform vec4 vehicles[8], hubs[8];
  varying vec3 pavementWorld;
  uniform mat4 worldToLamp;
  uniform float beamGain;
  uniform float rackLift;
  varying vec4 projected;
  float hash21(vec2 p){
   vec3 p3=fract(p.xyx*vec3(.1031,.103,.0973));
   p3+=dot(p3,p3.yzx+33.33);
   return fract((p3.x+p3.y)*p3.z);
  }
  float noise2d(vec2 p){
   vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
   return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
              mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
  }
  ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
    #include <map_fragment>
    vec2 uv0=vMapUv;
    float dist=length(vViewPosition);
    // Blend two non-commensurate aggregate scales using the same weights
    // for relief and exposed stone. Continuous UVs preserve mip derivatives.
    vec2 uvDetail=uv0*3.23;
    vec2 uvAlt=uv0*2.39+vec2(.41,.19);
    float blendRock=smoothstep(.22,.74,noise2d(uv0*1.67));
    float aggregate=mix(texture2D(map,uvDetail).g,texture2D(map,uvAlt).g,blendRock);
    float relief=mix(texture2D(heightField,uvDetail).r,texture2D(heightField,uvAlt).r,blendRock)-.816;
    float stone=texture2D(cracked,uv0*vec2(4.62,2.56)).r;
    float coarse=texture2D(cracked,uv0*vec2(1.52,1.02)).g;
    float sparkle=clamp(7.5*(stone-.152),-.52,1.)*(1.-smoothstep(4.,28.,dist));
    float grit=clamp(39.*(aggregate-.0128),-.48,.84);
    float repairs=texture2D(cracked,uv0*.58+vec2(.13,.41)).g;
    float worn=smoothstep(.15,.83,noise2d(uv0*vec2(1.7,.32)+1.));
    float low=noise2d(uv0*vec2(3.2,1.3))*.53+noise2d(uv0*8.6)*.25+noise2d(uv0*21.2)*.12+noise2d(uv0*58.)*.10;
    float x=(uv0.x-1.)*6.5;
    float s=uv0.y*6.;
    float channel=smoothstep(.95,2.25,abs(x-racing.x));
    float damp=moisture*exp(-dryTime/(78.+192.*channel));
    float water=damp*clamp(.51+.28*sin(.245*s+x*1.43)+.19*sin(.565*s-x*1.65)+.13*sin(.092*s+2.6*x),0.,1.);
    float depthMask=mix(low,water,.44)+.073*grit-.084*relief;
    float wet=damp*smoothstep(.36,.636,depthMask);
    float valley=spa*smoothstep(535.,690.,s)*(1.-smoothstep(1220.,1340.,s));
    float pool=damp*smoothstep(.555,.676,depthMask-.085*grit);
    float marbling=texture2D(cracked,uv0*vec2(2.87,.45)).r;
    float edgeDeposit=smoothstep(.75,.99,abs(x/6.5))*smoothstep(.064,.285,marbling);
    float runoff=abs(uv0.x-1.);
    float lane= smoothstep(.72,.93,runoff);
    // Two physical scales break up the repeating aggregate. Keep the
    // albedo and roughness of each photographed patch registered.
    vec2 patchUv=vec2(x,s)/15.4+vec2(.5,.31);
    vec2 resurfaced=mat2(.97,-.243,.243,.97)*patchUv*.574;
    float seamMask=smoothstep(.22,.74,noise2d(vec2(x*.29,s*.042)));
    float mixPatch=.18+.59*seamMask;
    float binderTone=mix(texture2D(binder,patchUv).g,texture2D(binder,resurfaced).g,mixPatch);
    float abrasionRough=mix(texture2D(abrasion,patchUv).r,texture2D(abrasion,resurfaced).r,mixPatch);
    float roadGrain=clamp(binderTone*7.37,.32,1.98);
    float path=x-racing.x+.115*sin(s*.064)+.18*(low-.5);
    float grooveWidth=abs(abs(path)-.815);
    float streak=noise2d(vec2(path*14.3,s*.39));
    float rubber=(1.-smoothstep(.068,.65,grooveWidth))*(.32+.34*racing.y)*(.35+.83*streak);
    rubber+=(1.-smoothstep(.72,2.1,abs(path)))*(.17+.16*racing.y);
    // Water depth is not the fraction of the surface reflecting the sky.
    // Once pores fill, more water has little effect on that fraction.
    // Use the tyre model's depth for saturation, then register local
    // roughness with the scanned binder and the two swept wheel tracks.
    float swept=(1.-smoothstep(.085,.42,grooveWidth))*(.54+.32*racing.y+.14*streak);
    float course=clamp(roadGrain-1.,-.66,.7);
    float cover=smoothstep(.03,.34,water);
    float saturated=clamp(.65+.11*cover-.12*swept-.092*course+.065*(low-.5),.3,.91);
    wet=mix(wet,damp*saturated,valley);
    // Standing water requires both supply and a local depression.
    // Average sub-pixel undulations on the crest instead of amplifying
    // the same macro-depth waves in the GGX and planar reflection terms.
    float basin=.56*low+.27*(1.-course)+.17*water-.09*relief-.09*swept;
    float footprint=fwidth(s);
    float pond=smoothstep(.735,.88,basin)*smoothstep(.19,.62,water);
    pool=mix(pool,damp*mix(.44*pond,.025,smoothstep(.35,2.4,footprint)),valley);
    vec3 surface=diffuseColor.rgb*(1.+.8*grit)*mix(.91,1.11,noise2d(uv0*vec2(230.,.8)));
    surface*=mix(1.,clamp(repairs*6.,.32,1.45),worn*.64);
    surface*=clamp(.555+2.7*coarse,.43,1.32)*(1.+sparkle*.44);
    surface*=mix(.91,1.14,smoothstep(.085,.295,marbling))*(1.-edgeDeposit*.54);
    surface*=mix(.26+.74*roadGrain,1.,smoothstep(42.,138.,dist));
    // Rubbery fragments accumulate near the track edge and small seams remain visible through standing water.
    vec2 marblePos=vec2(x*19.,s*26.);
    vec2 cell=floor(marblePos);
    float flecks=smoothstep(.82,.99,hash21(cell))*lane*(1.-smoothstep(5.,30.,dist));
    float pellet=(1.-smoothstep(.12,.34,length(fract(marblePos)-.5)))*flecks;
    float joint=abs(x-2.24+.031*noise2d(vec2(s*.34,1.)));
    float seam=(1.-smoothstep(.004,.023,joint))*(1.-smoothstep(12.,46.,dist));
    surface*=(1.-pellet*.87)*(1.-seam*.33)*(1.-.23*wet)*(1.-.64*rubber)*(.84+.43*low);
    // Dry tarmac has fine mill lines and long, quiet changes in binder colour.
    float mill=noise2d(vec2(x*56.,s*.28)+low*.4);
    float ribbon=noise2d(vec2(x*1.52,s*.017));
    float ton=dot(surface,vec3(.23,.64,.13));
    vec3 dry=mix(vec3(ton),surface,.46)*vec3(1.25,1.245,1.21);
    dry*=1.+.15*(mill-.5)+.185*(ribbon-.5)+.175*(streak-.5);
    surface=mix(dry,surface,damp);
    float sector=spa*smoothstep(625.,670.,s)*(1.-smoothstep(1240.,1280.,s));
    if(sector>0.){
      // Laid in parallel strips. The older binder along the edges is paler,
      // with narrow rubber traces on both sides of the actual racing line.
      float lateral=x+.025*noise2d(vec2(s*.3,1.));
      float joint=min(abs(lateral+2.37),abs(lateral-1.92));
      float filterWidth=max(.006,fwidth(x));
      float seam=(1.-smoothstep(.006,.013+filterWidth,joint))*.012/(.012+filterWidth);
      float streaks=noise2d(vec2((x-racing.x)*9.,s*.063));
      float tyres=1.-smoothstep(.06,.32+.1*streaks,abs(abs(x-racing.x)-.802));
      float exposure=mix(1.,1.16,smoothstep(3.1,6.,abs(x)));
      float tape=smoothstep(-2.39,-2.34,lateral)*(1.-smoothstep(1.91,1.94,lateral));
      float repair=mix(.91,1.04,noise2d(vec2(floor(.25*(lateral+2.18)),s*.021)));
      vec3 mixStone=mix(surface,vec3(ton)*vec3(1.17,1.22,1.25),.48);
      mixStone*=exposure*(1.-.49*seam-.071*tape-.15*tyres*streaks)*repair;
      surface=mix(surface,mixStone,sector);
    }
    surface*=mix(1.,.79,.95*damp*valley);
    diffuseColor.rgb=mix(surface,surface*vec3(1.23,1.12,.98),lane);
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
    #include <roughnessmap_fragment>
    float grainRough=roughnessFactor-.416+.105*relief;
    roughnessFactor=clamp(.68+.155*(1.-damp)-.322*wet+.17*grit+2.65*(abrasionRough-.775)-.083*rubber*(1.-wet)+.08*lane-.113*pool+grainRough*1.13+pellet*.19,.195,.94);
    roughnessFactor=mix(roughnessFactor,clamp(.56-.23*wet-.15*pool+.093*grit+.27*grainRough+.057*lane+.035*swept,.22,.85),damp*valley*.93);
   `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
    #include <normal_fragment_maps>
    // Finer exposed aggregate, a flatter specular lobe under standing water.
    vec2 fine=mix(texture2D(normalMap,uvDetail).xy,texture2D(normalMap,uvAlt).xy,blendRock)-.5;
    normal=normalize(normal+tbn*vec3(fine*.215,0.)*(1.-wet)*(1.-smoothstep(8.,45.,dist)));
    normal=normalize(mix(normal,nonPerturbedNormal,.56*pool));
   `,
        )
        .replace('#include <lights_fragment_begin>', lowBeams)
        .replace(
          '#include <opaque_fragment>',
          `
    if(mirrorOn>0. && dist<72.) {
     vec2 st=projected.xy/projected.w*.5+.5;
     float ripple=noise2d(vec2(x*3.4,s*23.))-.5;
     float jitter=texture2D(normalMap,uv0*2.6).r-.5+.187*ripple;
     st+=vec2(.028,.081)*(grit*.36+jitter)*mix(1.,.275,pool);
     float level=clamp(2.62-1.28*wet-1.08*pool+.038*dist,.5,4.);
     vec3 reflectCol=textureLod(reflection,st,level).rgb;
     float incidence=clamp(dot(normalize(vViewPosition),normalize(vNormal)),.0,1.);
     float fres=pow(1.-incidence,4.);
     float gloss=(.064*damp+.274*wet+.132*pool)*(.196+.804*fres);
     float weight=gloss*(1.-smoothstep(25.,72.,dist))*(1.-rubber*.56);
     outgoingLight=mix(outgoingLight,reflectCol*.91,weight);
    }
    // Aggregate flecks catch grazing light through the shallow water film.
    outgoingLight*=1.+sparkle*(.361-.21*pool);
    outgoingLight*=1.+(.16-.11*wet)*(roadGrain-1.)*(1.-smoothstep(38.,102.,dist));
    outgoingLight+=vec3(.082,.055,.039)*max(0.,sparkle)*wet;
    // A soft luminance shoulder preserves the sun's reflection without blowing out the racing line.
    float brightest=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
    outgoingLight/=1.+.267*max(0.,brightest-1.42);
    // Contact darkening under each car and a short, wet reflection of its stop lamps.
    if(dist<56.){
      for(int i=0;i<8;i++){
        if(i>=carCount)break;
        vec4 pad=vehicles[i];
        float longitudinal=mod(s-pad.y+.5*circuit,circuit)-.5*circuit;
        if(abs(longitudinal)>8.)continue;
        float a=cos(pad.z),b=sin(pad.z);
        vec2 local=mat2(a,b,-b,a)*vec2(x-pad.x,longitudinal);
        float contact=length(max(abs(local)-vec2(.77,1.84),0.));
        // The axles may sit at different distances from the body origin.
        vec4 ax=hubs[i];
        vec2 hub=mix(ax.zw,ax.xy,step(.5*(ax.y+ax.w),local.y));
        vec2 footprint=max(abs(vec2(abs(local.x),local.y)-hub)-vec2(.108,.045),0.);
        float pressure=length(footprint*vec2(1.,.77));
        float elevated=i==0?rackLift:0.;
        float tyreShade=(1.-smoothstep(.0,.235,pressure))*(1.-elevated);
        outgoingLight*=(.33+.67*smoothstep(.0,.69,contact))*(1.-.91*tyreShade);
        float tail=-local.y-2.23;
        if(tail>0. && tail<5.){
          float dx=abs(local.x)-.674+.164*grit;
          float streak=exp(-dx*dx/(.024+.036*tail)-tail*.912);
          outgoingLight+=vec3(.69,.021,.006)*streak*wet*(.183+.88*pad.w)*clamp(.68+2.6*grit,.052,1.);
        }
      }
    }
    #include <opaque_fragment>
    gl_FragColor.a=mix(1.,.22+.35*roughnessFactor,clamp(.65*wet+.58*pool,0.,1.));
   `,
        )
  }
  let elapsed = 0,
    previousQuality = -1
  function capture(renderer, scene, camera, f, q, dt) {
    uniforms.mirrorOn.value = q > 0 ? uniforms.moisture.value : 0
    if (!q || !uniforms.moisture.value) {
      previousQuality = q
      return
    }
    // Project the last wet-road capture back into world coordinates on
    // high-refresh displays. Always refresh after a resize or camera cut.
    elapsed += dt
    const w = Math.min(q === 2 ? 960 : 512, Math.floor(renderer.domElement.width * 0.61))
    const h = Math.max(1, Math.floor(w / camera.aspect))
    if (
      dt > 0 &&
      elapsed < 1 / (q === 2 ? 60 : 40) &&
      target.width === w &&
      target.height === h &&
      previousQuality === q
    )
      return
    target.setSize(w, h)
    elapsed = 0
    previousQuality = q
    const up = f.right.clone().cross(f.dir).normalize()
    const origin = camera.position.clone().sub(f.p).reflect(up).add(f.p)
    mirror.position.copy(origin)
    mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(up)
    mirror.lookAt(camera.getWorldDirection(new T.Vector3()).reflect(up).add(origin))
    mirror.aspect = camera.aspect
    mirror.fov = camera.fov
    mirror.near = 0.1
    mirror.far = 118
    mirror.updateProjectionMatrix()
    mirror.updateMatrixWorld()
    uniforms.projection.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
    // Layer 1 is reserved for surfaces which must not sample their own reflection.
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(target)
    renderer.render(scene, mirror)
    renderer.setRenderTarget(null)
    renderer.shadowMap.autoUpdate = true
  }
  function contacts(cars, wet, models, lift, sunset) {
    const s = wrap(cars[0].s, length)
    const gate =
      uniforms.spa.value * T.MathUtils.smoothstep(s, 510, 710) * (1 - T.MathUtils.smoothstep(s, 1190, 1360))
    lamps.update(cars[0], models[0], gate, sunset, wet)
    uniforms.dryTime.value = cars[0].dryTime
    uniforms.moisture.value = +wet
    // Rear camera has its own projection. Disable forward reflections during its pass.
    uniforms.mirrorOn.value = 0
    uniforms.carCount.value = cars.length
    uniforms.rackLift.value = T.MathUtils.smoothstep(lift, 0, 0.085)
    cars.forEach((car, i) => {
      uniforms.hubs.value[i].copy(models[i].footprint)
      uniforms.vehicles.value[i].set(car.x, wrap(car.s, length), car.heading, car.brake)
    })
  }
  capture.dispose = () => target.dispose()
  return { road, capture, contacts }
}
