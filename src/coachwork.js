import { BufferAttribute, Vector3, Shape, ExtrudeGeometry, CylinderGeometry } from 'three'

// Position in metres after decoding the C4S quantization transform. The
// dimensions correspond to the existing joint masks in panels.js.
// Disable the geometric groove before subpixel MSAA extrapolation can
// sparkle. The procedural panel mask remains active at every distance.
export const panelDetail = (pixels, active) => pixels > (active ? 1.14 : 1.42)
const sat = (x) => Math.min(1, Math.max(0, x))
function door(x, y, z) {
  const drop = 1 - sat((y - 0.257) / 0.663)
  const side = Math.max(-0.694 + 0.087 * drop - z, z - 0.664 + 0.114 * drop * drop) + 0.063
  const sill = 0.32 - y
  return Math.min(Math.max(side, sill), 0) + Math.hypot(Math.max(0, side), Math.max(0, sill)) - 0.063
}
function bonnet(x, y, z) {
  const side = Math.abs(x) - (0.436 + 0.176 * sat((z + 2.243) / 1.292)) + 0.043
  const tip = -2.2 + 0.04 * x * x - z
  return Math.min(Math.max(side, tip), 0) + Math.hypot(Math.max(0, side), Math.max(0, tip)) - 0.043
}

// Intersect the actual triangles with contours on both sides of the
// stamped panel, keeping the interpolated baked occlusion and winding.
// The thin channel is closed by a recessed floor instead of a hole.
export function pressJoints(geo) {
  const attr = geo.attributes
  const pos = Array.from(attr.position.array),
    norm = Array.from(attr.normal.array),
    color = Array.from(attr.color.array)
  let index = geo.index.array
  const point = (i) => new Vector3().fromArray(pos, 3 * i)
  for (const dist of [door, bonnet]) {
    const isDoor = dist === door
    const n = pos.length / 3,
      values = [],
      weight = []
    const cuts = [-0.0055, -0.0031, -0.00165, 0.00165, 0.0031, 0.0055]
    for (let i = 0; i < n; i++) {
      const x = pos[3 * i],
        y = pos[3 * i + 1],
        z = pos[3 * i + 2]
      values.push(dist(x, y, z))
      weight.push(
        isDoor
          ? sat((Math.abs(x) - 0.738) / 0.084) * sat((0.92 - y) / 0.066)
          : sat((y - 0.579) / 0.043) * sat((-0.951 - z) / 0.066),
      )
    }
    const next = [],
      shared = new Map()
    function intersection(a, b, c, k) {
      if (a > b) [a, b] = [b, a]
      const key = (a * 1000000 + b) * 8 + k
      if (shared.has(key)) return shared.get(key)
      const id = values.length,
        t = (c - values[a]) / (values[b] - values[a])
      values.push(c)
      weight.push(weight[a] + (weight[b] - weight[a]) * t)
      for (const arr of [pos, norm, color])
        for (let i = 0; i < 3; i++) arr.push(arr[a * 3 + i] + (arr[b * 3 + i] - arr[a * 3 + i]) * t)
      shared.set(key, id)
      return id
    }
    function emit(poly) {
      for (let i = 2; i < poly.length; i++) next.push(poly[0], poly[i - 1], poly[i])
    }
    for (let j = 0; j < index.length; j += 3) {
      const a = index[j],
        b = index[j + 1],
        c = index[j + 2]
      const lo = Math.min(values[a], values[b], values[c]),
        hi = Math.max(values[a], values[b], values[c])
      if (lo >= 0.0055 || hi <= -0.0055 || !(weight[a] + weight[b] + weight[c])) {
        next.push(a, b, c)
        continue
      }
      let poly = [a, b, c]
      for (const [k, plane] of cuts.entries()) {
        if (plane <= lo || plane >= hi) continue
        const left = [],
          right = []
        let prev = poly[poly.length - 1]
        for (const now of poly) {
          if ((values[prev] - plane) * (values[now] - plane) < 0) {
            const v = intersection(prev, now, plane, k)
            left.push(v)
            right.push(v)
          }
          if (values[now] <= plane) left.push(now)
          if (values[now] >= plane) right.push(now)
          prev = now
        }
        emit(left)
        poly = right
      }
      emit(poly)
    }
    index = next
    const normal = new Vector3()
    for (let i = 0; i < values.length; i++) {
      const d = Math.abs(values[i])
      if (d > 0.0055 || !weight[i]) continue
      const p = point(i)
      normal.fromArray(norm, 3 * i).normalize()
      const amount = weight[i] * (0.00052 * sat((0.0055 - d) / 0.0024) + 0.0023 * sat((0.0031 - d) / 0.00145))
      p.addScaledVector(normal, -amount).toArray(pos, 3 * i)
      normal.toArray(norm, 3 * i)
      for (let k = 0; k < 3; k++) color[i * 3 + k] *= 1 - (0.36 * amount) / 0.00282
    }
  }
  const out = [],
    p = new Vector3(),
    q = new Vector3(),
    r = new Vector3(),
    normal = new Vector3(),
    u = new Vector3()
  const xyz = new Float32Array(pos)
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2]
    p.fromArray(xyz, 3 * a)
    q.fromArray(xyz, 3 * b).sub(p)
    r.fromArray(xyz, 3 * c).sub(p)
    q.cross(r)
    if (q.lengthSq() <= 1e-20) continue
    normal
      .fromArray(norm, 3 * a)
      .add(u.fromArray(norm, 3 * b))
      .add(u.fromArray(norm, 3 * c))
    if (q.dot(normal) > 0) out.push(a, b, c)
    else out.push(a, c, b)
  }
  geo.setAttribute('position', new BufferAttribute(xyz, 3))
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(norm), 3))
  geo.setAttribute('color', new BufferAttribute(new Uint8Array(color), 3, true))
  geo.setIndex(out)
  return geo
}

// Taper the end plates around the actual wing tips at z=1.896..2.112 m.
// Shape coordinates become (-z,y) after rotating the extrusion into place.
export function wingTips(part, carbon, metal, dark) {
  const outline = new Shape()
  outline.moveTo(-1.861, 1.255)
  outline.quadraticCurveTo(-1.867, 1.289, -1.908, 1.29)
  outline.bezierCurveTo(-2.01, 1.299, -2.116, 1.317, -2.175, 1.298)
  outline.quadraticCurveTo(-2.195, 1.289, -2.18, 1.253)
  outline.lineTo(-2.122, 1.157)
  outline.quadraticCurveTo(-2.11, 1.141, -2.079, 1.144)
  outline.bezierCurveTo(-1.973, 1.151, -1.879, 1.214, -1.861, 1.255)
  const shape = new ExtrudeGeometry(outline, {
    depth: 0.006,
    bevelSegments: 2,
    bevelThickness: 0.001,
    bevelSize: 0.001,
    curveSegments: 9,
  })
  shape.rotateY(Math.PI / 2)
  for (const side of [-1, 1]) {
    part(carbon, shape.clone().translate(side * 0.96 - 0.003, 0, 0))
    for (const z of [1.926, 2.064]) {
      part(
        dark,
        new CylinderGeometry(0.009, 0.009, 0.009, 14).rotateZ(Math.PI / 2).translate(side * 0.961, 1.244, z),
      )
      part(
        metal,
        new CylinderGeometry(0.005, 0.005, 0.012, 6).rotateZ(Math.PI / 2).translate(side * 0.961, 1.244, z),
      )
    }
  }
  shape.dispose()
}
