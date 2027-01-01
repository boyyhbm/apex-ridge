import * as T from 'three'

// Per-corner linear reflectance, roughness and metalness. Do not mix textured
// finishes, animated accents, translucent glass or lightmap receivers into it.
const coatings = [
  'thin','steel','titanium','truss','red','tool','fascia','warm','rubber',
  'white','curb','dark','hedge','floor'
]
export function coatingsFor(c) {
  const m = c.m
  const materials = new Map()
  for (const key of coatings) {
    const mat=m[key]
    if (!mat?.isMeshStandardMaterial || mat.map || mat.normalMap)continue
    materials.set(key,{linear:mat.color.toArray(),metal:mat.metalness,rough:mat.roughness})
  }
  m.coatings=materials
  m.alloys = brushed(false,c.eco)
  m.profiles = brushed(true,c.eco)
}

function brushed(profiles, eco) {
  const mat = new T.MeshStandardMaterial({vertexColors:true})
  mat.name = profiles?'Milled profiles':'Sheet and cast finishes'
  mat.stripGain = {value:1.55}
  mat.onBeforeCompile = shader => {
    shader.uniforms.stripGain=mat.stripGain
    shader.vertexShader = 'attribute vec4 _finish; varying vec4 vCoat;\n' +
      shader.vertexShader.replace('#include <color_vertex>','#include <color_vertex>\n vCoat = _finish;')
    shader.fragmentShader = 'uniform float stripGain; varying vec4 vCoat;\n' +
      shader.fragmentShader
        .replace('#include <roughnessmap_fragment>',`
          float roughnessFactor = vCoat.y;
          ${eco ? '' : `
            // Slightly rougher returns catch the glancing light.
            float rake = 1.-abs(normalize(vViewPosition).z);
            roughnessFactor = min(1., roughnessFactor+.038*rake);
          `}
        `)
        .replace('#include <metalnessmap_fragment>','float metalnessFactor = vCoat.x;')
        .replace('#include <emissivemap_fragment>', profiles ?
          'totalEmissiveRadiance += stripGain * vCoat.w * vec3(1.,.89,.76);':'')
  }
  mat.customProgramCacheKey = ()=>'coating/'+profiles+'/'+!!eco
  return mat
}

export function curtainWall(m) {
  m.metalness=.13
  m.roughness=.094
  m.opacity=.245
  m.forceSinglePass=true
  m.color.setHex(0x779298)
  m.onBeforeCompile = shader => {
    // At grazing angles a pane reflects more of the surroundings. Leave
    // normal-incidence views clear, especially when looking out of the hall.
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float mu = clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
      float grazing = pow(1.-mu,4.);
      diffuseColor.a = mix(opacity,.71,grazing);
      outgoingLight = outgoingLight*.77 + reflectedLight.indirectSpecular*.59;
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey=()=> 'campus/low-iron'
}

// Standing seams are less than one pixel wide at the overview lens. Integrate
// each reveal over the pixel footprint; raised caps remain modelled up close.
export function roofing(c) {
  const m=c.m
  m.zinc=new T.MeshStandardMaterial({color:0x89969f,roughness:.52,metalness:.39})
  m.zinc.name='Folded zinc'
  m.zinc.customProgramCacheKey=()=> 'campus/zinc'
  m.zinc.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 sheet;\n'+shader.vertexShader.replace(
      '#include <uv_vertex>','#include <uv_vertex>\n sheet=uv;')
    shader.fragmentShader='varying vec2 sheet;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float p=max(.001,fwidth(sheet.x));
      float rib=abs(fract(sheet.x+.5)-.5);
      float joint=(1.-smoothstep(.006,.011+p,rib))*min(.36,.022/p);
      float bay=floor(sheet.x);
      float tint=.94+.059*fract(bay*.3819);
      float rolled=.025*cos(sheet.x*6.28318)*cos(sheet.y*1.17);
      float detail=1.-smoothstep(.11,.79,p);
      diffuseColor.rgb*=mix(.96,tint+rolled-joint,detail);
      roughnessFactor+=detail*(.033*fract(bay*.741)-joint*.28);
    `)
  }
  m.skylight=new T.MeshStandardMaterial({color:0x486570,metalness:.39,roughness:.215,envMapIntensity:1.04})
  m.skylight.name='Laminated rooflight'
  m.basin=new T.MeshStandardMaterial({
    color:0x436a70,roughness:.19,metalness:.18,envMapIntensity:1.23
  })
  m.basin.name='Arrival basin'
  m.basin.customProgramCacheKey=()=> 'campus/water'
  m.basin.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 court;\n'+shader.vertexShader.replace(
      '#include <uv_vertex>','#include <uv_vertex>\n court=position.xz;')
    shader.fragmentShader='varying vec2 court;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      float r=length(court);
      float fade=1.-smoothstep(.034,.32,fwidth(r));
      vec2 wind=vec2(sin(court.x*8.3+2.7*sin(court.y*4.3)),sin(court.y*18.7+court.x*3.1));
      vec2 ripple=.013*wind+.021*sin(r*16.1)*court/max(.1,r);
      normal=normalize(normal+mat3(viewMatrix)*vec3(ripple.x,0.,ripple.y)*fade);
      diffuseColor.rgb*=.79+.21*(1.-smoothstep(6.6,7.88,r));
    `)
  }
}
