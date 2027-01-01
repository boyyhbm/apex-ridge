import * as T from 'three'

// One opaque alpha-tested draw. CPU-visible cells are packed front to back.
// A six-vertex silhouette trims empty sky and the lower corners around trunks.
// Two neighbouring elevation projections are sufficient for distant crowns.
// Azimuth is seeded by the tree, avoiding view-dependent spins on a flyover.
export function crowns(c, capacity, wind) {
  const geo=new T.InstancedBufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([
    -1,0,0, 1,0,0, -1,.5,0, 1,.5,0, -1,1,0, 1,1,0
  ],3))
  geo.setIndex([0,1,2,2,1,3,2,3,4,4,3,5])
  const data=new T.InstancedInterleavedBuffer(new Float32Array(8*capacity),8)
  data.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('origin',new T.InterleavedBufferAttribute(data,4,0))
  geo.setAttribute('style',new T.InterleavedBufferAttribute(data,4,4))
  const atlas=!!c.tex.forestAtlas
  const m=new T.ShaderMaterial({
    fog:true,alphaTest:.32,
    uniforms:{
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      crowns:{value:c.tex.forestAtlas||c.tex.fir}, oak:{value:c.tex.oak},
      beam:{value:new T.Vector3()},light:{value:new T.Color()},wind
    },
    vertexShader:`
    #include <fog_pars_vertex>
    attribute vec4 origin,style;
    uniform vec3 beam;
    uniform float wind;
    varying vec4 tile,parameters;
    varying vec3 tint;
    void main(){
      float k=style.x, w=style.y, seed=style.z;
      vec3 centre=origin.xyz+vec3(0.,origin.w*.49,0.);
      vec4 mvPosition=viewMatrix*vec4(centre,1.);
      vec3 eye=normalize(cameraPosition-centre);
      float elevation=abs(eye.y);
      float angle=smoothstep(.32,.72,elevation)+smoothstep(.72,.993,elevation);
      float top=smoothstep(.52,.98,elevation);
      bool spire=k<4.;
      float y=position.y;
      float edge=(y<.1?(spire?.82:.33):(y>.9?(spire?.30:.66):1.));
      float u=.5+.5*position.x*mix(edge,.73,top*abs(y-.5)*2.);
      float offset=fract(seed*37.529)-.5;
      float bend=(.086*offset+.006*sin(wind*1.7+origin.z*.81))*y;
      mvPosition.x+=origin.w*w*(u-.5+bend);
      mvPosition.y+=origin.w*(y-.5)*mix(1.055,w,top)*(1.+.09*angle*(2.-angle));
      gl_Position=projectionMatrix*mvPosition;
      float row=min(1.,floor(angle));
      float col=mod(k,4.);
      float s=offset>0.?u:1.-u;
      tile=vec4((col+s)*.25,1.-(floor(k*.25)*3.+row+1.-y)/9.,angle-row,k);
      float side=dot(beam,vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x));
      parameters=vec4(style.w,u,y,side);
      tint=mix(vec3(.65,.83,1.07),vec3(1.10,1.02,.82),seed);
      tint*=.86+.42*fract(seed*19.28);
      #include <fog_vertex>
    }`,
    fragmentShader:`
    #include <fog_pars_fragment>
    uniform sampler2D crowns,oak;
    uniform vec3 light;
    varying vec4 tile,parameters;
    varying vec3 tint;
    void main(){
      if(parameters.x>0. && fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<parameters.x)discard;
      vec2 uv=parameters.yz;
      ${atlas?`vec4 leaf=texture2D(crowns,tile.xy,-.55);
      if(tile.z>.0001)leaf=mix(leaf,texture2D(crowns,tile.xy-vec2(0.,1./9.),-.55),tile.z);`
      :`vec4 leaf=tile.w<8.?texture2D(crowns,uv):texture2D(oak,uv);`}
      if(leaf.a<.40)discard;
      float flank=(uv.x-.5)*parameters.w;
      float soft=.47+.61*uv.y-.26*abs(uv.x-.5);
      vec3 shade=vec3(.122,.17,.22)*min(1.,.04+light.g);
      vec3 sun=light*(.028+.115*uv.y+.117*flank);
      vec3 pigment=leaf.rgb;
      if(tile.w>10.5)pigment=pow(pigment,vec3(.69))*vec3(.74,.87,.61);
      else if(tile.w>7.5)pigment*=vec3(.57,.61,.72);
      else pigment*=vec3(.76,.86,.92);
      vec3 tone=pigment*tint*soft*(shade+sun);
      gl_FragColor=vec4(tone,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
  })
  const obj=new T.Mesh(geo,m)
  obj.name='Forest / distant canopy'
  obj.userData.vegetation=true
  obj.frustumCulled=false // individual crowns and stand bounds are culled before packing
  obj.renderOrder=1
  c.scene.add(obj)
  let n=0
  return {
    lighting(){
      m.uniforms.beam.value.copy(c.sun.position).normalize()
      m.uniforms.light.value.copy(c.sun.color).multiplyScalar(c.sun.intensity)
    },
    add(t){
      const o=n++*8, a=data.array
      a[o]=t.p[0];a[o+1]=t.p[1];a[o+2]=t.p[2];a[o+3]=t.h
      a[o+4]=t.variant;a[o+5]=t.width;a[o+6]=t.shade;a[o+7]=t.geometry
    },
    finish(){
      obj.visible=n>0
      geo.instanceCount=n
      data.clearUpdateRanges()
      if(n){data.addUpdateRange(0,n*8);data.needsUpdate=true}
      n=0
    }
  }
}
