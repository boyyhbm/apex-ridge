// Fit the layne racing gloves in the rotating wheel frame. Manipulate each mirrored hand in
// cylindrical millimetres. Keep wrist and cuff planted for arm tracking.
export function fit992(source) {
  const geo = source.clone()
  const p = geo.attributes.position
  const soft = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  const weight = (x) => Math.exp(-x * x)
  for (let i = 0; i < p.count; i++) {
    const x = 1000 * p.getX(i),
      y = 1000 * p.getY(i),
      z = 1000 * p.getZ(i)
    if (z >= 104) continue
    const r = Math.hypot(x, y),
      v = Math.atan2(y, Math.abs(x)) * 166
    const lift = soft(15, 48, v),
      finger = soft(173, 129, r)
    const curl = (0.35 + 0.65 * soft(0, -19, z)) * soft(167, 108, r)
    const palm = soft(104, 24, z)
    let rr =
      r +
      (6 + 20 * weight((r - 161) / 58) - 5 * weight((v + 34) / 25) + 10 * lift * finger) * palm -
      soft(-1, -30, z) * 8 +
      14 * curl -
      22 * lift * soft(14, 48, z) * palm
    let zz =
      z -
      palm * (6 + 4 * weight((v - 7) / 40) + lift * (4 + 14 * finger)) -
      6 * soft(-4, -21, z) * soft(161, 134, r) -
      6 * lift * finger * soft(0, -10, z)
    // A foreshortened thumb in the race grip is almost flat on top of
    // the touring wheel. Recover volume at its distal joint, bend the tip
    // back to the inner edge. Offset the heel from the spoke.
    const thumb = soft(184, 141, r) * soft(18, 34, z) * soft(86, 64, z) * soft(15, 35, y)
    rr += thumb * 9
    zz += thumb * ((z - 42) * 0.78 + 6 - 10 * soft(148, 106, r))
    const back = soft(180, 205, r) * soft(0, 35, z) * palm
    rr += back * (7 + 2 * weight((v - 20) / 17))
    zz += back * 2
    // Tuck the curled fingertips behind the horizontal spoke. Keep them on
    // the outboard side of the paddle, with a round instead of flat fingertip.
    const tuck = soft(-3, -13, zz) * soft(179, 148, rr) * soft(54, 27, Math.abs(y - 6))
    rr += tuck * soft(147, 114, rr) * 14
    zz -= tuck * soft(-58, -12, zz) * 23
    // Resolve contact against the same oval and thumb swell as flat-six.js.
    const swell = weight((y / r - 0.28) / Math.sqrt(0.022)),
      center = 166 - 4 * swell
    const norm = Math.hypot((rr - center) / (16.5 + 4.5 * swell), zz / (20 + 3 * swell))
    if (norm < 1.18) {
      const offset = 0.024 + 0.046 * weight((v - 42) / 16)
      const target = 1 + offset + 0.033 * soft(0.94, 1.18, norm)
      const k = (target + (Math.max(0, norm - 1.09) * (0.147 - offset)) / 0.09) / norm
      rr = center + (rr - center) * k
      zz *= k
    }
    p.setXYZ(i, (0.001 * x * rr) / r, (0.001 * y * rr) / r, 0.001 * zz)
  }
  geo.computeVertexNormals()
  return geo
}
