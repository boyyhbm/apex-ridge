// Inputs depend on the simulation tick, never on a frame duration.
export function pilot({ limit, curvature, clamp }, c) {
  const throttle = limit(c.s, 9.5) > c.v
  const steer = clamp((curvature(c.s + 6) * c.v ** 2 * 0.37 - c.x * 1.2 - c.dx * 0.4) / 20, -1, 1)
  return { gas: +throttle, brake: +!throttle, steer, hand: false, assist: true }
}

// Same 120 Hz accumulator, dt limit and interpolation as main.js. Record
// discarded wall time so slow frames cannot silently shorten a benchmark.
export function pacedRun(game, race, display) {
  let accumulator = 0,
    tick = 0,
    lost = 0
  return (elapsed) => {
    const dt = game.clamp(elapsed, 0, 0.12)
    lost += Math.max(0, elapsed - dt)
    accumulator += dt
    while (accumulator >= 1 / 120 && !race.finished) {
      if (accumulator < 2 / 120) display.save()
      race.step(1 / 120, pilot(game, race.me))
      accumulator -= 1 / 120
      tick++
    }
    return { view: display.sample(Math.min(1, accumulator * 120)), tick, lost, dt }
  }
}
