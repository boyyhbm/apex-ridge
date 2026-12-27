import { globalAgent as tlsAgent } from 'node:https'
// End to end test, never imported by game or server. No gate fixtures or state writes.
import { WebSocket } from 'ws'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { fields } from '../../src/content/wire.js'
import { protocol, version, tracks } from '../../src/content/index.js'
import { remoteDriver } from './grid-driver.mjs'
const url = process.argv[2] || 'ws://127.0.0.1:3971/grid'
const track = 'spa'
const gates = tracks.find((t) => t.id === track).checkpoints
const began = Date.now()
const until = async (check, ms = 12000) => {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) throw Error('timeout ' + check)
    await wait(50)
  }
}
function connect(name, model) {
  const drive = remoteDriver(track, model)
  const ws = new WebSocket(url, {
    origin: 'https://boyyhbm.github.io',
    ...(url.startsWith('wss:') ? { agent: tlsAgent } : {}),
  })
  const stats = { name, received: 0, sent: 0, count: 0, maxOffset: 0, maxSpeed: 0, marks: [], rtt: [] }
  const send = (type, body = {}) => {
    const msg = JSON.stringify({ type, ...body })
    stats.sent += Buffer.byteLength(msg)
    ws.send(msg)
  }
  const player = { ws, send, stats }
  ws.on('open', () => send('hello', { name, protocol, version }))
  ws.on('message', (buffer) => {
    stats.received += buffer.byteLength
    const m = JSON.parse(buffer.toString())
    if (m.type === 'error') throw Error(m.code)
    if (m.type === 'welcome') player.ready = true
    if (m.type === 'joined') player.id = m.id
    if (m.type === 'room') player.room = m.room
    if (m.type === 'pong') stats.rtt.push(Date.now() - m.echo)
    if (m.type !== 'snapshot') return
    assert.equal(m.cars.length, 2)
    const car = m.cars.find((c) => c.id === player.id)
    const c = Object.fromEntries(fields.map((f, i) => [f, car.values[i]]))
    stats.count++
    if (stats.count % 400 === 1)
      console.log(JSON.stringify({ name, tick: m.tick, metres: c.s, offset: c.x, speed: c.v }))
    stats.maxOffset = Math.max(stats.maxOffset, Math.abs(c.x))
    stats.maxSpeed = Math.max(stats.maxSpeed, c.v)
    if (car.checkpoint > stats.marks.length) {
      assert.equal(car.checkpoint, stats.marks.length + 1)
      stats.marks.push([car.checkpoint, c.s, m.tick])
      console.log(JSON.stringify({ name, checkpoint: car.checkpoint, distance: c.s, tick: m.tick }))
    }
    if (stats.count % 20 === 1) send('ping', { echo: Date.now() })
    if (car.finish === null)
      send('input', drive(c, car.seq, stats.count, Math.min(...stats.rtt.slice(-6), 150)))
  })
  return player
}
const a = connect('Silver', 0),
  b = connect('Red', 1)
try {
  await until(() => a.ready && b.ready)
  a.send('create', { mode: 'race', track, private: true, cap: 2, model: 0, laps: 1 })
  await until(() => a.room)
  b.send('join', { code: a.room.code, model: 1 })
  await until(() => b.room)
  for (const [model, d] of [a, b].entries()) d.send('ready', { ready: true, model })
  await until(() => a.room.players.length === 2 && a.room.players.every((p) => p.ready))
  a.send('start')
  await until(() => [a, b].every((d) => d.room.phase === 'loading'))
  for (const d of [a, b]) d.send('loaded')
  await until(() => [a, b].every((d) => d.room.phase === 'countdown'))
  assert.equal(a.room.start, b.room.start)
  console.log(JSON.stringify({ track, phase: 'countdown', simultaneous: true }))
  await until(() => [a, b].every((d) => d.room.phase === 'results'), 355000)
  assert.deepEqual(a.room.players, b.room.players)
  const finish = a.room.players.map((p) => [p.name, p.result])
  assert.ok(finish.every(([, t]) => Number.isFinite(t) && t > 0))
  assert.ok(finish[0][1] <= finish[1][1])
  for (const { stats } of [a, b]) {
    assert.equal(stats.marks.length, gates.length)
    assert.ok(stats.maxOffset < 6.7)
    stats.meanRTT = stats.rtt.reduce((a, b) => a + b) / stats.rtt.length
    delete stats.rtt
  }
  a.send('return')
  await until(() => [a, b].every((d) => d.room.phase === 'lobby'))
  console.log(
    JSON.stringify({ finish, clients: [a.stats, b.stats], elapsedMs: Date.now() - began, lobby: true }),
  )
  for (const d of [a, b]) d.send('leave')
} finally {
  for (const d of [a, b]) d.ws.close()
}
