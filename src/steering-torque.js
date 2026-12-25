import { models } from './models.js'
const limit = (v, cap) => Math.max(-cap, Math.min(cap, v))
// Uncalibrated steering-column estimate for bench telemetry only.
// Trail decreases as the contact patch saturates. Unequal braking couples
// to the steering axis via scrub radius. No steering-angle spring.
export function steeringTorque(c) {
  const spec = models[c.model || 0]
  let moment = 0
  for (let i = 0; i < 2; i++) {
    const w = c.wheels[i]
    if (!w.load) continue
    const side = i === 0 ? -1 : 1
    const load = Math.min(1.6, w.load / 3300)
    const trail =
      0.032 *
      Math.sqrt(load) *
      Math.exp(-((w.slip / 0.096) ** 2)) *
      (1 - 0.64 * Math.min(1, Math.abs(w.slipRatio) * 3.2))
    const mechanical = 0.014 + limit(0.095 * w.compression, 0.006)
    moment -= w.fy * (trail + mechanical)
    moment += side * (w.fx * 0.009 + w.load * limit(w.road * 0.066 + w.damper * 0.0015, 0.008))
  }
  return (moment / spec.lock) * Math.min(1, Math.abs(c.bodySpeed || 0) / 2)
}
// Never send to a device here. The monitor mirrors the independent
// disconnect/watchdog contract expected of any native output driver.
export class TorqueMonitor {
  value = 0
  last = -Infinity
  stop() {
    this.value = 0
    this.last = -Infinity
    return 0
  }
  update(nm, time, enabled) {
    if (!enabled || !Number.isFinite(nm + time)) return this.stop()
    const elapsed = time - this.last
    this.last = time
    if (elapsed > 80 || elapsed <= 0) return (this.value = 0)
    this.value += limit(limit(nm * 0.065, 0.32) - this.value, elapsed * 0.0015)
    return this.value
  }
}
