import * as T from 'three'

// A is a fully dynamic control. B adds sky transfer from the actual walls and
// slabs. C adds three on-site HDR captures. All three share the same direct sun.
export function daylight(c) {
  const { scene, renderer, m, level, tex } = c
  const mode = new URLSearchParams(location.search).get('light') || 'C'
  const night = { value: 0 }
  const lit = new Set([
    m.floor,
    m.service,
    m.lining,
    m.glazing,
    m.smoked,
    m.road,
    m.apron,
    m.tiles,
    m.concrete,
    m.truss,
    m.titanium,
    m.steel,
    m.white,
    m.warm,
    m.tool,
    m.red,
    m.thin,
    m.roof,
    ...c.reflect,
  ])
  for (const mat of lit) {
    if (!tex.bounce || mode === 'A' || !mat?.isMeshStandardMaterial) continue
    const base = mat.onBeforeCompile.bind(mat), key = mat.customProgramCacheKey()
    mat.onBeforeCompile = (s, renderer) => {
      base(s, renderer)
      s.uniforms.transfer = { value: tex.bounce }
      s.uniforms.evening = night
      s.vertexShader =
        'varying vec3 site;\n' +
        s.vertexShader.replace(
          '#include <project_vertex>',
          `
     #include <project_vertex>
     vec4 coord=vec4(transformed,1.);
     #ifdef USE_INSTANCING
       coord=instanceMatrix*coord;
     #endif
     site=(modelMatrix*coord).xyz;
    `,
        )
      s.fragmentShader =
        'varying vec3 site; uniform sampler2D transfer; uniform float evening;\n' +
        s.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `
     #include <lights_fragment_end>
     vec2 skyOpen=texture2D(transfer,vec2(.5)+site.xz*vec2(1.,-1.)/144.).rg;
     float access=mix(skyOpen.r,skyOpen.g,smoothstep(3.9,5.25,site.y));
     access=mix(access,1.,max(smoothstep(7.7,9.5,site.y),smoothstep(66.,72.,max(abs(site.x),abs(site.z)))));
     reflectedLight.indirectDiffuse*=mix(.12,1.,access);
     reflectedLight.indirectSpecular*=mix(.46,1.,access);
     // Analytic luminaire rows, in the surveyed frames of each building.
     // Each bay is bounded to prevent an emitter shining through a partition.
     vec2 q=mat2(.88233,-.47063,.47063,.88233)*(site.xz-vec2(-46.35,25.3));
     vec2 r=mat2(.88699,.46178,-.46178,.88699)*(site.xz-vec2(35.,46.));
     float garage=(1.-smoothstep(15.7,16.3,abs(q.x)))*(1.-smoothstep(4.,6.,abs(q.y)));
     float gallery=(1.-smoothstep(20.,21.3,abs(r.x)))*(1.-smoothstep(4.,6.,abs(r.y)));
     float dx=abs(mod(q.x,5.4)-2.7)-1.46;
     float beam=(garage*5./(2.+dx*dx+pow(max(.01,4.24-site.y),2.))+gallery*.48)*(1.-smoothstep(4.2,5.3,site.y));
     float radius=length(site.xz-vec2(1.,0.));
     float hall=smoothstep(21.,24.,radius)*(1.-smoothstep(34.,37.,radius))*(1.-smoothstep(8.35,9.4,site.y));
     vec3 n=inverseTransformDirection(normal,viewMatrix);
     vec3 wash=vec3(1.,.86,.68)*beam*(1.+evening*1.6)+vec3(1.,.64,.32)*hall*(.25+evening*.95)*(1.-access);
     reflectedLight.directDiffuse+=diffuseColor.rgb*wash*(.42+.58*max(n.y,0.));
    `,
        )
    }
    mat.customProgramCacheKey = () => 'campus-transfer/' + key
  }
  const probes = []
  if (mode === 'C' && level >= 2 && renderer.extensions.has('EXT_color_buffer_float')) {
    // Receivers use prefiltered GGX radiance. Skip their own surfaces in
    // capture and regenerate only on solar preset changes, never on orbit.
    const studioGlass = m.glazing.clone()
    studioGlass.onBeforeCompile = m.glazing.onBeforeCompile
    studioGlass.customProgramCacheKey = m.glazing.customProgramCacheKey
    c.spaces.cars.group.traverse((o) => {
      if (o.material === m.glazing) o.material = studioGlass
    })
    for (const [x, y, z, receivers] of [
      [-2, 4.2, 14, [m.glazing, m.smoked]],
      [-44.85, 1.31, 28.1, [...c.reflect]],
    ]) {
      const rt = new T.WebGLCubeRenderTarget(level === 3 ? 128 : 64, { type: T.HalfFloatType })
      const camera = new T.CubeCamera(0.58, 3320, rt)
      camera.position.set(x, y, z)
      probes.push({ rt, camera, receivers })
    }
    const rt = new T.WebGLCubeRenderTarget(level === 3 ? 128 : 64, { type: T.HalfFloatType })
    const camera = new T.CubeCamera(0.58, 3320, rt)
    camera.position.set(40, 2.9, 55)
    probes.push({ rt, camera, receivers: [studioGlass] })
  }
  c.releaseLight = () => {
    for (const p of probes) p.rt.dispose()
  }
  return (period) => {
    night.value = c.night
    // A cold panorama uses distant sky radiance. Only refresh the closest
    // reflectors, and never capture eighteen views in a single frame.
    if (!probes.length) return
    const next = probes.filter(p=>p.period!==period &&
      p.camera.position.distanceTo(c.camera.position)<(p===probes[0]?215:87))
      .sort((a,b)=>a.camera.position.distanceTo(c.camera.position)-b.camera.position.distanceTo(c.camera.position))[0]
    if (!next) return
    const hidden = []
    const exclude = new Set(probes.flatMap((p) => p.receivers))
    scene.traverseVisible((o) => {
      if (!o.isMesh) return
      if (
        exclude.has(o.material) || o.userData.car ||
        (o.isInstancedMesh && (!o.material.alphaTest || !o.castShadow)) ||
        o.material.transparent ||
        o.geometry.attributes.position.count > 28000
      ) {
        hidden.push(o)
        o.visible = false
      }
    })
    const enabled = renderer.shadowMap.enabled
    renderer.shadowMap.enabled = false
    try {
      {
        const {rt,camera,receivers} = next
        camera.update(renderer, scene)
        for (const mat of receivers) {
          mat.envMap = rt.texture
          mat.envMapIntensity = (mat.transparent ? 1.36 : 0.8) * (1 - c.night * 0.58)
          if (next.period === undefined) mat.needsUpdate = true
        }
      }
      next.period=period
      if (next===probes[1]) c.bayProbe=next.rt.texture
    } finally {
      renderer.shadowMap.enabled = enabled
      for (const o of hidden) o.visible = true
    }
  }
}
