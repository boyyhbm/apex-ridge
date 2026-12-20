import * as T from 'three'

// Sample the panorama directly to avoid an extra cubemap conversion in the distant mountains.
export function atmosphere(scene, panorama, sun) {
  const dome = new T.Mesh(
    new T.SphereGeometry(1, 48, 32),
    new T.ShaderMaterial({
      uniforms: { sky: { value: panorama }, sun: { value: sun } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
    varying vec3 ray;
    void main(){
      ray=position;
      gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*ray,1.)).xyww;
    }`,
      fragmentShader: `
    uniform sampler2D sky;
    uniform vec3 sun;
    varying vec3 ray;
    void main(){
     vec3 rd=normalize(ray);
     vec2 st=vec2(atan(rd.z,rd.x)*.15915494+.5,asin(clamp(rd.y,-1.,1.))*.318309886+.5);
     vec3 base=texture2D(sky,st).rgb;
     float altitude=smoothstep(.04,.41,rd.y);
     float sunDot=max(0.,dot(rd,sun));
     vec3 air=mix(vec3(.195,.242,.31),vec3(.62,.42,.26),pow(sunDot,10.));
     vec3 c=mix(air,base*1.39,.55+.45*altitude);
     c+=vec3(1.,.51,.21)*(.27*pow(sunDot,13.)+.46*pow(sunDot,146.)+3.*pow(sunDot,2900.));
     c+=vec3(9.,6.,2.8)*smoothstep(.99991,.99998,sunDot);
     gl_FragColor=vec4(c,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`,
    }),
  )
  dome.frustumCulled = false
  dome.renderOrder = 10
  scene.add(dome)
}

// An incremental reflection probe for the player car. Roll through the six faces
// rather than rendering all six directions on every frame.
export function reflections(renderer, scene, hero) {
  const target = new T.WebGLCubeRenderTarget(128, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const probe = new T.CubeCamera(0.23, 68, target)
  const enabled = { value: 0 }
  hero.coat.forEach((mat, i) => {
    mat.customProgramCacheKey = () => 'polish' + i
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.nearby = { value: target.texture }
      shader.uniforms.probeOn = enabled
      shader.fragmentShader =
        'uniform samplerCube nearby; uniform float probeOn;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
    vec3 viewer=normalize(vViewPosition);
    vec3 rc=inverseTransformDirection(reflect(-viewer,normal),viewMatrix);
    vec3 coat=textureLod(nearby,rc,${[0.78, 0.42, 1.3][i]}).rgb;
    float facing=clamp(dot(viewer,normal),0.,1.);
    float fresnel=pow(1.-facing,3.);
    outgoingLight=mix(outgoingLight,coat*vec3(.95,.98,1.),probeOn*(${[0.12, 0.28, 0.053][i]}+fresnel*.47));
    #include <opaque_fragment>
   `,
        )
    }
  })
  // A matte underside closes the probe where the reflective track itself is excluded.
  const floor = new T.Mesh(new T.CircleGeometry(80, 24), new T.MeshBasicMaterial({ color: 0x28272a }))
  floor.layers.set(2)
  floor.rotation.x = -Math.PI * 0.5
  scene.add(floor)
  probe.layers.enable(2)
  let face = -1
  return (q) => {
    enabled.value = 0
    if (q !== 2 || !hero.visible) {
      face = -1
      return
    }
    probe.position.copy(hero.position)
    probe.position.y += 1.02
    floor.position.copy(hero.position)
    hero.visible = false
    renderer.shadowMap.autoUpdate = false
    if (face < 0) {
      probe.update(renderer, scene)
      face = 0
    } else {
      probe.updateMatrixWorld()
      renderer.setRenderTarget(target, face)
      renderer.render(scene, probe.children[face])
      renderer.setRenderTarget(null)
      face = (face + 1) % 6
    }
    hero.visible = true
    renderer.shadowMap.autoUpdate = true
    enabled.value = 1
  }
}
