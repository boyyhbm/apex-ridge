import * as T from 'three'
import { Workshop, standard, v } from './fabric.js'

// Public access on the east bank. The approach climbs beside the parking
// decks and crosses the circuit on one clear span before following the ravine.
export function approach(c) {
  const horizontal = [
    [74, 16, .026],[79, 16, .11],[81.3, 10, .72],[82.6, -6, 2.76],
    [89, -17, 4.65],[104, -23.5, 6.31],[119, -27, 6.55],[138, -38, 6.47],
    [152, -79, 6.15],[134,-127,5.08],[81,-153,3.8],[36,-173,.35],
    [18,-206,-1.2],[32,-263,-2.36],[5,-316,-.42],[-14,-368,4.78],
    [1,-420,11],[66,-463,15],[83,-521,20],[66,-590,26],
    [89,-633,31],[186,-692,37],[292,-701,44],[361,-770,49],
    [375,-899,55],[422,-927,62],[491,-906,67]
  ]
  const spine = new T.CatmullRomCurve3(horizontal.map(([x,z,y])=>v(x,y,z)))
  spine.arcLengthDivisions=1600
  const length=spine.getLength()
  const centres=spine.getSpacedPoints(Math.ceil(length/1.8))
  const grid=new Map()
  // Keep the ground beneath the bridge on track datum. Sorted local
  // neighbourhoods avoid a global nearest-spline search for every survey point.
  const key=(x,z)=>Math.floor(x/20)+128*Math.floor(z/20)
  centres.forEach((p,i)=>{
    const s=i*length/(centres.length-1)
    p.s=s
    const a=centres[Math.max(0,i-1)], b=centres[Math.min(centres.length-1,i+1)]
    const n=Math.hypot(b.x-a.x,b.z-a.z)
    p.at=(d,h=0)=>[p.x+d*(b.z-a.z)/n,p.y+h,p.z-d*(b.x-a.x)/n]
    for(let dz=-1;dz<=1;dz++) for(let dx=-1;dx<=1;dx++){
      const k=key(p.x,p.z)+dx+dz*128
      if(!grid.has(k))grid.set(k,[])
      grid.get(k).push(p)
    }
  })
  const closest=(x,z)=>{
    const segment=grid.get(key(x,z))
    let point=null,best=441
    if(segment)for(const p of segment){
      const d=(p.x-x)**2+(p.z-z)**2
      if(d<best){point=p;best=d}
    }
    return point
  }
  c.serviceLane=(x,z,margin=0)=>{
    const p=closest(x,z)
    return !!p&&((p.x-x)**2+(p.z-z)**2<(5.3+margin)**2)
  }
  c.grade=(x,z,y)=>{
    if(z>0||z>-31&&x<119)return y
    const p=closest(x,z)
    if(!p||p.s<74)return y
    const blend=T.MathUtils.smoothstep(p.s,74,96)*(1-T.MathUtils.smoothstep(p.s,length-46,length))
    const across=Math.hypot(p.x-x,p.z-z)
    const cut=1-T.MathUtils.smoothstep(across,6+p.s*.0044,18+p.s*.002)
    // Cut a ditch at the upper bank. The apron has its own profiled shoulders.
    return T.MathUtils.lerp(y,p.y-.32-.00094*p.s-.54*Math.exp(-(((across-6)/1.63)**2)),blend*cut)
  }
  const w=new Workshop(c.scene,c.m)
  const flank=c.m.concrete.clone()
  flank.side=T.DoubleSide
  // Local crushed stone above a rough retaining toe. The exposed face
  // narrows toward the valley floor instead of continuing as a concrete slab.
  const rock=standard(0x928e82,.015,.98,{map:c.tex.stone,side:T.DoubleSide})
  const beam=c.m.truss.clone()
  beam.side=T.DoubleSide
  const outer=c.m.curb.clone()
  outer.side=T.DoubleSide
  for(let i=1;i<centres.length;i++){
    const a=centres[i-1],b=centres[i],s=a.s
    const strip=(key,x,z,y=x,h=z)=>{
      w.face(key,a.at(x,z),b.at(x,z),b.at(y,h),a.at(y,h),
      [x,a.s,x,b.s,y,b.s,y,a.s])
    }
    strip('apron',-3.66,0,3.66,0)
    if(s>6&&i%4<2)strip('white',-.072,.029,.072,.029)
    for(const dir of [-1,1]){
      strip('white',dir*3.1-.072,.035,dir*3.1+.072,.035)
      const lip=dir*3.64
      if(s>94){
        const gravel=4.19+.15*Math.sin(.11*s)+.11*Math.sin(.31*s)
        const toe=gravel+1.93+.26*Math.sin(.052*s)
        strip(rock,lip,.006,dir*gravel,-.15)
        strip(rock,dir*gravel,-.15,dir*toe,-2.14)
        if((s>283&&s<335||s>471&&s<536||s>615&&s<687)&&dir===1){
          strip(flank,dir*4.11,.16,dir*4.38,.16)
          strip(flank,dir*4.38,.16,dir*4.65,-2.76)
          strip(flank,dir*4.11,.16,dir*4.11,-.19)
          strip(beam,dir*3.93,.36,dir*3.93,.69)
          if(i%2===0)w.beam('steel',a.at(dir*3.93,-.14),a.at(dir*3.93,.71),.054,4)
        }
        if(i%11===1&&s<480){
          w.beam('white',a.at(dir*3.9,-.15),a.at(dir*3.9,.8),.07,5)
          w.beam('thin',a.at(dir*3.9,.57),a.at(dir*3.9,.72),.074,5)
          if(s<285)w.beam('lamp',a.at(dir*3.9,.72),a.at(dir*3.9,.84),.077,5)
        }
      } else {
        const bank=s<38||s>77
        strip(flank,lip,.01,lip,bank?-9.2:-.57)
        strip(outer,dir*3.34,.01,dir*3.34,.26)
        strip(outer,dir*3.34,.26,lip,.26)
        strip(outer,lip,.26,lip,0)
        if(s<4)continue
        w.beam('steel',a.at(dir*3.5,.26),a.at(dir*3.5,1.19),.056,6)
        for(const y of [.65,1.16]) w.beam('steel',a.at(dir*3.5,y),b.at(dir*3.5,y),.047,6)
        if(!bank){
          strip(beam,dir*2.7,-.54,dir*2.7,-1.3)
          strip(beam,dir*2.7-.23,-1.31,dir*2.7+.23,-1.31)
        }
      }
    }
    if(s<94)strip(flank,3.64,-.56,-3.64,-.56)
    if(s<38&&b.s>=38||s<77&&b.s>=77)
      w.face(flank,b.at(-3.64,-8),b.at(3.64,-8),b.at(3.64,-.55),b.at(-3.64,-.55))
  }
  const road=w.finish()
  road.name='Ground / east access and pass road'
  for(const node of road.children){
    if(node.material===rock)node.castShadow=false
  }
  return centres
}
