import * as T from 'three'
import { lamps, glazing, incident, lacquer, sheet } from '../../fidelity/optical.js'

export const bayReflection = T.ShaderChunk.envmap_physical_pars_fragment.replace(
        'vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );',
        `vec3 plane = mix(vec3(-5.3,0.,-4.21),vec3(4.44,3.55,7.58),step(vec3(0.),reflectVec));
   vec3 t=(plane-bayP)/(sign(reflectVec)*max(abs(reflectVec),vec3(.00001))+vec3(1e-8));
   float dist=max(.0,min(min(t.x,t.y),t.z));
   vec3 corrected=normalize(bayP+reflectVec*dist-vec3(0.,.92,0.));
   vec4 envMapColor = textureCubeUV(envMap,envMapRotation*normalize(mix(corrected,reflectVec,smoothstep(.22,.82,roughness))),roughness);`,
      )

// Bound per scene so receivers never retain the previous garage's texture set.
export function materialLibrary(light, noCar) {
  const rig = lamps[light]
  function vehicleMaterial(m, mobile = null) {
    const name = m.name
    if (name === 'Riviera | 2K coat') {
      // The glTF clearcoat extension already creates a Physical material.
      if (!m.isMeshPhysicalMaterial) throw Error('Missing clearcoat layer')
      m.color.setRGB(0.0012, 0.136, 0.609)
      m.roughness = 0.232
      m.metalness = 0.4
      m.clearcoat = 1
      m.clearcoatRoughness = 0.043
    }
    // The glTF sheen colour doesn't include Blender's mixing factor.
    if (name === 'Seat microsuede') {
      m.sheen = 0.32
      m.envMapIntensity = 0.32
    }
    const pane = glazing[name]
    if (pane) {
      m.transparent = true
      m.depthWrite = false
      m.metalness = 1
      m.emissive.set(0)
      m.color.setRGB(0.96, 0.98, 1)
      m.side = T.DoubleSide
      m.forceSinglePass = true
      m.roughness = pane[2]
    }
    m.customProgramCacheKey = () =>
      (mobile ? 'mobile.' : 'bay.') +
      (pane || name === 'Riviera | 2K coat' || name === 'Caliper' || name === 'Carbon ceramic'
        ? name
        : 'base')
    m.onBeforeCompile = (s) => {
      const code = bayReflection
      world(s)
      if (!mobile)
        s.fragmentShader = s.fragmentShader.replace('#include <envmap_physical_pars_fragment>', code)
      else {
        // Body masking and clearcoat noise stay in the moving vehicle frame.
        s.uniforms.localFromWorld = mobile
        s.vertexShader =
          'uniform mat4 localFromWorld;\n' +
          s.vertexShader.replace('bayP=(modelMatrix*', 'bayP=(localFromWorld*modelMatrix*')
      }
      if (name === 'Riviera | 2K coat')
        s.fragmentShader = s.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `
   #include <roughnessmap_fragment>
   vec3 flakeCoord=fract(floor(bayP*1740.)*vec3(.1151,.1323,.0827));
   float flake=fract(dot(flakeCoord,flakeCoord.yzx+32.79)*7.)-.5;
   float coverage=1.-smoothstep(.00017,.0014,length(fwidth(bayP)));
   diffuseColor.rgb*=1.+coverage*flake*.17;
   roughnessFactor+=flake*.055*coverage;
  `,
        )
      if (name === 'Riviera | 2K coat')
        s.fragmentShader = s.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>', lacquer)
      if (!pane)
        // Incident is a visibility field, not base colour. Apply it only once
        // to shaded radiance, after diffuse and specular have been evaluated.
        s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '').replace(
          '#include <opaque_fragment>',
          `
   #ifdef USE_COLOR
     // Occlusion in wheel wells and the cabin also limits incident glossy light.
     outgoingLight *= clamp(vColor.r, .12, 1.);
   #endif
   // The centre probe is in open air. Reject light arriving through the
   // vehicle itself inside the sealed wheel barrels, below the sill and in the cabin.
   vec2 hub=vec2(bayP.x<0.?-1.1998:1.21,.353);
   float barrel=(1.-smoothstep(.26,.281,length(bayP.xy-hub)))*(1.-smoothstep(.815,.914,abs(bayP.z)));
   float cabin=(1.-smoothstep(.56,.73,abs(bayP.z)))*smoothstep(.68,.95,bayP.y)
                *smoothstep(-.77,-.38,bayP.x)*(1.-smoothstep(1.05,1.56,bayP.x))*(1.-smoothstep(1.16,1.236,bayP.y));
   outgoingLight*=mix(.19,1.,smoothstep(.0,.18,bayP.y))*(1.-${name === 'Caliper' || name === 'Carbon ceramic' ? '.52' : '.83'}*barrel)*(1.-.70*cabin);
   #include <opaque_fragment>
  `,
        )
      if (pane) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', sheet(pane))
    }
    return m
  }
  function world(s) {
    s.vertexShader =
      'varying vec3 bayP;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nbayP=(modelMatrix*vec4(transformed,1.)).xyz;',
      )
    s.fragmentShader = 'varying vec3 bayP;\n' + s.fragmentShader
  }
  const surfaces = {
    Polyaspartic: ['garage_floor', 0.51, 0.28, 0.292],
    Cast: ['painted_concrete_02', 0.26, 0.54, 0.67],
    Soffit: ['worn_concrete_floor', 0.35, 0.6, 0.72],
  }
  function fittings(m, maps) {
    m.customProgramCacheKey = () => 'equipment'
    m.onBeforeCompile = (s) => {
      world(s)
      s.uniforms.plates = { value: maps.plates }
      s.uniforms.noCar = noCar
      s.fragmentShader =
        'uniform sampler2D plates;uniform bool noCar;\n' +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
   // Radiant strip under the tool rail. Integrate over its actual 2.98 x .161 m face.
   if(bayP.z < -3.1 && bayP.y<2.72 && bayP.y>.76){
    vec3 n=inverseTransformDirection(normal,viewMatrix);
    float incident=0.;
    for(int i=0;i<8;i++){
     vec3 L=vec3(-1.49+(float(i)+.5)*.3725,2.72,-3.757)-bayP;
     float rr=max(dot(L,L),.025);
     incident+=max(dot(n,L),0.)*L.y/(rr*rr);
    }
    outgoingLight+=incident*(.3725*.161/PI)*${(rig.task * 0.34).toFixed(4)}*(diffuseColor.rgb*(1.-metalnessFactor)+.068);
   }
   if(!noCar && bayP.y<.017 && abs(bayP.x)<1.04 && abs(bayP.z)<1.16){
    vec3 e=texture2D(plates,vec2(.5+bayP.x/2.08,.5-bayP.z/2.32)).rgb;
    // A downward-facing chassis shields the reflective inserts. Intersect
    // the reflected eye ray with the sill plane in metres, not a screen mask.
    vec3 n=inverseTransformDirection(normal,viewMatrix);
    vec3 ray=reflect(normalize(bayP-cameraPosition),n);
    vec2 hit=abs(bayP.xz+ray.xz*(.162-bayP.y)/max(ray.y,.001));
    float chassis=(1.-smoothstep(.72,1.08,hit.y))*(1.-smoothstep(1.35,1.98,hit.x));
    outgoingLight=(totalDiffuse+totalSpecular*(1.-.94*chassis))*clamp((exp2(e*9.)-1.)*.0475,vec3(.018),vec3(1.06));
   }
   #include <opaque_fragment>
  `,
        )
    }
  }
  function mapped(m, maps, mirror) {
    const [id, fade, strength, rough] = surfaces[m.name]
    const ground = m.name === 'Polyaspartic',
      rear = m.name === 'Cast'
    m.map = maps[id + '_Diffuse']
    m.normalMap = maps[id + '_nor_gl']
    m.roughnessMap = maps[id + '_Rough']
    m.normalScale.setScalar(strength)
    m.customProgramCacheKey = () => 'surface.' + m.name
    m.onBeforeCompile = (s) => {
      world(s)
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
    diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(map,vMapUv).rgb,${fade});`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
    float roughnessFactor=mix(${rough},texture2D(roughnessMap,vRoughnessMapUv).g,${ground ? '.35' : '.18'});`,
        )
      const atlas = ground ? 'ground' : rear ? 'rear' : 'vault'
      s.uniforms.incident = { value: maps[atlas] }
      s.fragmentShader = 'uniform sampler2D incident;\n' + s.fragmentShader
      if (ground) {
        s.uniforms.noCar = noCar
        s.uniforms.emptyFloor = { value: maps.empty }
        s.fragmentShader = 'uniform bool noCar;uniform sampler2D emptyFloor;\n' + s.fragmentShader
      }
      if (rear) {
        s.uniforms.west = { value: maps.west }
        s.uniforms.south = { value: maps.south }
        s.fragmentShader = 'uniform sampler2D west;uniform sampler2D south;\n' + s.fragmentShader
      }
      const projections = {
        ground: 'vec2((bayP.x+5.4)/10.8,(7.65-bayP.z)/11.88)',
        rear: 'vec2((bayP.x+5.36)/10.72,bayP.y/4.2)',
        vault: 'vec2((bayP.x+5.30)/9.74,(4.21+bayP.z)/11.83)',
      }
      let addition = `
   vec3 e=texture2D(incident,${projections[atlas]}).rgb;
   ${ground ? 'if(noCar)e=texture2D(emptyFloor,' + projections.ground + ').rgb;' : ''}
   bool baked=${ground || rear ? 'true' : 'bayP.y>4.18'};
   ${
     rear
       ? `
    baked=bayP.z<-4.20;
    if(bayP.x< -5.295){
     e=texture2D(west,vec2((7.62-bayP.z)/11.83,bayP.y/4.2)).rgb;
     baked=true;
    }
    if(bayP.z>7.61){
     e=texture2D(south,vec2((4.44-bayP.x)/9.74,bayP.y/4.2)).rgb;
     baked=true;
    }`
       : ''
   }
   if(baked){
    ${incident(rig, light)}
   }
  `
      if (ground && !mirror) {
        // The centre probe was captured without a car. Attenuate its glossy
        // return by the light that actually reaches each floor texel.
        addition += `
        vec3 localIrradiance = max(vec3(0.),(exp2(9.*e)-1.)/8.);
        vec3 glossy = reflectedLight.indirectSpecular;
        float g = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),5.);
        reflectedLight.indirectSpecular=min(glossy*.31, localIrradiance*(.022+.068*g));
      `
      }
      if (ground && mirror) {
        s.uniforms.polished = { value: mirror.tex }
        s.uniforms.planarVP = { value: mirror.matrix }
        s.fragmentShader = 'uniform sampler2D polished;uniform mat4 planarVP;\n' + s.fragmentShader
        addition += `
   vec4 q=planarVP*vec4(bayP,1.);
   vec2 p=q.xy/q.w*.5+.5;
   float reflectance=.04+.63*pow(1.-max(0.,dot(normal,normalize(vViewPosition))),5.);
   float level=clamp(roughnessFactor*13.4,1.4,6.);
   vec3 ref=textureLod(polished,p,level).rgb;
   reflectedLight.indirectSpecular=ref*reflectance*.68*clamp(e.r*2.7,0.,1.);
   `
      }
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_fragment_end>',
        '#include <lights_fragment_end>\n' + addition,
      )
    }
  }
  return { surfaces, vehicleMaterial, mapped, fittings, world }
}
