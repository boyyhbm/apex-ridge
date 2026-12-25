// Approximated elevations of the three wings seen across the Eau Rouge.
// Axes are those of the survey footprint. Distances are in metres.
// The outside faces are made of piers and spandrels, leaving actual reveals.
// Only the unobservable interior behind the glazing is solid.
export function salons(g, plaster, iron, felt, aluminium, glass, slate, brick) {
  const pitch = 3.12
  for (const [x, z, len, storeys] of [
    [6, -3, 15, 3],
    [6, 14, 18, 2],
    [18, 10, 32, 2],
  ]) {
    const y = pitch * storeys
    g('wall', plaster, x, y / 2 - 0.6, z, 10.36, y + 1.2, len - 0.64, 0.76)
    g('basement', iron, x, 0.28, z, 11.19, 0.67, len + 0.15)
    g('lintel', iron, x, y - 0.14, z, 11.48, 0.24, len + 0.17)
    for (const dir of [-1, 1]) {
      g('drain', felt, x + 5.52 * dir, y / 2, z - len / 2, 0.176, y, 0.18)
      g('eave', felt, x + 5.64 * dir, y, z, 0.32, 0.35, len + 1.15)
      g('roof', felt, x + dir * 2.85, y + 1.38, z, 6.67, 0.31, len + 1, 1, -dir * 0.5)
      // Local U follows the row of windows. Depth increases towards the street.
      for (const flank of [true, false]) {
        const face = (key, mat, u, v, d, w, h, t, tint = 1) => {
          if (flank) g(key, mat, x + dir * (5.5 + d), v, z + u, t, h, w, tint)
          else g(key, mat, x + u, v, z + dir * (len * 0.5 + d), w, h, t, tint)
        }
        const span = flank ? len - 0.64 : 11
        const n = flank ? Math.round(span / 2.5) : 5
        const bay = span / n,
          width = 1.38,
          height = 1.74,
          bottom = 0.91
        const pier = bay - width
        for (let level = 0; level < storeys; level++) {
          const base = pitch * level
          const c = base + bottom + height * 0.5
          const above = pitch - bottom - height
          face('wall', plaster, 0, base + bottom * 0.5, -0.16, span, bottom, 0.32, 0.95)
          face('wall', plaster, 0, base + pitch - above * 0.5, -0.16, span, above, 0.32, 0.81)
          for (let j = 0; j <= n; j++) {
            const edge = j === 0 || j === n
            const a = (j - 0.5 * n) * bay
            const u = a + (j === 0 ? 0.25 : j === n ? -0.25 : 0) * pier
            face('wall', plaster, u, c, -0.16, edge ? pier / 2 : pier, height, 0.32)
            if (j === n) continue
            const centre = a + bay / 2
            const room = j * 41 + level * 13 + len * 17 + dir * 53 + (flank ? 31 : 0)
            const variation = Math.sin(room * 18.76) * 0.5 + 0.5
            // The dark jamb extends behind the glazing and cannot sit flush
            // with the render. Drip sills project beyond the masonry.
            face('surround', iron, centre, c, -0.246, width, height, 0.105, 0.69)
            face(
              'window',
              glass,
              centre,
              c,
              -0.183,
              width - 0.116,
              height - 0.12,
              0.039,
              0.41 + variation * 0.49,
            )
            face('sill', slate, centre, base + bottom - 0.032, -0.032, width + 0.21, 0.094, 0.36, 0.83)
            face('muntin', aluminium, centre, c, -0.128, 0.056, height - 0.08, 0.075, 0.53)
            face('muntin', aluminium, centre, c + 0.412, -0.124, width - 0.085, 0.066, 0.059, 0.67)
            if (variation > 0.53) {
              const drop = 0.18 + (1.28 * (variation - 0.53)) / 0.47
              face(
                'blind',
                aluminium,
                centre,
                c + height * 0.5 - 0.062 - drop * 0.5,
                -0.156,
                width - 0.128,
                drop,
                0.01,
                0.17 + 0.39 * variation,
              )
            }
          }
        }
      }
    }
    g('chimney', brick, x + 1, y + 2.74, z - 3, 0.98, 2.8, 0.82)
    g('cap', iron, x + 1, y + 4.14, z - 3, 1.12, 0.15, 1.03)
    for (let k = 0; k < 6; k++) g('wall', plaster, x, y + 0.24 + 0.46 * k, z, 11 - 1.82 * k, 0.48, len)
  }
}
