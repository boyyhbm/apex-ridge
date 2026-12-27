import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { Server, controls } from '../server/core.js'
import { tracks, vehicles, version, protocol, assets, validate } from '../src/content/index.js'
import { fields, sample } from '../src/content/wire.js'
import { originOK } from '../server/transport.js'
import { circuits } from '../src/race.js'

test('manifest ids, packages, physical data and track distances', () => {
  for (const a of assets) assert.ok(existsSync('assets/' + a), a)
  for (const t of tracks) assert.equal(t.layouts[0].meters, circuits.find((x) => x.id === t.id).length)
  assert.throws(() => validate([...vehicles, vehicles[0]], tracks))
  assert.throws(() => validate(vehicles, [{ ...tracks[0], checkpoints: [0.8, 0.7, 1] }]))
  assert.throws(() => validate([{ ...vehicles[1], physics: {} }], tracks))
})
function setup() {
  let now = 1000
  const server = new Server(() => now)
  function user(override = {}) {
    const messages = [],
      peer = server.connect(
        (m) => messages.push(m),
        () => server.disconnect(peer),
      )
    const send = (type, m = {}) => server.receive(peer, JSON.stringify({ type, ...m }))
    send('hello', { name: 'Pilot', version, protocol, ...override })
    return {
      peer,
      messages,
      send,
      last: () => messages.at(-1),
      create: (m = {}) => send('create', { cap: 2, track: 'spa', mode: 'race', model: 0, ...m }),
    }
  }
  const advance = (n) => {
    for (let i = 0; i < n; i += 50) {
      now += 50
      server.tick()
    }
  }
  return { server, user, advance }
}
test('incompatible builds, unknown circuit/model, origin, malformed frames, rate limits', () => {
  const { server, user } = setup()
  assert.equal(user({ version: 'old' }).last().code, 'version')
  assert.equal(user({ protocol: 'old' }).last().code, 'version')
  const a = user()
  a.create({ track: 'other' })
  assert.equal(a.last().code, 'content')
  a.create({ model: 100 })
  assert.equal(a.last().code, 'content')
  server.receive(a.peer, '{')
  assert.equal(a.last().code, 'message')
  assert.equal(originOK('https://boyyhbm.github.io.evil.test'), false)
  assert.equal(controls({ gas: 45, s: 400 }, 0).gas, 1)
  for (let i = 0; i < 80; i++) a.send('ping')
  assert.ok(!server.peers.has(a.peer))
})
test('real room membership, hidden room codes, transfer and resume token', () => {
  const { server, user, advance } = setup(),
    a = user(),
    b = user(),
    c = user()
  a.create({ private: true })
  const code = a.peer.room.code
  b.send('list')
  assert.equal(b.last().rooms.length, 0)
  b.send('join', { code, model: 1 })
  c.send('join', { code, model: 1 })
  assert.equal(c.last().code, 'full')
  const token = b.peer.p.token
  assert.ok(!JSON.stringify(a.last()).includes(token))
  server.disconnect(b.peer)
  const d = user({ token })
  assert.equal(d.peer.room, a.peer.room)
  a.send('leave')
  assert.equal(d.peer.room.host, d.peer.p.id)
  server.disconnect(d.peer)
  advance(30500)
  assert.equal(server.rooms.size, 0)
})
test('isolated rooms, authoritative sprint, rejected forged finish, lap gate, practice joining', () => {
  const { server, user, advance } = setup()
  function room(track, mode, cap = 2) {
    const a = user(),
      b = user()
    a.create({ track, mode, cap })
    const r = a.peer.room
    b.send('join', { code: r.code, model: 1 })
    a.send('start')
    assert.equal(a.last().code, 'ready')
    for (const v of [a, b]) v.send('ready', { ready: true, model: 0 })
    a.send('start')
    a.send('loaded')
    assert.equal(r.phase, 'loading')
    b.send('loaded')
    assert.equal(r.phase, 'countdown')
    return { r, a, b }
  }
  const { r, a, b } = room('spa', 'sprint'),
    race = room('monza', 'race'),
    free = room('spielberg', 'practice', 3)
  assert.equal(server.rooms.size, 3)
  a.send('finish', { lap: 3, s: 2000 })
  assert.equal(a.last().code, 'message')
  advance(3500)
  const c = user()
  c.send('join', { code: free.r.code, model: 2 })
  c.send('loaded')
  assert.equal(free.r.players.length, 3)
  for (let i = 0; i < 165; i++) {
    a.send('input', { seq: i, gas: 1, tc: true })
    b.send('input', { seq: i, gas: i < 6 ? 0 : 1, tc: true })
    advance(50)
  }
  assert.equal(r.phase, 'results')
  assert.equal(r.players[0].id, a.peer.p.id)
  assert.ok(r.players[0].result < r.players[1].result)
  assert.ok(
    a.messages
      .find((m) => m.type === 'snapshot')
      .cars.every((c) => c.values.length === fields.length && c.values.every(Number.isFinite)),
  )
  assert.equal(free.r.phase, 'live')
  // Server fixture places both vehicles immediately before each timing gate.
  for (const fraction of race.r.route.checkpoints) {
    for (const p of race.r.players) Object.assign(p.sim.me, { s: fraction * p.sim.me.circuit - 0.01, v: 15 })
    advance(50)
  }
  assert.ok(race.r.players.every((p) => p.sim.splits.length === 1 && p.checkpoint === 4))
  assert.equal(race.r.phase, 'results')
  a.send('return')
  assert.equal(r.phase, 'lobby')
})
test('heading seam, packet gap, extrapolation bounded to 90 ms', () => {
  const frames = [
    { t: 0, cars: [{ id: 1, s: 1, v: 20, heading: 3.13 }] },
    { t: 100, cars: [{ id: 1, s: 3, v: 20, heading: -3.13 }] },
  ]
  assert.ok(Math.abs(sample(frames, 50).cars[0].heading) > 3)
  assert.equal(sample(frames, 50).cars[0].s, 2)
  assert.equal(sample(frames, 1000).cars[0].s, 4.8)
})
test('a long WebGL cold start reserves the grid beyond a normal heartbeat', () => {
  const { user, advance } = setup(),
    a = user(),
    b = user()
  a.create()
  b.send('join', { code: a.peer.room.code, model: 0 })
  for (const p of [a, b]) p.send('ready', { ready: true, model: 0 })
  a.send('start')
  advance(65000)
  assert.ok(a.peer.p && b.peer.p)
  for (const p of [a, b]) p.send('loaded')
  assert.equal(a.peer.room.phase, 'countdown')
})
test('the final lap gate reaches both clients before results even between periodic snapshots', () => {
  const { user, advance } = setup()
  const a = user(),
    b = user()
  a.create()
  const room = a.peer.room
  b.send('join', { code: room.code, model: 1 })
  for (const p of [a, b]) p.send('ready', { ready: true, model: 0 })
  a.send('start')
  for (const p of [a, b]) p.send('loaded')
  advance(3500)
  room.next += 100
  for (const p of room.players) {
    p.checkpoint = room.route.checkpoints.length - 1
    Object.assign(p.sim.me, { s: p.sim.me.circuit - 0.1, v: 10 })
  }
  advance(50)
  for (const p of [a, b]) {
    const [frame, results] = p.messages.slice(-2)
    assert.equal(results.room.phase, 'results')
    assert.equal(frame.type, 'snapshot')
    assert.equal(frame.cars.length, 2)
    for (const car of frame.cars) {
      assert.equal(car.checkpoint, room.route.checkpoints.length)
      assert.equal(car.finish, results.room.players.find((v) => v.id === car.id).result)
    }
  }
})
