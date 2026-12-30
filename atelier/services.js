import { gridRoute } from '../src/hub/grid-route.js'
import { version, protocol } from '../src/content/index.js'

export const load = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key)) || {}
  } catch {
    return {}
  }
}
export const prefs = () => load('apex')

// A short-lived handshake, never impersonating a pilot, joining a lobby or borrowing a session token.
const unknown = { text: 'Нет ответа', color: '#ffb383' }
export function checkGrid(report) {
  let socket,
    timeout,
    settled = false
  function stop(result) {
    if (settled) return
    settled = true
    clearTimeout(timeout)
    socket?.close()
    if (result) report(result)
  }
  report({ text: 'Проверка…', color: '#b8b8b8' })
  try {
    socket = new WebSocket(gridRoute(location.hostname, prefs().server, new URLSearchParams()).initial)
    timeout = setTimeout(() => stop(unknown), 6500)
    socket.onopen = () => socket.send(JSON.stringify({ type: 'hello', protocol, version, name: 'Atelier' }))
    socket.onmessage = ({ data }) => {
      let m
      try {
        m = JSON.parse(data)
      } catch {
        return stop(unknown)
      }
      if (m.type === 'welcome') socket.send(JSON.stringify({ type: 'ping', echo: performance.now() }))
      else if (m.type === 'pong' && Number.isFinite(m.echo))
        stop({ text: Math.round(performance.now() - m.echo) + ' мс', color: '#47cda0' })
      else if (m.type === 'error') stop(unknown)
    }
    socket.onerror = socket.onclose = () => stop(unknown)
  } catch {
    stop(unknown)
  }
  return () => stop(null)
}

// The six isolated transients come from the original Sound recording, in seconds.
const cuts = {
  step: [0.399, 0.092],
  accept: [0.39, 0.26],
  back: [2.839, 0.1],
  switch: [2.69, 0.28],
  room: [4.64, 0.25],
  ready: [4.777, 0.113],
}
export function createMixer() {
  let ctx,
    samples,
    last = 0
  const soundtrack = new Audio()
  soundtrack.loop = true
  soundtrack.preload = 'none'
  soundtrack.src = '../assets/grid.mp3'
  const mix = { effects: 50, music: 20, ...load('apex.atelier.mix') }
  const master = () => (prefs().sound === false ? 0 : (prefs().volume ?? 0.55))
  const cue = (name) => {
    if (!mix.effects || !master() || !window.AudioContext || !navigator.userActivation?.hasBeenActive) return
    if (!ctx) {
      ctx = new AudioContext()
      samples = fetch('art/switch.wav')
        .then((r) => r.arrayBuffer())
        .then((b) => ctx.decodeAudioData(b))
        .catch(() => null)
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    const n = ++last
    samples.then((buffer) => {
      if (!buffer || n !== last) return
      const sample = ctx.createBufferSource(),
        gain = ctx.createGain()
      sample.buffer = buffer
      gain.gain.value = (master() * mix.effects) / 100
      sample.connect(gain).connect(ctx.destination)
      sample.start(0, ...cuts[name])
    })
  }
  function music(playing) {
    soundtrack.volume = (master() * mix.music) / 100
    if (playing && soundtrack.volume && !document.hidden) soundtrack.play().catch(() => {})
    else soundtrack.pause()
  }
  function set(key, value) {
    mix[key] = value
    try {
      localStorage.setItem('apex.atelier.mix', JSON.stringify(mix))
    } catch {}
    music(true)
    if (key === 'effects') cue('step')
  }
  return { mix, music, cue, set, muted: () => !master() || (!mix.effects && !mix.music) }
}

// Same-origin game handoff for design review only. The existing game owns its render loop,
// controls, credentials, deep links, game state and the lifetime of the multiplayer socket.
export function launch(key, onReturn, onLoad, cue) {
  const iframe = document.createElement('iframe')
  iframe.title = 'APEX RIDGE · 2.0.0-beta.5'
  iframe.allow = 'fullscreen; gamepad'
  iframe.src = '../'
  let observer,
    finished = false
  const timer = setTimeout(() => end(true), 20000)
  function end(failed = false) {
    if (finished) return
    finished = true
    clearTimeout(timer)
    observer?.disconnect()
    iframe.remove()
    onReturn(failed)
  }
  iframe.onload = () => {
    try {
      const doc = iframe.contentDocument
      const menu = doc.querySelector('#menu'),
        dialog = doc.querySelector('#modal')
      if (!menu || !dialog || !menu.dataset.screen) return end(true)
      doc.getElementById('opening')?.click()
      const control = doc.getElementById(key === 'options' ? 'settings' : key)
      if (!control) return end(true)
      control.click()
      if (menu.dataset.screen === 'home' && !dialog.open) return end(true)
      clearTimeout(timer)
      onLoad()
      iframe.contentWindow.focus()
      let inRoom = false,
        ready = false
      const sync = () => {
        if (menu.hidden) return
        if (menu.dataset.screen === 'home' && !dialog.open) return end()
        const room = !!doc.getElementById('leave')
        const confirmed = doc.getElementById('ready')?.textContent.includes('Снять')
        if (room && !inRoom) cue('room')
        if (confirmed && !ready) cue('ready')
        inRoom = room
        ready = confirmed
      }
      observer = new MutationObserver(sync)
      observer.observe(menu, {
        attributes: true,
        attributeFilter: ['data-screen', 'hidden'],
        childList: true,
        subtree: true,
      })
      observer.observe(dialog, { attributes: true, attributeFilter: ['open'] })
    } catch {
      end(true)
    }
  }
  document.body.append(iframe)
}
