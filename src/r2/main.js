import { world, preload } from './world.js'
import { world as legacy } from '../world.js'
import { Race, setTrack } from '../race.js'
import { InputManager, devices } from '../input.js'
import { changeGear } from '../dynamics.js'
import { interpolator } from '../driver.js'

const params = new URLSearchParams(location.search)
const by = (id) => document.getElementById(id)
const hud = document.querySelector('main'),
  notice = document.querySelector('output')
const buttons = document.querySelectorAll('[data-mode]')
const prefs = {
  manual: false,
  autoClutch: true,
  device: 'auto',
  assist: false,
  abs: true,
  tc: true,
  damage: true,
}
try {
  Object.assign(prefs, JSON.parse(localStorage.apex || '{}'))
} catch {}
const input = new InputManager(),
  step = 1 / 120
const width = params.get('width') === '640' ? 640 : 1920
const viewport = { innerWidth: width, innerHeight: (width * 9) / 16, devicePixelRatio: 1 }
const engines = new Map()
let race,
  sampler,
  view,
  mode,
  playing = false,
  raf = 0,
  previous = 0,
  lag = 0,
  lastInput,
  busy = true
const camera = by('camera')
const initial = params.get('shot')
const shot = { rise: 0, stand: 4, summit: 0, driver: 3, body: 4, chase: 0, bonnet: 2, high: 1, tv: 5 }
camera.value = String(Object.hasOwn(shot, initial) ? shot[initial] : 0)
function reset() {
  race = new Race(3, 0, 1, 0)
  const c = race.me
  const stations = { body: 874, rise: 1004, stand: 1090, summit: 1146 }
  c.s = Object.hasOwn(stations, initial) ? stations[initial] : 885
  c.x = -0.48
  c.v = initial === 'driver' ? 60 : 50
  c.heading = 0
  c.ratio = 4
  for (const w of c.wheels) w.rimSpeed = c.v
  race.time = 5
  race.countdown = 0
  race.setSurface(false)
  race.sunset = false
  race.plain = true
  race.orbit =
    initial === 'stand' ? { angle: 1.42, range: 10, height: 3 } : { angle: 2.46, range: 5.68, height: 1.02 }
  sampler = interpolator(race)
  view = race
  lag = 0
  lastInput = null
  input.reset()
}
function draw(dt = 0) {
  engines.get(mode).draw(view, +camera.value, 2, dt)
  const machine =
    camera.value === '3' ? 'Кокпит 992' : mode === 'local' ? '911 Carrera 4S · 991' : '911 Carrera 4S · 992'
  by('caption').textContent =
    machine + '　 /　' + Math.round(view.me.v * 3.6) + ' км/ч　 /　' + Math.round(view.me.s) + ' м'
}
function pause() {
  cancelAnimationFrame(raf)
  playing = false
  input.reset()
  by('drive').textContent = 'Ехать'
}
function fail(error) {
  pause()
  notice.hidden = false
  notice.textContent = 'Не удалось отрисовать сцену. ' + error.message + ' '
  const link = document.createElement('a')
  link.href = './'
  link.textContent = 'К основной игре'
  notice.append(link)
  console.error(error)
}
function tick(t) {
  if (!playing) return
  try {
    const dt = Math.max(0, Math.min(0.12, (t - previous) / 1000))
    previous = t
    lag += dt
    const pads = devices()
    while (lag >= step) {
      const u = input.tick(prefs, race.me, step, pads, t - (lag - step) * 1000)
      lastInput = u
      sampler.save()
      const shift = +!!u.up - +!!u.down
      if (prefs.manual && shift && shift !== race.lastShift) changeGear(race.me, shift)
      race.lastShift = shift
      race.step(step, u)
      lag -= step
    }
    view = sampler.sample(lag / step)
    draw(dt)
    if (race.finished || race.me.s > 1310 || race.me.s < 640) {
      pause()
      by('caption').textContent = 'Конец участка · R для повтора'
    } else raf = requestAnimationFrame(tick)
  } catch (e) {
    fail(e)
  }
}
function start() {
  if (playing || busy) return
  if (race.finished || race.me.s > 1310 || race.me.s < 640) reset()
  playing = true
  by('drive').textContent = 'Пауза'
  previous = performance.now()
  raf = requestAnimationFrame(tick)
}
const frame = () => new Promise(requestAnimationFrame)
async function select(next) {
  if (mode === next) return
  pause()
  busy = true
  notice.hidden = false
  notice.querySelector('span').textContent = 'Собираем сцену…'
  await frame()
  await frame()
  if (!engines.has(next)) {
    const canvas = by(next)
    canvas.addEventListener('webglcontextlost', () => fail(Error('WebGL context lost')))
    canvas.onclick = () => {
      hud.hidden = !hud.hidden
    }
    const info = {}
    const build = next === 'legacy' ? legacy : world
    info.draw = build(canvas, viewport, (ctx) => Object.assign(info, ctx))
    engines.set(next, info)
  }
  if (mode) by(mode).hidden = true
  mode = next
  by(next).hidden = false
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.mode === mode))
  draw()
  await frame()
  notice.hidden = true
  busy = false
}
async function initialize() {
  await preload()
  setTrack('spa')
  reset()
  await select(params.get('mode') === 'legacy' ? 'legacy' : 'local')
  hud.hidden = params.has('clean')
  for (const button of buttons)
    button.onclick = () => {
      if (!busy) select(button.dataset.mode).catch(fail)
    }
  camera.onchange = () => {
    camera.blur()
    if (!playing && !busy) draw()
  }
  by('drive').onclick = () => (playing ? pause() : start())
  by('hide').onclick = () => {
    hud.hidden = true
  }
  by('reset').onclick = () => {
    pause()
    reset()
    draw()
  }
  addEventListener('blur', pause)
  addEventListener('keydown', (e) => {
    if (busy || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target === camera) return
    if (e.code === 'KeyC') {
      camera.selectedIndex = (camera.selectedIndex + 1) % camera.options.length
      camera.onchange()
    } else if (e.code === 'KeyH') hud.hidden = !hud.hidden
    else if (e.code === 'KeyP') by('drive').click()
    else if (e.code === 'KeyR') by('reset').click()
    else {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
      if (['ArrowUp', 'KeyW'].includes(e.code)) start()
      if (playing) input.keyboard.enqueue(e.code, true, e.timeStamp)
    }
  })
  addEventListener('keyup', (e) => {
    if (playing) input.keyboard.enqueue(e.code, false, e.timeStamp)
  })
  for (const btn of document.querySelectorAll('[data-key]')) {
    btn.onpointerdown = (e) => {
      btn.setPointerCapture(e.pointerId)
      start()
      input.touch.pointer(btn.dataset.key, true, e)
    }
    btn.onlostpointercapture = (e) => input.touch.pointer(btn.dataset.key, false, e)
  }
  window.apexRendering = () => {
    const { renderer, camera: eye } = engines.get(mode)
    const gl = renderer.getContext()
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      mode,
      busy,
      playing,
      cam: +camera.value,
      position: eye.position.toArray(),
      quaternion: eye.quaternion.toArray(),
      fov: eye.fov,
      time: race.time,
      s: view.me.s,
      x: view.me.x,
      v: view.me.v,
      input: lastInput?.kind,
      steer: lastInput?.steer,
      buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      gpu: gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
      lost: gl.isContextLost(),
      error: gl.getError(),
    }
  }
}
initialize().catch(fail)
