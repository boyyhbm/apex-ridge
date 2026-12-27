import { vehicles, tracks, modes } from '../content/index.js'
import { fields } from '../content/wire.js'
function player(p) {
  return p && typeof p.id === 'string' && Number.isInteger(p.model) && !!vehicles[p.model]
}
function room(r) {
  return (
    r &&
    /^[A-F0-9]{8}$/.test(r.code) &&
    (r.short === undefined || (typeof r.short === 'string' && /^[2-9A-HJKMNP-Z]{6}$/.test(r.short))) &&
    (r.title === undefined || (typeof r.title === 'string' && r.title.length <= 32)) &&
    Object.hasOwn(modes, r.mode) &&
    tracks.some((t) => t.id === r.track) &&
    Number.isInteger(r.cap) &&
    r.cap >= 2 &&
    r.cap <= 8 &&
    Number.isInteger(r.laps) &&
    Array.isArray(r.players) &&
    r.players.length <= r.cap &&
    r.players.every(
      (p) => player(p) && typeof p.name === 'string' && Number.isInteger(p.slot) && p.slot >= 0 && p.slot < 8,
    ) &&
    ['lobby', 'loading', 'countdown', 'live', 'results'].includes(r.phase) &&
    Number.isFinite(r.start)
  )
}
// Invitation hosts are untrusted. Never insert arbitrary wire data in markup or the prediction state.
export function readMessage(raw, me) {
  if (typeof raw !== 'string' || raw.length > 65536) return
  let m
  try {
    m = JSON.parse(raw)
  } catch {
    return
  }
  switch (m?.type) {
    case 'pong':
      if (Number.isFinite(m.t) && Number.isFinite(m.echo)) return m
      break
    case 'joined':
      if (typeof m.token === 'string' && typeof m.id === 'string') return m
      break
    case 'welcome':
    case 'left':
    case 'error':
      return m
    case 'room':
      if (room(m.room) && m.room.players.some((p) => p.id === me)) return m
      break
    case 'list':
      if (Array.isArray(m.rooms) && m.rooms.length <= 8 && m.rooms.every(room)) return m
      break
    case 'snapshot':
      if (
        Number.isFinite(m.t) &&
        Number.isSafeInteger(m.tick) &&
        Array.isArray(m.cars) &&
        m.cars.length <= 8 &&
        m.cars.every(
          (c) =>
            player(c) &&
            Array.isArray(c.values) &&
            c.values.length === fields.length &&
            c.values.every((v) => Number.isFinite(v) && Math.abs(v) < 1e8) &&
            Number.isInteger(c.values[9]) &&
            c.values[9] >= 1 &&
            c.values[9] <= 6 &&
            c.damage &&
            ['nose', 'tail', 'left', 'right', 'suspension', 'engine'].every((k) =>
              Number.isFinite(c.damage[k]),
            ),
        )
      )
        return m
  }
}
