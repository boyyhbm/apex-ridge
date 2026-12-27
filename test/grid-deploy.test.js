import test from 'node:test'
import assert from 'node:assert/strict'
import { target, health } from '../scripts/delivery/verify-grid.mjs'
import { health as payload } from '../server/transport.js'
test('Grid checks the last deploy receipt and never accepts stale, HTTP or third-party targets', () => {
  const url = 'https://apex-ridge-grid.example.workers.dev'
  const receipt = (u) =>
    JSON.stringify({ type: 'deploy', worker_name: 'apex-ridge-grid', version_id: 'revision', targets: [u] })
  assert.deepEqual(target('{}\r\n' + receipt(url) + '\n'), { url, id: 'revision' })
  for (const bad of [
    url + '.example.org',
    url.replace('https', 'http'),
    url.replace('example', 'user:pass@host'),
    url.replace('apex-ridge-grid', 'other'),
  ]) {
    assert.throws(() => target(receipt(url) + '\n' + receipt(bad)))
  }
})
test('Grid smoke checks protocol and content before any public room is opened', async () => {
  const get = (data) =>
    health('https://example.invalid', async (url, init) => {
      assert.equal(init.redirect, 'error')
      assert.ok(url.endsWith('/health'))
      return new Response(data)
    })
  await get(payload())
  await assert.rejects(get('{"ok":true}'), /Incompatible/)
  await assert.rejects(get(JSON.stringify({ ...JSON.parse(payload()), version: 'old' })), /Incompatible/)
})

test('Worker from Git integration must match the name in the deployment receipt', () => {
  const url = 'https://apex-ridge.mazapoytt.workers.dev'
  const receipt = { type: 'deploy', worker_name: 'apex-ridge', version_id: 'v1', targets: [url] }
  assert.equal(target(JSON.stringify(receipt)).url, url)
  assert.throws(() => target(JSON.stringify({ ...receipt, worker_name: 'apex-ridge-grid' })))
})
