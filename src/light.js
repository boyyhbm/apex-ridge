import { skyLight } from './sky-light.js'
import * as T from 'three'

// Sample the panorama directly to avoid an extra cubemap conversion in the distant mountains.
export function atmosphere(scene, panorama, sun, rock, clouds, landscape) {
  const dome = new T.Mesh(
    new T.SphereGeometry(1, 48, 32),
    new T.ShaderMaterial({
      uniforms: {
        cloudOffset: { value: 0 },
        scattering: { value: skyLight() },
        clouds: { value: clouds },
        dusk: { value: -1 },
        overcast: { value: 0 },
        landscape: { value: landscape },
        hills: { value: -1 },
        ridges: { value: rock },
        sky: { value: panorama },
        sun: { value: sun },
      },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
    varying vec3 ray;
    void main(){
      ray=position;
      gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*ray,1.)).xyww;
    }`,
      fragmentShader: `
    uniform sampler2D sky,ridges,clouds,landscape,scattering;
    uniform float hills,dusk,overcast,cloudOffset;
    uniform vec3 sun;
    varying vec3 ray;
    void main(){
     vec3 rd=normalize(ray);
     vec2 st=vec2(atan(rd.z,rd.x)*.15915494+.5,asin(clamp(rd.y,-1.,1.))*.318309886+.5);
     float sunDot=max(0.,dot(rd,sun));
     vec3 air=mix(vec3(.348,.449,.584),vec3(.72,.71,.67),pow(sunDot,10.));
     // Belfast Sunset panorama. Keep the brightest cloud behind the
     // directional light and retain the same terrain mask at both times.
     vec2 eveningUV=vec2(st.x+.3135,.502+.232*asin(clamp(rd.y,0.,1.)));
     vec3 evening=texture2D(clouds,eveningUV).rgb;
     evening=pow(max(evening,vec3(0.)),vec3(1.34))*vec3(1.57,1.44,1.43);
     evening+=vec3(.39,.169,.059)*pow(sunDot,10.);
     if(dusk>.5)air=mix(vec3(.422,.354,.342),vec3(.86,.566,.303),pow(sunDot,6.));
     // Integrated air columns from the horizon to the zenith. Apply the
     // angular Rayleigh and Henyey-Greenstein phase functions per view ray.
     float mu=clamp(dot(rd,sun),-1.,1.);
     vec4 column=texture2D(scattering,vec2(sqrt(max(0.,rd.y)),.25+.5*dusk));
     float aerosol=.36*pow(max(.04,1.64-1.6*mu),-1.5);
     vec3 hazeColour=mix(vec3(1.,.945,.84),vec3(1.,.57,.29),dusk);
     vec3 skylight=column.rgb*(.75/1.55)*(1.+mu*mu)+column.a*.2*aerosol*hazeColour;
     skylight*=mix(vec3(1.09,1.27,1.72),vec3(1.12,.92,.89),dusk);
     air=mix(air,skylight,.45);
     vec3 c;
     if(hills<0.){
     // Combine the alpine horizon with a high resolution photographic cloud layer.
     vec2 skyUv=vec2(st.x+.251,min(.999,.515+.463*asin(clamp(rd.y,0.,1.))));
     vec3 cloud=texture2D(clouds,skyUv).rgb;
     st.y+=.045*max(0.,rd.y);
     vec3 rock=texture2D(ridges,vec2(st.x*14.,st.y*8.+st.x*5.)).rgb;
     // Add rock micro-detail only in the darker, high-contrast portions of the peaks.
     vec3 base=texture2D(sky,st).rgb;
     float ridge=smoothstep(.03,.095,rd.y)*(1.-smoothstep(.41,.64,rd.y))
       *(1.-smoothstep(.21,.51,base.r))*smoothstep(.0,.04,base.b-base.r);
     vec2 offset=(rock.rg-.24)*vec2(.0013,.0023);
     vec3 sharp=texture2D(sky,st+offset).rgb*(.85+.82*rock.g);
     base=mix(base,sharp,ridge*.82);
     // Restore detail on the distant peaks while retaining haze in the valley.
     vec3 blurred=textureLod(sky,st,2.).rgb;
     base=max(vec3(.0),base+.39*(base-blurred));
     float altitude=smoothstep(.04,.41,rd.y);
     c=mix(air,base*1.13,.53+.47*altitude);
     vec3 haze=mix(vec3(.27,.335,.436),vec3(.62,.425,.24),pow(sunDot,10.));
     c=mix(c,haze,.15*(1.-smoothstep(.095,.4,rd.y)));
     float skyMix=smoothstep(.15,.42,rd.y);
     skyMix*=smoothstep(.13,.41,base.r)+smoothstep(.22,.485,rd.y);
     vec3 afternoon=cloud*mix(vec3(1.03,1.14,1.24),vec3(1.46,1.4,1.28),pow(sunDot,5.));
     c=mix(c,mix(afternoon,evening,dusk),clamp(skyMix,0.,1.));
     c*=1.+(1.-dusk)*.69*(cloud.g-.42)*smoothstep(.16,.33,rd.y);
     }else{
       // A photographic horizon band with atmospheric perspective. Keep the
       // sky luminance and highlights locked to the directional light.
       float y=clamp(.489+rd.y*.2546/max(hills,.037),.005,.995);
       vec3 trees=texture2D(landscape,vec2(st.x+.247,y)).rgb;
       vec3 skyColour=texture2D(clouds,vec2(st.x+.251+cloudOffset,min(.999,.516+.463*asin(clamp(rd.y,0.,1.))))).rgb;
       float skyMask=smoothstep(.215,.535,trees.b)*smoothstep(.396,.52,y);
       vec3 hill=mix(trees*vec3(.69,.85,.82),air,.43+.25*pow(sunDot,10.));
       skyColour=mix(air*1.38,skyColour*vec3(1.45,1.54,1.72),smoothstep(.008,.123,rd.y));
       skyColour=mix(skyColour,evening,dusk);
       if(overcast>.5){
         skyColour=texture2D(clouds,vec2(fract(st.x+.251),max(.5,st.y))).rgb*mix(vec3(.92,.97,1.04),vec3(.32,.414,.57),dusk);
         hill=mix(trees*vec3(.39,.48,.56),skyColour,.23);
       }
       c=mix(hill,skyColour,max(skyMask,smoothstep(.75,.966,y)));
     }
     if(overcast<.5){
     float cloudEdge=smoothstep(.018,.19,rd.y)*(1.-smoothstep(.42,.91,c.g));
     c=mix(c,skylight,.245*cloudEdge);
     c+=vec3(1.,.86,.68)*(.092*pow(sunDot,13.)+.29*pow(sunDot,146.)+2.6*pow(sunDot,2900.));
     c+=vec3(9.,8.,6.8)*smoothstep(.99991,.99998,sunDot);
     if(dusk>.5)c+=vec3(1.,.488,.147)*(.26*pow(sunDot,42.)+.89*pow(sunDot,247.)+5.*pow(sunDot,1341.));
     }
     gl_FragColor=vec4(c,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`,
    }),
  )
  dome.frustumCulled = false
  dome.renderOrder = 10
  scene.add(dome)
  return dome.material.uniforms
}

// A rolling probe at roof height. The player sees nearby cars in the paint.
// Disconnect the cube sampler while rendering its faces to avoid GPU feedback.
export function reflections(renderer, scene, cars) {
  const target = new T.WebGLCubeRenderTarget(256, {
    // Keep the sun and bright panels above 1.0 until the final film pass.
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const probe = new T.CubeCamera(0.23, 68, target)
  const enabled = { value: 0 }
  const nearby = { value: null }
  const rain = { value: 0 }
  const centre = { value: probe.position }
  const trackUp = { value: new T.Vector3(0, 1, 0) }
  const configured = new WeakSet()
  function configure(hero) {
    if (configured.has(hero)) return
    configured.add(hero)
    hero.coat.forEach((mat, i) => {
      const finish = mat.onBeforeCompile
      mat.needsUpdate = true
      mat.customProgramCacheKey = () => 'polish' + i + '-' + hero.model
      mat.onBeforeCompile = (shader) => {
        finish(shader)
        shader.uniforms.rain = rain
        shader.uniforms.nearby = nearby
        shader.uniforms.probeOn = enabled
        shader.uniforms.probeCentre = centre
        shader.uniforms.trackUp = trackUp
        shader.vertexShader =
          'varying vec3 panelPosition;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n panelPosition=position;',
          )
        shader.fragmentShader =
          'varying vec3 panelPosition; uniform samplerCube nearby; uniform float probeOn,rain; uniform vec3 probeCentre,trackUp;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
    vec3 intact=outgoingLight;
    vec3 viewer=normalize(vViewPosition);
    ${
      i === 0
        ? `
     // Fine metallic flake in the base coat, below the smooth clear coat.
     vec3 p=fract(panelPosition*vec3(71.542,84.234,90.23));
     p+=dot(p,p.zyx+27.4);
     float fleck=fract((p.x+p.z)*p.y);
     outgoingLight*=1.+.085*(fleck-.5)*(1.-smoothstep(5.,16.,length(vViewPosition)));
    `
        : ''
    }
    ${
      i === 2
        ? `
     vec2 thread=(panelPosition.xy+panelPosition.zz*vec2(.42,.91))*154.;
     float weave=sin(thread.x+thread.y)*cos(thread.x-thread.y);
     outgoingLight*=1.+.19*weave*(1.-smoothstep(.5,3.,length(fwidth(thread))));
    `
        : ''
    }
    vec3 clearNormal=normal;
    #ifdef USE_CLEARCOAT
      // Slight orange peel on the lacquer only. Filter at the projected paint footprint.
      vec2 ripple=vec2(panelPosition.x+.57*panelPosition.y,panelPosition.z-.75*panelPosition.y)*458.;
      vec2 peel=sin(ripple+sin(ripple.yx*.72));
      clearNormal=normalize(clearcoatNormal+vec3(peel*.0042,0.)*(1.-smoothstep(.6,3.,length(fwidth(ripple)))));
    #endif
    // A distribution of small beads fixed to the skin of a wet car.
    // Fade their normals out before the pattern becomes subpixel.
    vec2 grid=(panelPosition.xy+panelPosition.zz*vec2(.51,-.82))*62.;
    float footprint=length(fwidth(grid));
    float coverageBead=0.;
    if(rain>.001){
      vec2 h=fract(floor(grid)*vec2(.417,.821));
      h=fract((h.xy+dot(h,h.yx+31.7))*h.yx);
      vec2 bead=fract(grid)-.23-.54*h;
      coverageBead=(1.-smoothstep(.064,.221,length(bead)))*rain*(1.-smoothstep(.19,.81,footprint));
      clearNormal=normalize(clearNormal+vec3(bead*1.35*coverageBead,0.));
    }
    vec3 rc=inverseTransformDirection(reflect(-viewer,clearNormal),viewMatrix);
    // Intersect the reflected ray with the track plane in world space.
    // The local horizon then follows the road grade, even over a crest.
    vec3 dp=cameraPosition-probeCentre-inverseTransformDirection(viewer,viewMatrix)*length(vViewPosition);
    float local=1.-smoothstep(3.,9.,length(dp));
    float down=-dot(rc,trackUp);
    float plane=max(.025,1.02+dot(dp,trackUp));
    float ground=local*smoothstep(.04,.22,down);
    float reach=mix(13.,clamp(plane/max(down,.012),.04,13.),ground);
    vec3 reflectedDir=normalize(rc*reach+dp*local);
    // Filter subpixel changes in a curved reflection, especially wheel arches.
    float variance=max(length(dFdx(reflectedDir)),length(dFdy(reflectedDir)));
    float lod=clamp(log2(1.+variance*64.),0.,4.);
    vec3 coat=textureLod(nearby,reflectedDir,${[0.17, 0.07, 1.29, 0.21, 0.36][i]}+.66*lod).rgb;
    // A rival should never see its own silhouette reflected towards the driver.
    float excludeSelf=smoothstep(2.5,4.,length(dp))*smoothstep(.74,.97,dot(reflectedDir,normalize(dp)));
    float localProbe=probeOn*(1.-excludeSelf);
    float facing=clamp(dot(viewer,clearNormal),0.,1.);
    float fresnel=pow(1.-facing,4.5);
    #ifdef USE_COLOR
      coat *= .18 + .82*vColor.rgb;
    #endif
    float rise=smoothstep(.08,.76,panelPosition.y);
    // The clear coat reflects a neutral image, the underlying metallic
    // layer scatters a broader reflection tinted by the paint pigment.
    ${
      i === 0
        ? `
     vec3 under=textureLod(nearby,reflectedDir,3.55+.47*lod).rgb;
     float strength=(1.-.91*gap)*(1.-.9*clamp(soil+scar,0.,1.));
     vec3 base=outgoingLight*mix(.32,1.,rise);
     vec3 dye=sqrt(clamp(diffuseColor.rgb,vec3(.001),vec3(1.)));
     base*=mix(vec3(1.),.43+.75*dye,.53);
     base*=1.-.115*rain;
     base=mix(base,base*${hero.model === 0 ? '.68+.33' : '.82+.31'}*under*diffuseColor.rgb,localProbe*strength);
     outgoingLight=mix(base,coat,localProbe*(${hero.model === 0 ? '.045' : '.069'}+.044*rain+.739*fresnel+.13*coverageBead)*strength);
    `
        : i === 1
          ? `
     // Two interfaces in laminated glass. Filter direct glare with the tint.
     float panes=(.201+.68*fresnel+.077*coverageBead)*(1.-.55*dirtLevel);
     outgoingLight=mix(outgoingLight*.65,coat*${hero.model === 0 ? 'vec3(.91,.94,.87)' : 'vec3(.86,.95,1.)'},localProbe*panes);
    `
          : i === 2
            ? `
     outgoingLight=mix(outgoingLight*mix(.51,1.,rise),coat,localProbe*(.036+.29*fresnel));
    `
            : `
     // A second reflection over the projector and brake optics.
     outgoingLight+=localProbe*coat*(.071+.39*fresnel);
    `
    }
    if(any(isnan(outgoingLight))||any(isinf(outgoingLight))||any(lessThan(outgoingLight,vec3(-.001))))outgoingLight=intact;
    #include <opaque_fragment>
    #ifdef OPAQUE
      gl_FragColor.a=${i === 0 ? '.11' : i === 2 ? '.32' : '1.'};
    #endif
   `,
          )
      }
    })
  }
  // The planar mirror is disabled by pavement.contacts before this pass,
  // so asphalt, curbs, gravel and grass may safely enter the car probe.
  probe.layers.enable(1)
  probe.layers.enable(7)
  let face = -1,
    skip = false
  const capture = (profile, wet) => {
    const q = profile.tier
    rain.value = wet
    enabled.value = 0
    if (q < 1 || !cars.some((car) => car.visible)) {
      face = -1
      return
    }
    const resolution = profile.probe
    if (target.width !== resolution) {
      target.setSize(resolution, resolution)
      face = -1
    }
    enabled.value = 1
    skip = !skip
    if (q === 1 && face >= 0 && skip) return
    const hero = cars[0]
    const visible = cars.map((car) => car.visible)
    nearby.value = null
    enabled.value = 0
    for (const car of cars) {
      configure(car)
      car.visible =
        car.visible && car !== hero && q >= 2 && car.position.distanceToSquared(hero.position) < 32 * 32
    }
    probe.position.copy(hero.position)
    trackUp.value.set(0, 1, 0).applyQuaternion(hero.quaternion)
    probe.position.addScaledVector(trackUp.value, 1.02)

    renderer.shadowMap.autoUpdate = false
    if (face < 0) {
      probe.update(renderer, scene)
      face = 0
    } else {
      probe.updateMatrixWorld()
      for (let j = 0; j < profile.faces; j++) {
        renderer.setRenderTarget(target, face)
        renderer.render(scene, probe.children[face])
        face = (face + 1) % 6
      }
      renderer.setRenderTarget(null)
    }
    cars.forEach((car, i) => {
      car.visible = visible[i]
    })
    nearby.value = target.texture
    renderer.shadowMap.autoUpdate = true
    enabled.value = 1
  }
  capture.reset = () => {
    face = -1
  }
  return capture
}
