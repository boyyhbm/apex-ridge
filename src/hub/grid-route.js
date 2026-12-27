import { publicGrid } from './grid-endpoint.js'

export function gridRoute(hostname, saved, invitation) {
  const local = ['localhost', '127.0.0.1'].includes(hostname)
  const defaults = local ? 'ws://127.0.0.1:3971/grid' : publicGrid
  function parse(value) {
    if (typeof value !== 'string') return ''
    const s =
      value
        .trim()
        .replace(/^https:/, 'wss:')
        .replace(/\/(health|grid)\/?$/, '')
        .replace(/\/$/, '') + '/grid'
    return /^wss:\/\/[\w-]+\.[\w-]+\.workers\.dev\/grid$/.test(s) ||
      (local && /^ws:\/\/(127.0.0.1|localhost):\d+\/grid$/.test(s))
      ? s
      : ''
  }
  // An invitation on the shared Grid must not leak its code to a saved custom server.
  // Never connect to an unfamiliar host just because it is in the fragment.
  const preferred = parse(saved) || defaults
  const requested = invitation.has('host')
    ? parse(invitation.get('host'))
    : invitation.has('join')
      ? defaults
      : preferred
  const initial = requested === preferred || requested === defaults ? requested : ''
  const fragment = (code, url) =>
    '#join=' + encodeURIComponent(code) + (url === defaults ? '' : '&host=' + encodeURIComponent(url))
  return { initial, defaults, parse, fragment }
}
