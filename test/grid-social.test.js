import test from 'node:test'
import assert from 'node:assert/strict'
import { Server, alphabet } from '../server/core.js'
import { protocol, version } from '../src/content/index.js'
test('private aliases are unique, human-readable, case insensitive and absent from discovery', () => {
  let now = 1000
  const server = new Server(() => now)
  function user(quota) {
    const rows = []
    const c = server.connect(
      (m) => rows.push(m),
      () => server.disconnect(c),
      quota,
    )
    const send = (type, body = {}) => {
      server.receive(c, JSON.stringify({ type, ...body }))
      return rows.at(-1)
    }
    send('hello', { version, protocol, name: 'Max' })
    return send
  }
  const keys = new Set()
  for (let n = 0; n < 8; n++) {
    const host = user()
    const { room } = host('create', {
      title: ' <Race> ',
      track: 'spa',
      mode: 'race',
      model: 1,
      cap: 2,
      private: true,
    })
    assert.equal(room.title, 'Race')
    assert.equal(room.short.length, 6)
    assert.ok([...room.short].every((c) => alphabet.includes(c)))
    keys.add(room.short)
    const guest = user()
    assert.deepEqual(guest('list').rooms, [])
    assert.equal(guest('join', { code: room.short.toLowerCase(), model: 0 }).room.players.length, 2)
  }
  assert.equal(keys.size, 8)
  const quota = {}
  for (let n = 0; n < 8; n++) {
    assert.equal(user(quota)('join', { model: 0, code: 'FAILED' }).code, 'missing')
    now += 650
  }
  assert.equal(user(quota)('join', { model: 0, code: [...keys][0] }).code, 'rate')
  now += 901000
  server.tick()
  assert.equal(server.rooms.size, 0)
})
