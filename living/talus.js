import * as T from 'three'
import { geometry, mesh, sequence, tau } from './fabric.js'

// Jointed bedrock on steep cuts. Rows follow a common direction of dip,
// fragmenting into smaller loose blocks downslope. The buried course follows
// the actual terrain triangles and shares the same solar lighting.
export function talus(c) {
  const rand=sequence(63417),p=[],uv=[],indices=[],color=[]
  const station=(x,z,r,a,h)=>{
    const y=c.forestFloor(x,z), n=5+Math.floor(rand()*3)
    const tint=.53+.42*rand()
    const dip=.16+.18*rand()
    const point=(u,y,v,t)=>{
      const x0=x+u*Math.cos(a)-v*Math.sin(a)
      const z0=z+v*Math.cos(a)+u*Math.sin(a)
      p.push(x0,y,z0)
      uv.push(.15*x0+.09*z0,.21*y+.043*z0)
      color.push(t*tint*.95,t*tint*.91,t*tint*.87)
    }
    const base=p.length/3
    for(let i=0;i<n;i++){
      const phase=tau*(i+.33*rand())/n
      const u=r*Math.cos(phase)*(.75+.46*rand())
      const v=.75*r*Math.sin(phase)*(.71+.4*rand())
      point(u,y-r*1.1,v,.47)
      point(.8*u,y+h+u*dip-.15*r*rand(),.69*v,.92)
    }
    point(0,y+h+.135*r,0,1.05)
    for(let i=0;i<n;i++){
      const j=base+i*2,k=base+((i+1)%n)*2
      indices.push(j,j+1,k,k,j+1,k+1,j+1,base+2*n,k+1)
    }
  }
  for(let i=0;i<(c.eco?120:290);i++){
    const z=-154-340*rand()
    const x=(rand()>.54?-1:1)*(37+rand()*169)
    const h=c.forestFloor(x,z)
    const dx=c.forestFloor(x+3,z)-h,dz=c.forestFloor(x,z+3)-h
    const grade=Math.hypot(dx,dz)/3
    if(grade<.32||c.serviceLane(x,z,11))continue
    const a=Math.atan2(dz,dx)+Math.PI/2+.38*(rand()-.5)
    const ca=Math.cos(a),sa=Math.sin(a)
    const r=.93+rand()*Math.min(3.1,grade*4.6)
    // A fractured ledge has a shared strike. Joint spacing and the
    // amount emerging from the soil vary independently along it.
    const count=1+Math.floor(6*rand())
    let along=-.48*r*(count-1)
    for(let j=0;j<count;j++){
      const across=r*(rand()-.5)*1.12
      const u=x+ca*along-sa*across,v=z+sa*along+ca*across
      const size=r*(.37+.73*rand())*(across>0?.77:1)
      if(!c.serviceLane(u,v,6)){
        station(u,v,size,a+.59*(rand()-.5),size*(.07+.45*rand()))
      }
      along+=r*(.58+.93*rand())
    }
  }
  if(!p.length)return
  const g=geometry(p,uv,indices,color)
  const m=new T.MeshLambertMaterial({map:c.tex.stone,vertexColors:true})
  const obj=mesh(c.scene,g,m,false,false)
  obj.name='Ridge / jointed outcrops'
}
