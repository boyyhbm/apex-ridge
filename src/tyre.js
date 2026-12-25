const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

// Semi-implicit rotational dynamics. Speeds are expressed at the rolling radius
// so the wheel inertia seen at the contact is I/r². Below breakaway use a
// parabolic brush law, then a gradual transition to sliding friction.
export function tread(free, gain, limit, peak, previous) {
  const x = Math.abs(free),
    g = gain * limit
  if (x >= peak + g) {
    const excess = Math.max(0, Math.abs(previous) - peak, x - peak - g)
    return Math.sign(free) * limit * (1 - (0.225 * excess) / (excess + 1.35 * peak))
  }
  // Solve free = slip + dt * F(slip) / (I/r²) without cancelling small slip.
  const a = peak + 2 * g
  const t = (2 * x) / (a + Math.sqrt(Math.max(0, a * a - 4 * g * x)))
  return Math.sign(free) * limit * t * (2 - t)
}

export function tyre(w, dt, drive, brake, hand, abs, tc, rolling, cross, latDemand, inertia, water) {
  const speed = Math.abs(rolling)
  const direction = rolling < 0 ? -1 : 1
  const reference = Math.max(speed, 2.1)
  const peak = reference * (0.114 - 0.018 * water + 0.028 * w.dirt)
  const count = Math.ceil(dt * 480 - 1e-8),
    h = dt / count,
    gain = h / inertia
  let rim = w.free ? rolling : w.rimSpeed
  w.free = false
  const capacity = w.capacity
  const limit = capacity * Math.sqrt(1 - 0.6 * latDemand * latDemand)
  // Reserve lateral force during combined cornering and acceleration.
  // A driven wheel in a wet bend reaches peak grip at less longitudinal slip.
  const target = 0.095 * (1 - 0.13 * water) * (1 - 0.59 * latDemand ** 2)
  w.abs = w.tc = false
  w.fx = w.fy = w.brakeN = w.brakeWork = w.scrub = 0
  for (let n = 0; n < count; n++) {
    const error = rim - rolling
    const ratio = error / reference
    // Pressure and throttle valves react to measured wheel speeds. A released
    // pedal or a disabled controller always restores the driver's full range.
    if (abs && brake > 0 && speed > 2.6 && !hand) {
      const lock = -ratio * direction
      w.absScale = clamp(w.absScale + h * (lock > 0.106 ? -24 : lock < 0.067 ? 6.6 : 0), 0.02, 1)
      if (w.absScale < 0.995) w.abs = true
    } else w.absScale = 1
    if (tc && drive > 0 && !hand) {
      w.traction = clamp(w.traction + h * (ratio > target ? -17 : ratio < target * 0.63 ? 4 : 0), 0.04, 1)
      if (w.traction < 0.995) w.tc = true
    } else w.traction = 1
    const requested = hand ? 12500 : brake * w.absScale
    const powered = rim + gain * drive * w.traction
    const free = powered - direction * requested * gain - rolling
    let fx = tread(free, gain, limit, peak, error)
    let next = powered - gain * (direction * requested + fx)
    if (requested > 0 && next * direction < 0) {
      // A brake can hold the hub at rest but cannot drive it in reverse.
      fx = tread(-rolling, gain, limit, peak, error)
      const brakeApplied = clamp(powered / gain - fx, -requested, requested)
      next = powered - gain * (brakeApplied + fx)
    }
    const slide = clamp((Math.abs(next - rolling) / reference - 0.126) / 0.52, 0, 1)
    const lateral = latDemand * Math.sqrt(Math.max(0, capacity ** 2 - fx ** 2))
    let fy = lateral
    if (slide > 0) {
      const sliding = (capacity * 0.79) / Math.max(0.5, Math.hypot(next - rolling, cross))
      fy = lateral * (1 - slide) - cross * sliding * slide
      fx = fx * (1 - slide) + (next - rolling) * sliding * slide
      // Apply the same longitudinal impulse to the hub and to the chassis.
      const unlocked = powered - gain * fx
      next = unlocked - clamp(unlocked, -gain * requested, gain * requested)
    }
    if (Math.abs(next) < 1e-6) next = 0
    w.brakeN += Math.abs((powered - next) / gain - fx) / count
    w.fx += fx / count
    w.fy += fy / count
    w.brakeWork += (requested * Math.abs(next)) / count
    w.scrub += (Math.abs((next - rolling) * fx) + Math.abs(cross * fy)) / count
    rim = next
  }
  w.rimSpeed = rim
  w.slipRatio = (rim - rolling) / reference
  w.spin = Math.sign(rim - rolling) * Math.max(0, Math.abs(rim - rolling) - peak)
  w.utilization = capacity > 0 ? Math.hypot(w.fx, w.fy) / capacity : 0
}
