import * as T from 'three'
export const { PI, sin, cos } = Math,
  tau = 2 * PI
export const v = (...p) => new T.Vector3(...p)
export const polar = (r, a, y = 0) => [sin(a) * r, y, cos(a) * r]
export function sequence(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}
export function canvasMap(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export function geometry(p, uv, idx, colors) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  if (colors) g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
export function mesh(group, g, m, cast = true, receive = true) {
  const o = new T.Mesh(g, m)
  o.castShadow = cast
  o.receiveShadow = receive
  group.add(o)
  return o
}
export const standard = (color, metalness = 0.06, roughness = 0.55, options = {}) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, ...options })
export function palette(tex) {
  const repeat = (map, n) => {
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.repeat.setScalar(n)
    map.anisotropy = 6
    return map
  }
  const shadow = canvasMap(128, 128, (c) => {
    const r = c.createRadialGradient(64, 64, 3, 64, 64, 64)
    for (const [a, b] of [
      [0, 0.85],
      [0.46, 0.63],
      [0.8, 0.22],
      [1, 0],
    ])
      r.addColorStop(a, 'rgba(18,19,21,' + b + ')')
    c.fillStyle = r
    c.fillRect(0, 0, 128, 128)
  })
  const seam = canvasMap(512, 512, (c) => {
    c.fillStyle = '#eeeeeb'
    c.fillRect(0, 0, 512, 512)
    const rand = sequence(9)
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        c.fillStyle = 'rgba(75,73,71,' + (0.03 + rand() * 0.16) + ')'
        c.fillRect(i * 64, j * 64, 64, 64)
        c.strokeStyle = '#aaa9a1'
        c.strokeRect(i * 64, j * 64, 64, 64)
      }
  })
  const m = {
    bench: standard(0x41494b, 0.13, 0.61),
    seating: standard(0xffffff, 0.07, 0.5, { side: T.DoubleSide }),
    floor: standard(0x798280, 0.11, 0.44),
    tool: standard(0x37536b, 0.3, 0.49),
    rubber: standard(0x1f2121, 0, 0.84),
    dark: standard(0x302e29, 0.02, 0.94),
    roof: standard(0x9ca4a7, 0.48, 0.46),
    titanium: standard(0xb9c0c5, 0.64, 0.34),
    steel: standard(0x788087, 0.7, 0.39),
    truss: standard(0x41494c, 0.6, 0.37),
    thin: standard(0x212931, 0.55, 0.44),
    concrete: standard(0xcdc6bd, 0.025, 0.78, { map: repeat(tex.stone, 0.24) }),
    tiles: standard(0xbbb4a8, 0.1, 0.56, { map: repeat(seam, 0.11) }),
    curb: standard(0xd9d3c8, 0.06, 0.65),
    road: standard(0xfbfafa, 0.025, 0.71, { map: repeat(tex.asphalt, 0.104) }),
    apron: standard(0xe0dcd2, 0.04, 0.68, { map: repeat(tex.asphalt.clone(), 0.15) }),
    grass: standard(0x91ab71, 0.01, 0.95, { map: repeat(tex.turf, 0.09) }),
    hedge: standard(0x53692f, 0.01, 0.88),
    red: standard(0x8c211c, 0.21, 0.49),
    white: standard(0xe2ded3, 0.04, 0.64),
    glazing: standard(0x51707d, 0.57, 0.112, {
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      envMapIntensity: 1.04,
    }),
    smoked: standard(0x20333b, 0.56, 0.18, { envMapIntensity: 1.45 }),
    warm: standard(0x704d33, 0.22, 0.52),
    gold: standard(0xffedcd, 0.25, 0.3, { emissive: 0xffc674 }),
    lamp: standard(0xfff8d7, 0, 0.43, { emissive: 0xffe6ac }),
    tail: standard(0xcb2612, 0.16, 0.4, { emissive: 0xff2504 }),
    shadow: new T.MeshBasicMaterial({
      map: shadow,
      opacity: 0.7,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    pool: new T.MeshBasicMaterial({
      map: shadow,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
      color: 0xffe1ae,
    }),
  }
  m.shadow.forceSinglePass=m.pool.forceSinglePass=true
  // An independently drawn warm light footprint. No screen-space filters.
  m.pool.map = canvasMap(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [s, t] of [
      [0, 1],
      [0.25, 0.78],
      [0.72, 0.18],
      [1, 0],
    ])
      g.addColorStop(s, 'rgba(255,255,255,' + t + ')')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  if (tex.mesh) {
    tex.mesh.colorSpace = T.SRGBColorSpace
    m.fence = new T.MeshLambertMaterial({
      map: repeat(tex.mesh, 1),
      alphaTest: 0.28,
      alphaToCoverage: true,
      side: T.DoubleSide,
    })
  }
  for (const [mat, n] of [
    [m.concrete, 0.24],
    [m.floor, 0.3],
    [m.curb, 0.35],
    [m.tiles, 0.27],
    [m.apron, 0.15],
    [m.road, 0.104],
  ]) {
    const asphalt = mat === m.road || mat === m.apron
    const source = asphalt ? tex.aggregate : tex.formwork
    if (source) {
      mat.normalMap = repeat(source.clone(), n)
      mat.normalScale.setScalar(asphalt ? 0.44 : 0.21)
    }
    if (asphalt && tex.wear) {
      mat.roughnessMap = repeat(tex.wear.clone(), n)
      mat.roughness = 1
    }
  }
  return m
}
// Per-building, per-material indexed batches. Metre-based UVs keep paving, seams
// and brushed finishes at a consistent scale along a curve and around corners.
// Shared lettering atlas. All signs are registered before the first frame.
// Leave a gutter for minification and avoid a full 1K canvas per bay number.
function signCell(m, text, ratio, bg, fg) {
  if (!m.signs) {
    const map = canvasMap(2048,1024,()=>{})
    const stock = standard(0xffffff,.07,.45,{map,emissiveMap:map,emissive:0x81796b})
    m.signs={map,stock,x:0,y:0}
  }
  const sheet=m.signs, {map}=sheet
  const w=Math.min(616,Math.round(104*ratio)), h=104
  if (sheet.x+w+12>2048) {sheet.x=0;sheet.y+=120}
  const x=sheet.x+6, y=sheet.y+6
  if (y+h>1024) throw Error('Architectural lettering atlas is full')
  sheet.x+=w+12
  const ctx=map.image.getContext('2d')
  ctx.fillStyle=bg
  ctx.fillRect(x-6,y-6,w+12,h+12)
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='bold 69px sans-serif'
  ctx.fillStyle=fg
  ctx.fillText(text,x+w*.5,y+h*.54,w*.91)
  const l=x/2048,r=(x+w)/2048,t=1-y/1024,b=1-(y+h)/1024
  return [sheet.stock,[l,b,r,b,r,t,l,t]]
}
export class Workshop {
  constructor(root, m, x = 0, z = 0, a = 0) {
    this.m = m
    this.group = new T.Group()
    this.group.position.set(x, 0, z)
    this.group.rotation.y = a
    root.add(this.group)
    this.packets = new Map()
    this.angle = a
  }
  world(x, z, y = 0) {
    const { angle: a, group: g } = this
    return [g.position.x + x * cos(a) + z * sin(a), y, g.position.z + z * cos(a) - x * sin(a)]
  }
  face(key, a, b, c, d, uv) {
    if (!this.packets.has(key)) this.packets.set(key, { p: [], uv: [], i: [] })
    const bch = this.packets.get(key),
      i = bch.p.length / 3
    const tri = a[0]===d[0] && a[1]===d[1] && a[2]===d[2]
    bch.p.push(...a,...b,...c)
    const tex=uv || [0,0,1,0,1,1,0,1]
    bch.uv.push(...(tri?tex.slice(0,6):tex))
    bch.i.push(i,i+1,i+2)
    if (!tri) {
      bch.p.push(...d)
      bch.i.push(i,i+2,i+3)
    }
  }
  box(k, x, y, z, w, h, d, r = 0) {
    const u = w * 0.5 * cos(r),
      t = w * 0.5 * sin(r),
      l = d * 0.5 * sin(r),
      q = d * 0.5 * cos(r)
    const p = (a, b, c) => [x + a * u + c * l, y + b * h * 0.5, z - a * t + c * q]
    const [a, b, c, e, f, g, i, j] = [
      p(-1, -1, 1),
      p(1, -1, 1),
      p(1, 1, 1),
      p(-1, 1, 1),
      p(-1, -1, -1),
      p(1, -1, -1),
      p(1, 1, -1),
      p(-1, 1, -1),
    ]
    const front = [0, 0, w, 0, w, h, 0, h],
      side = [0, 0, d, 0, d, h, 0, h]
    this.face(k, a, b, c, e, front)
    this.face(k, g, f, j, i, front)
    this.face(k, b, g, i, c, side)
    this.face(k, f, a, e, j, side)
    this.face(k, e, c, i, j, [0, 0, w, 0, w, d, 0, d])
    this.face(k, f, g, b, a)
  }
  beam(k, a, b, r = 0.09, n = 5, top = r) {
    const p = v(...a),
      q = v(...b),
      axis = q.clone().sub(p).normalize(),
      u = v()
        .crossVectors(axis, Math.abs(axis.y) > 0.94 ? v(1, 0, 0) : v(0, 1, 0))
        .normalize(),
      w = v().crossVectors(axis, u)
    const point = (p, i, r) =>
      p
        .clone()
        .addScaledVector(u, r * cos((i * tau) / n))
        .addScaledVector(w, r * sin((i * tau) / n))
        .toArray()
    for (let j = 0; j < n; j++) {
      const c = point(q, j, top),
        d = point(q, j + 1, top)
      const uv=k==='concrete' ? [tau*j*r/n,0,tau*(j+1)*r/n,0,
        tau*(j+1)*r/n,p.distanceTo(q),tau*j*r/n,p.distanceTo(q)]:undefined
      this.face(k, point(p, j, r), point(p, j + 1, r), d, c,uv)
      if (r > 0.3) this.face(k, b, c, d, b)
    }
  }
  disc(k, x, y, z, r, n = 48) {
    for (let j = 0; j < n; j++) {
      const p = (i) => [x + sin((i * tau) / n) * r, y, z + cos((i * tau) / n) * r]
      this.face(
        k,
        [x, y, z],
        p(j),
        p(j + 1),
        [x, y, z],
        [x, z, p(j)[0], p(j)[2], p(j + 1)[0], p(j + 1)[2], x, z],
      )
    }
  }
  spot(x, z, w, d, y = 0.1, k = 'shadow') {
    this.face(
      k,
      [x - w / 2, y, z + d / 2],
      [x + w / 2, y, z + d / 2],
      [x + w / 2, y, z - d / 2],
      [x - w / 2, y, z - d / 2],
    )
  }
  sign(text, x, y, z, w, h, bg = '#151b20', fg = '#ffffff', rot = 0) {
    const [stock,uv] = signCell(this.m,text,w/h,bg,fg)
    const dx=w*.5*cos(rot), dz=w*.5*sin(rot)
    this.face(stock,[x-dx,y-h*.5,z+dz],[x+dx,y-h*.5,z-dz],
      [x+dx,y+h*.5,z-dz],[x-dx,y+h*.5,z+dz],uv)
  }
  // Fold fixed secondary coordinate frames (stair flights and showcases)
  // into the same local indexed batch as their enclosing building.
  join(parent) {
    for (const [k,b] of this.packets) {
      if (!parent.packets.has(k)) parent.packets.set(k,{p:[],uv:[],i:[]})
      const out=parent.packets.get(k), offset=out.p.length/3
      for(let i=0;i<b.p.length;i+=3)out.p.push(...this.world(b.p[i],b.p[i+2],b.p[i+1]))
      out.uv.push(...b.uv)
      for(const i of b.i)out.i.push(i+offset)
    }
    this.packets.clear()
    this.group.removeFromParent()
  }
  finish() {
    const coated=[]
    for (const [k, b] of this.packets) {
      const finish = this.m.coatings?.get?.(k)
      if (finish) { coated.push({b,finish});continue }
      const mat = this.m[k] || k
      const o = mesh(
        this.group,
        geometry(b.p, b.uv, b.i),
        mat,
        !mat.transparent && !['lamp', 'gold', 'tail', 'tiles', 'grass', 'road', 'apron', 'white'].includes(k),
      )
      o.userData.staticPacket = true
      if (k==='pool') o.userData.lightingOnly=true
      if (mat.transparent) o.renderOrder = k === 'glazing' ? 2 : 1
    }
    if (coated.length) {
      const verts=coated.reduce((n,{b})=>n+b.p.length/3,0)
      const nindex=coated.reduce((n,{b})=>n+b.i.length,0)
      const positions=new Float32Array(verts*3), colors=new Uint8Array(verts*3)
      const params=new Uint8Array(verts*4)
      const ids=verts>65535 ? new Uint32Array(nindex) : new Uint16Array(nindex)
      let head=0,n=0
      for (const {b,finish} of coated) {
        const {linear,metal,rough}=finish
        const base=linear.map(x=>Math.round(x*255))
        const spec=[Math.round(metal*255),Math.round(rough*255),0,0]
        positions.set(b.p,head*3)
        for(const i of b.i)ids[n++]=head+i
        for(let i=0;i<b.p.length;i+=3) {
          colors.set(base,head*3)
          params.set(spec,head++*4)
        }
      }
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.BufferAttribute(positions,3))
      g.setAttribute('color',new T.BufferAttribute(colors,3,true))
      g.setAttribute('_finish',new T.BufferAttribute(params,4,true))
      g.setIndex(new T.BufferAttribute(ids,1))
      g.computeVertexNormals()
      const o=mesh(this.group,g,this.m.alloys)
      o.userData.staticPacket = true
      o.name='Folded sheet and metalwork'
      o.castShadow=this.group.name!=='Interior'
    }
    this.packets.clear()
    return this.group
  }
}
