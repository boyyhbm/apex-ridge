// Optional same-origin launcher contract. Only an embedding host can enable it.
export function platform() {
  const parent = window.parent
  if (parent === window) return
  const send = (type, data = {}) =>
    parent.postMessage({ channel: 'apex.ridge/1', type, ...data }, location.origin)
  addEventListener('message', (e) => {
    if (e.source !== parent || e.origin !== location.origin || e.data?.channel !== 'apex.ridge/1') return
    if (e.data.type === 'launch' && typeof e.data.id === 'string' && e.data.id.length <= 96) {
      sessionStorage.apexLauncherId = e.data.id
      const el = document.getElementById('launcher')
      el.hidden = false
      el.onclick = () => send('return')
    }
    if (
      e.data.type === 'invite' &&
      /^[A-Z0-9]{6,8}$/.test(e.data.code) &&
      !document.getElementById('menu').hidden
    ) {
      location.hash = 'join=' + e.data.code
      location.reload()
    }
  })
  send('ready')
  return () => send('preferencesSaved')
}
