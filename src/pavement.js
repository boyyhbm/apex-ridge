import * as T from 'three'
import { length, wrap } from './race.js'
// The road follows a graded spline. Reflect around the tangent at the player,
// relinquishing to the distant environment where the grade is no longer valid.
export function pavement(assets) {
  const target = new T.WebGLRenderTarget(1, 1, {
    minFilter: T.LinearMipMapLinearFilter,
    generateMipmaps: true,
  })
  const mirror = new T.PerspectiveCamera()
  const uniforms = {
    reflection: { value: target.texture },
    projection: { value: new T.Matrix4() },
    cracked: { value: assets.asphalt_02Diffuse },
    moisture: { value: 0 },
    mirrorOn: { value: 0 },
    vehicles: { value: Array.from({ length: 8 }, () => new T.Vector4()) },
    carCount: { value: 0 },
    circuit: { value: length },
  }
  const road = new T.MeshStandardMaterial({
    color: 0x9ba1a9,
    map: assets.asphalt_trackDiffuse,
    normalMap: assets.asphalt_tracknor_gl,
    roughnessMap: assets.asphalt_trackRough,
    normalScale: new T.Vector2(0.61, 0.61),
    roughness: 0.5,
  })
  road.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader =
      'uniform mat4 projection; varying vec4 projected;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
   #include <project_vertex>
   projected = projection * modelMatrix * vec4(transformed,1.);
  `,
      )
    shader.fragmentShader =
      `
  uniform sampler2D reflection, cracked;
  uniform float mirrorOn,circuit,moisture;
  uniform int carCount;
  uniform vec4 vehicles[8];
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
    float aggregate=texture2D(map,uv0*3.23).g;
    float stone=texture2D(cracked,uv0*vec2(4.62,2.56)).r;
    float coarse=texture2D(cracked,uv0*vec2(1.52,1.02)).g;
    float sparkle=clamp(7.5*(stone-.152),-.52,1.)*(1.-smoothstep(4.,28.,dist));
    float grit=clamp(7.5*(aggregate-.126),-.48,.84);
    float repairs=texture2D(cracked,uv0*.58+vec2(.13,.41)).g;
    float worn=smoothstep(.15,.83,noise2d(uv0*vec2(1.7,.32)+1.));
    float low=noise2d(uv0*vec2(3.2,1.3))*.53+noise2d(uv0*8.6)*.25+noise2d(uv0*21.2)*.12+noise2d(uv0*58.)*.10;
    float x=(uv0.x-1.)*6.5;
    float s=uv0.y*6.;
    float water=moisture*clamp(.51+.28*sin(.245*s+x*1.43)+.19*sin(.565*s-x*1.65)+.13*sin(.092*s+2.6*x),0.,1.);
    float depthMask=mix(low,water,.44)+.073*grit;
    float wet=moisture*smoothstep(.36,.636,depthMask);
    float pool=moisture*smoothstep(.555,.676,depthMask-.085*grit);
    float marbling=texture2D(cracked,uv0*vec2(2.87,.45)).r;
    float edgeDeposit=smoothstep(.75,.99,abs(x/6.5))*smoothstep(.064,.285,marbling);
    float runoff=abs(uv0.x-1.);
    float lane= smoothstep(.72,.93,runoff);
    float rubber=(1.-smoothstep(.017,.095,abs(abs(uv0.x-1.)-.13)))*(.23+.52*noise2d(uv0*vec2(66.,.48)));
    vec3 surface=diffuseColor.rgb*(1.+grit)*mix(.89,1.11,noise2d(uv0*vec2(230.,.8)));
    surface*=mix(1.,clamp(repairs*6.,.15,1.48),worn);
    surface*=clamp(.467+3.1*coarse,.35,1.38)*(1.+sparkle*.44);
    surface*=mix(.91,1.14,smoothstep(.085,.295,marbling))*(1.-edgeDeposit*.54);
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
    // Coarse, directional aggregate remains visible at grazing angles where
    // the fine stone texture has already fallen into its final mip levels.
    float patchTone=noise2d(vec2(x*.83,s*.158)+low*.44);
    float tyrePhase=x+.052*noise2d(vec2(3.2*x,.14*s))+.15*sin(.082*s);
    float darkBand=1.-smoothstep(.085,.445,abs(abs(tyrePhase)-1.04));
    float rubberLoad=smoothstep(.34,.78,noise2d(vec2(x*.55,.026*s)));
    float streak=noise2d(vec2(tyrePhase*12.,s*.43));
    float grain=noise2d(vec2(x*19.,s*13.));
    grain=mix(grain,.5,smoothstep(.036,.22,fwidth(s)));
    dry*=1.+.18*(mill-.5)+.225*(ribbon-.5)+.27*(patchTone-.5)+.19*(grain-.5);
    dry*=1.-(.05+.22*rubberLoad)*darkBand*(.35+streak);
    dry*=1.-.115*noise2d(vec2(tyrePhase*6.7,s*.114))+.105*streak;
    surface=mix(dry,surface,moisture);
    diffuseColor.rgb=mix(surface,surface*vec3(1.23,1.12,.98),lane);
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
    #include <roughnessmap_fragment>
    float grainRough=roughnessFactor-.416;
    roughnessFactor=clamp(.68+.145*(1.-moisture)-.322*wet+.22*grit+.08*lane-.113*pool+grainRough*1.13+pellet*.19,.195,.94);
   `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
    #include <normal_fragment_maps>
    // Finer exposed aggregate, a flatter specular lobe under standing water.
    vec2 fine=texture2D(normalMap,uv0*4.31).xy-.5;
    normal=normalize(normal+vec3(fine*.179,0.)*(1.-wet));
    normal=normalize(mix(normal,nonPerturbedNormal,.56*pool));
   `,
        )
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
     float gloss=(.064+.274*wet+.132*pool)*(.196+.804*fres);
     float weight=gloss*(1.-smoothstep(25.,72.,dist))*(1.-rubber*.56);
     outgoingLight=mix(outgoingLight,reflectCol*.91,weight);
    }
    // Aggregate flecks catch grazing light through the shallow water film.
    outgoingLight*=1.+sparkle*(.361-.21*pool);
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
        float pressure=length((abs(local)-vec2(.895,1.335))*vec2(1.,.68));
        outgoingLight*=(.33+.67*smoothstep(.0,.69,contact))*(.2+.8*smoothstep(.04,.31,pressure));
        float tail=-local.y-2.23;
        if(tail>0. && tail<5.){
          float dx=abs(local.x)-.674+.164*grit;
          float streak=exp(-dx*dx/(.024+.036*tail)-tail*.912);
          outgoingLight+=vec3(.69,.021,.006)*streak*wet*(.183+.88*pad.w)*clamp(.68+2.6*grit,.052,1.);
        }
      }
    }
    #include <opaque_fragment>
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
  function contacts(cars, wet) {
    uniforms.moisture.value = +wet
    // Rear camera has its own projection. Disable forward reflections during its pass.
    uniforms.mirrorOn.value = 0
    uniforms.carCount.value = cars.length
    cars.forEach((car, i) =>
      uniforms.vehicles.value[i].set(car.x, wrap(car.s, length), car.heading, car.brake),
    )
  }
  capture.dispose = () => target.dispose()
  return { road, capture, contacts }
}
