import { interpolator } from './driver.js'

// One minute of poses at 30 Hz, with no simulation or input during playback.
// Keep the history independent of the live car, including every mutable wheel.
const rate = 30,
  capacity = rate * 60 + 1
function snapshot(race) {
  return {
    model: race.model,
    plain: race.plain,
    wet: race.wet,
    drying: race.drying,
    sunset: race.sunset,
    time: race.time,
    lapStart: race.lapStart,
    impact: race.impact,
    pit: {
      active: race.pit.active,
      phase: race.pit.phase,
      duration: race.pit.duration,
      remaining: race.pit.remaining,
      plan: { ...race.pit.plan },
    },
    cars: race.cars.map((c, i) => ({
      ...c,
      damage: { ...c.damage },
      wheels: i ? null : c.wheels.map((w) => ({ ...w })),
    })),
  }
}
export function recorder() {
  const slots = new Array(capacity)
  let total = 0,
    count = 0
  const at = (i) => slots[(total - count + i) % capacity]
  return {
    tick(race) {
      if (total && race.time - at(count - 1).time < 1 / rate - 1e-7) return
      slots[total % capacity] = snapshot(race)
      total++
      count = Math.min(total, capacity)
    },
    get duration() {
      return count ? at(count - 1).time - at(0).time : 0
    },
    sample(seconds) {
      if (!count) return null
      const f = Math.min(count - 1, Math.max(0, seconds * rate)),
        i = Math.floor(f)
      const a = at(i),
        b = at(Math.min(count - 1, i + 1))
      const cut = Math.abs(b.cars[0].x - a.cars[0].x) > 2.7
      const playback = { ...a, cars: a.cars.slice(), me: a.cars[0] }
      const display = interpolator(playback)
      playback.cars = b.cars
      playback.me = b.cars[0]
      const view = display.sample(cut ? 0 : f - i)
      // A fast wheel can turn more than half a revolution between records.
      // Use the surface speed to disambiguate its direction after wrapping.
      if (!cut)
        for (let j = 0; j < view.me.wheels.length; j++) {
          const w = a.cars[0].wheels[j],
            next = b.cars[0].wheels[j]
          const expected = (-(next.rimSpeed + w.rimSpeed) * 0.5 * (b.time - a.time)) / 0.362
          const delta = next.rotation - w.rotation
          const turns = Math.round((expected - delta) / (2 * Math.PI))
          view.me.wheels[j].rotation = w.rotation + (delta + turns * 2 * Math.PI) * (f - i)
        }
      view.time = a.time + (b.time - a.time) * (f - i)
      view.replay = true
      return view
    },
  }
}
