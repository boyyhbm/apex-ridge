import test from 'node:test'
import assert from 'node:assert/strict'
import { gridClock } from '../src/hub/grid-clock.js'

test('A queued WebGL pong cannot add 23 seconds to a 3.5 second Grid start', () => {
  const epoch = 1710000000000
  let t = 0
  const clock = gridClock(() => t)
  const first = clock.ping()
  t = 40
  assert.equal(clock.pong({ ...first, t: epoch + 20 }), 40)
  const stale = clock.ping()
  t += 46040
  const serverStart = epoch + t + 3500
  const countdown = { phase: 'countdown', start: serverStart }
  const oldEstimate = epoch + stale.echo + 20 + (t - stale.echo) / 2
  assert.equal(Math.ceil((serverStart - oldEstimate) / 1000), 27)
  assert.equal(clock.pong({ ...stale, t: epoch + stale.echo + 20 }), undefined)
  assert.equal(clock.serverTime(), epoch + t)
  assert.equal(clock.remaining(countdown), 3.5)
  t += 2000
  assert.equal(clock.remaining(countdown), 1.5)
  assert.equal(clock.remaining({ ...countdown, phase: 'live' }), 0)
  t += 5000
  assert.equal(clock.remaining({ phase: 'countdown', start: epoch + t + 3500 }), 3.5)
})
test('Keep the best recent time sample and do not count backwards under jitter', () => {
  let t = 5000
  const clock = gridClock(() => t)
  clock.pong({ t: 20000, echo: 4980 })
  const race = { phase: 'countdown', start: 23010 }
  assert.equal(clock.remaining(race), 3)
  t += 250
  clock.pong({ t: 20200, echo: 5000 })
  assert.equal(clock.remaining(race), 2.75)
  clock.pong({ t: 20120, echo: 5240 })
  assert.equal(clock.remaining(race), 2.75)
  t += 18000
  clock.pong({ t: 40000, echo: t - 60 })
  assert.equal(clock.serverTime(), 40030)
})
