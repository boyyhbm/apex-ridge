import { frame, curvature, wrap, clamp, activeTrack } from './race.js'
import { gripFactor, brakeFactor } from './condition.js'
import { film, moisture } from './dynamics.js'
import { models } from './models.js'

const cache = new WeakMap()
// Projected gradient descent on the squared curvature of a closed planar
// offset path. Keep a tyre-width margin to the painted edge on either side.
function solve(track) {
  const n = Math.ceil(track.length / 5),
    step = track.length / n
  const center = Float64Array.from({ length: n }, (_, i) => curvature(i * step) * step * step)
  const x = new Float64Array(n),
    residual = new Float64Array(n)
  const maxOffset = 4.62,
    velocity = new Float64Array(n)
  for (let iteration = 0; iteration < 650; iteration++) {
    for (let i = 0; i < n; i++) residual[i] = center[i] + x[(i + n - 1) % n] + x[(i + 1) % n] - 2 * x[i]
    for (let i = 0; i < n; i++) {
      const gradient = residual[(i + n - 1) % n] + residual[(i + 1) % n] - 2 * residual[i] + 0.00014 * x[i]
      velocity[i] = velocity[i] * 0.967 - 0.081 * gradient
      x[i] = clamp(x[i] + velocity[i], -maxOffset, maxOffset)
    }
  }
  // Filter kinks where a solution meets a bound.
  for (let pass = 0; pass < 3; pass++) {
    const old = x.slice()
    for (let i = 0; i < n; i++) x[i] = 0.5 * old[i] + 0.25 * (old[(i + n - 1) % n] + old[(i + 1) % n])
  }
  const points = Array.from(x, (offset, i) => frame(i * step).at(offset))
  const samples = points.map((p, i) => {
    const a = points[(i + n - 1) % n],
      b = points[(i + 1) % n]
    const dist = b.distanceTo(p)
    const area = (p.x - a.x) * (b.z - p.z) - (p.z - a.z) * (b.x - p.x)
    const k = Math.abs((2 * area) / (a.distanceTo(p) * dist * a.distanceTo(b)))
    const water = (film(i * step, x[i] - 0.82) + film(i * step, x[i] + 0.82)) * 0.5
    return { dist, k, grade: (b.y - p.y) / dist, water }
  })
  return { x, samples, n, step }
}

export function createLine() {
  const track = activeTrack
  if (!cache.has(track)) cache.set(track, solve(track))
  const { x, samples, n, step } = cache.get(track)
  const speed = new Float32Array(n)
  let nextUpdate = -1
  function update(c, t, force = false) {
    if (t < nextUpdate && !force) return
    nextUpdate = t + 0.4
    const spec = models[c.model]
    const tyres = Math.min(...c.wheels.map(gripFactor))
    const brakes = Math.min(...c.wheels.map(brakeFactor))
    const damage = c.damageEnabled ? c.damage : null
    const grip = tyres * (1 - 0.24 * (damage?.suspension || 0))
    const aero = spec.aero * (1 - 0.55 * Math.max(damage?.nose || 0, damage?.tail || 0))
    const power = (spec.maximumKW / 390) * (1 - 0.68 * (damage?.engine || 0))
    const filmScale = c.surfaceWet ? 0.405 * moisture(c.dryTime, 0.82) : 0
    let squared = 82 ** 2
    // Propagate braking constraints backwards, then power limits forwards.
    for (let j = 2 * n - 1; j >= 0; j--) {
      const i = j % n,
        { dist, k, grade, water } = samples[i]
      const mu = grip * spec.friction * 0.84 * (1 - filmScale * water)
      const turn = (9.81 * mu) / Math.max(0.0001, k - (mu * aero) / spec.mass)
      squared = Math.min(82 ** 2, turn, squared + 2 * dist * (7.6 * mu * brakes + 9.81 * grade))
      speed[i] = Math.max(4, squared)
    }
    for (let j = 0; j < 2 * n; j++) {
      const i = j % n,
        { dist, grade } = samples[i]
      const accel = clamp((235 * power) / Math.sqrt(speed[i]) - 9.81 * grade - 0.00042 * speed[i], 0.1, 9.3)
      speed[(i + 1) % n] = Math.min(speed[(i + 1) % n], speed[i] + 2 * dist * accel)
    }
    for (let i = 0; i < n; i++) speed[i] = Math.sqrt(speed[i])
  }
  function sample(values, s) {
    const f = wrap(s, track.length) / step,
      i = Math.floor(f) % n
    return values[i] + (values[(i + 1) % n] - values[i]) * (f - Math.floor(f))
  }
  return {
    update,
    offset: (s) => sample(x, s),
    speed: (s) => sample(speed, s),
    cue(s, v, lead) {
      const target = sample(speed, s),
        soon = sample(speed, s + 10)
      const excess = Math.sqrt(v * v + 2 * Math.max(0, lead) * clamp(225 / Math.max(1, v), 1, 8)) - target
      const decel = (target * target - soon * soon) / 20
      if ((decel > 2.6 && excess > -2) || (lead < 28 && excess > 2)) return 'brake'
      if ((decel > 0.55 && excess > -7) || (lead < 40 && excess > -0.8)) return 'lift'
      return 'go'
    },
  }
}
