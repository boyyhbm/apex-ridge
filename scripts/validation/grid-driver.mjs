// Validation driver only. A single client consumes the same telemetry as a remote player.
import { setTrack, curvature, frame, limit, clamp } from '../../src/race.js'
import { vehicles } from '../../src/content/index.js'
export function circuitDriver(id, model) {
  setTrack(id)
  const { wheelbase, maxLock } = vehicles[model].physics
  return ({ s, x, v, dx }) => {
    const u = Math.max(6, v)
    const target = Math.min(53, limit(s + u * 0.35, 7.3) * 0.89, limit(s, 7.3) * 0.89)
    const accel = clamp((target - v) * 0.62 + 0.07 + frame(s).dir.y * 1.1 + 0.00006 * v * v, -1, 1)
    const bend = curvature(s + u * 0.095)
    const y = bend - (x * 3.1 + dx * 2.85) / (u * u)
    const roadAngle = clamp(y * (wheelbase + 0.00039 * v * v), -maxLock, maxLock)
    return {
      gas: Math.max(accel, 0),
      brake: Math.max(-accel, 0),
      abs: true,
      tc: true,
      direct: true,
      roadAngle,
      steer: roadAngle / maxLock,
    }
  }
}
