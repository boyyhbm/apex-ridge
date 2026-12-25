// Feed exact, constant frame intervals into the same clock used by --paced.
// A floating-point accumulator may be one tick short on an exact boundary.
// Compare the values actually sent to the renderer, and test the stall cap.
import assert from 'node:assert/strict'
import * as game from '../../src/race.js'
import { interpolator } from '../../src/driver.js'
import { pacedRun } from './pilot.mjs'
game.setTrack('spa')
let baseline
const rates = [30, 60, 144]
const result = []
for (const hz of rates) {
  const race = new game.Race(1, 0, 1, 0)
  const frame = pacedRun(game, race, interpolator(race))
  let m
  const trace = []
  for (let k = 1; k <= hz * 15; k++) {
    m = frame(1 / hz)
    if (k % hz === 0) {
      const c = m.view.me
      trace.push(
        c.s,
        c.v,
        c.delta,
        c.heading,
        c.x,
        c.pitch,
        c.roll,
        ...c.wheels.flatMap((w) => [Math.cos(w.rotation), Math.sin(w.rotation)]),
      )
    }
  }
  assert.equal(m.lost, 0)
  assert.ok(Math.abs(m.tick - 15 * 120) <= 1)
  baseline ??= trace
  const peak = Math.max(...trace.map((sample, i) => Math.abs(sample - baseline[i])))
  assert.ok(peak < 1e-8)
  const delayed = frame(1.12)
  assert.ok(Math.abs(delayed.lost - 1) < 1e-9)
  result.push({
    hz,
    ticks: m.tick,
    secondsSampled: 15,
    maxAbsoluteComponentDifference: peak,
    lostAfterStall: delayed.lost,
  })
}
console.log(JSON.stringify(result, null, 2))
