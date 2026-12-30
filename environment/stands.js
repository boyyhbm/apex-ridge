import { terrain, project, path, noise, rng, abs, max, hypot, width } from './site.js'
export function stands() {
  const all = [],
    r = rng(928226)
  const variants = {
    conifers: 6,
    tree_small_02: 1,
    fir_sapling_medium: 3,
    pine_sapling_small: 3,
    grass_medium_02: 5,
    shrub_02: 4,
    fern_02: 4,
    rock_moss_set_01: 6,
    rock_09: 1,
    dead_tree_trunk: 1,
  }
  function put(asset, x, z, size, burial = 0) {
    const y = terrain(x, z)
    all.push([
      asset,
      Math.floor(r() * variants[asset]),
      x,
      y - burial,
      z,
      size,
      6.283 * r(),
      0.8 + 0.41 * r(),
      0.74 + 0.39 * r(),
    ])
  }
  const safe = (x, z) => abs(x - 4) > 22 || abs(z - 2) > 22
  const centres = []
  for (let i = 0; i < 3880; i++) {
    const x = r() * 530 - 188,
      z = r() * 531 - 190,
      [s, d] = project(x, z)
    if (!safe(x, z) || (abs(d) < 14 && s > -40 && s < 334)) continue
    const edge = max(abs(d), -s, s - 309),
      patch = noise(x, z, 36) + 0.48 * noise(x, z, 19)
    if (patch < -0.24 || (edge > 80 && r() < 0.32)) continue
    const slope = abs(terrain(x - 1, z) - terrain(x + 1, z)) * 0.5
    if (slope > 1.3 || centres.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 12)) continue
    centres.push([x, z])
    put('conifers', x, z, (0.74 + r() * 0.52) * (14 + patch * 4 + (slope > 0.6 ? -3 : 2)), 0.48)
  }
  // Moist shade at the foot of the cut sustains bracken. Higher ground is coniferous.
  for (let j = 0; j < 100; j++) {
    const s = 6 + r() * 285,
      sign = r() > 0.5 ? 1 : -1,
      d = sign * (12.4 + 7 * r())
    const [x, , z] = path(s, d)
    if (!safe(x, z) || noise(x, z, 17) < -0.46) continue
    const wet = noise(x, z, 29) + 0.5 - (terrain(x, z) - terrain(x - sign, z)) * 0.3
    const broad = wet > 0.36 && j % 3 === 0
    put(
      broad ? 'tree_small_02' : j % 4 === 0 ? 'fir_sapling_medium' : 'conifers',
      x,
      z,
      (broad ? 7 : 10) + r() * 8,
      0.31,
    )
    for (let k = 0; k < 4; k++) {
      let [a, , b] = path(s + r() * 8 - 4, d + sign * (r() * 4 - 2))
      const fern = k === 0 && wet > 0.35
      put(
        fern ? 'fern_02' : k === 1 ? 'pine_sapling_small' : 'shrub_02',
        a,
        b,
        fern ? 0.45 + r() * 0.62 : 0.6 + r() * 2.9,
        0.12,
      )
    }
    if (j % 6 === 0) put('rock_moss_set_01', x + 1, z, 0.33 + r() * 0.45, 0.19)
  }
  for (let i = 0; i < 67; i++) {
    const [x, , z] = path(84 + r() * 102, -16.2 - r() * 7)
    const h = i % 5 ? 0.44 + r() * 0.93 : 1.04 + r() * 1.94
    put(i % 5 ? 'rock_09' : 'rock_moss_set_01', x, z, h, h * 0.49)
  }
  for (let i of [25, 74, 132, 174, 192, 241]) {
    const [x, , z] = path(i, 16.9)
    if (safe(x, z)) put('dead_tree_trunk', x, z, 0.36, 0.15)
  }
  for (let j = 0; j < 780; j++) {
    const s = 21 + r() * 266,
      d = (r() < 0.5 ? 1 : -1) * (width(s) + 1.16 + r() * 5.13)
    const [x, , z] = path(s, d)
    if (noise(x, z, 4) < -0.22) continue
    for (let k = 0; k < 3; k++) {
      const [a, , b] = path(s + r() * 1.62, d + 0.38 * r())
      put('grass_medium_02', a, b, 0.12 + r() * 0.39, 0.026)
    }
  }
  for (let j = 0; j < 145; j++) {
    const [x, , z] = path(37 + r() * 217, (r() > 0.5 ? 1 : -1) * (12.7 + r() * 19))
    if (noise(x, z, 19) > -0.32) put('conifers', x, z, 8 + r() * 15, 0.55)
  }
  return all
}
