import * as T from 'three'

// Independent of frame time so the same positions are sampled during slow replays.
export function jitter(index, base) {
  let n = (index % 16) + 1,
    value = 0,
    step = 1
  while (n > 0) {
    step /= base
    value += (n % base) * step
    n = Math.floor(n / base)
  }
  return value - 0.5
}

const vertexShader = `
varying vec2 coord;
void main(){coord=uv; gl_Position=vec4(position.xy,0.,1.);}
`
const resolveShader = `
varying vec2 coord;
uniform sampler2D hdr, depthMap, history;
uniform mat4 unproject, toPrevious, toBody, lastBody;
uniform vec2 pixel,focal;
uniform float retention, cinematic, phase;

vec3 positionAt(vec2 uv) {
  vec4 p=unproject*vec4(uv*2.-1.,textureLod(depthMap,uv,0.).x*2.-1.,1.);
  return p.xyz/p.w;
}
vec3 readColor(vec2 uv){return max(vec3(0.),textureLod(hdr,uv,0.).rgb);}
float luma(vec3 x){return dot(x,vec3(.2126,.7152,.0722));}

// Gather radiance only from nearby visible surfaces above the receiving plane.
// A finite radius prevents distant mountains and sky leaking into the cockpit.
vec3 bounce(vec3 p,vec3 n,vec3 albedo){
  float range=clamp(-p.z*.18,.12,2.4);
  float limit=min(80.,range/(-p.z*pixel.y));
  float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+phase);
  float a=6.283185*dither;
  vec2 dir=vec2(cos(a),sin(a));
  vec3 incoming=vec3(0.);
  float occlusion=0.;
  for(int i=0;i<10;i++){
    float s=(float(i)+.55)/10.;
    float r=1.6+limit*s*s;
    vec2 sampleUv=coord+pixel*r*dir;
    vec3 travel=positionAt(sampleUv)-p;
    float dist=length(travel);
    float cosine=clamp(dot(n,travel)/max(.001,dist)-.09,0.,1.);
    float weight=cosine*(1.-smoothstep(range*.15,range,dist));
    if(any(greaterThan(abs(sampleUv-.5),vec2(.5)))) weight=0.;
    vec3 light=textureLod(hdr,sampleUv,clamp(log2(r)-2.5,0.,3.)).rgb;
    incoming+=clamp(light,vec3(0.),vec3(1.9))*weight;
    occlusion+=weight;
    dir=mat2(-.737,.675,-.675,-.737)*dir;
  }
  vec3 reflectance=clamp(sqrt(max(albedo,vec3(0.)))*1.15,.095,.8);
  return incoming*reflectance*.062-albedo*min(.32,.058*occlusion);
}

// Short local rays augment the existing probe and road mirror only where
// geometry is visible. Reject first hits behind silhouettes and screen edges.
vec3 localReflection(vec3 fallback, vec3 p, vec3 n, float rough) {
  vec3 ray=reflect(normalize(p),n);
  float stepSize=clamp(-p.z*.014,.042,.28);
  float travel=stepSize;
  float front=0.;
  for(int i=0;i<18;i++){
    travel+=stepSize;
    stepSize*=1.19;
    vec3 q=p+ray*travel+n*.026;
    if(q.z>-.13 || travel>19.) break;
    vec2 hit=.5+.5*q.xy*focal/(-q.z);
    float edge=max(abs(hit.x-.5),abs(hit.y-.5));
    if(edge>.495)break;
    float dz=positionAt(hit).z-q.z;
    if(dz<0.){front=travel;continue;}
    if(front<=0.)break;
    for(int k=0;k<4;k++){
      float mid=(front+travel)*.5;
      q=p+ray*mid+n*.026;
      hit=.5+.5*q.xy*focal/(-q.z);
      dz=positionAt(hit).z-q.z;
      if(dz<0.)front=mid;else travel=mid;
    }
    float confidence=(1.-smoothstep(.41,.495,edge))*(1.-smoothstep(.035,.22,abs(dz)));
    confidence*=smoothstep(.12,.45,travel)*(1.-smoothstep(8.,19.,travel));
    float grazing=pow(1.-clamp(dot(n,-normalize(p)),0.,1.),4.);
    float spread=clamp(rough*rough*7.+.056*travel,.25,3.8);
    vec3 hitRGB=textureLod(hdr,hit,spread).rgb;
    float f=(.078+.26*grazing)*(1.-rough)*confidence;
    return mix(fallback,clamp(hitRGB,0.,3.8),f);
  }
  return fallback;
}

void main(){
  vec3 p=positionAt(coord);
  vec3 n=cross(dFdx(p),dFdy(p));
  n/=max(length(n),1.e-10);
  vec3 raw=readColor(coord);
  vec2 dx=vec2(pixel.x,0.),dy=vec2(0.,pixel.y);
  vec3 l=readColor(coord-dx),r=readColor(coord+dx);
  vec3 t=readColor(coord+dy),b=readColor(coord-dy);
  vec3 lo=min(raw,min(min(l,r),min(t,b)));
  vec3 hi=max(raw,max(max(l,r),max(t,b)));
  vec3 c=raw;
  if(cinematic>.5 && p.z> -38.) {
    c+=bounce(p,n,raw);
    float rough=textureLod(hdr,coord,0.).a;
    if(rough>.05 && rough<.67 && dot(n,n)>.98) c=localReflection(c,p,n,rough);
  }
  // A separate rigid transform prevents the driver's car and dash from
  // streaking across the road even at very large world-space velocities.
  vec4 local=toBody*vec4(p,1.);
  bool onCar=all(lessThan(abs(local.xyz-vec3(0.,.77,0.)),vec3(1.11,.743,2.56)));
  vec4 old=onCar?lastBody*local:toPrevious*vec4(p,1.);
  vec2 uv=old.xy/max(.01,old.w)*.5+.5;
  if(retention>0. && old.w>0. && all(lessThan(abs(uv-.5),.5*vec2(1.)-.5*pixel))){
    vec4 prev=textureLod(history,uv,0.);
    float error=abs(prev.a-old.w)/max(.4,old.w);
    float weight=retention*(1.-smoothstep(.007,.047,error));
    vec3 pad=abs(c-raw)*1.3+.002+.025*raw;
    vec3 safe=clamp(prev.rgb,lo-pad,hi+pad);
    float change=abs(luma(safe)-luma(c))/(.09+luma(c)+luma(safe));
    weight*=1.-.86*smoothstep(.15,.55,change);
    c=mix(c,safe,weight);
  }
  gl_FragColor=vec4(max(c,vec3(0.)),-p.z);
}`

