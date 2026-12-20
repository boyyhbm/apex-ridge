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
    samples: 4,
    minFilter: T.LinearMipMapLinearFilter,
    generateMipmaps: true,
  })
  const pass = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const material = new T.ShaderMaterial({
    uniforms: {
      source: { value: target.texture },
      strength: { value: 0 },
      pixel: { value: new T.Vector2() },
      sunPos: { value: new T.Vector3() },
      t: { value: 0 },
    },
    vertexShader: `
   varying vec2 coord;
   void main(){coord=uv; gl_Position=vec4(position.xy,0.,1.);}
  `,
    fragmentShader: `
   uniform sampler2D source;
   uniform float strength,t;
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
   void main(){
    vec2 d=coord-vec2(.5,.57);
    float amount=smoothstep(.22,.62,length(d*vec2(1.3,.77)));
    vec3 rgb=vec3(0.);
    for(int i=0;i<7;i++){
     vec2 offset=d*amount*strength*float(i)*.005;
     rgb+=textureLod(source,coord-offset,0.).rgb;
    }
    rgb/=7.;
    vec3 small=diffusion(2.4),large=diffusion(5.3);
    vec3 halo=.36*max(small-.52,0.)+.135*max(large-.24,0.);
    rgb+=halo*vec3(1.,.76,.52);
    rgb+=.041*large;
    vec2 focal=(coord-sunPos.xy)*vec2(pixel.y/pixel.x,1.);
    float glow=exp(-length(focal)*3.1)*sunPos.z;
    rgb+=vec3(.25,.113,.039)*glow;
    rgb*=1.04-amount*.135;
    gl_FragColor=vec4(rgb,1.);
    #include <tonemapping_fragment>
    vec3 c=gl_FragColor.rgb;
    float l=dot(c,vec3(.213,.715,.072));
    c=mix(vec3(l),c,.917);
    c*=mix(vec3(.87,.982,1.09),vec3(1.07,1.,.929),smoothstep(.018,.53,l));
    gl_FragColor.rgb=max(c,vec3(.0));
    #include <colorspace_fragment>
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy+fract(t)*17.,vec2(.06711056,.00583715))));
    gl_FragColor.rgb+=(grain-.5)*.014;
   }
  `,
  })
  pass.add(new T.Mesh(new T.PlaneGeometry(2, 2), material))
  return (scene, cam, v, q, sun, time) => {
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
    uniforms.strength.value = Math.max(0, (v - 15) / 45)
    uniforms.pixel.value.set(1 / w, 1 / h)
    const pos = sun.clone().add(cam.position).project(cam)
    uniforms.sunPos.value.set(
      0.5 + 0.5 * pos.x,
      0.5 + 0.5 * pos.y,
      Math.max(0, cam.getWorldDirection(new T.Vector3()).dot(sun)) ** 5,
    )
    uniforms.t.value = time
    renderer.render(pass, camera)
  }
}
