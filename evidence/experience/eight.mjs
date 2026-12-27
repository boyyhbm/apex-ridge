// Run from the repository root with Node 24. Use only a server under your control.
import { setTimeout as wait } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const project = pathToFileURL(process.cwd() + '/')
const { readMessage } = await import(new URL('src/hub/validate.js', project))
const { version, protocol } = await import(new URL('src/content/index.js', project))
const { WebSocket } = await import(new URL('node_modules/ws/wrapper.mjs', project))
const url = process.argv[2] || 'ws://127.0.0.1:3982/grid'
const until = async (check) => {
  for (let i = 0; i < 800; i++) {
    if (check()) return
    await wait(25)
  }
  throw Error('timeout ' + check)
}
let received = 0,
  sent = 0,
  peakBytes = 0
function client(i) {
  const ws = new WebSocket(url, { origin: 'https://boyyhbm.github.io' })
  const state = {
    ws,
    model: i % 3,
    frames: 0,
    send: (type, more = {}) => {
      const msg = JSON.stringify({ type, ...more })
      sent += Buffer.byteLength(msg)
      ws.send(msg)
    },
  }
  ws.on('open', () => state.send('hello', { name: 'Pilot ' + i, version, protocol }))
  ws.on('message', (data) => {
    received += data.length
    peakBytes = Math.max(peakBytes, data.length)
    const m = readMessage(data.toString(), state.id)
    assert.ok(m, 'client rejected a frame')
    if (m.type === 'joined') state.id = m.id
    if (m.type === 'welcome') state.welcome = true
    if (m.type === 'error') state.error = m.code
    if (m.type === 'room') state.room = m.room
    if (m.type === 'snapshot') {
      assert.equal(m.cars.length, 8)
      state.frames++
      state.last = m.cars.map((v) => v.finish)
      state.send('input', { seq: state.frames, tc: true, abs: true, gas: 1 - i * 0.023 })
    }
  })
  return state
}
const all = Array.from({ length: 9 }, (_, i) => client(i)),
  group = all.slice(0, 8),
  [first] = group
try {
  await until(() => all.every((v) => v.welcome))
  first.send('create', { mode: 'sprint', track: 'spa', private: true, model: 0, cap: 8 })
  await until(() => first.room)
  for (const p of all.slice(1)) {
    p.send('join', { code: first.room.code, model: p.model })
    await until(() => p.room || p.error)
  }
  assert.equal(all[8].error, 'full')
  for (const p of group) p.send('ready', { ready: true, model: p.model })
  await until(() => first.room.players.every((p) => p.ready))
  first.send('start')
  await until(() => group.every((v) => v.room.phase === 'loading'))
  for (const p of group) p.send('loaded')
  await until(() => group.every((v) => v.room.phase === 'countdown'))
  assert.equal(new Set(group.map((v) => v.room.start)).size, 1)
  await until(() => group.every((v) => v.room.phase === 'results'))
  const results = first.room.players.map((v) => [v.name, v.result])
  assert.ok(
    results.length === 8 &&
      results.every(([, t], i) => Number.isFinite(t) && t > 0 && (!i || t >= results[i - 1][1])),
  )
  for (const p of group) {
    assert.equal(p.error, undefined)
    assert.deepEqual(p.room.players, first.room.players)
    assert.ok(p.last.every(Number.isFinite))
  }
  first.send('return')
  await until(() => group.every((v) => v.room.phase === 'lobby'))
  console.log(
    JSON.stringify(
      {
        clients: 8,
        extra: all[8].error,
        frames: group.map((v) => v.frames),
        results,
        received,
        sent,
        peakBytes,
        orderedResults: true,
        lobby: true,
      },
      null,
      2,
    ),
  )
  for (const p of group) p.send('leave')
} finally {
  for (const p of all) p.ws.close()
}
