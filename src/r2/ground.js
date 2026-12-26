import * as T from 'three'

// Irradiance / pi for a horizontal patch. Sample the same linear, sun-clipped
// map as the environment. The Lambert leaf shaders do not receive scene.environment.
export function diffuseSky(sky, strength) {
  const { data, width, height } = sky.image
  const rgb = new T.Vector3()
  let total = 0
  for (let y = height / 2; y < height; y += 4) {
    const a = (Math.PI * (y + 0.5)) / height
    const weight = -Math.cos(a) * Math.sin(a)
    for (let x = 0; x < width; x += 4) {
      const i = 4 * (y * width + x)
      rgb.x += weight * T.DataUtils.fromHalfFloat(data[i])
      rgb.y += weight * T.DataUtils.fromHalfFloat(data[i + 1])
      rgb.z += weight * T.DataUtils.fromHalfFloat(data[i + 2])
      total += weight
    }
  }
  return rgb.multiplyScalar(strength / total)
}

// Root-level sky visibility from the actual instance matrices, independent of
// sunlight. This map never darkens the sun or the painted asphalt.
export function canopyMask(center) {
  const n = 512
  const data = new Uint8Array(n * n)
  const map = new T.DataTexture(data, n, n, T.RedFormat)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const origin = new T.Vector2(center.x - n / 2, center.z - n / 2)
  function add(p, height) {
    if (height < 1) return
    const radius = 1.1 + height * 0.53
    const u = p.x - origin.x - 0.5,
      v = p.z - origin.y - 0.5
    for (let y = Math.max(0, Math.ceil(v - radius)); y <= Math.min(n - 1, v + radius); y++)
      for (let x = Math.max(0, Math.ceil(u - radius)); x <= Math.min(n - 1, u + radius); x++) {
        const d = ((u - x) ** 2 + (v - y) ** 2) / (radius * radius)
        if (d < 1) {
          const i = n * y + x
          data[i] += Math.round((255 - data[i]) * (1 - d) ** 2 * 0.77)
        }
      }
  }
  function apply(mat, assets, bank = false) {
    mat.roughness = 0.98
    if (bank) {
      mat.map = assets.aerial_grass_rockDiffuse
      mat.customProgramCacheKey = () => 'gallery-soil'
    }
    // Separate samplers so a renderer switch cannot change Legacy's filtering.
    const scan = (texture) => {
      const t = texture.clone()
      t.anisotropy = 12
      return t
    }
    mat.map = scan(mat.map)
    const turf = scan(assets.grass_groundDiffuse)
    const soil = scan(assets.grass_path_2Diffuse)
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        buried: { value: map },
        plot: { value: origin },
        turf: { value: turf },
        soil: { value: soil },
      })
      shader.vertexShader =
        'varying vec2 lawn;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n lawn=position.xz;')
      shader.fragmentShader =
        'varying vec2 lawn; uniform sampler2D buried,turf,soil;uniform vec2 plot;\n' +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
          vec2 uvM=(lawn-plot)/float(textureSize(buried,0).x);
          float shade=texture2D(buried,uvM).r;
          vec2 rot=mat2(.8,.6,-.6,.8)*lawn;
          vec3 bank=texture2D(map,lawn*.051).rgb;
          vec3 lawnA=texture2D(turf,rot*.14).rgb;
          vec3 lawnB=texture2D(turf,lawn*.467).rgb;
          vec3 mud=texture2D(soil,rot*.376).rgb;
          float clumps=smoothstep(.03,.24,bank.g);
          float bare=${bank ? '0.' : '1.-smoothstep(.0,.032+.12*bank.r+.14*mud.r,vMapUv.x)'};
          vec3 sod=mix(lawnA,lawnB,.25+.47*clumps)*vec3(.31,.60,.37);
          sod*=.55+.81*clumps+.63*min(bank.g,.35);
          float erosion=clamp(bare*.56+.18*smoothstep(.14,.31,mud.r)+.6*shade,0.,1.);
          diffuseColor.rgb=mix(sod,mud*vec3(.46,.43,.32),erosion);
        `,
          )
          .replace(
            '#include <aomap_fragment>',
            `
          #include <aomap_fragment>
          reflectedLight.indirectDiffuse*=1.-.86*shade;
          reflectedLight.indirectSpecular*=1.-.92*shade;
        `,
          )
    }
  }
  return { add, apply }
}

// Existing outlying vegetation uses diffuse cutouts. Give it a diffuse sky
// term as well, retaining its alpha tests, original normal maps and wind.
export function lightWoodland(group, sky) {
  const materials = new Set()
  group.traverse((mesh) => {
    const m = mesh.material
    if (m?.isMeshLambertMaterial && m.alphaTest && m.map && mesh.isInstancedMesh) materials.add(m)
  })
  for (const mat of materials) {
    const original = mat.onBeforeCompile
    const key = mat.customProgramCacheKey()
    mat.customProgramCacheKey = () => key + '-sky'
    mat.onBeforeCompile = (shader, renderer) => {
      original.call(mat, shader, renderer)
      // The near crown delegates to the distant LOD material before adding its normal map.
      if (shader.uniforms.forestLight) return
      shader.uniforms.forestLight = { value: sky }
      shader.fragmentShader =
        'uniform vec3 forestLight;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
          float albedoL=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
          float leafMask=smoothstep(.02,.31,albedoL);
          vec3 foliage=mix(diffuseColor.rgb,vec3(.037,.053,.022),.23);
          outgoingLight*=.73-.30*leafMask;
          outgoingLight+=forestLight*foliage*(.77-.46*leafMask);
          #include <opaque_fragment>
        `,
        )
    }
  }
}
