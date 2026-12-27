import { Server } from './core.js'
import { protocol, version } from '../src/content/index.js'
export const health = () => JSON.stringify({ ok: true, protocol, version })
export function originOK(origin) {
  return (
    !origin ||
    origin === 'https://boyyhbm.github.io' ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
  )
}
export function service() {
  const hub = new Server(),
    visits = new Map()
  let clock
  function accept(ip) {
    const now = Date.now()
    for (const [key, row] of visits) if (now - row.start >= 60000) visits.delete(key)
    if (hub.peers.size >= 64 || visits.size >= 1000) return false
    if (!visits.has(ip)) visits.set(ip, { start: now, count: 0 })
    return ++visits.get(ip).count <= 24
  }
  function attach(socket) {
    if (!clock)
      clock = setInterval(() => {
        hub.tick()
        if (!hub.peers.size && !hub.rooms.size) {
          clearInterval(clock)
          clock = null
        }
      }, 16)
    const close = () => {
      try {
        socket.close(4000, 'Session expired')
      } catch {}
      drop()
    }
    const peer = hub.connect((msg) => {
      if (socket.readyState !== 1 || socket.bufferedAmount > 131072) return
      try {
        socket.send(JSON.stringify(msg))
      } catch {
        close()
      }
    }, close)
    const drop = () => {
      if (hub.peers.has(peer)) hub.disconnect(peer)
    }
    socket.addEventListener('message', (e) => hub.receive(peer, e.data))
    socket.addEventListener('close', drop)
    socket.addEventListener('error', close)
  }
  return { hub, accept, attach }
}
