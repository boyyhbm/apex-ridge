import * as T from 'three'

// Direct sun is dynamic. Each basis is a separate Cycles diffuse transport
// solve without albedo, including the occlusion of the permanent fixtures.
const balance = [
  [1.01, .834, .682, .68],
  [1.34, 1.35, 1.39, .59],
  [.72, .433, .267, .86],
  [.048, .057, .104, 1.11]
]

function receiver(m, sky, led, mixLight, finish) {
  // Standard material properties are enumerated by the park's texture
  // accountant and released when the park is dropped on entering a race.
  m.bakedWindow = sky
  m.bakedStrip = led
  m.envMapIntensity = .31
  m.normalMap = finish
  m.normalScale.setScalar(m.name === 'Concrete' ? .265 : .086)
  m.polygonOffset = true
  m.polygonOffsetFactor = -.45
  m.polygonOffsetUnits = -1
  const deck = m.name === 'Resin' || m.name === 'Terrazzo'
  const teak = m.name === 'Teak'
  m.customProgramCacheKey = () => 'studio/uv2/' + m.name
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      skyBasis: {value: sky}, ledBasis: {value: led}, roomBalance: mixLight,
    })
    shader.vertexShader = 'attribute vec2 irradianceUv; varying vec4 vSite;\n' +
      shader.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\nvSite = vec4(uv,irradianceUv);')
    shader.fragmentShader = `
      varying vec4 vSite;
      uniform sampler2D skyBasis, ledBasis;
      uniform vec4 roomBalance;
      vec3 loadLux(sampler2D field) {
        return (exp2(9.0 * texture2D(field, vSite.zw).rgb) - 1.) * 0.125;
      }
    ` + shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      vec2 uvM = vSite.xy;
      float grain = texture2D(normalMap, uvM*.247).r - .5;
      float variation = texture2D(normalMap, (uvM.yx + 1.45)*.121).g - .5;
      diffuseColor.rgb *= 1. + grain*.14 + variation*.27;
      roughnessFactor = clamp(roughnessFactor + .51*variation + .32*grain, .18, .92);
      ${deck ? `
        // A 2 mm movement joint, faded below a screen pixel.
        vec2 mortar = abs(fract(uvM / 1.2 + .5)-.5) * 1.2;
        float px = max(.0001, max(fwidth(uvM.x),fwidth(uvM.y)));
        float joint = (1.-smoothstep(.0008,.001+px,min(mortar.x,mortar.y))) * min(.58,.002/px);
        roughnessFactor = mix(roughnessFactor, .84, joint);
        diffuseColor.rgb *= 1.-joint;
      ` : ''}
      ${teak ? `
        float freq = 5.5;
        float fade = 1.-smoothstep(.014,.12,fwidth(uvM.x));
        float section = fract(uvM.x * freq);
        diffuseColor.rgb *= mix(1.,.86+.25*grain+.14*section,fade);
      ` : ''}
    `).replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      vec3 transport = loadLux(skyBasis) * roomBalance.rgb + loadLux(ledBasis) * roomBalance.w;
      // Replace the IBL / hemisphere diffuse term once. Shadows, the sun,
      // direct accents and view-dependent specular are still resolved live.
      reflectedLight.indirectDiffuse = diffuseColor.rgb * transport * (1.-metalnessFactor);
      reflectedLight.indirectSpecular *= clamp(.18 + .5*dot(transport,vec3(.2126,.7152,.0722)),.22,.81);
    `)
  }
}

export async function studio(c) {
  const loader = new T.TextureLoader()
  const mixLight = { value: new T.Vector4() }
  const sources = new Set()
  try {
    const [building,sky,led,finish] = await Promise.all([
      c.loader.loadAsync('living/media/studio.glb'),
      loader.loadAsync('living/media/studio-sky.png'),
      loader.loadAsync('living/media/studio-led.png'),
      loader.loadAsync('fidelity/painted_concrete_02_nor_gl.webp')
    ])
    if (c.signal.aborted) {
      for (const texture of [sky,led,finish]) texture.dispose()
      building.scene.traverse(o=>{o.geometry?.dispose(); o.material?.dispose()})
      return
    }
    for (const field of [sky,led]) {
      field.flipY = false
      field.colorSpace = T.NoColorSpace
      // Anisotropic lower mips can otherwise reach into an adjacent chart.
      field.generateMipmaps = false
      field.minFilter = T.LinearFilter
    }
    finish.flipY = false
    finish.repeat.set(.364,.364)
    finish.wrapS = finish.wrapT = T.RepeatWrapping
    finish.anisotropy = Math.min(1 << c.level, c.renderer.capabilities.getMaxAnisotropy())
    let receivers = 0
    building.scene.traverse(o=>{
      if(!o.isMesh)return
      const m = o.material
      if(m.name==='Frost') sources.add(m)
      if(o.geometry.attributes.uv1) {
        receivers++
        o.geometry.setAttribute('irradianceUv',o.geometry.attributes.uv1)
        receiver(m, sky, led, mixLight, finish)
      }
      o.castShadow = m.name!=='Frost'
      o.receiveShadow = o.castShadow
    })
    if(receivers!==6)throw Error('Missing architectural lightmap UVs')
    c.studioLight = period => {
      mixLight.value.fromArray(balance[period])
      for(const m of sources) m.emissiveIntensity=[2.6,1.8,3.8,5.6][period]
    }
    c.studioLight(1)
    building.scene.name='Architecture • 118 irradiance charts'
    c.scene.add(building.scene)
  } catch(e) {
    // The existing building carcasses keep the map navigable offline.
    if(!c.signal.aborted)console.warn('Unable to stream the interior layer',e)
  }
}
