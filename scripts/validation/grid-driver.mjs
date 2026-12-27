// Validation driver only. A single client consumes the same telemetry as a remote player.
import { Race, setTrack, curvature, frame, limit, clamp } from '../../src/race.js'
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

// The interval between observing telemetry and the server receiving the steering
// command is about one RTT. Project the commands already in flight through
// the same chassis. This test client can only send inputs, never vehicle state.
export function remoteDriver(id, model) {
  const drive = circuitDriver(id, model)
  const prediction = new Race(2, 0, 1, model)
  let history = []
  return (state, ack, seq, rtt) => {
    const steps = Math.round(clamp(rtt, 0, 240) * 0.12)
    Object.assign(prediction.me, state)
    history = history.filter((cmd) => cmd.seq >= ack && cmd.seq >= seq - 8)
    for (let i = 0; i < steps; i++) {
      const cmd = history.find((c) => c.seq === seq - Math.ceil((steps - i) / 6)) || history.at(-1)
      if (cmd) prediction.step(1 / 120, cmd)
    }
    const input = { ...drive(prediction.me), seq }
    history.push(input)
    return input
  }
}
