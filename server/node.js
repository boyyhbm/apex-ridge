import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'
import { service, health, originOK } from './transport.js'
const net = service(),
  ws = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false })
const server = createServer((req, res) => {
  res.writeHead(req.url === '/health' ? 200 : 404, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  })
  res.end(req.url === '/health' ? health() : '{}')
})
server.on('upgrade', (req, s, head) => {
  if (req.url !== '/grid' || !originOK(req.headers.origin) || !net.accept(s.remoteAddress)) return s.destroy()
  ws.handleUpgrade(req, s, head, (socket) => net.attach(socket, s.remoteAddress))
})
server.listen(Number(process.env.PORT || 3971), process.env.HOST || '127.0.0.1', () =>
  console.info('Grid listening', server.address().port),
)
setInterval(
  () =>
    console.info({
      rooms: net.hub.rooms.size,
      clients: net.hub.peers.size,
      rss: process.memoryUsage().rss,
      cpu: process.cpuUsage(),
    }),
  30000,
).unref()
