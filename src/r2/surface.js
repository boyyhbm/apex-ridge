import * as T from 'three'

// Dry asphalt. Project the scans in track metres, rather than using the UV
// extent of individual tessellation strips. Contact occlusion follows the
// actual sprung pose and four axle positions, not the racing line.
export function surface(a) {
  const road = new T.MeshStandardMaterial({
    map: a.asphalt_trackDiffuse,
    normalMap: a.asphalt_tracknor_gl,
    normalScale: new T.Vector2(0.42, 0.42),
    roughnessMap: a.asphalt_trackRough,
    roughness: 0.967,
  })
  const model = new T.Matrix4(),
    hubs = new T.Vector4()
  road.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      inverseCar: { value: model },
      axles: { value: hubs },
      patches: { value: a.aerial_asphalt_01_Diffuse },
      erosion: { value: a.asphalt_02Diffuse },
      heights: { value: a.asphalt_track_disp_2k },
    })
    shader.vertexShader =
      'attribute vec2 groove; varying vec2 racing; varying vec3 localRoad; uniform mat4 inverseCar;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   racing=groove;
   localRoad=(inverseCar*modelMatrix*vec4(position,1.)).xyz;
   `,
      )
    shader.fragmentShader =
      `
   varying vec2 racing;
   varying vec3 localRoad;
   uniform vec4 axles;
   uniform sampler2D patches,erosion,heights;
   float gap(vec2 p,vec2 size){vec2 d=max(abs(p)-size,0.);return dot(d,d);}
   ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
    vec2 p=(vMapUv-vec2(1.,0.))*vec2(6.5,6.);
    vec2 tile=p*.343;
    vec2 rotated=mat2(.8,.6,-.6,.8)*tile*.827;
    float patchTone=texture2D(patches,p/18.).g;
    float cover=smoothstep(.058,.171,patchTone);
    float grains=mix(texture2D(map,tile).g,texture2D(map,rotated).g,cover);
    float relief=texture2D(heights,tile).r-.815;
    float chips=texture2D(erosion,rotated*.57).r;
    float band=texture2D(patches,p*vec2(.073,.010)).g;
    float grooveX=p.x-racing.x+.115*sin(p.y*.067);
    float abrasion=texture2D(erosion,vec2(grooveX*1.5,p.y*.032)).g;
    float tires=abs(abs(grooveX)-.79);
    float deposit=(1.-smoothstep(.02,.7,tires))*(.47+.4*racing.y);
    deposit+=.29*(1.-smoothstep(.7,1.92,abs(grooveX)));
    deposit*=clamp(.65+2.25*abrasion,.48,1.1);
    float join=abs(abs(p.x+band*.086)-2.15);
    float aa=max(.005,fwidth(p.x));
    float seam=(1.-smoothstep(.005,.009+aa,join))*.009/(aa+.009);
    float albedo=.047*clamp(.63+2.98*band,.76,1.29);
    albedo*=clamp(.71+2.3*patchTone,.59,1.35);
    albedo*=clamp(.25+31.*grains+2.26*chips+2.6*relief,.52,1.72);
    albedo*=1.-.51*deposit-.44*seam;
    diffuseColor.rgb=vec3(1.,.992,.969)*albedo;
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+.093*(cover-.5)-deposit*.145,.57,.92);
   `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
    vec2 n0=texture2D(normalMap,tile).xy*2.-1.;
    vec2 n1=texture2D(normalMap,rotated).xy*2.-1.;
    vec2 reliefNormal=mix(n0,mat2(.8,-.6,.6,.8)*n1,cover);
    normal=normalize(normal+tbn*vec3(reliefNormal*normalScale,0.));
   `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
    vec2 carPoint=vec2(abs(localRoad.x),-localRoad.z);
    float wheel=min(gap(carPoint-axles.xy,vec2(.103,.057)),gap(carPoint-axles.zw,vec2(.121,.057)));
    float skirt=gap(carPoint,vec2(.635,1.69));
    outgoingLight*=1.-.79*exp(-skirt*6.2);
    outgoingLight*=1.-.95*exp(-wheel*92.);
    #include <opaque_fragment>
   `,
        )
  }
  return {
    road,
    contacts(cars, wet, models) {
      const car = models[0]
      car.updateMatrix()
      model.copy(car.matrix).invert()
      hubs.copy(car.footprint)
    },
  }
}
