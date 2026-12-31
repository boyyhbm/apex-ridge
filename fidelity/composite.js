import * as T from 'three'

// Resolve transparent layers in scene-linear radiance. In particular a
// reflected strip light must be attenuated *before* display compression.
export function linearComposite(renderer, lut, ev, aa) {
  if (!renderer.extensions.has('EXT_color_buffer_float')) return null
  const gl = renderer.getContext()
  const supported = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    samples: aa && supported?.includes(4) ? 4 : 0,
  })
  const screen = new T.Scene()
  const tri = new T.BufferGeometry()
  tri.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const pass = new T.Mesh(
    tri,
    new T.ShaderMaterial({
      uniforms: { frame: { value: target.texture }, look: { value: lut }, gain: { value: 2 ** ev } },
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 coord;
    void main(){coord=position.xy*.5+.5;gl_Position=vec4(position,1.);}`,
      fragmentShader: `varying vec2 coord;
    uniform sampler2D frame;
    uniform highp sampler3D look;
    uniform float gain;
    void main(){
      vec3 rgb=max(texture2D(frame,coord).rgb*gain,vec3(0.));
      vec3 p=clamp(log2(1.+rgb*4096.)/17.,0.,1.);
      gl_FragColor=vec4(texture(look,(p*47.+.5)/48.).rgb,1.);
    }`,
    }),
  )
  pass.frustumCulled = false
  screen.add(pass)
  const lens = new T.Camera()
  const draw = (scene, camera) => {
    target.setSize(renderer.domElement.width, renderer.domElement.height)
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(screen, lens)
  }
  draw.dispose = () => {
    tri.dispose()
    pass.material.dispose()
    target.dispose()
  }
  return draw
}
