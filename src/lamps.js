// Dimensions are in model metres. The guide, reflectors and individual
// emitters live on the lens mesh, including its curved return on each wing.
const optics = `
float segment(vec2 p,vec2 a,vec2 b){
  vec2 v=b-a;
  return length(p-a-v*clamp(dot(p-a,v)/dot(v,v),0.,1.));
}
float beam(float d,float w){
  float aa=max(.0004,.56*fwidth(d));
  return 1.-smoothstep(w-aa,w+aa,d);
}
// A machined chrome reflector surrounds a convex projector. Reflected
// light from above sweeps across the bowl as the observer moves.
vec3 projector(vec2 local,float size,vec2 eye){
  vec2 q=local/size;
  float r=length(q);
  vec2 dir=q/max(r,.0001);
  float cup=beam(r,1.);
  float bezel=beam(abs(r-.9),.073);
  float lens=beam(r,.674);
  float flare=dot(dir,normalize(vec2(.39,.92)+eye*.32));
  float ribs=.6+.4*sin(atan(dir.y,dir.x+.0001)*42.);
  float metal=.028+.26*pow(abs(flare),4.)+1.6*pow(max(0.,-flare),21.);
  float edge=beam(abs(r-.61),.043)*smoothstep(-.45,.54,flare);
  vec2 arc=q+vec2(-.07,-.15)+.15*eye;
  float glint=beam(length(arc*vec2(.8,2.4)),.125);
  float sky=smoothstep(.22,.38,q.y+.075*q.x-.17*eye.y);
  vec3 iris=mix(vec3(.006,.009,.014),vec3(.143,.205,.29),sky);
  iris+=vec3(.046,.089,.147)*pow(max(0.,1.-r),2.);
  return vec3(.83,.88,1.)*cup*(metal*(.065+.75*bezel)+ribs*.074)*(1.-lens)
      +lens*iris+vec3(.46,.69,.88)*edge+vec3(3.2,3.54,4.1)*glint;
}
`
const front = [
  `
    vec2 l=vec2(uv.x-.726-(uv.y-.738)*.113,uv.y-.739);
    float surround=length(l*vec2(1.,1.09));
    reflector+=projector(l,.046,sight);
    reflector+=vec3(.095+.29*abs(l.y)*9.)*beam(abs(surround-.099),.0035);
    vec2 diode=abs(l)-vec2(.054,.042);
    float cell=length(max(abs(diode)-vec2(.012,.006),0.));
    reflector+=vec3(.16,.19,.205)*beam(cell,.006);
    guide=beam(cell,.0026);
    guide+=.026*beam(abs(surround-.089),.002);
  `,
  `
    reflector+=projector(uv-vec2(.709,.519),.044,sight);
    reflector+=projector(uv-vec2(.575,.496),.029,sight);
    float d=min(segment(uv,vec2(.474,.454),vec2(.746,.466)),
                segment(uv,vec2(.746,.466),vec2(.816,.509)));
    guide=beam(d,.0065);
    guide*=.68+.32*smoothstep(.03,.16,fract(uv.x*54.));
    reflector+=vec3(.17)*beam(abs(uv.y-.459-.051*(uv.x-.46)),.002);
  `,
  `
    vec2 p=uv-vec2(.538,.541);
    if(uv.x>.608)p=uv-vec2(.68,.551);
    reflector+=projector(p,.043,sight);
    float hoop=abs(length(p)-.058);
    float bar=segment(uv,vec2(.437,.559),vec2(.753,.591));
    guide=beam(hoop,.0051)*(1.-smoothstep(.012,.023,p.y))+.85*beam(bar,.004);
    guide+=.39*beam(segment(uv,vec2(.751,.591),vec2(.789,.644)),.005);
  `,
]
const rear = [
  `
    float strip=abs(uv.y-.804+.016*pow(uv.x/.852,4.));
    guide=beam(strip,.0064);
    stopStrip=beam(abs(uv.y-.775+.004*uv.x),.007)*smoothstep(.462,.51,uv.x);
    casing+=.035*beam(abs(strip-.011),.0014);
  `,
  `
    float d=abs(length(max(abs(uv-vec2(.624,.705))-vec2(.164,.008),0.))-.027);
    guide=beam(d,.0067);
    stopStrip=beam(abs(uv.y-.709)+.43*max(0.,abs(uv.x-.623)-.145),.012);
  `,
  `
    float d=segment(uv,vec2(.392,.729),vec2(.513,.705));
    d=min(d,segment(uv,vec2(.513,.705),vec2(.705,.72)));
    d=min(d,segment(uv,vec2(.705,.72),vec2(.777,.798)));
    d=min(d,segment(uv,vec2(.777,.798),vec2(.838,.808)));
    guide=beam(d,.009);
    stopStrip=beam(segment(uv,vec2(.457,.743),vec2(.697,.753)),.014);
    stopStrip=max(stopStrip,beam(segment(uv,vec2(.698,.753),vec2(.759,.804)),.012));
  `,
]
export function lamps(shader, id, tail, braking) {
  shader.uniforms.braking = braking
  shader.vertexShader =
    'varying vec3 lightEye;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `
    #include <project_vertex>
    lightEye=(cameraPosition-(modelMatrix*vec4(transformed,1.)).xyz)*mat3(modelMatrix);
  `,
    )
  shader.fragmentShader =
    'varying vec3 lightEye; varying vec4 wearMask; uniform float braking;\n' +
    optics +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
    vec3 pane=wearMask.xyz;
    vec3 eye=normalize(lightEye);
    float incidence=clamp(dot(normalize(vViewPosition),normal),0.,1.);
    vec2 uv=vec2(abs(pane.x),pane.y);
    vec2 sight=eye.xy*vec2(sign(pane.x),1.);
    float guide=0.;
    vec3 outer=outgoingLight;
    ${
      tail
        ? `
      float stopStrip=0.;
      // Repeating prismatic grooves behind the ruby lens.
      vec2 flutes=uv-sight*.005;
      float rib=pow(abs(sin(flutes.x*440.)),3.);
      float stripe=pow(abs(cos(flutes.y*325.)),7.);
      float casing=.027+.058*rib+.034*stripe;
      ${rear[id]}
      float comb=.53+.47*smoothstep(.02,.18,fract(uv.x*73.));
      vec3 ruby=vec3(1.,.012,.003);
      outgoingLight=outer*.57+vec3(.68,.006,.003)*casing;
      outgoingLight+=ruby*comb*((2.2+braking*2.7)*guide+(.3+braking*6.4)*stopStrip);
    `
        : `
      // Apparent lens depth shifts with the angle of the refracted view.
      uv-=sight*.013;
      vec3 reflector=vec3(.007,.009,.012)*(.75+.25*sin(uv.y*930.));
      ${front[id]}
      outgoingLight=outer*.51+reflector+vec3(2.57,2.86,3.44)*guide*(.3+.7*incidence);
    `
    }
    #include <opaque_fragment>
  `,
    )
}
