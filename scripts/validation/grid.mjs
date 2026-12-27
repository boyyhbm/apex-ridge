import { globalAgent as tlsAgent } from 'node:https'
import { WebSocket } from 'ws'
import { protocol, version } from '../../src/content/index.js'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
const url = process.argv[2] || 'ws://127.0.0.1:3971/grid'
const delays = process.argv.includes('--sweep') ? [20, 50, 100, 150, 250] : [0]
async function run(delay) {
  let inBytes = 0,
    outBytes = 0,
    drops = 0,
    seed = 17
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const schedule = () => {
    let deadline = 0
    const queue = []
    return (f, loss) => {
      if (!delay) return f()
      if (loss && random() < 0.04) {
        drops++
        return
      }
      deadline = Math.max(deadline, Date.now() + delay / 2 + random() * 12 - 6)
      queue.push(f)
      setTimeout(() => queue.shift()(), Math.max(0, deadline - Date.now()))
    }
  }
  async function driver(name, token) {
    const ws = new WebSocket(url, {
      origin: 'https://boyyhbm.github.io',
      ...(url.startsWith('wss:') ? { agent: tlsAgent } : {}),
    })
    const inbound = schedule(),
      outbound = schedule()
    const c = { ws, frames: [], rtt: [], errors: [], seq: 0 }
    c.send = (type, data = {}) => {
      const msg = JSON.stringify({ type, ...data })
      outbound(() => {
        if (ws.readyState === 1) {
          ws.send(msg)
          outBytes += msg.length
        }
      }, type === 'input')
    }
    ws.on('close', (code) => {
      if (code !== 1005 && code !== 1000) console.error('closed', code)
    })
    ws.on('error', (e) => console.error(e.message))
    ws.on('message', (buffer) => {
      const m = JSON.parse(buffer.toString())
      inBytes += buffer.length
      inbound(() => {
        if (m.type === 'joined') {
          c.token = m.token
          c.id = m.id
        }
        if (m.type === 'room') c.room = m.room
        if (m.type === 'error') {
          c.errors.push(m.code)
          console.error(m.code)
        }
        if (m.type === 'snapshot') c.frames.push(m)
        if (m.type === 'pong') c.rtt.push(Date.now() - m.echo)
        if (m.type === 'list') c.list = m.rooms
        if (m.type === 'welcome' || m.type === 'joined') c.in = true
      }, m.type === 'snapshot')
    })
    await until(() => ws.readyState === 1)
    c.send('hello', { name, protocol, version, token })
    await until(() => c.in)
    return c
  }
  async function until(fn, seconds = 10) {
    const end = Date.now() + seconds * 1000
    while (!fn()) {
      if (Date.now() > end) throw Error('timeout ' + fn.toString())
      await wait(22)
    }
  }
  const a = await driver('Red'),
    b = await driver('Silver')
  a.send('create', { mode: 'sprint', track: 'spa', cap: 2, model: 1 })
  await until(() => a.room)
  b.send('list')
  await until(() => b.list?.some((r) => r.code === a.room.code))
  assert.match(a.room.short, /^[2-9A-HJKMNP-Z]{6}$/)
  b.send('join', { code: a.room.short, model: 0 })
  await until(() => b.token)
  b.ws.close()
  await wait(250)
  const c = await driver('Silver', b.token)
  assert.equal(b.id, c.id)
  const drivers = [a, c]
  for (const d of drivers) d.send('ready', { ready: true, model: d === a ? 1 : 0 })
  await until(() => a.room.players.length === 2 && a.room.players.every((p) => p.ready))
  a.send('start')
  await until(() => drivers.every((d) => d.room.phase === 'loading'))
  for (const d of drivers) d.send('loaded')
  await until(() => drivers.every((d) => d.room.phase === 'countdown'))
  assert.equal(a.room.start, c.room.start)
  const heartbeat = setInterval(() => {
    for (const d of drivers) {
      d.send('input', { seq: ++d.seq, tc: true, abs: true, gas: d === a ? 1 : 0.86 })
      if (!(d.seq % 8)) d.send('ping', { echo: Date.now() })
    }
  }, 50)
  await until(() => drivers.every((d) => d.room.phase === 'results'), 25)
  clearInterval(heartbeat)
  assert.deepEqual(a.room.players, c.room.players)
  for (const d of drivers) {
    assert.deepEqual(d.errors, [])
    assert.ok(d.frames.some((m) => m.cars.length === 2 && m.cars.every((v) => v.values[0] > 80)))
  }
  const frames = a.frames,
    mean = (arr) => arr.reduce((s, n) => s + n, 0) / arr.length
  const gaps = frames.slice(1).map((m, i) => m.t - frames[i].t)
  const result = {
    delay,
    rtt: mean(a.rtt),
    drops,
    inBytes,
    outBytes,
    hz: 1000 / mean(gaps),
    largestSnapshotGap: Math.max(...gaps),
    both: [a.frames.length, c.frames.length],
    results: a.room.players.map((v) => [v.name, v.result]),
  }
  a.send('return')
  await until(() => c.room.phase === 'lobby')
  a.send('leave')
  await until(() => c.room.host === c.id)
  c.send('leave')
  await wait(delay + 100)
  drivers.forEach((d) => d.ws.close())
  return result
}
try {
  for (const ms of delays) console.log(JSON.stringify(await run(ms)))
} catch (e) {
  console.error(e)
  process.exit(1)
}
