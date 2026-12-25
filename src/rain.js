import * as T from 'three'

// Coordinates are metres on the raked pane. Both the swept water mask and
// the linkage use this pendulum, so they also stay in sync during a seek.
const pivot = 0.244,
  base = -0.156,
  arm = 0.618,
  start = 0.072,
  travel = 2.57,
  period = 1.52
const rake = 0.91,
  reach = 0.946,
  stretch = Math.hypot(1, rake)
export function sweep(time, wet = true) {
  return start + (wet ? 0.5 * travel * (1 - Math.cos((time * 2 * Math.PI) / period)) : 0)
}

export function blade(root) {
  const rubber = new T.MeshStandardMaterial({ color: 0x101114, roughness: 0.72 })
  const alloy = new T.MeshStandardMaterial({ color: 0x34363c, roughness: 0.34, metalness: 0.8 })
  const parts = []
  const axis = new T.Vector3(1, 0, 0),
    diff = new T.Vector3(),
    a = new T.Vector3(),
    b = new T.Vector3()
  function segment(from, to, width, material = alloy) {
    const piece = new T.Mesh(new T.CylinderGeometry(width, width, 1, 7).rotateZ(Math.PI / 2), material)
    piece.layers.set(3)
    root.add(piece)
    parts.push({ piece, from, to })
  }
  for (let i = 0; i < 6; i++) {
    const r = 0.054 + (i * (arm - 0.054)) / 6
    segment([r, 0, 0.006], [r + (arm - 0.054) / 6, 0, 0.006], 0.0058, rubber)
  }
  const link = [0.323, 0.003, 0.026]
  segment([0, 0, 0.025], [0.086, 0.034, 0.028], 0.008)
  segment([0.086, 0.034, 0.028], link, 0.005)
  segment([0.062, 0.019, 0.023], [0.31, -0.004, 0.022], 0.0025)
  for (const sign of [-1, 1]) {
    segment(link, [0.323 + 0.18 * sign, 0, 0.009], 0.0035)
  }
  segment([0.306, 0, 0.019], [0.342, 0, 0.019], 0.011, rubber)
  segment([0, 0, 0], [0, 0, 0.039], 0.015)
  let previous
  return (time, wet) => {
    const angle = sweep(time, wet)
    if (angle === previous) return
    previous = angle
    const c = Math.cos(angle),
      s = Math.sin(angle)
    function place([r, offset, lift], p) {
      const x = pivot - r * c + offset * s
      const y = base + (r * s + offset * c) / stretch
      p.set(x, y, -reach + rake * y + 0.078 * (x - 0.28) ** 2 - lift)
    }
    for (const { piece, from, to } of parts) {
      place(from, a)
      place(to, b)
      diff.subVectors(b, a)
      piece.position.lerpVectors(a, b, 0.5)
      piece.scale.x = diff.length()
      piece.quaternion.setFromUnitVectors(axis, diff.normalize())
    }
  }
}

