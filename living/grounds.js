import * as T from 'three'
import { talus } from './talus.js'
import { reflectionTerrain,terrainSectors } from './terrain-sectors.js'
import { approach } from './approach.js'
import { ridge, catchment } from './watershed.js'
import { kerbProfile } from '../src/ride.js'
import { Workshop, mesh, geometry, v, cos, sin, PI, tau, standard, sequence } from './fabric.js'
const clamp = T.MathUtils.clamp
function noise(x, z) {
  const a = Math.floor(x),
    b = Math.floor(z),
    f = (x, z) => (Math.sin(x * 17.53 + z * 79.52) * 4563) % 1
  const u = x - a,
    l = z - b,
    m = u * u * (3 - 2 * u),
    n = l * l * (3 - 2 * l)
  return (1 - n) * ((1 - m) * f(a, b) + m * f(a + 1, b)) + n * ((1 - m) * f(a, b + 1) + m * f(a + 1, b + 1))
}
const smooth = T.MathUtils.smoothstep
const mound = (x, z, rx, rz) => Math.exp(-((x / rx) ** 2 + (z / rz) ** 2))
// A tributary running below the west scree slope. Keep the wash to the
// left of the switchbacks and below the graded road all the way upstream.
function wash(z) {
  return -61+13*sin(.038*z)+9*sin(.015*z)+4*sin(.091*z)+17*mound(0,z+185,1,77)
}
function channel(x, z) {
  return x - 12 + 45 * sin(z * .008 + 2.44) + z * 0.03
}
// The roadbed stays at survey datum. The outer shoulders are cut into a
// series of overlapping alluvial fans, spurs and a glacial trough.
function height(x, z) {
  const d = Math.hypot(x, z)
  const terrace =
    3.6 * mound(x + 100, z + 19, 13, 44) +
    2.4 * mound(x - 105, z - 58, 16, 30) +
    1.8 * mound(x + 57, z - 75, 14, 18) +
    2.9 * mound(x - 84, z + 99, 28, 12) +
    3 * mound(x + 85, z + 105, 24, 17)
  const bank = terrace * smooth(d, 85, 100) * smooth(Math.abs(x) + Math.max(-z - 65, 0), 78, 96)
  if (d < 129) return -0.088 + bank * (1.16 + 0.2 * noise(0.17 * x, 0.15 * z))
  const slope = smooth(d, 133, 227),
    fold = smooth(d, 250, 480)
  const cross = channel(x, z),
    shoulder = smooth(Math.abs(cross), 30, 244)
  const rock = smooth(d, 244, 612)
  const basin = (1 - shoulder) * (-7 - 10 * fold)
  const spur =
    shoulder * (9 + 12 * fold) * (1 + 0.48 * sin(0.013 * x + 0.022 * z) + 0.46 * noise(0.009 * x, 0.006 * z))
  const talus =
    noise(x * 0.025, z * 0.019) + 0.52 * noise(0.068 * x, 0.042 * z) + 0.21 * noise(0.118 * x, 0.109 * z)
  const peaks = ridge(x, z)
  // The foot of a cliff retains larger scree. Upper ridgelines read from
  // survey data, without periodic sine ridges or an artificial snow border.
  const exposed = smooth(peaks, 22, 86)
  const fan = basin + spur + (1 + shoulder * 3.3) * talus
  // Quartzite shoulders bound the depression. Keep the floor open behind
  // the grandstand. Break the steepest slopes with branching scour lines.
  const west=mound(x+148+37*sin(.019*z),z+284,77,178)
  const east=mound(x-227-51*sin(.013*z),z+344,102,183)
  const fault=x+.26*z+8*talus
  const ribs=Math.abs(noise(fault*.077,z*.016))
  const terraces=1.6*Math.floor(smooth(ribs,.12,.74)*3.1)
  const divide=(37*west+47*east)*(1+.32*noise(x*.027,z*.019))+
    (west+east)*(7*ribs+terraces)
  const gully=Math.abs(noise(x*.018+talus*.065,z*.008))
  const incised=divide*(.71+.28*smooth(gully,.04,.3))-.88*Math.exp(-((cross*.18)**2))
  const open=smooth(Math.abs(cross),33,209)
  const altitude=1+.64*open*smooth(d,470,1080)+.41*smooth(d,570,1340)
  const bed=z< -130?(1-smooth(Math.abs(x-wash(z)),1,11))*smooth(-z,130,165)*(1-smooth(-z,485,598)):0
  const high = peaks*altitude - 47*(1-open)*(1-smooth(d,610,885)) + (2.9 + 3.7 * exposed) * talus
  return -0.088 + bank * (1.16 + 0.2 * noise(0.17 * x, 0.15 * z)) +
      slope * (fan + (high - fan) * rock + incised - 2.4*bed)
}
function woodland(x, z) {
  const wet = noise(x * 0.018, z * 0.013)
  const cover = noise(x * 0.039 + wet * 0.34, z * 0.036) + 0.35 * noise(x * 0.086, z * 0.092)
  const opening = 1 - smooth(Math.abs(channel(x, z)), 35, 122)
  const common = noise(x*.006+wet*.28, z*.0057)
  const edge = noise(x*.094,z*.094)
  const alluvial = mound(x+8,z+242,96,98)
  return smooth(wet*.59 + cover*.28 + common*.51 + .108*edge - opening*.69 - alluvial*.47, -.35, .39)
}
function mountains(c, ridgeShader) {
  const p = [],
    uv = [],
    indices = [],
    colors = [],
    cols = c.eco?224:[264,352,472,654,880][c.level],
    outer = c.eco?94:[104,122,151,186,223][c.level],
    inner = c.eco?31:[35,40,52,68,88][c.level],
    rows = inner+outer
  // One watertight radial surface. The old overlap between the square lawn
  // and a second terrain mesh formed a circular tonal seam from the air.
  const radii = Array.from({length:rows+1},(_,j)=>j<=inner ?
    122*(j/inner)**.75 : 122+1.43*(j-inner)+1730*((j-inner)/outer)**2.21)
  const landform=(x,z)=>c.grade(x,z,height(x,z))
  const a = new T.Color(),
    b = new T.Color()
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i < cols; i++) {
      const r = radii[j],
        x = sin((i * tau) / cols) * r,
        z = cos((i * tau) / cols) * r,
        y = r < 159 ? c.shoulder(x,z):landform(x,z)
      p.push(x, y, z)
      uv.push(x * 0.033, z * 0.033)
      const local = noise(x * 0.047, z * 0.045),
        woods = woodland(x, z),
        shade = noise(x * 0.009, z * 0.016)
      a.set(0x718051)
        .lerp(b.set(0x304833), woods)
        .multiplyScalar(1.09 + 0.35 * local + 0.23 * shade)
      const slope = r<118 ? 0 : Math.hypot(landform(x+2,z)-y,landform(x,z+2)-y)*.5
      a.lerp(b.set(0x83796b), smooth(slope, 0.21, 0.57))
      const frost = smooth(y + local * 9 + 9 * shade - 12 * slope, 64, 99)
      a.lerp(b.set(0x848786), frost)
      // Broad-scale horizon visibility in concavities. Direct lighting is
      // still computed in the material from the current sun position.
      const rise = r<172?0:height(x - 39, z - 10) - y
      a.multiplyScalar(1 - .41 * smooth(rise, 3, 21)*smooth(r,172,286))
      colors.push(a.r, a.g, a.b)
      const k = j * cols + i,
        l = j * cols + ((i + 1) % cols)
      if (j) indices.push(k - cols, k, l - cols, l - cols, k, l)
    }
  // Sample the *rendered* triangle, not the underlying continuous height
  // function. This matters when steep ridges cross coarse outer rings.
  c.forestFloor=(x,z)=>{
    const az=(Math.atan2(x,z)/tau+1)%1*cols
    const i=Math.floor(az)
    const delta=tau/cols
    const left=Math.sin((i+1-az)*delta)/Math.sin(delta)
    const right=Math.sin((az-i)*delta)/Math.sin(delta)
    const d=Math.hypot(x,z)*(left+right)
    if(d<1e-5)return p[1]
    let low=0,high=rows
    while(high-low>1){
      const mid=(low+high)>>1
      if(radii[mid]<=d)low=mid
      else high=mid
    }
    const a=low*cols+i
    const b=low*cols+(i+1)%cols
    const u=(d-radii[low])/(radii[high]-radii[low])
    const across=right/(left+right)*d
    const y=k=>p[3*k+1]
    if(low>0&&across<(1-u)*radii[low])return y(a)*(1-u)+y(a+cols)*u+(y(b)-y(a))*across/radii[low]
    return y(b)*(1-u)+y(b+cols)*u+(y(a+cols)-y(b+cols))*(d-across)/radii[high]
  }
  const alpine = standard(0xffffff, 0, 1, { map: c.tex.alpine, vertexColors: true })
  c.tex.alpine.wrapS = c.tex.alpine.wrapT = T.RepeatWrapping
  alpine.color.setScalar(1.16)
  ridgeShader(alpine)
  const terrain=geometry(p,uv,indices,colors)
  c.terrainTick=terrainSectors(terrain,cols,radii)
  const basin=mesh(c.scene, terrain, alpine, false, true)
  basin.name='Mountain basin / surveyed terrain'
  c.probeTerrain={basin,coarse:reflectionTerrain(terrain,cols,rows,inner)}
  c.signal?.addEventListener('abort',()=>c.probeTerrain.coarse.dispose(),{once:true})
}
function path(coords, closed = true) {
  const curve = new T.CatmullRomCurve3(
    coords.map(([x, z]) => v(x, 0, z)),
    closed,
  )
  curve.arcLengthDivisions = 1200
  const L = curve.getLength()
  const at = (s, d = 0, h = 0) => {
    s = closed ? ((s % L) + L) % L : clamp(s, 0, L)
    const p = curve.getPointAt(s / L),
      t = curve.getTangentAt(s / L)
    return [p.x + d * t.z, h, p.z - d * t.x]
  }
  return { at, L, curve }
}
function ribbon(w, r, key, a, b, y, s = 0, end = r.L, step = 2) {
  for (let q = s; q < end - 0.001; q += step) {
    const n = Math.min(end, q + step)
    w.face(key, r.at(q, a, y), r.at(n, a, y), r.at(n, b, y), r.at(q, b, y), [a, q, a, n, b, n, b, q])
  }
}
export function grounds(c) {
  const w = new Workshop(c.scene, c.m)
  approach(c)
  const r = path([
    [-14, 99],
    [-30, 68],
    [-72, 39],
    [-78, 12],
    [-59, -31],
    [-76, -63],
    [-58, -73],
    [-6, -66],
    [57, -58],
    [93, -67],
    [116, -39],
    [106, -4],
    [86, 27],
    [80, 67],
    [50, 88],
    [4, 110],
  ])
  const road = path(
    [
      [1, 42],
      [-24, 31.7],
      [-41, 9],
      [-39, -13],
      [-24, -35],
      [9, -42],
      [35, -26],
      [44, 1],
      [33, 24],
      [1, 42],
    ],
    false,
  )
  // Horizontal safety envelope sampled from the same curved road used by traffic.
  const stations = r.curve.getSpacedPoints(Math.ceil(r.L))
  const survey=new Map()
  for (const p of stations) for(let j=-2;j<=2;j++) for(let i=-2;i<=2;i++){
    const key=Math.floor(p.x/20)+i+64*(Math.floor(p.z/20)+j)
    if(!survey.has(key)) survey.set(key,[])
    survey.get(key).push(p)
  }
  c.shoulder = (x, z) => {
    const h = c.grade(x,z,height(x,z))
    const r = Math.hypot(x, z)
    if(r>157||r<52)return h
    let gap = 625
    const ix=Math.floor(x/20), iz=Math.floor(z/20)
    const closest=survey.get(ix+64*iz)
    if (closest) for(const p of closest) gap=Math.min(gap,(x-p.x)**2+(z-p.z)**2)
    const clearance=Math.sqrt(gap)
    // Keep the paddock slab, parking and all access routes on datum. Grade
    // the outer cut and a shallow rain swale outside the five-metre verge.
    const disturbed=smooth(r,95,118)*(1-smooth(r,135,157))
    const drain=-.33*Math.exp(-(((clearance-11.9)/1.4)**2))
    const lip=smooth(clearance,10.6,15.2)*(.91+.42*noise(x*.093,z*.12))
    return -.088 + (h+.088)*smooth(clearance,11.8,20.2)+disturbed*(drain+lip)
  }
  mountains(c,catchment(c))
  talus(c)
  c.track = r
  c.road = road
  const exclude = (road, width) => {
    const P = road.curve.getSpacedPoints(Math.ceil(road.L / 2))
    return (x, z) => P.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < width * width)
  }
  const circuit = exclude(r, 10.7),
    lane = exclude(road, 5.1)
  c.paved = (x, z) => circuit(x, z) || lane(x, z) || c.serviceLane(x,z)
  const plant = c.plant
  c.plant = (g, x, z, h, ...more) => {
    const [u, , t] = g.world(x, z)
    if (c.serviceLane(u,t,h*.29))return
    if (g.group !== w.group) {
      plant(g, x, z, h, ...more)
      return
    }
    if (
      Math.abs(u) < 140 &&
      Math.abs(t) < 125 &&
      ((Math.abs((u - 35) * 0.887 - (t - 46) * 0.462) < 23.6 &&
        Math.abs((u - 35) * 0.462 + (t - 46) * 0.887) < 9) ||
        (Math.abs(u - 59) < 18.6 && (Math.abs(t - 16) < 11 || Math.abs(t + 27) < 8)) ||
        (Math.abs(u) < 16.5 && t > 70 && t < 89) ||
        circuit(u, t) ||
        lane(u, t) ||
        (Math.abs(u) < 7 && t > 33) ||
        (Math.abs(t - 24 + 0.51 * (-44 - u)) < 7 && u < -25 && u > -60))
    )
      return
    if (more.length === 1) more.push(c.forestFloor(u,t)-.04)
    plant(g, x, z, h, ...more)
  }
  const accent = standard(0xe9a268, 0.03, 0.6, { emissive: 0xff3605 })
  c.apex = accent
  // Section follows the Frenet frame. Asphalt, flush edge paint, kerb, barrier
  // and runoff use a common arc-length parametrisation.
  ribbon(w, r, 'apron', -9.2, 9.2, -0.045)
  ribbon(w, r, 'road', -6.65, 6.65, 0.002,0,r.L,.82)
  ribbon(w, road, 'apron', -3.85, 3.85, 0.004)
  for (let s = 0; s < road.L; s += 5.5) ribbon(w, road, 'white', -0.066, 0.066, 0.028, s, s + 2.35)
  // Rubber is part of the track material so its roughness and albedo
  // follow the same tyre path and it needs no transparent second pass.
  for (const side of [-1, 1]) {
    for (let s = 0; s < r.L; s += 22.5) {
      ribbon(w, r, 'truss', side * 6.53 - 0.11, side * 6.53 + 0.11, 0.022, s, s + 1.36)
      for (let j = 0; j < 10; j++)
        ribbon(
          w,
          r,
          'steel',
          side * 6.53 - 0.105,
          side * 6.53 + 0.105,
          0.038,
          s + 0.132 * j,
          s + 0.132 * j + 0.043,
        )
    }
  }
  const rail=c.m.steel.clone()
  rail.color.set(0xb2bdc3)
  rail.side=T.DoubleSide
  rail.roughness=.41
  const enamel=[0xe8e7d7,0xae281e].map((tint)=>{
    const m=standard(tint,.015,.71,{map:c.tex.stone,side:T.DoubleSide})
    m.color.multiplyScalar(2.36)
    return m
  })
  for (const side of [-1, 1]) {
    const off = (x) => x * side
    ribbon(w, r, 'white', off(6.11) - 0.11, off(6.11) + 0.11, 0.03)
    ribbon(w, road, 'curb', off(3.84) - 0.14, off(3.84) + 0.14, 0.074)
    for (let j = 0; j < r.L; j += 2.9) {
      const p = r.at(j, off(8.76)),
        n = Math.min(j + 2.9, r.L)
      const curve = Math.abs(r.curve.getTangentAt(j / r.L).dot(r.curve.getTangentAt(n / r.L))) < 0.9992
      if (curve || p[0] < -21) {
        const enamelMat=enamel[Math.round(j/2.9)%2]
        const shape=[[6.18,0],...kerbProfile]
        const sample=(pos,k,h=1)=>r.at(pos,off(shape[k][0]),.009+shape[k][1]*h)
        const span=n-j
        for(let l=0;l<shape.length-1;l++){
          const a=shape[l][0],b=shape[l+1][0]
          for(const [u,t,g0,g1] of [[0,.5,.75,1],[.5,1,1,.75]]){
            const q=j+u*span, e=j+t*span
            w.face(enamelMat,sample(q,l,g0),sample(e,l,g1),sample(e,l+1,g1),sample(q,l+1,g0),[a,q,a,e,b,e,b,q])
          }
        }
        if (p[0] < -50 && p[2] < 30) ribbon(w, r, accent, off(7.3) - 0.1, off(7.3) + 0.1, 0.08, j, n)
      }
      if (p[2] > -79 && p[2] < -50 && Math.abs(p[0]) < 52) continue
      const roll=c.level>0?[[.04,-.005],[-.07,.034],[-.012,.154],[-.07,.27],[.04,.308]]:[[0,0],[0,.297]]
      for (let layer=0;layer<3;layer++){
        const point=(s,k)=>r.at(s,off(8.7+roll[k][0]),.112+.315*layer+roll[k][1])
        for(let k=0;k<roll.length-1;k++)
          w.face(rail,point(j,k),point(n,k),point(n,k+1),point(j,k+1))
      }
      w.box('truss', p[0], 0.48, p[2], 0.14, 1.12, 0.14)
    }
  }
  c.m.steel.side = T.DoubleSide
  for (const [x, z, u, d] of [
    [0, 64, 8, 43],
    [-49, 9, 21, 7],
    [59, 16, 35, 19],
    [59, -27, 38, 16.4],
    [59, 5, 7, 21],
    [14, -82, 117, 13],
    [37, 32, 8, 18],
    [9, 79, 31.7, 17],
  ]) {
    w.box('apron', x, -0.05, z, u, 0.12, d)
  }
  for (let i = -6; i <= 6; i++) {
    const h = i * 8
    w.box('concrete', h, 2.18, -84 + h * 0.125, 7.88, 4.32, 8)
    w.box('thin', h, 1.7, -79.94 + h * 0.125, 7.37, 3.38, 0.22)
    w.box(i % 3 ? 'roof' : 'red', h, 4.47, -84 + h * 0.125, 7.99, 0.41, 9.4)
    w.box('lamp', h, 3.66, -79.72 + h * 0.125, 7.68, 0.17, 0.22)
  }
  for (const s of [-1, 1]) {
    w.box('curb', s * 4, 0.08, 58, 0.21, 0.159, 31)
    w.box('curb', s * 5.34, 0.01, 58, 2.52, 0.07, 31)
    w.box('hedge', s * 7, 0.39, 58, 1.09, 0.77, 30)
    for (let i = 0; i < 5; i++) {
      const x = s * 5.49,
        z = 46 + 6 * i
      lamp(x, z, 3.66, 0)
      w.box('white', s * 0.1, 0.052, z, 0.11, 0.016, 2.9)
    }
  }
  for (const s of [-1, 1])
    for (let i = 1; i <= 7; i++) {
      if (i === 1 && s < 0) continue
      w.box('white', i * 3.1, 0.035, 79 + s * 5.44, 0.089, 0.018, 5.45)
      w.box('curb', i * 3.1 + 1.55, 0.105, 79 + s * 7.42, 1.53, 0.19, 0.28)
      if ((i + s) % 3) c.car(w, i * 3.1 + 1.48, 79 + s * 5.37, s > 0 ? 0 : PI, 0.017)
    }
  // Edge stones, accessible dropped crossing and recessed parking spurs.
  for(const [x,z,width,depth] of [[59,16,35,19],[61,-27,34,14],[9,79,31.7,17]]){
    for(const dir of [-1,1]){
      const head=z+dir*depth*.5
      w.box('curb',x,.05,head,width+.21,.16,.19)
      const half=(depth-6.2)*.5
      for(const sign of [-1,1]){
        const end=x+width*.5*sign
        w.box('curb',end,.055,head-half*.5*dir,.19,.16,half)
      }
      for(let i=0;i<4;i++){
        const dx=x+(i-1.5)*width*.226
        w.box('truss',dx,.019,head-dir*.28,1.3,.014,.29)
        for(let j=-4;j<=4;j++)w.box('steel',dx+j*.139,.035,head-dir*.28,.033,.015,.29)
      }
    }
  }
  for (const z of [70.5, 87.6]) w.box('curb', 15.4, 0.083, z, 19.1, 0.19, 0.23)
  for (const x of [6.8, 15.2, 23.2]) {
    lamp(x, 88.36, 5.6, 0)
    for (const z of [89.72, 91.47]) if (!c.paved(x, z)) c.plant(w, x, z, 4.2 + 1.3 * sin(x * z), 'oak')
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = s * 5.42,
        z = 48 + i * 6
      w.box('thin', x, 0.26, z, 0.36, 0.49, 0.42)
      w.box('steel', x, 0.47, z, 0.39, 0.073, 0.45)
    }
    for (let j = 0; j < 4; j++) {
      const x = s * 6.32,
        z = 48 + j * 6
      w.box('warm', x, 0.48, z, 0.59, 0.133, 2.4)
      for (const d of [-0.87, 0.87]) w.box('steel', x, 0.27, z + d, 0.47, 0.42, 0.18)
    }
  }
  for (const x of [32, 38, 44, 50, 56]) {
    const z = 71 + (x - 32) * -0.18
    if (!c.paved(x, z)) {
      c.plant(w, x, z, 5.5 + sin(x), 'oak')
      w.spot(x, z, 7, 5, 0.052)
    }
  }
  for (const x of [-15, 15])
    for (let i = 0; i < 4; i++) {
      const z = 42 + i * 6
      w.box('curb', x, 0.13, z, 5.4, 0.36, 4.4)
      w.box('hedge', x, 0.49, z, 5.15, 0.42, 4.14)
      w.spot(x, z, 9, 7, 0.068)
    }
  // Walking link from the west end of the north parking aisle to TECH 06.
  // The footway falls to meet the lot, without a step in the wheel path.
  w.face('tiles',[39.24,.034,-30],[43.86,.034,-30],[43.86,.074,-35.3],[39.24,.074,-35.3],[0,0,4.62,0,4.62,5.3,0,5.3])
  for(const x of [39.34,43.76]){
    w.box('curb',x,.063,-32.64,.18,.143,5.31)
    for(const z of [-30.41,-33.16])c.fit?.(w,'Bollard','steel',x,.142,z)
  }
  for(let i=0;i<6;i++)w.box('white',41.58,.033,-29.3+i*.88,3.22,.014,.39)
  // Painted grid boxes, kerb joint lines and pit lane apron.
  for (let i = 0; i < 8; i++) {
    const x = -60 + i * 7.9,
      z = -72.8 + i * 1.04
    w.box('apron', x, 0.015, z, 7.99, 0.052, 6, -0.13)
    w.box('white', x, 0.052, z, 0.084, 0.018, 5.8, -0.13)
  }
  for (let i = 0; i < 8; i++) {
    const z = 5 + i * 2.7
    w.box('white', 71, 0.054, z, 2.1, 0.021, 0.13)
  }
  const rand = sequence(148)
  for (const z of [-27, 16])
    for (let i = -5; i <= 5; i++) {
      const x = 58 + i * 3.1
      for (const s of [-1, 1]) {
        w.box('white', x - 1.55, 0.048, z + s * 5.5, 0.076, 0.02, 5)
        if (rand() > 0.36 && Math.abs(x - 59) > 3.4 && x > 46)
          c.car(w, x, z + s * 5.5, s > 0 ? 0.02 : PI, 0.029)
      }
    }
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) w.box('white', s * (4.59 + i * 0.68), 0.054, 42, 0.35, 0.03, 4.3)
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * tau
    const p = road.at((road.L * i) / 18, 4.52)
    lamp(p[0], p[2], 6.1, a)
  }
  for (let s = 0; s < r.L; s += 38) {
    const p = r.at(s, 10.36)
    lamp(p[0], p[2], 11, 0)
  }
  function lamp(x, z, h, a) {
    w.beam('truss', [x, 0, z], [x, h, z], 0.104, 6, 0.067)
    w.box('steel', x, h, z, 1.6, 0.18, 0.65, a)
    w.box('lamp', x, h - 0.116, z, 1.56, 0.075, 0.61, a)
    w.spot(x, z, 1.7, 1.7, 0.109)
    w.spot(x, z, h * 1.7, h * 1.67, 0.113, 'pool')
  }
  // The spectator fence is outside the impact barrier. Walkway and service
  // openings are kept clear on the pit straight.
  if (c.m.fence)
    for (let s = 0; s < r.L; s += 3.8) {
      const t = Math.min(s + 3.8, r.L),
        p = r.at(s, 9.32)
      if (p[2] < -50 && Math.abs(p[0]) < 52) continue
      w.face(
        'fence',
        r.at(s, 9.32, 0.82),
        r.at(t, 9.32, 0.82),
        r.at(t, 9.32, 2.89),
        r.at(s, 9.32, 2.89),
        [0, 0, 2, 0, 2, 1, 0, 1],
      )
      w.beam('steel', r.at(s, 9.32, 0), r.at(s, 9.32, 2.94), 0.045)
      w.beam('steel', r.at(s, 9.32, 2.88), r.at(t, 9.32, 2.88), 0.035)
    }
  // Flags are anchored at the hoist. Ripples run through the free edge.
  const cloth = new T.PlaneGeometry(3.4, 1.95, 12, 4)
  cloth.translate(1.7, 0, 0)
  for (let i = 0; i < 9; i++) {
    const x = i * 3.5 - 16,
      z = -45.7 + i * 0.22
    w.beam('steel', [x, 0, z], [x, 10, z], 0.074)
    const f = mesh(c.scene, cloth, i % 2 ? c.m.white : c.m.red, false)
    f.position.set(x, 8.85, z)
    f.rotation.y = -0.55
  }
  c.flags = cloth
  c.m.red.side = c.m.white.side = T.DoubleSide
  // Hedges, trees, verge gardens. No roots are scattered on asphalt or in buildings.
  for (let i = 0; i < r.L; i += 2.4) {
    const [x, , z] = r.at(i, 13 + rand() * 11)
    if (Math.hypot(x, z) > 65 && !(Math.abs(x) < 53 && z < -68))
      c.plant(w, x, z, 5 + rand() * 10, rand() < 0.52 ? 'fir' : 'oak')
  }
  for (const [x, z, count, h] of [
    [-23, 48, 5, 8],
    [17, 68, 6, 6],
    [-10, 60, 4, 7],
    [80, 9, 13, 9],
    [14, 29, 4, 5],
    [45, -16, 6, 6],
    [12, -33, 4, 7],
    [-48, -18, 8, 10],
    [57, 38, 5, 6],
    [-29, -46, 17, 8],
    [62, 29, 7, 6],
    [70, -12, 5, 10],
    [12, 67, 6, 8],
    [-15, 52, 4, 6],
    [-60, 5, 6, 8],
    [78, -37, 6, 11],
    [53, 59, 6, 8],
    [34, -126, 7, 9],
  ]) {
    for (let i = 0; i < count; i++) {
      const u = x + (rand() - 0.5) * 12,
        b = z + (rand() - 0.5) * 9
      c.plant(w, u, b, h * (0.64 + 0.68 * rand()), rand() < 0.24 ? 'fir' : 'oak')
    }
  }
  // Clear saddles and meadows. Seed stands on suitable slopes and put
  // younger trees around their edges rather than tiling the horizon.
  const belt = sequence(2770)
  const roots=new Map()
  // Keep the younger edge cohorts and prevent mature crowns being stacked
  // several times at the same point. A sparse grid is cheaper than an all-pairs pass.
  function spaced(x,z,h){
    const ix=Math.floor(x/6),iz=Math.floor(z/6)
    for(let j=iz-1;j<=iz+1;j++)for(let i=ix-1;i<=ix+1;i++){
      const neighbours=roots.get(i+512*j)
      if(neighbours)for(const p of neighbours){
        if((p.x-x)**2+(p.z-z)**2<Math.min(6,(h+p.h)*.147)**2)return false
      }
    }
    const key=ix+512*iz
    if(!roots.has(key))roots.set(key,[])
    roots.get(key).push({x,z,h})
    return true
  }
  for(let z=-143;z>-530;z-=2.2+belt()*3.1){
    const x=wash(z), clump=noise(x*.079,z*.037)
    if(clump<-.25)continue
    for(let j=0;j<4;j++){
      const sign=belt()>.45?-1:1
      const u=x+sign*(3+belt()*12),v=z+belt()*9
      const h=(j===0?8:1.75)+belt()*(j===0?4:3)
      if(!spaced(u,v,h)||c.serviceLane(u,v,6))continue
      c.plant(w,u,v,h,belt()<.68?'oak':'fir',c.forestFloor(u,v)-.15)
    }
  }
  for (let i = 0; i < Math.round((c.eco?12100:15500) * c.q.density); i++) {
    const a = (belt() - 0.5) * (i % 4 ? 2.62 : tau),
      d = 128 + Math.pow(belt(), 0.87) * 606
    const x = sin(a) * d,
      z = -cos(a) * d
    if (z > 110 && Math.abs(x) < 102 && d < 208) continue
    const canopy = woodland(x, z)
    const gap = smooth(Math.abs(channel(x,z)), 26, 107) * .87 + .13
    if (belt() > (.018 + canopy * .99) * (z < 0 ? gap + (1 - gap) * smooth(d, 260, 500) : 1)) continue
    const h = c.grade(x,z,height(x, z)),
      slope = Math.hypot(c.grade(x+3,z,height(x+3,z))-h, c.grade(x,z+3,height(x,z+3))-h)
    if (slope > 2.24 || h>83+16*belt()) continue
    const species = belt() > 0.65 + canopy * 0.19 + h * 0.003 ? 'oak' : 'fir'
    const size = (4.4 + canopy * 6.1 + belt() * 5.8)*(1-.32*smooth(h,47,94))
    const count = c.level === 0 ? 3 : 4 + Math.floor(belt() * 5)
    for (let n = 0; n < count; n++) {
      const u = x + (belt() - 0.5) * 24,
        v = z + (belt() - 0.5) * 24
      if (Math.hypot(u, v) < 122 || (u > 93 && v < 0 && d < 143)) continue
      const treeHeight=size*(1.02-.071*n+.42*belt())
      if(!spaced(u,v,treeHeight))continue
      c.plant(
        w,
        u,
        v,
        treeHeight,
        n>1&&belt()<.23 ? (species==='fir'?'oak':'fir'):species,
        c.forestFloor(u,v)-.33,
      )
    }
  }
  // Vegetation islands follow the valley contour. The sparse tier retains
  // the shoulders of the distant road without paying for more close meshes.
  const upland=sequence(347814)
  for(let n=0;n<(c.level===0?1020:1740);n++){
    const z=-154-655*upland(),x=620*(upland()-.5)
    const humidity=woodland(x,z)
    const crownBase=c.forestFloor(x,z)
    if(crownBase>115||crownBase< -13||Math.abs(channel(x,z))<30||c.serviceLane(x,z,10))continue
    const strata=noise(x*.015,z*.028)
    if(.44*humidity+.34*strata+.23*noise(x*.047,z*.012)<.23)continue
    const size=(7+upland()*8)*(1-.46*smooth(crownBase,66,117))
    const ox=c.forestFloor(x+6,z)-crownBase,oz=c.forestFloor(x,z+6)-crownBase
    const incline=Math.hypot(ox,oz)
    if(incline>5.3)continue
    const az=Math.atan2(ox,-oz)
    for(let i=0;i<13;i++){
      const along=(upland()-.5)*53,cross=(upland()-.5)*23
      const u=x+along*cos(az)-cross*sin(az),v=z+along*sin(az)+cross*cos(az)
      const h=size*(.41+.6*upland())
      if(!spaced(u,v,h))continue
      c.plant(w,u,v,h,(upland()<.14&&crownBase<59)?'oak':'fir',c.forestFloor(u,v)-.28)
    }
  }
  w.finish().name='Ground / circuit, parking and spectator access'
}
