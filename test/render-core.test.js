import test from 'node:test'
import assert from 'node:assert/strict'
import { graphicsQuality, renderGraph, profiles, density } from '../src/render-core.js'
import { lookup, leftEdge } from '../src/sector-map.js'
import { setTrack, runoff } from '../src/race.js'
test('Pass dependencies execute once, cycles and missing passes are rejected', () => {
  const seen = []
  const pass = (key, ...after) => ({ after, execute: (x) => x.push(key) })
  renderGraph({ output: pass(3, 'a', 'b'), b: pass(2, 'a'), a: pass(1) })(seen)
  assert.deepEqual(seen, [1, 2, 3])
  assert.throws(() => renderGraph({ a: pass(1, 'b') }))
  assert.throws(() => renderGraph({ a: pass(1, 'b'), b: pass(2, 'a') }))
})
test('Legacy quality levels remain stable. Only automatic resolution drops under load', () => {
  const choose = graphicsQuality(false, false)
  assert.equal(choose(-1, 0).mode, 2)
  for (let i = 0; i < 42; i++) choose(-1, 0.035)
  assert.ok(choose(-1, 0.035).scale < 1)
  for (let i = 0; i < 100; i++) assert.equal(choose(2, 0.05).scale, 1)
  assert.equal(profiles[3].name, 'Cinematic')
  assert.equal(profiles[5].name, 'Medium')
  assert.equal(profiles[4].faces, 6)
  assert.equal(density(profiles[2], 1920, 1080, 1, 1, false), 1)
  assert.ok(density(profiles[4], 1920, 1080, 1, 1, false) > 1.5)
})
test('Spa preserves the right-hand escape road and the mapped left terrace boundary', () => {
  setTrack('spa')
  assert.ok(runoff(1015, 1) < 2 && runoff(1157, 1) > 10)
  // The mapped wall continues around the outside of the terrace. Distance
  // is relative to the centre line, including the 9.42 m base width.
  for (const s of [1015, 1157]) {
    const wall = 9.42 + runoff(s, -1)
    assert.ok(wall > 30 && wall < 33)
    assert.ok(Math.abs(wall - lookup(leftEdge, s)) < 0.1)
  }
})
