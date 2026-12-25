import { BufferAttribute, Vector3 } from 'three'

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

// Undo the race-extension transform that was applied before compressing
// ar-91.glb. Flood the connected wing surfaces down to their mounting feet.
// The nearby 1.024 m high engine grille shares this material.
export function aerokit(geo) {
  const p = geo.attributes.position,
    t = geo.index.array
  const selected = new Uint8Array(p.count)
  for (let i = 0; i < p.count; i++) selected[i] = +(p.getY(i) > 1.03)
  let change
  do {
    change = false
    for (let i = 0; i < t.length; i += 3) {
      const a = t[i],
        b = t[i + 1],
        c = t[i + 2]
      const count = selected[a] + selected[b] + selected[c]
      if (count === 0 || count === 3) continue
      selected[a] = selected[b] = selected[c] = 1
      change = true
    }
  } while (change)
  for (let i = 0; i < p.count; i++)
    if (selected[i]) {
      const y = p.getY(i)
      const ramp = sat((y - 0.964) / (0.098 + 0.145))
      const h = y - 0.145 * ramp
      p.setXYZ(i, p.getX(i) / (1 + 0.253 * sat((h - 1.063) / 0.012)), h, p.getZ(i) - 0.08 * ramp)
    }
  geo.computeVertexNormals()
  return geo
}
