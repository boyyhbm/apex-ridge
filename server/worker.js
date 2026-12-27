import { service, health, originOK } from './transport.js'
// The lobby and bounded simulation share an ordered event loop. No per-frame D1 writes.
export class Paddock {
  net = service()
  async fetch(request) {
    if (!this.net.accept(request.headers.get('CF-Connecting-IP'))) return new Response(null, { status: 429 })
    const [browser, server] = Object.values(new WebSocketPair())
    server.accept()
    // Explicitly acknowledge close frames on Workers compatibility dates before 2026.
    server.addEventListener('close', () => {
      try {
        server.close(1000, 'Session closed')
      } catch {}
    })
    this.net.attach(server, request.headers.get('CF-Connecting-IP'))
    return new Response(null, { status: 101, webSocket: browser })
  }
}
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    if (path === '/health')
      return new Response(health(), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      })
    if (
      path !== '/grid' ||
      request.headers.get('Upgrade')?.toLowerCase() !== 'websocket' ||
      !originOK(request.headers.get('Origin'))
    )
      return new Response(null, { status: 403 })
    return env.GRID.get(env.GRID.idFromName('paddock-v1'), { locationHint: 'weur' }).fetch(request)
  },
}
