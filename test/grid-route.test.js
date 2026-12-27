import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gridRoute } from '../src/hub/grid-route.js'
import { publicGrid } from '../src/hub/grid-endpoint.js'
const route = (saved, params) => gridRoute('boyyhbm.github.io', saved, new URLSearchParams(params))
const custom = 'wss://another.organizer.workers.dev/grid'
test('Pages selects verified WSS even if there is an invalid obsolete preference', () => {
  for (const old of [null, '', 'ws://localhost:3971/grid', 123, 'https://other.invalid'])
    assert.equal(route(old).initial, publicGrid)
  assert.equal(gridRoute('localhost', null, new URLSearchParams()).initial, 'ws://127.0.0.1:3971/grid')
})
test('Short links use the shared server, even for drivers with private overrides', () => {
  const r = route(custom)
  assert.equal(r.initial, custom)
  assert.equal(r.fragment('D63GL7', publicGrid), '#join=D63GL7')
  assert.equal(route(custom, 'join=D63GL7').initial, publicGrid)
  assert.equal(route(custom, { join: 'D63GL7', host: publicGrid }).initial, publicGrid)
  const customParams = r.fragment('D63GL7', custom).slice(1)
  assert.equal(route(custom, customParams).initial, custom)
  assert.equal(route(null, customParams).initial, '')
  assert.equal(route(null, { host: 'https://example.invalid' }).initial, '')
})
