// Fixed 120 Hz, level straight, 66 litres, warm tyres, automatic shifts.
// Every measurement starts with a fresh car. Distances include hydraulic
// pressure buildup, but exclude the driver's reaction time.
import { chassis, dynamics, along } from '../src/dynamics.js'
import { models } from '../src/models.js'

const dt = 1 / 120
function car(model, v = 0, surfaceWet = false) {
  return { ...chassis(), v, model, x: 0, s: 0, dx: 0, surfaceWet, ratio: v > 50 ? 4 : v > 22 ? 2 : 1 }
}
function step(c, gas, brake, abs = true, steer = 0) {
  dynamics(c, dt, { gas, brake, steer, direct: true, abs, tc: true }, 0, 0)
  c.s += dt * along(c)
}
function launch(id) {
  const c = car(id)
  const times = {}
  for (let k = 0; k < 120 * 65; k++) {
    const before = c.v
    step(c, 1, 0)
    for (const kmh of [100, 160, 200]) {
      const target = kmh / 3.6
      if (before < target && c.v >= target && !times[kmh])
        times[kmh] = ((k + (target - before) / (c.v - before)) * dt).toFixed(2)
    }
  }
  return {
    '0–100 s': times[100],
    '0–160 s': times[160],
    '0–200 s': times[200],
    'km/h at 65 s': (3.6 * c.v).toFixed(1),
  }
}
function stop(id, kmh, wet = false, abs = true) {
  const c = car(id, kmh / 3.6, wet)
  for (let i = 0; i < 1200 && c.v > 0.05; i++) step(c, 0, 1, abs)
  if (!(c.v <= 0.05)) throw Error('Vehicle failed to stop')
  return c.s.toFixed(2)
}
function steeringRamp(id) {
  const c = car(id, 28)
  let peak = 0
  for (let k = 0; k < 360; k++) {
    step(c, 0.43, 0, true, 0.23 * Math.min(k / 240, 1))
    peak = Math.max(peak, c.ay)
  }
  return (peak / 9.81).toFixed(2)
}
console.table(
  models.map((m, id) => ({
    car: m.short,
    ...launch(id),
    '100–0 dry m': stop(id, 100),
    '100–0 wet m': stop(id, 100, true),
    '100–0 no ABS m': stop(id, 100, false, false),
    '200–0 dry m': stop(id, 200),
    'steer peak g': steeringRamp(id),
  })),
)
