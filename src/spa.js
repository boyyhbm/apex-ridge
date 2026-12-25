import { leftEdge, lookup } from './sector-map.js'
import { vertical, cross } from './spa-data.js'
const length = 7004
// Periodic Hermite interpolation with tangents derived from adjacent grades.
// Local longitudes are fixed by the existing centreline, not by these heights.
const slopes = vertical.map(([s, h], i) => {
  const [a, y] = vertical[(i + vertical.length - 1) % vertical.length]
  const [b, z] = vertical[(i + 1) % vertical.length]
  const left = (h - y) / ((s - a + length) % length)
  const right = (z - h) / ((b - s + length) % length)
  return left * right <= 0 ? 0 : (2 * left * right) / (left + right)
})
export function spaHeight(at) {
  const s = ((at % length) + length) % length
  const i = s < 2000 ? Math.floor(s / 20) : s < 2040 ? 100 : 101 + Math.floor((s - 2040) / 60)
  const [a, y] = vertical[i],
    [b, z] = vertical[i + 1] || [length, 0]
  const t = (s - a) / (b - a)
  return (
    y +
    (z - y) * t * t * (3 - 2 * t) +
    (b - a) * t * (1 - t) * ((1 - t) * slopes[i] - t * slopes[(i + 1) % slopes.length])
  )
}
const unit = (x) => Math.min(1, Math.max(0, x))
function smooth(t) {
  const u = unit(t)
  return u * u * (3 - 2 * u)
}
const blend = (a, b, t) => a + (b - a) * t
function slice(s, j) {
  const f = unit((s - 600) / 800) * 20
  const i = Math.min(19, Math.floor(f))
  return blend(cross[i][j], cross[i + 1][j], smooth(f - i))
}
// 8 m baseline avoids fitting local roughness or a single drain to the bank.
export function spaBank(s) {
  const fade = smooth((s - 550) / 80) * smooth((1460 - s) / 95)
  return fade ? (slice(s, 3) - slice(s, 2)) * 0.125 * fade : 0
}
export function spaGround(s, x, standard) {
  const u = Math.abs(x)
  if (s < 540 || s > 1460 || u < 10) return standard
  const h23 = slice(s, x < 0 ? 1 : 4),
    h50 = slice(s, x < 0 ? 0 : 5)
  const offset = blend(h23, h50, unit((u - 23) / 27)) - Math.sign(x) * 10 * spaBank(s)
  return blend(standard, offset, smooth((s - 540) / 120) * smooth((1460 - s) / 120) * smooth((u - 10) / 13))
}

// Approximate paved escape areas around Eau Rouge and Raidillon based on
// circuit photographs. Not legal track limits or measured barrier locations.
export function spaEscape(s, side) {
  const bell = (center, width) => Math.exp(-(((s - center) / width) ** 2))
  if (side < 0 && s >= 640 && s <= 1300) return lookup(leftEdge, s) - 9.42
  if (s < 715 || s > 1400) return 0
  return side < 0 ? 10.8 * bell(1013, 79) : 7.6 * bell(900, 52) + 11.4 * bell(1157, 77)
}
export const spaPaved = (s) => s >= 800 && s < 1280

// Taper in the first and last 6 metres of each raised kerb. Both geometry
// and wheel contacts sample the same ramps, on the same 2 m grid.
const left = [
  [630, 666],
  [874, 956],
  [1110, 1192],
  [1250, 1290],
]
const right = [
  [630, 666],
  [966, 1086],
  [1172, 1290],
]
export function spaKerb(s, side) {
  if (s < 640 || s >= 1280) return 1
  for (const [a, b] of side < 0 ? left : right)
    if (s >= a && s <= b) return Math.min(1, (s - a) / 6, (b - s) / 6)
  return 0
}

// Bands use absolute offsets from the centre of the asphalt. Widths here
// are shared between the ribbon builder and individual tyre contact points.
export const sectorPaving = (s, side) => (side < 0 ? s >= 800 : s >= 1120)
export const sectorApron = (s, side) => 7.93 + unit((s - 860) / 38) * (side < 0 ? 1.13 : 0.04)
export const outerBand = (s, side, wall) => blend(sectorApron(s, side), wall, 0.76)

export function sectorDirt(s, x, leftWall) {
  const u = Math.abs(x)
  if (u <= 7.07) return 0
  const paved = 0.12 * unit((u - 7.07) * 4.3)
  if (!sectorPaving(s, x)) return blend(paved, 1, smooth((u - sectorApron(s, x) + 0.1) / 0.2))
  if (x < 0 && s >= 960) return blend(paved, 1, smooth((u - outerBand(s, x, leftWall) + 0.1) / 0.2))
  return paved
}

// Both cockpit passes share the same blend at the ends of the test sector.
export function sectorOptics(c, model) {
  if (!c.spa || model) return 0
  return smooth((c.s - 610) / 80) * (1 - smooth((c.s - 1240) / 70))
}