// A single GPU pixel stores exposure between frames, avoiding a GPU-to-CPU readback.
const meterShader = `
uniform sampler2D hdr, history;
uniform float level, dt, eye;
void main(){
  float sum=0., total=0.;
  for(int y=-1;y<=1;y++)for(int x=-2;x<=2;x++){
    vec2 pos=vec2(.5,.53+.048*eye)+vec2(float(x)*.128,float(y)*.114);
    float weight=1./(1.+float(x*x+y*y)*.54);
    vec3 rgb=textureLod(hdr,pos,level).rgb;
    sum+=weight*log2(clamp(dot(rgb,vec3(.213,.715,.072)),.034,1.05));
    total+=weight;
  }
  float key=exp2(sum/total);
  float target=clamp(pow(.258/key,.285),.794,1.36);
  float previous=texture2D(history,vec2(.5)).x;
  float rate=previous>target?3.7:1.55;
  float gain=dt<=0.?target:mix(previous,target,1.-exp(-dt*rate));
  gl_FragColor=vec4(vec3(gain),1.);
}`

export function temporalResolve(renderer) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const matrix = () => ({ value: new T.Matrix4() })
  const u = {
    hdr: { value: null },
    history: { value: null },
    depthMap: { value: null },
    unproject: matrix(),
    toPrevious: matrix(),
    toBody: matrix(),
    lastBody: matrix(),
    pixel: { value: new T.Vector2() },
    focal: { value: new T.Vector2() },
    retention: { value: 0 },
    cinematic: { value: 0 },
    phase: { value: 0 },
  }
  const m = {
    hdr: { value: null },
    history: { value: null },
    level: { value: 0 },
    dt: { value: 0 },
    eye: { value: 0 },
  }
  const pass = (uniforms, fragmentShader) =>
    new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false })
  const resolve = pass(u, resolveShader),
    expose = pass(m, meterShader)
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), resolve)
  scene.add(quad)
  const pair = (mips) =>
    [0, 1].map(
      () =>
        new T.WebGLRenderTarget(1, 1, {
          type: T.HalfFloatType,
          depthBuffer: false,
          generateMipmaps: mips,
          minFilter: mips ? T.LinearMipmapLinearFilter : T.LinearFilter,
        }),
    )
  const colors = pair(true),
    meter = pair(false)
  const previous = new T.Matrix4(),
    saved = new T.Matrix4()
  const origin = new T.Vector3(),
    rotation = new T.Quaternion()
  let index = 0,
    valid = false,
    lastMode
  function render(mat, dest) {
    quad.material = mat
    renderer.setRenderTarget(dest)
    renderer.render(scene, camera)
  }
  return function (scene3D, cam, target, car, mode, inside, dt) {
    const { width: w, height: h } = target
    const aa = mode >= 2
    const continuous =
      valid &&
      dt > 0 &&
      dt < 0.16 &&
      mode === lastMode &&
      origin.distanceTo(cam.position) < 9 &&
      Math.abs(rotation.dot(cam.quaternion)) > 0.974
    if (!continuous) index = 0
    lastMode = mode
    origin.copy(cam.position)
    rotation.copy(cam.quaternion)
    const proj = cam.projectionMatrix
    saved.copy(proj)
    if (aa && continuous) {
      proj.elements[8] += (jitter(index, 2) * 2) / w
      proj.elements[9] += (jitter(index, 3) * 2) / h
      cam.projectionMatrixInverse.copy(proj).invert()
    }
    renderer.setRenderTarget(target)
    renderer.render(scene3D, cam)
    let source = target.texture
    if (aa) {
      const write = colors[index % 2]
      write.setSize(w, h)
      u.hdr.value = source
      u.depthMap.value = target.depthTexture
      u.history.value = continuous ? colors[1 - (index % 2)].texture : source
      u.pixel.value.set(1 / w, 1 / h)
      u.focal.value.set(proj.elements[0], proj.elements[5])
      u.phase.value = (index * 0.61803) % 1
      u.retention.value = continuous ? (mode >= 3 ? 0.825 : 0.726) : 0
      u.cinematic.value = +(mode >= 3)
      u.unproject.value.copy(cam.projectionMatrixInverse)
      u.toPrevious.value.multiplyMatrices(previous, cam.matrixWorld)
      u.toBody.value.copy(car.matrixWorld).invert().multiply(cam.matrixWorld)
      render(resolve, write)
      previous.multiplyMatrices(proj, cam.matrixWorldInverse)
      u.lastBody.value.multiplyMatrices(previous, car.matrixWorld)
      proj.copy(saved)
      cam.projectionMatrixInverse.copy(saved).invert()
      source = write.texture
    } else if (colors[0].width > 1) {
      for (const buf of colors) buf.setSize(1, 1)
    }
    m.eye.value = +inside
    m.dt.value = continuous ? dt : 0
    m.level.value = Math.max(1, Math.log2(h) - 3.4)
    m.hdr.value = source
    m.history.value = continuous ? meter[1 - (index % 2)].texture : source
    const exposure = meter[index % 2]
    render(expose, exposure)
    renderer.setRenderTarget(null)
    index++
    valid = true
    return { source, exposure: exposure.texture }
  }
}
