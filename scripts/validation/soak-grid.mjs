import { Server } from '../../server/core.js'
import { protocol, version } from '../../src/content/index.js'
import { readMessage } from '../../src/hub/validate.js'
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
const seconds = Number(process.argv[2] || 120)
let now = 100,
  peak = 0,
  bytes = 0,
  snapshots = 0,
  code
const hub = new Server(() => now),
  clients = []
for (let i = 0; i < 8; i++) {
  let id
  const client = hub.connect(
    (msg) => {
      const data = JSON.stringify(msg)
      const m = readMessage(data, id)
      assert.ok(m, 'client rejected ' + msg.type)
      if (m.type === 'joined') id = m.id
      if (m.type === 'room') code = m.room.code
      if (m.type === 'snapshot') {
        snapshots++
        bytes += data.length
      }
      if (m.type === 'error') throw Error(m.code)
    },
    () => {
      throw Error('timeout')
    },
  )
  const send = (type, m = {}) => hub.receive(client, JSON.stringify({ type, ...m }))
  clients.push(send)
  send('hello', { protocol, version, name: 'Test ' + i })
  if (i === 0) send('create', { mode: 'practice', track: 'spa', cap: 8, model: 0 })
  else send('join', { code, model: i % 3 })
  send('ready', { ready: true, model: i % 3 })
}
clients[0]('start')
clients.forEach((send) => send('loaded'))
now += 3500
const begin = performance.now(),
  cpu = process.cpuUsage(),
  cost = []
for (let i = 0; i < seconds * 20; i++) {
  const before = performance.now()
  clients.forEach((send, k) =>
    send('input', {
      seq: i,
      gas: i % 320 < 130 ? 0.51 : 0,
      brake: i % 320 >= 130 ? 0.35 : 0,
      steer: 0.12 * Math.sin(i / 49 + k),
      tc: true,
      abs: true,
    }),
  )
  now += 50
  hub.tick()
  cost.push(performance.now() - before)
  if (i % 20 === 0) peak = Math.max(peak, process.memoryUsage().rss)
}
cost.sort((a, b) => a - b)
console.log(
  JSON.stringify(
    {
      kind: 'accelerated simulation and encode/decode, no sockets',
      seconds,
      clients: clients.length,
      snapshots,
      bytes,
      wallMs: performance.now() - begin,
      cpuUs: process.cpuUsage(cpu),
      peakSampledRss: peak,
      p95BatchMs: cost[Math.floor(0.95 * cost.length)],
      p99BatchMs: cost[Math.floor(0.99 * cost.length)],
    },
    null,
    2,
  ),
)
