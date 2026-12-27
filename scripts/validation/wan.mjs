// One driver in a public QA sprint. Run the host on a separate network using
// the same checkout as the guest. The log contains no room IDs or tokens.
import { WebSocket } from 'ws'
import { globalAgent as agent } from 'node:https'
import { execFileSync } from 'node:child_process'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { publicGrid } from '../../src/hub/grid-endpoint.js'
import { version, protocol } from '../../src/content/index.js'

const host = process.argv[2] === 'host'
const id = execFileSync('git', ['rev-parse', '--short=10', 'HEAD'], { encoding: 'utf8' }).trim()
const title = 'QA • WAN ' + id
const name = (host ? 'Host-' : 'Guest-') + id
const peer = (host ? 'Guest-' : 'Host-') + id
const ws = new WebSocket(publicGrid, { agent, origin: 'https://boyyhbm.github.io' })
const send = (type, body = {}) => ws.send(JSON.stringify({ type, ...body }))
let room,
  started,
  welcomed,
  target,
  problem,
  moved = false,
  count = 0,
  seq = 0,
  bytes = 0
let timer, heart
const latencies = []
async function until(check, seconds = 15) {
  const end = Date.now() + seconds * 1000
  while (!check()) {
    if (problem) throw Error(problem)
    if (Date.now() > end) throw Error('timeout ' + check)
    await wait(25)
  }
}
ws.on('open', () => send('hello', { name, version, protocol }))
ws.on('close', (code) => {
  problem = 'closed ' + code
})
ws.on('error', (err) => {
  problem = err.message
})
ws.on('message', (raw) => {
  bytes += raw.byteLength
  const m = JSON.parse(raw.toString())
  if (m.type === 'error') problem = m.code
  if (m.type === 'welcome') welcomed = true
  if (m.type === 'room') {
    room = m.room
    if (room.phase === 'countdown') started = room.start
  }
  if (m.type === 'list')
    target = m.rooms.find(
      (r) => r.title === title && r.players.length === 1 && r.phase === 'lobby' && r.players[0].name === peer,
    )
  if (m.type === 'pong') latencies.push(Date.now() - m.echo)
  if (m.type === 'snapshot') {
    count++
    if (m.cars.length === 2 && m.cars.every((v) => v.values[0] > 80)) moved = true
  }
})
try {
  await until(() => welcomed)
  heart = setInterval(() => send('ping', { echo: Date.now() }), 1000)
  if (host) {
    send('create', { title, mode: 'sprint', track: 'spa', cap: 2, model: 0, private: false })
  } else {
    send('list')
    timer = setInterval(() => send('list'), 1200)
    await until(() => target, 90)
    clearInterval(timer)
    send('join', { code: target.short, model: 1 })
  }
  await until(() => room?.players.length === 2, 120)
  assert.equal(room.title, title)
  assert.ok(room.players.some((p) => p.name === peer))
  send('ready', { ready: true, model: host ? 0 : 1 })
  if (host) {
    await until(() => room.players.every((p) => p.ready))
    send('start')
  }
  await until(() => room.phase === 'loading')
  send('loaded')
  await until(() => started)
  timer = setInterval(() => send('input', { seq: ++seq, tc: true, abs: true, gas: host ? 1 : 0.87 }), 50)
  await until(() => room.phase === 'results', 25)
  clearInterval(timer)
  assert.ok(moved && room.players.every((p) => p.result > 0))
  const result = room.players.map((p) => [p.name, p.result])
  assert.ok(result[0][1] <= result[1][1])
  console.log(
    JSON.stringify({
      name,
      started,
      count,
      moved,
      bytes,
      meanRTT: latencies.reduce((s, n) => s + n, 0) / latencies.length,
      result,
    }),
  )
  if (host) {
    await wait(800)
    send('return')
  }
  await until(() => room.phase === 'lobby')
  send('leave')
} finally {
  clearInterval(timer)
  clearInterval(heart)
  ws.close()
}
