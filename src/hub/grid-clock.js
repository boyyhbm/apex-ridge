// Convert monotonic browser time to the server's epoch. A pong may have sat
// in the browser's event queue for seconds while WebGL compiled the track.
// Such a sample measures a blocked main thread, not a symmetric network trip.
export function gridClock(now = () => performance.now()) {
  let offset = Date.now() - now()
  let samples = []
  let previousStart, lastRemaining
  return {
    ping: () => ({ type: 'ping', echo: now() }),
    pong({ t, echo }) {
      const received = now()
      const delay = received - echo
      if (!Number.isFinite(t) || !Number.isFinite(delay) || delay < 0 || delay > 1000) return
      samples = samples.filter((s) => received - s.received <= 15000)
      samples.push({ received, delay, offset: t - (echo + received) / 2 })
      if (samples.length > 8) samples.shift()
      offset = samples.reduce((best, s) => (s.delay <= best.delay ? s : best)).offset
      return Math.round(delay)
    },
    serverTime: () => now() + offset,
    remaining(room) {
      // Only a countdown can withhold inputs. A live session always wins
      // over a local estimate, including on reconnect and during practice.
      if (room?.phase === 'live') return 0
      if (room?.phase !== 'countdown') return 4
      if (previousStart !== room.start) {
        previousStart = room.start
        lastRemaining = 3.5
      }
      lastRemaining = Math.min(lastRemaining, Math.max(0, (room.start - now() - offset) / 1000))
      return lastRemaining
    },
  }
}
