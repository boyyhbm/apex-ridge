// Site coordinates are metres. +X follows the apron. +Z points right.
import { rows } from '../src/valley-data.js'
import { kerb } from '../src/ride.js'
export const { sin, cos, hypot, max, min, abs, PI } = Math
export const clamp = (a, b, c) => min(c, max(b, a))
export function ease(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const radius = 74,
  start = 82,
  end = start + (PI * radius) / 2,
  finish = 268
export function gradeY(s) {
  return 6.7 * ease(28, 188, s) - 1.9 * ease(195, 300, s)
}
export function grade(s) {
  return gradeY(s + 0.5) - gradeY(s - 0.5)
}
export function width(s) {
  return 3.8 + 2.42 * ease(31, 68, s)
}
export function path(s, d = 0, h = 0) {
  const a = clamp((s - start) / radius, 0, PI / 2)
  return [
    min(start, s) + (radius - d) * sin(a),
    gradeY(s) + h,
    radius - (radius - d) * cos(a) + max(0, s - end),
  ]
}
// Project onto the closest of both tangent segments and the circular section.
export function project(x, z) {
  const u = x - start,
    v = radius - z
  if (u > 0 && v > 0) return [start + radius * Math.atan2(u, v), radius - hypot(u, v)]
  if (u < v) return [x, z]
  return [end - v, radius - u]
}
export const paved = (s, d) => gradeY(s) + (s > 67 ? kerb(d) : 0)
export function rng(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
function hash(x, z) {
  let n = Math.imul(x, 148621) + Math.imul(z, 6250819)
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1
}
const mix = (x, y, t) => x + (y - x) * t
export function noise(x, z, period = 1) {
  const a = Math.floor((x /= period)),
    b = Math.floor((z /= period)),
    u = ease(0, 1, x - a)
  return mix(
    mix(hash(a, b), hash(a + 1, b), u),
    mix(hash(a, b + 1), hash(a + 1, b + 1), u),
    ease(0, 1, z - b),
  )
}
// Reorient the SPW Liège DEM to run the high bank along the outside of the bend.
function dem(x, z) {
  const fold = (n, l) => abs((((n % (l * 2)) + l * 2) % (l * 2)) - l)
  const a = min(rows[0].length - 1.01, fold(x * 0.064 + 12, rows[0].length - 1)),
    b = min(rows.length - 1.01, fold(z * 0.06 + 48, rows.length - 1))
  const i = a | 0,
    j = b | 0,
    row = (n) => mix(rows[n][i], rows[n][i + 1], a - i)
  return mix(row(j), row(j + 1), b - j) * 0.1
}
export function terrain(x, z) {
  const [s, d] = project(x, z),
    pad = max(abs(x - 4) - 18, abs(z - 2) - 14)
  const dist = min(abs(d) - width(s) + max(0, -s - 7, s - 342), max(pad, 0))
  const apron = 1 - ease(0, 3, pad)
  const r = max(0, dist),
    out = d < 0
  const base = gradeY(s) * ease(-0.4, 0, pad)
  const hill = out ? 1 : -0.32
  const b = 1.65 * noise(x, z, 15) + noise(x, z, 6) * 0.49 + noise(x, z, 1.9) * 0.23
  const far = dem(x, z) * 0.56 + 39 + noise(x, z, 170) * 54 + noise(x, z, 54) * 17 + noise(x, z, 20) * 5
  const bank = hill * min(26, max(0, r - 4 - b) * (0.52 + 0.28 * noise(x, z, 54)))
  const ridge = 110 * ease(235, 610, hypot(x - 85, z - 90)) + noise(x, z, 135) * 42
  const top = mix(base + bank + ease(1.2, 8, r) * b, far + b, ease(47, 145, r)) + ease(190, 505, r) * ridge
  const ditch = 0.23 * Math.exp(-((r - 2.32) ** 2) / 0.27)
  return mix(top - ditch - 0.064 * (1 - ease(-0.5, 1.1, r)), -0.125, apron)
}
export function placement(s, d = 0, offset = 0) {
  const a = clamp((s - start) / radius, 0, PI / 2),
    p = path(s, d, offset)
  return { p, a, s, d }
}
