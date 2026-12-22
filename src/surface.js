import { BufferAttribute, Vector3 } from 'three'

// Prepare the full body meshes once, after decoding to metres. Transport
// normals along the chord of each curved strip to reduce quantization noise
// without pulling a roof edge toward the adjacent upright.
export function finishSurface(g) {
  const { position, normal, color } = g.attributes
  const p = position.array,
    n = normal.array,
    t = g.index.array,
    count = position.count
  const key = (a, b) => (a < b ? a * count + b : b * count + a)
  const edges = new Map()
  const a = new Vector3(),
    b = new Vector3(),
    e = new Vector3(),
    m = new Vector3()
  const hard = new Uint8Array(count),
    winding = new Int8Array(t.length / 3)
  for (let i = 0; i < t.length; i += 3) {
    const u = t[i],
      v = t[i + 1],
      w = t[i + 2]
    m.fromArray(p, 3 * u)
    a.fromArray(p, 3 * v).sub(m)
    b.fromArray(p, 3 * w).sub(m)
    e.crossVectors(a, b)
    const area = e.length()
    // Quantization may collapse a sliver to a point or line.
    if (area < 1e-10) continue
    const height = area / Math.max(a.length(), b.length(), a.distanceTo(b))
    e.divideScalar(area)
    const x = e.dot(m.fromArray(n, 3 * u)),
      y = e.dot(m.fromArray(n, 3 * v)),
      z = e.dot(m.fromArray(n, 3 * w))
    const agreement = Math.min(x, y, z)
    // Double-sided materials reverse back-facing normals. Orient the
    // isolated backward faces to agree with their stored shading normals.
    winding[i / 3] = Math.abs(x + y + z) < 1e-6 ? 2 : x + y + z < 0 ? -1 : 1
    // Lock both endpoints of any edge touching a narrow sliver or a
    // discontinuity. Never create a midpoint beyond the adjacent face.
    if (height < 0.0028 || agreement < 0.55) hard[u] = hard[v] = hard[w] = 1
    for (let j = 0; j < 3; j++) {
      const k = key(t[i + j], t[i + ((j + 1) % 3)])
      edges.set(k, (edges.get(k) || 0) + 1)
    }
  }
  const sums = new Float32Array(n.length),
    weights = new Float32Array(count)
  function collect(i, v, w) {
    sums[3 * i] += v.x * w
    sums[3 * i + 1] += v.y * w
    sums[3 * i + 2] += v.z * w
    weights[i] += w
  }
  for (const [k, amount] of edges) {
    const i = Math.floor(k / count),
      j = k % count
    a.fromArray(n, 3 * i)
    b.fromArray(n, 3 * j)
    e.fromArray(p, 3 * j).sub(m.fromArray(p, 3 * i))
    const d = e.length()
    if (d < 0.003 || d > 0.27 || a.dot(b) < 0.89) continue
    e.divideScalar(d)
    const da = a.dot(e),
      db = b.dot(e)
    // Mismatched tangents indicate a crease or a separate stamped part.
    const w = 1 / (1 + ((da + db) / 0.095) ** 2 + (d / 0.12) ** 2)
    collect(i, b.addScaledVector(e, -2 * db), w)
    collect(j, a.addScaledVector(e, -2 * da), w)
    if (hard[i] || hard[j] || amount !== 2 || d < 0.027 || Math.abs(da + db) > 0.11) continue
    // At least 0.3 mm of curvature, capped at 3.5 mm. Never subdivide a
    // free edge, a material boundary or a non-manifold connection.
    const rise = ((db - da) * d) / 8
    if (Math.abs(rise) > 0.0003 && Math.abs(rise) < 0.0035) edges.set(k, -1)
  }
  for (let i = 0; i < count; i++) {
    if (hard[i]) continue
    a.fromArray(n, 3 * i).multiplyScalar(2.2 + weights[i] * 0.32)
    a.add(m.fromArray(sums, 3 * i))
      .normalize()
      .toArray(n, 3 * i)
  }
  const points = [],
    normals = [],
    colors = []
  for (const [k, value] of edges) {
    if (value !== -1) continue
    const i = Math.floor(k / count),
      j = k % count
    a.fromArray(n, 3 * i)
    b.fromArray(n, 3 * j)
    m.fromArray(p, 3 * i)
    e.fromArray(p, 3 * j).sub(m)
    // Cubic Hermite midpoint, with both tangents projected onto their
    // respective panels. Each pair of triangles shares a single midpoint.
    m.addScaledVector(e, 0.5)
      .addScaledVector(a, -e.dot(a) / 8)
      .addScaledVector(b, e.dot(b) / 8)
    a.add(b)
    e.normalize()
    a.addScaledVector(e, -a.dot(e)).normalize()
    edges.set(k, count + points.length / 3)
    points.push(m.x, m.y, m.z)
    normals.push(a.x, a.y, a.z)
    for (let c = 0; c < 3; c++)
      colors.push(Math.round((color.array[3 * i + c] + color.array[3 * j + c]) * 0.5))
  }
  const index = []
  const mid = (i, j) => {
    const v = edges.get(key(i, j))
    return v >= count ? v : -1
  }
  // Rotate the winding so the single split (or single unsplit) comes first.
  function two(i, j, k, u) {
    index.push(i, u, k, u, j, k)
  }
  function three(i, j, k, v, w) {
    index.push(i, j, v, i, v, w, w, v, k)
  }
  for (let h = 0; h < t.length; h += 3) {
    if (!winding[h / 3]) continue
    if (winding[h / 3] === 2) {
      // Normals tangent to a collapsed bevel carry no orientation.
      // Give this face its own flat normal without moving the seam.
      m.fromArray(p, 3 * t[h])
      e.crossVectors(a.fromArray(p, 3 * t[h + 1]).sub(m), b.fromArray(p, 3 * t[h + 2]).sub(m)).normalize()
      for (let j = h; j < h + 3; j++) {
        const start = 3 * t[j]
        index.push(count + points.length / 3)
        points.push(...p.subarray(start, start + 3))
        colors.push(...color.array.subarray(start, start + 3))
        normals.push(e.x, e.y, e.z)
      }
      continue
    }
    if (winding[h / 3] < 0) {
      index.push(t[h], t[h + 2], t[h + 1])
      continue
    }
    const i = t[h],
      j = t[h + 1],
      k = t[h + 2],
      u = mid(i, j),
      v = mid(j, k),
      w = mid(k, i)
    switch (+(u >= 0) + 2 * (v >= 0) + 4 * (w >= 0)) {
      case 0:
        index.push(i, j, k)
        break
      case 1:
        two(i, j, k, u)
        break
      case 2:
        two(j, k, i, v)
        break
      case 4:
        two(k, i, j, w)
        break
      case 6:
        three(i, j, k, v, w)
        break
      case 5:
        three(j, k, i, w, u)
        break
      case 3:
        three(k, i, j, u, v)
        break
      case 7:
        index.push(i, u, w, u, j, v, w, v, k, u, v, w)
    }
  }
  function extend(name, attr, extra) {
    const data = new attr.array.constructor(attr.array.length + extra.length)
    data.set(attr.array)
    data.set(extra, attr.array.length)
    g.setAttribute(name, new BufferAttribute(data, 3, attr.normalized))
  }
  extend('position', position, points)
  extend('normal', normal, normals)
  extend('color', color, colors)
  g.setIndex(index)
  return g
}
