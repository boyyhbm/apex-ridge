import { sectorOptics } from './spa.js'
import { rainShader } from './rain.js'
import { temporalResolve } from './temporal.js'
import { wheelShader, wheelExposure } from './exposure.js'
import * as T from 'three'
import { driverOptics, shutterShader } from './optics.js'
import { frame } from './race.js'

// Two short tyre trails per sample. Reuse slots so long races don't grow the scene.
export function skidMarks(scene) {
  const n = 440
  const geo = new T.BufferGeometry(),
    verts = new Float32Array(n * 36)
  geo.setAttribute('position', new T.BufferAttribute(verts, 3).setUsage(T.DynamicDrawUsage))
  const material = new T.MeshBasicMaterial({
    color: 0x100f10,
    transparent: true,
    opacity: 0.43,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const mesh = new T.Mesh(geo, material)
  mesh.frustumCulled = false
  scene.add(mesh)
  let last = null,
    index = 0,
    startTime = -1
  return (race) => {
    const c = race.me
    if (race.time < startTime) {
      verts.fill(0)
      geo.attributes.position.needsUpdate = true
      last = null
    }
    startTime = race.time
    if (c.v < 6 || Math.abs(c.x) > 6.1 || (c.brake < 0.84 && c.slip < 0.33)) {
      last = null
      return
    }
    if (last && c.s - last.s < 0.42) return
    const road = frame(c.s - 1.42)
    const edges = [-1.01, -0.79, 0.79, 1.01].map((x) => road.at(c.x + x, 0.019))
    if (last && c.s - last.s < 6) {
      let j = index * 36
      for (const k of [0, 2]) {
        for (const v of [
          last.edges[k],
          last.edges[k + 1],
          edges[k],
          last.edges[k + 1],
          edges[k + 1],
          edges[k],
        ]) {
          v.toArray(verts, j)
          j += 3
        }
      }
      index = (index + 1) % n
      geo.attributes.position.needsUpdate = true
    }
    last = { s: c.s, edges }
  }
}

// Linear HDR pipeline with a mip pyramid for diffusion, a subtle shoulder and split toning.
export function speedPass(renderer) {
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    samples: 4,
    minFilter: T.LinearMipMapLinearFilter,
    generateMipmaps: true,
  })
  const pass = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const temporal = temporalResolve(renderer)
  const optics = driverOptics()
  const wheels = wheelExposure()
  const travel = new T.Vector3(),
    orient = new T.Quaternion()
  const material = new T.ShaderMaterial({
    uniforms: {
      ...optics.uniforms,
      toPane: { value: new T.Matrix4() },
      water: { value: 0 },
      airspeed: { value: 0 },
      paneFit: { value: 0 },
      ...wheels.uniforms,
      projection: { value: new T.Vector2() },
      orbitFocus: { value: 0 },
      irisSize: { value: 0 },
      travel: { value: new T.Vector3() },
      source: { value: target.texture },
      exposure: { value: null },
      depthMap: { value: target.depthTexture },
      lens: { value: new T.Vector3() },
      clip: { value: new T.Vector2() },
      plain: { value: 0 },
      ultra: { value: 0 },
      strength: { value: 0 },
      inside: { value: 0 },
      pixel: { value: new T.Vector2() },
      sunPos: { value: new T.Vector3() },
      t: { value: 0 },
    },
    vertexShader: `
   varying vec2 coord;
   void main(){coord=uv; gl_Position=vec4(position.xy,0.,1.);}
  `,
    fragmentShader: `
   uniform sampler2D source,depthMap,exposure;
   uniform vec2 clip;
   uniform vec3 lens;
   uniform float ultra,plain,irisSize;
   float metres(vec2 pos){
    float z=textureLod(depthMap,pos,0.).x;
    return clip.x*clip.y/mix(clip.y,clip.x,z);
   }
   uniform float strength,t,inside;
   uniform vec2 pixel;
   uniform vec3 sunPos;
   varying vec2 coord;
   ${shutterShader}
   ${wheelShader}
   ${rainShader}
   uniform float orbitFocus;
   uniform vec3 travel;
   vec3 diffusion(float level){
     vec2 r=pixel*exp2(level)*.45;
     vec3 c=textureLod(source,coord+r,level).rgb+textureLod(source,coord-r,level).rgb;
     r.x*=-1.;
     c+=textureLod(source,coord+r,level).rgb+textureLod(source,coord-r,level).rgb;
     return c*.25;
   }
   // Paired depth slopes reject flat surfaces, including the road on steep grades.
   float crease(float z,vec2 offset,float reach) {
    vec2 dz=z-vec2(metres(coord+offset),metres(coord-offset));
    vec2 slopes=dz*inversesqrt(dz*dz+reach*reach);
    float cutoff=inside>.5&&z<1.38?.125:1.;
    slopes*=1.-smoothstep(.21*cutoff,.62*cutoff,abs(dz));
    return max(0.,slopes.x+slopes.y-.135);
   }
   float contact(float z,float seed){
    if(z>46.||z<.14||ultra<.5)return 1.;
    float radius=clamp((inside>.5&&z<1.38?.0075:.104)/(pixel.y*z),1.5,18.);
    float reach=z*pixel.y*radius;
    float a=seed*1.571;
    vec2 axis=vec2(cos(a),sin(a))*radius;
    vec2 crossAxis=vec2(-axis.y,axis.x);
    float shadow=crease(z,pixel*axis,reach)+crease(z,pixel*crossAxis,reach);
    shadow+=crease(z,pixel*(axis+crossAxis)*.294,reach*.415);
    shadow+=crease(z,pixel*(axis-crossAxis)*.294,reach*.415);
    return 1.-min(.46,shadow*.139)*(1.-smoothstep(24.,46.,z));
   }
   void main(){
    vec2 d=coord-vec2(.5,.57);
    float amount=smoothstep(.22,.62,length(d*vec2(1.3,.77)));
    amount*=mix(1.,smoothstep(.42,.58,coord.y)*(1.-smoothstep(.68,.77,coord.y)),inside);
    float depth=metres(coord);
    if(plain>.5){
     vec3 linearFrame=textureLod(source,coord,0.).rgb;
     if(water>.5)linearFrame=glassWater(linearFrame,depth);
     gl_FragColor=vec4(linearFrame*texture2D(exposure,vec2(.5)).r,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
     return;
    }
    float seed=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec3 rgb=vec3(0.);
    if(lens.z>0.||orbitFocus>0.) {
      // Pan exposure in image coordinates. The focused car stays sharp.
      float focus=max(orbitFocus,lens.z);
      float plane=abs(depth-focus);
      float object=smoothstep(2.35,4.7,plane);
      // Focus on the bodywork. A tracking camera translates with the
      // car, so the apparent background motion falls off with distance.
      float radius=irisSize;
      float coc=radius*min(1.27,abs(1.-focus/max(.4,depth)))*object;
      vec2 pan=lens.xy;
      if(orbitFocus>0.){
        vec2 shift=travel.xy/projection+travel.z*(coord-.5);
        pan=clamp(shift/max(1.,depth),vec2(-.063),vec2(.063));
      }
      vec2 iris=vec2(cos(seed*6.28),sin(seed*6.28));
      float total=0.;
      for(int i=0;i<15;i++){
        float f=(float(i)+seed)/15.;
        vec2 st=coord+pan*object*(f-.5)+pixel*iris*sqrt(f)*coc;
        float z=metres(st);
        float weight=mix(1.,smoothstep(1.4,2.6,abs(z-focus)),object);
        rgb+=textureLod(source,st,0.).rgb*weight;
        total+=weight;
        iris=mat2(-.737,.675,-.675,-.737)*iris;
      }
      rgb/=max(.1,total);
    }else if(inside>.5||ultra>.5){
      rgb=expose(depth,seed);
    }else{
      // Depth-aware shutter. Keep nearby trim and instrument graphics readable.
      float movement=amount*strength*smoothstep(1.4,5.,depth)*(1.-smoothstep(26.,95.,depth));
      for(int i=0;i<7;i++){
        vec2 offset=d*movement*(float(i)-3.)*.0041;
        rgb+=textureLod(source,coord-offset,0.).rgb;
      }
      rgb/=7.;
    }
    rgb=rimExposure(depth,seed,rgb);
    rgb*=contact(depth,seed);
    vec3 small=diffusion(2.4),large=diffusion(5.3);
    vec3 halo=.111*max(small-1.08,0.)+.04*max(large-.91,0.);
    rgb+=halo*vec3(1.,.76,.52);
    rgb+=.013*large;
    vec2 focal=(coord-sunPos.xy)*vec2(pixel.y/pixel.x,1.);
    float glow=exp(-length(focal)*3.1)*sunPos.z;
    // Shadowed rays in the mountain haze. Foreground trim blocks the light.
    float air=smoothstep(.55,4.,depth)*(.28+.72*smoothstep(3.,21.,depth));
    vec2 edge=min(sunPos.xy,1.-sunPos.xy);
    float sunFrame=smoothstep(-.095,.035,min(edge.x,edge.y));
    if(glow>.012 && sunFrame>0. && air>.0) {
      float haze=0.;
      for(int i=0;i<14;i++){
       float k=(float(i)+seed)/14.;
       float sampleZ=metres(mix(coord,sunPos.xy,.89*k));
       haze+=smoothstep(64.,181.,sampleZ)*(1.-k*.68);
      }
      float visible=smoothstep(220.,355.,metres(sunPos.xy));
      float streak=exp(-abs(focal.y)*205.)*exp(-abs(focal.x)*4.7);
      rgb+=vec3(1.,.51,.205)*sunFrame*air*glow*(haze*.024+visible*(.07+.33*streak));
    }
    rgb+=vec3(.085,.049,.021)*glow*(.09+.91*air);
    rgb*=1.035-amount*.104;
    if(water>.5)rgb=glassWater(rgb,depth);
    rgb*=texture2D(exposure,vec2(.5)).r;
    if(inside>.5){
      float clear=smoothstep(1.34,2.72,depth);
      float radius=dot(coord-.5,coord-.5);
      // Gentle highlight diffusion and optical falloff near the corners.
      vec3 scatter=.021*large+.045*max(small-.67,0.);
      rgb+=vec3(.95,.91,.85)*scatter*mix(.36,1.,clear);
      rgb*=(1.-.49*radius)*mix(1.29,1.,clear);
      rgb*=mix(vec3(1.035,1.,.971),vec3(1.008,1.,1.012),clear);
    }
    // Roll the hottest portion of the sky into the response curve without
    // flattening the sun disc, or pushing the tarmac into the white point.
    float brightest=max(rgb.r,max(rgb.g,rgb.b));
    float high=max(0.,brightest-1.08);
    rgb*= (1.+.037*high)/(1.+.124*high);
    gl_FragColor=vec4(rgb,1.);
    #include <tonemapping_fragment>
    vec3 c=gl_FragColor.rgb;
    float l=dot(c,vec3(.213,.715,.072));
    c=mix(vec3(l),c,.935);
    c+=vec3(.0017,.0024,.0042)*(1.-smoothstep(0.,.26,l));
    c*=.938+.082*smoothstep(.045,.5,l);
    c*=mix(vec3(.94,.991,1.06),vec3(1.025,1.,.969),smoothstep(.018,.53,l));
    if(inside>.5) {
      float mid=smoothstep(.032,.39,l);
      c*=.948+.104*mid;
      c=mix(c,vec3(l),.044);
    }
    gl_FragColor.rgb=max(c,vec3(.0));
    #include <colorspace_fragment>
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy+fract(t)*17.,vec2(.06711056,.00583715))));
    gl_FragColor.rgb+=(grain-.5)*.006;
   }
  `,
  })
  pass.add(new T.Mesh(new T.PlaneGeometry(2, 2), material))
  return (scene, cam, v, q, sun, time, inside, lens, race, cars, orbitFocus, mode, dt, cabin) => {
    const w = renderer.domElement.width,
      h = renderer.domElement.height
    const samples = q === 2 ? 4 : 2
    if (target.samples !== samples) {
      target.dispose()
      target.samples = samples
    }
    target.setSize(w, h)
    const resolved = temporal(scene, cam, target, cars[0], mode, inside, dt)
    const uniforms = material.uniforms
    uniforms.plain.value = +!!race.plain
    uniforms.source.value = resolved.source
    uniforms.exposure.value = resolved.exposure
    wheels.update(cam, cars[0], race.me, inside)
    const m = cam.projectionMatrix.elements
    uniforms.projection.value.set(2 / m[0], 2 / m[5])
    uniforms.orbitFocus.value = orbitFocus
    // Thin lens on Three's 35 mm film gate. Convert focus to mm and
    // the circle of confusion at infinity to a screen-space radius.
    const focalLength = cam.getFocalLength()
    const focusMm = (orbitFocus || lens?.focus || 0) * 1000
    const fStop = orbitFocus ? 3.5 : 5.6
    uniforms.irisSize.value =
      focusMm > focalLength
        ? Math.min(
            h * 0.003,
            (h * 0.5 * focalLength * focalLength) / (cam.getFilmHeight() * fStop * (focusMm - focalLength)),
          )
        : 0
    if (orbitFocus) {
      const car = race.me,
        here = frame(car.s)
      const velocity = Math.sqrt(Math.max(0, car.v ** 2 - car.dx ** 2)) * (car.backward ? -1 : 1)
      travel.copy(here.dir).multiplyScalar(velocity).addScaledVector(here.right, car.dx)
      uniforms.travel.value
        .copy(travel.applyQuaternion(orient.copy(cam.quaternion).invert()))
        .multiplyScalar(1 / 144)
    }
    uniforms.lens.value.set(lens?.panX || 0, lens?.panY || 0, lens?.focus || 0)
    uniforms.clip.value.set(cam.near, cam.far)
    uniforms.ultra.value = +(q === 2)
    uniforms.strength.value = Math.max(0, (v - 15) / 45)
    uniforms.pixel.value.set(1 / w, 1 / h)
    const pos = sun.clone().add(cam.position).project(cam)
    uniforms.sunPos.value.set(
      0.5 + 0.5 * pos.x,
      0.5 + 0.5 * pos.y,
      Math.max(0, cam.getWorldDirection(new T.Vector3()).dot(sun)) ** 5,
    )
    optics.update(cam, time, race, cars, !dt)
    uniforms.water.value = +(inside && race.wet && !race.drying)
    uniforms.paneFit.value = sectorOptics(race.me, race.model)
    uniforms.airspeed.value = Math.min(1, Math.abs(v) / 49)
    if (inside) uniforms.toPane.value.copy(cabin).invert()
    uniforms.inside.value = +inside
    uniforms.t.value = time
    renderer.render(pass, camera)
  }
}
