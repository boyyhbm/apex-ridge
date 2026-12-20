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

// Ultra mode samples along the direction of travel, leaving the central car and HUD sharp.
export function speedPass(renderer) {
  const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 })
  const pass = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const material = new T.ShaderMaterial({
    uniforms: { source: { value: target.texture }, strength: { value: 0 } },
    vertexShader: `
   varying vec2 coord;
   void main(){coord=uv; gl_Position=vec4(position.xy,0.,1.);}
  `,
    fragmentShader: `
   uniform sampler2D source;
   uniform float strength;
   varying vec2 coord;
   void main(){
    vec2 d=coord-vec2(.5,.57);
    float amount=smoothstep(.22,.6,length(d*vec2(1.3,.77)));
    vec3 rgb=vec3(0.);
    for(int i=0;i<7;i++){
     vec2 offset=d*amount*strength*float(i)*.005;
     rgb+=texture2D(source,coord-offset).rgb;
    }
    gl_FragColor=vec4(rgb/7.,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }
  `,
  })
  pass.add(new T.Mesh(new T.PlaneGeometry(2, 2), material))
  return (scene, cam, v) => {
    target.setSize(renderer.domElement.width, renderer.domElement.height)
    renderer.setRenderTarget(target)
    renderer.render(scene, cam)
    renderer.setRenderTarget(null)
    material.uniforms.strength.value = Math.max(0, (v - 15) / 45)
    renderer.render(pass, camera)
  }
}
