import { ShaderChunk } from 'three'

export const channels = [
  'Final Composite',
  'Geometry Only',
  'Albedo',
  'Normals',
  'Roughness',
  'Metallic',
  'Direct Lighting',
  'Indirect Lighting',
  'Shadows',
  'Reflections',
  'Depth',
]

// Reuse the game's actual material shaders, after skinning, wind, normal
// mapping, alpha test, the sector shadow cascade and the cabin apertures.
// The result is a numeric view, not a second application of tone mapping.
const probe = `
  vec3 sampleValue = vec3(0.);
  if(channelID==2) sampleValue=sRGBTransferOETF(vec4(diffuseColor.rgb,1.)).rgb;
  if(channelID==10) sampleValue=vec3(log2(1.+1./gl_FragCoord.w)/log2(421.));
  #if defined(STANDARD) || defined(LAMBERT)
    if(channelID==1){
      vec3 faceNormal=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
      sampleValue=vec3(.16+.78*max(0.,dot(faceNormal,normalize(vec3(-.44,.68,.57)))));
    }
    if(channelID==3) sampleValue=normal*.5+.5;
    #ifdef STANDARD
    if(channelID==4) sampleValue=vec3(material.roughness);
    if(channelID==5) sampleValue=vec3(metalnessFactor);
    #endif
    if(channelID==6) sampleValue=reflectedLight.directDiffuse+reflectedLight.directSpecular;
    if(channelID==7) sampleValue=reflectedLight.indirectDiffuse+reflectedLight.indirectSpecular;
    if(channelID==8) sampleValue=vec3(apexSunMask);
    if(channelID==9) sampleValue=reflectedLight.indirectSpecular;
    if(channelID==6 || channelID==7 || channelID==9)
      sampleValue=sRGBTransferOETF(vec4(sampleValue,1.)).rgb;
  #endif
  gl_FragColor=vec4(sampleValue,1.);
  return;
`
const start = ShaderChunk.lights_fragment_begin.replace(
  /directLight.color \*= (.*getShadow\( directionalShadowMap.*);/,
  'apexSunMask = $1; directLight.color *= apexSunMask;',
)

export function inspector({ renderer, scene, camera }) {
  const channel = { value: 1 },
    cache = new WeakMap()
  function instrument(m) {
    if (cache.has(m)) return cache.get(m)
    const debug = m.clone()
    debug.customProgramCacheKey = () => 'apex-diagnostic-' + m.customProgramCacheKey()
    debug.onBeforeCompile = (shader, r) => {
      m.onBeforeCompile(shader, r)
      shader.uniforms.channelID = channel
      shader.fragmentShader =
        'uniform int channelID;\n' +
        shader.fragmentShader
          .replace('void main() {', 'void main() { float apexSunMask=1.;')
          .replace('#include <lights_fragment_begin>', start)
          .replace('float farSun=sectorLight();', 'float farSun=sectorLight(); apexSunMask*=farSun;')
          .replace(
            'reflectedLight.directDiffuse*=sunlight;',
            'apexSunMask*=sunlight; reflectedLight.directDiffuse*=sunlight;',
          )
          .replace('#include <opaque_fragment>', probe)
    }
    cache.set(m, debug)
    return debug
  }
  return (id) => {
    if (!channels[id] || id === 0) throw new RangeError('Select a diagnostic channel')
    channel.value = id
    const auto = renderer.shadowMap.autoUpdate
    const saved = []
    try {
      // Only inspect surfaces. Sky, headlight flares, dust, glass and
      // bespoke screen shaders have no comparable opaque G-buffer value.
      scene.traverseVisible((o) => {
        if (!o.material || !o.layers.test(camera.layers)) return
        const m = o.material
        saved.push([o, m])
        if (
          [m]
            .flat()
            .some(
              (x) =>
                x.transparent ||
                !(x.isMeshBasicMaterial || x.isMeshLambertMaterial || x.isMeshStandardMaterial),
            )
        ) {
          o.visible = false
        } else o.material = Array.isArray(m) ? m.map(instrument) : instrument(m)
      })
      renderer.shadowMap.autoUpdate = false
      renderer.render(scene, camera)
    } finally {
      renderer.shadowMap.autoUpdate = auto
      for (const [o, m] of saved) {
        o.visible = true
        o.material = m
      }
    }
  }
}