export const rainShader = `
uniform mat4 toPane;
uniform float water,airspeed,paneFit;
vec3 bead(vec2 pos,float size,float drift,float available){
  float seconds=mod(t,3600.);
  vec2 flow=vec2(.002*pos.x,mix(-.019,.044,airspeed))*drift;
  vec2 p=(pos-flow*seconds)/size;
  vec2 cell=floor(p);
  vec3 hash=fract(vec3(cell.xyx)*vec3(.1031,.103,.0973));
  hash+=dot(hash,hash.yzx+33.33);
  hash=fract((hash.xxy+hash.yzz)*hash.zyx);
  vec2 delta=fract(p)-.5-(hash.xy-.5)*.51;
  float life=fract(seconds*(.52+.64*hash.x)+hash.z);
  float grow=smoothstep(.0,.13,life)*(1.-smoothstep(.74,1.,life));
  float amount=smoothstep(hash.x*.89,hash.x*.89+.11,available);
  delta.x+=.018*sin(delta.y*24.+hash.z*20.);
  delta.y*=1.-.3*drift;
  float radius=.037+.158*hash.y*grow*amount;
  float cover=(1.-smoothstep(radius-.038,radius+.052,length(delta)))*amount*grow;
  return vec3(delta/radius,cover);
}
vec3 glassWater(vec3 color,float depth){
  vec3 ray=mat3(toPane)*vec3((coord-.5)*projectionScale.xy,-1.);
  vec3 eye=toPane[3].xyz;
  float denom=max(.01,${rake}*ray.y-ray.z);
  float z=(eye.z+${reach}-${rake}*eye.y)/denom;
  float x=eye.x+z*ray.x-.28;
  z-=.078*x*x/denom;
  vec2 pane=(eye+z*ray).xy;
  if(depth<z+.014 || pane.y>.278 || pane.y<-.166 || pane.x<-.51 || pane.x>1.057)return color;
  vec2 q=vec2(${pivot}-pane.x,(pane.y+${-base})*${stretch});
  float r=length(q);
  float theta=atan(q.y,q.x);
  // Most recent crossing on either stroke, measured in fractions of a cycle.
  float hit=acos(1.-2.*clamp((theta-${start})/${travel},0.,1.))*.15915494;
  float cycle=t/${period};
  float age=min(fract(cycle-hit),fract(cycle+hit));
  float cleared=smoothstep(.046,.056,r)*(1.-smoothstep(${arm - 0.005},${arm + 0.005},r))
    *smoothstep(.064,.08,theta)*(1.-smoothstep(2.63,2.65,theta));
  float streak=.5+.5*sin(r*1250.+2.*sin(r*231.));
  float film=mix(1.,.026+smoothstep(.03,.81,age)*(.45+.38*airspeed),cleared);
  // Delay rewetting behind the blade and accumulate runnels along the
  // swept arc. In this sector the same slider also gates the droplet optics.
  float sweptAge=smoothstep(.058,.72,age);
  film=mix(film,mix(1.,.008+sweptAge*(.41+.36*airspeed),cleared),paneFit);
  vec3 large=bead(q,.025,1.,film);
  vec3 tiny=bead(q+.53,.012,.12,film);
  vec3 drop=large.z>tiny.z?large:tiny;
  float wet=drop.z;
  vec2 bend=vec2(-drop.x,drop.y);
  vec3 refraction=textureLod(source,coord-bend*vec2(.011,.018),.55).rgb;
  float glint=pow(max(0.,1.-length(bend-vec2(-.28,.47))),4.);
  vec3 lens=refraction*(.76-.28*bend.y)+vec3(.61,.71,.83)*(.11+glint*2.7);
  float residue=cleared*exp(-age*8.)*(.032+.046*streak);
  vec3 blur=textureLod(source,coord,2.6).rgb;
  vec3 baseLens=mix(color,blur+.065,residue+.075*film)*(1.-wet*.89)+wet*.89*lens;
  if(paneFit<.001)return baseLens;
  // Water/air F0 about 2 percent. A curved bead samples its surroundings
  // along the tilted normal. Shield highlights under the tree canopy.
  float incidence=sqrt(max(0.,1.-min(dot(bend,bend),1.)));
  float fresnel=.0204+.9796*pow(1.-incidence,5.);
  vec2 sceneUV=clamp(coord+vec2(bend.x*.042,.034+bend.y*.078),pixel,1.-pixel);
  vec3 radiance=textureLod(source,sceneUV,2.).rgb;
  vec3 transmission=refraction*(.98-.14*bend.y);
  vec3 lit=mix(transmission,radiance,fresnel)+radiance*glint*(.48+sunPos.z*.74);
  vec3 afterWipe=mix(color,blur,residue*.63+.014*film);
  float bladeLine=exp(-age*39.)*cleared;
  afterWipe=mix(afterWipe,radiance,bladeLine*(.007+.031*streak));
  return mix(baseLens,mix(afterWipe,lit,wet),paneFit);
}
`
