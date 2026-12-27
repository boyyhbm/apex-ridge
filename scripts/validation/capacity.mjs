import { globalAgent as tlsAgent } from 'node:https'
// Run only against your own staging endpoint. All entrants are synthetic, in private practice.
import { WebSocket } from 'ws'
import { protocol, version } from '../../src/content/index.js'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
const url = process.argv[2] || 'ws://127.0.0.1:3982/grid'
const until = async (f) => {
  for (let i = 0; i < 200; i++) {
    if (f()) return
    await wait(50)
  }
  throw Error('timeout ' + f)
}
async function measure(n, rooms) {
  let bytes = 0,
    incoming = 0,
    live = false
  const sockets = []
  function pilot(name) {
    const ws = new WebSocket(url, {
      origin: 'https://boyyhbm.github.io',
      ...(url.startsWith('wss:') ? { agent: tlsAgent } : {}),
    })
    const c = {
      ws,
      frames: [],
      seq: 0,
      send: (type, data = {}) => {
        if (live) incoming++
        ws.send(JSON.stringify({ type, ...data }))
      },
    }
    ws.on('open', () => c.send('hello', { name, version, protocol }))
    ws.on('message', (raw) => {
      const m = JSON.parse(raw.toString())
      if (m.type === 'error') throw Error(m.code)
      if (m.type === 'welcome') c.ready = true
      if (m.type === 'room') c.phase = m.room
      if (m.type === 'snapshot' && live) {
        bytes += raw.length
        c.frames.push([m.tick, m.t, m.cars.length])
      }
    })
    sockets.push(c)
    return c
  }
  try {
    const hosts = []
    for (let j = 0; j < rooms; j++) {
      const group = Array.from({ length: n }, (_, i) => pilot('QA ' + j + ' ' + i))
      const host = group[0]
      hosts.push(host)
      await until(() => group.every((s) => s.ready))
      host.send('create', {
        cap: n,
        mode: 'practice',
        private: true,
        title: 'Load check',
        track: 'spa',
        model: 0,
      })
      await until(() => host.phase)
      for (const p of group.slice(1)) p.send('join', { code: host.phase.short, model: 1 })
      await until(() => group.every((p) => p.phase?.players.length === n))
      for (const p of group) p.send('ready', { ready: true, model: 0 })
      await until(() => host.phase.players.every((p) => p.ready))
    }
    hosts.forEach((p) => p.send('start'))
    await until(() => sockets.every((p) => p.phase.phase === 'loading'))
    sockets.forEach((p) => p.send('loaded'))
    await until(() => sockets.every((p) => p.phase.phase === 'live'))
    const start = Date.now()
    live = true
    const loop = setInterval(
      () => sockets.forEach((p) => p.send('input', { seq: ++p.seq, gas: 0.11, tc: true, abs: true })),
      50,
    )
    const ping = setInterval(() => sockets.forEach((p) => p.send('ping', { echo: Date.now() })), 3000)
    await wait(12050)
    clearInterval(loop)
    clearInterval(ping)
    live = false
    const seconds = (Date.now() - start) / 1000
    const rates = sockets.map((c) => {
      const a = c.frames[0],
        z = c.frames.at(-1),
        d = (z[1] - a[1]) / 1000
      assert.ok(c.frames.every((r) => r[2] === n))
      return [(z[0] - a[0]) / d, (c.frames.length - 1) / d]
    })
    const perHour = ((incoming / seconds) * 3600) / 20
    console.log(
      JSON.stringify({
        n,
        rooms,
        seconds,
        incoming,
        bytes,
        physicsHz: Math.min(...rates.map((v) => v[0])),
        snapshotHz: Math.min(...rates.map((v) => v[1])),
        perHour,
        hours: Math.min((100000 - sockets.length) / perHour, 24),
      }),
    )
  } finally {
    for (const p of sockets) {
      if (p.ws.readyState === 1) p.send('leave')
      p.ws.close()
    }
  }
}
// Public runs default to a single pair. Keep the 16-pilot stress case on staging.
const cases = url.startsWith('wss:')
  ? [[Number(process.argv[3] || 2), 1]]
  : [
      [2, 1],
      [4, 1],
      [8, 1],
      [8, 2],
    ]
for (const [n, k] of cases) {
  assert.ok([2, 4, 8].includes(n))
  await measure(n, k)
  await wait(n === 8 && k === 1 ? 26000 : 300)
}
