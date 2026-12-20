import * as T from 'three'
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
  const material = new T.ShaderMaterial({
    uniforms: {
      source: { value: target.texture },
      depthMap: { value: target.depthTexture },
      clip: { value: new T.Vector2() },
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
   uniform sampler2D source,depthMap;
   uniform vec2 clip;
   uniform float ultra;
   float metres(vec2 pos){
    float z=textureLod(depthMap,pos,0.).x;
    return clip.x*clip.y/mix(clip.y,clip.x,z);
   }
   uniform float strength,t,inside;
   uniform vec2 pixel;
   uniform vec3 sunPos;
   varying vec2 coord;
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
    slopes*=1.-smoothstep(.21,.62,abs(dz));
    return max(0.,slopes.x+slopes.y-.135);
   }
   float contact(float z,float seed){
    if(z>46.||z<.14||ultra<.5)return 1.;
    float radius=clamp(.104/(pixel.y*z),1.5,18.);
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
    vec3 rgb=vec3(0.);
    for(int i=0;i<7;i++){
     vec2 offset=d*amount*strength*float(i)*.005;
     rgb+=textureLod(source,coord-offset,0.).rgb;
    }
    rgb/=7.;
    float depth=metres(coord);
    float seed=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    rgb*=contact(depth,seed);
    vec3 small=diffusion(2.4),large=diffusion(5.3);
    vec3 halo=.297*max(small-.51,0.)+.107*max(large-.25,0.);
    rgb+=halo*vec3(1.,.76,.52);
    rgb+=.031*large;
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
      rgb+=vec3(1.,.51,.205)*sunFrame*air*glow*(haze*.037+visible*(.091+.56*streak));
    }
    rgb+=vec3(.114,.056,.024)*glow*(.09+.91*air);
    rgb*=1.04-amount*.135;
    gl_FragColor=vec4(rgb,1.);
    #include <tonemapping_fragment>
    vec3 c=gl_FragColor.rgb;
    float l=dot(c,vec3(.213,.715,.072));
    c=mix(vec3(l),c,.995);
    c+=vec3(.0017,.0024,.0042)*(1.-smoothstep(0.,.26,l));
    c*=.938+.082*smoothstep(.045,.5,l);
    c*=mix(vec3(.87,.982,1.09),vec3(1.07,1.,.929),smoothstep(.018,.53,l));
    gl_FragColor.rgb=max(c,vec3(.0));
    #include <colorspace_fragment>
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy+fract(t)*17.,vec2(.06711056,.00583715))));
    gl_FragColor.rgb+=(grain-.5)*.014;
   }
  `,
  })
  pass.add(new T.Mesh(new T.PlaneGeometry(2, 2), material))
  return (scene, cam, v, q, sun, time, inside) => {
    const w = renderer.domElement.width,
      h = renderer.domElement.height
    const samples = q === 2 ? 4 : 2
    if (target.samples !== samples) {
      target.dispose()
      target.samples = samples
    }
    target.setSize(w, h)
    renderer.setRenderTarget(target)
    renderer.render(scene, cam)
    renderer.setRenderTarget(null)
    const uniforms = material.uniforms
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
    uniforms.inside.value = +inside
    uniforms.t.value = time
    renderer.render(pass, camera)
  }
}
