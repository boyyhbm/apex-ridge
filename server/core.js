import { Race, setTrack, clamp, wrap } from '../src/race.js'
import { changeGear, rpm } from '../src/dynamics.js'
import { vehicles, tracks, compatible } from '../src/content/index.js'
import { fields, hz } from '../src/content/wire.js'
const unit = (x) => (Number.isFinite(x) ? clamp(x, 0, 1) : 0)
const neutral = () => ({ gas: 0, brake: 0, steer: 0, clutch: 0, abs: true, tc: true })
const id = () => crypto.randomUUID().replaceAll('-', '')
// The opaque id keeps grid-1 clients interoperable. Invites use a separate human alphabet.
export const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
function shortCode(rooms) {
  let key
  do {
    key = ''
    while (key.length < 6) {
      for (const byte of crypto.getRandomValues(new Uint8Array(8))) {
        if (byte < Math.floor(256 / alphabet.length) * alphabet.length)
          key += alphabet[byte % alphabet.length]
        if (key.length === 6) break
      }
    }
  } while ([...rooms.values()].some((room) => room.short === key))
  return key
}
const roomTitle = (s) =>
  typeof s === 'string'
    ? s
        .replace(/[<>\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, '')
        .trim()
        .slice(0, 32)
    : ''
const dt = 1 / 120
const allowedModel = (n) => Number.isInteger(n) && !!vehicles[n]
const fail = (c, code) => c.send({ type: 'error', code })
export function controls(m, model) {
  const u = neutral(),
    max = vehicles[model].physics.maxLock
  for (const k of ['gas', 'brake', 'clutch']) u[k] = unit(m[k])
  u.steer = Number.isFinite(m.steer) ? clamp(m.steer, -1, 1) : 0
  if (Number.isFinite(m.roadAngle)) u.roadAngle = clamp(m.roadAngle, -max, max)
  for (const k of ['hand', 'manual', 'reverse', 'direct', 'stability', 'abs', 'tc']) u[k] = m[k] === true
  return u
}
function grid(room, p) {
  setTrack(room.track)
  const sim = new Race(room.mode === 'practice' ? 999 : room.laps, 0, 1, p.model)
  sim.me.x = p.slot % 2 ? -2 : 2
  sim.me.s -= Math.floor(p.slot / 2) * 7
  Object.assign(p, { sim, seq: -1, input: neutral(), loaded: false, result: null, checkpoint: 0 })
}
function state(p, r) {
  const c = p.sim.me
  return {
    id: p.id,
    model: p.model,
    seq: p.seq,
    values: fields.map((k) => Math.round(c[k] * 1000) / 1000),
    rev: Math.round(rpm(c)),
    reverse: c.reverse,
    damage: c.damage,
    headlights: false,
    checkpoint: p.checkpoint,
    sector: Math.floor((wrap(c.s, c.circuit) / c.circuit) * 3) + 1,
    finish: p.result,
  }
}
function advance(r, p) {
  if (p.result !== null || !p.loaded) return
  const c = p.sim.me,
    old = c.s
  p.sim.step(dt, p.input)
  if (!Number.isFinite(c.s) || !Number.isFinite(c.v) || Math.abs(c.v) > 150 || Math.abs(c.s - old) > 3) {
    p.result = 'DNF'
    return
  }
  const dist = r.mode === 'sprint' ? 115 : c.circuit
  const markers = r.route.checkpoints,
    n = markers.length
  const mark = dist * (Math.floor(p.checkpoint / n) + markers[p.checkpoint % n])
  if (old < mark && c.s >= mark) {
    p.checkpoint++
    if (r.mode !== 'practice' && p.checkpoint === r.laps * n) {
      p.result = (r.tick - (c.s - mark) / (c.s - old)) * dt
    }
  }
}
function info(r) {
  return {
    code: r.code,
    short: r.short,
    title: r.title,
    host: r.host,
    mode: r.mode,
    phase: r.phase,
    track: r.track,
    laps: r.laps,
    cap: r.cap,
    private: r.private,
    start: r.start,
    players: r.players.map(({ id, name, model, ready, loaded, slot, peer, result }) => ({
      id,
      name,
      model,
      ready,
      loaded,
      slot,
      connected: !!peer,
      result,
    })),
  }
}
function broadcast(r, m) {
  for (const p of r.players) p.peer?.send(m)
}
function update(r) {
  broadcast(r, { type: 'room', room: info(r) })
}
function lobby(r) {
  Object.assign(r, { phase: 'lobby', start: 0 })
  for (const p of r.players) Object.assign(p, { ready: false, loaded: false, sim: null, result: null })
  update(r)
}
function countdown(r, now) {
  r.start = now + 3500
  r.phase = 'countdown'
  r.tick = 0
  r.next = r.start
  update(r)
}
export class Server {
  rooms = new Map()
  peers = new Set()
  constructor(clock = Date.now) {
    this.clock = clock
  }
  connect(send, close, quota = {}) {
    const peer = { send, close, quota, at: this.clock(), refill: this.clock(), credit: 70 }
    this.peers.add(peer)
    return peer
  }
  disconnect(c) {
    this.peers.delete(c)
    if (c.p) {
      c.p.peer = null
      c.p.depart = this.clock() + 30000
      update(c.room)
      c.p = null
    }
  }
  remove(r, p) {
    if (p.peer) {
      p.peer.p = null
      p.peer.room = null
      p.peer.send({ type: 'left' })
    }
    r.players.splice(r.players.indexOf(p), 1)
    if (!r.players.length) {
      this.rooms.delete(r.code)
      return
    }
    if (r.host === p.id) r.host = (r.players.find((v) => v.peer) || r.players[0]).id
    if (['loading', 'countdown'].includes(r.phase) && r.players.length < 2) lobby(r)
    else update(r)
  }
  receive(c, raw) {
    const now = this.clock()
    if (!this.peers.has(c)) return
    c.credit = Math.min(70, c.credit + (now - c.refill) * 0.05) - 1
    c.refill = now
    c.at = now
    if (c.credit < 0 || typeof raw !== 'string' || raw.length > 2048) {
      c.close()
      return
    }
    let m
    try {
      m = JSON.parse(raw)
    } catch {
      return fail(c, 'message')
    }
    if (!m || typeof m.type !== 'string') return fail(c, 'message')
    if (m.type === 'hello' && !c.auth) {
      if (!compatible(m)) return fail(c, 'version')
      c.auth = true
      c.name =
        String(m.name || 'Пилот')
          .replace(/[<>\x00-\x1f]/g, '')
          .trim()
          .slice(0, 20) || 'Пилот'
      if (typeof m.token === 'string') {
        for (const r of this.rooms.values()) {
          const p = r.players.find((p) => p.token === m.token && !p.peer)
          if (p) {
            p.seq = -1
            this.attach(c, r, p)
            return
          }
        }
      }
      c.send({ type: 'welcome' })
      return
    }
    if (!c.auth) return fail(c, 'version')
    if (m.type === 'ping') return c.send({ type: 'pong', echo: Number(m.echo), t: now })
    if (m.type === 'list') {
      if (c.listed && now - c.listed < 500) return
      c.listed = now
      return c.send({ type: 'list', rooms: [...this.rooms.values()].filter((r) => !r.private).map(info) })
    }
    if (!c.p && ['create', 'join'].includes(m.type)) {
      if (!allowedModel(m.model)) return fail(c, 'content')
      let r
      if (m.type === 'join') {
        const q = c.quota
        if (!q.window || now - q.window >= 60000) Object.assign(q, { window: now, misses: 0 })
        if (q.misses >= 8 || now - (q.failedAt ?? -Infinity) < 500) return fail(c, 'rate')
        const key = typeof m.code === 'string' ? m.code.trim().toUpperCase() : ''
        r = this.rooms.get(key) || [...this.rooms.values()].find((x) => x.short === key)
        if (!r) {
          q.misses++
          q.failedAt = now
          return fail(c, 'missing')
        }
      }
      if (m.type === 'create') {
        if (this.rooms.size >= 8 || now - (c.created ?? -Infinity) < 1800) return fail(c, 'limit')
        const route = tracks.find((t) => t.id === m.track)
        if (
          !route ||
          !['practice', 'race', 'sprint'].includes(m.mode) ||
          !Number.isInteger(m.cap) ||
          m.cap < 2 ||
          m.cap > 8
        )
          return fail(c, 'content')
        let code
        do {
          code = id().slice(0, 8).toUpperCase()
        } while (this.rooms.has(code))
        r = {
          code,
          short: shortCode(this.rooms),
          title: roomTitle(m.title) || route.name,
          activity: now,
          mode: m.mode,
          cap: m.cap,
          private: m.private === true,
          route,
          track: route.id,
          laps: m.mode === 'race' && [1, 2, 3, 5].includes(m.laps) ? m.laps : 1,
          players: [],
          phase: 'lobby',
          start: 0,
        }
        c.created = now
        this.rooms.set(code, r)
      }
      if (!r) return fail(c, 'missing')
      if (r.players.length >= r.cap) return fail(c, 'full')
      if (r.phase !== 'lobby' && !(r.phase === 'live' && r.mode === 'practice')) return fail(c, 'started')
      const slot = Array.from({ length: 8 }, (_, i) => i).find((i) => !r.players.some((p) => p.slot === i))
      const p = { id: id().slice(0, 12), token: id(), name: c.name, model: m.model, ready: false, slot }
      if (!r.host) r.host = p.id
      if (r.phase === 'live') grid(r, p)
      r.activity = now
      r.players.push(p)
      this.attach(c, r, p)
      return
    }
    const { p, room: r } = c
    if (!p) return fail(c, 'room')
    if (m.type === 'leave') return this.remove(r, p)
    if (m.type === 'ready' && r.phase === 'lobby' && allowedModel(m.model)) {
      if (now - (p.lastReady ?? -Infinity) < 100) return fail(c, 'rate')
      p.lastReady = now
      r.activity = now
      p.ready = !!m.ready
      p.model = m.model
      return update(r)
    }
    if (m.type === 'start' && r.phase === 'lobby' && p.id === r.host) {
      if (r.players.length < 2 || r.players.some((p) => !p.peer || !p.ready)) return fail(c, 'ready')
      r.phase = 'loading'
      r.deadline = now + 150000
      for (const v of r.players) grid(r, v)
      return update(r)
    }
    if (m.type === 'loaded' && p.sim) {
      if (p.loaded) return
      p.loaded = true
      if (r.phase === 'loading' && r.players.every((v) => v.loaded && v.peer)) countdown(r, now)
      else update(r)
      return
    }
    if (m.type === 'input') {
      if (
        !p.loaded ||
        !['live', 'countdown'].includes(r.phase) ||
        !Number.isSafeInteger(m.seq) ||
        m.seq <= p.seq
      )
        return
      p.seq = m.seq
      p.input = controls(m, p.model)
      p.inputAt = now
      if (p.input.gas > 0.02 || Math.abs(p.input.steer) > 0.03) r.activity = now
      if (p.input.manual && [-1, 1].includes(m.shift)) changeGear(p.sim.me, m.shift)
      return
    }
    if (m.type === 'return' && p.id === r.host && r.phase !== 'lobby') return lobby(r)
    fail(c, 'message')
  }
  attach(c, r, p) {
    c.p = p
    c.room = r
    p.peer = c
    c.send({ type: 'joined', id: p.id, token: p.token })
    update(r)
  }
  tick() {
    const now = this.clock()
    for (const c of this.peers) {
      // Shader compilation can block JS longer than the ordinary heartbeat
      // budget. The separate loading deadline still bounds room occupancy.
      const grace = c.room?.phase === 'loading' ? 155000 : c.auth ? 45000 : 10000
      if (now - c.at > grace) c.close()
    }
    for (const r of this.rooms.values()) {
      for (const p of [...r.players]) if (!p.peer && now >= p.depart) this.remove(r, p)
      if (!r.players.length) continue
      if (['lobby', 'results', 'live'].includes(r.phase) && now - r.activity >= 900000) {
        for (const v of [...r.players]) this.remove(r, v)
        continue
      }
      if (r.phase === 'loading') {
        if (now >= r.deadline) lobby(r)
        else if (r.players.every((p) => p.loaded && p.peer)) countdown(r, now)
      }
      if (r.phase === 'countdown' && now >= r.start) {
        r.phase = 'live'
        update(r)
      }
      if (r.phase !== 'live') continue
      setTrack(r.track)
      const target = Math.floor((now - r.start) * 0.12)
      for (const p of r.players) if (!p.peer || now - p.inputAt > 700) p.input = { ...neutral(), brake: 0.6 }
      const end = Math.min(target, r.tick + 30)
      while (r.tick < end) {
        r.tick++
        for (const p of r.players) advance(r, p)
      }
      // A timing gate can fall between sends. Always queue the authoritative
      // finish frame before the ordered WebSocket switches clients to results.
      const finished = r.mode !== 'practice' && r.players.every((p) => p.result != null)
      if (now >= r.next || finished) {
        r.next = now + 1000 / hz - 4
        broadcast(r, {
          type: 'snapshot',
          t: now,
          tick: r.tick,
          cars: r.players.filter((p) => p.loaded).map((p) => state(p, r)),
        })
      }
      if (finished) {
        r.activity = now
        r.phase = 'results'
        r.players.sort((a, b) => (+a.result || Infinity) - (+b.result || Infinity))
        update(r)
      }
    }
  }
}
