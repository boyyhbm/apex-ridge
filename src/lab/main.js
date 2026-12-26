import { world, preload } from '../world.js'
import { Race, setTrack } from '../race.js'
import { InputManager, devices } from '../input.js'
import { interpolator } from '../driver.js'
import { changeGear } from '../dynamics.js'
import { channels, inspector } from './channels.js'

const params = new URLSearchParams(location.search)
const variant = params.get('variant') === 'A' ? 'A' : 'B'
const $ = (id) => document.getElementById(id)
const canvas = document.querySelector('canvas'),
  panel = document.querySelector('header')
const label = document.querySelector('output')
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
  h = 1 / 120
const width = Number(params.get('width')) === 640 ? 640 : 1920
const viewport = { innerWidth: width, innerHeight: (width * 9) / 16, devicePixelRatio: 1 }
const mode = params.get('quality') === 'high' ? 1 : 2
const next = () => new Promise(requestAnimationFrame)
const file = (blob, name) => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'APEX-' + variant + '-' + name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
function failure(e) {
  label.hidden = false
  label.textContent = 'Не удалось завершить проверку. ' + e.message
  console.error(e)
}
async function start() {
  let seed = 7123
  const nativeRandom = Math.random
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  await preload()
  setTrack('spa')
  let ctx,
    race,
    sampler,
    previous = 0,
    lag = 0,
    playing = false,
    testing = false,
    frame = 0,
    lastInput = null
  const draw = world(canvas, viewport, (info) => (ctx = info), variant)
  const { renderer, camera } = ctx
  const gl = renderer.getContext()
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  const gpu = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
  const check = inspector(ctx)
  function setup(s = 885, speed = 60) {
    seed = 17141
    race = new Race(3, 0, 1, 0)
    const car = race.me
    car.s = s
    car.x = -0.48
    car.v = speed
    car.heading = 0
    car.ratio = 4
    for (const w of car.wheels) w.rimSpeed = speed
    race.time = 5
    race.countdown = 0
    race.setSurface(false)
    race.sunset = false
    race.plain = true
    sampler = interpolator(race)
    lag = 0
    lastInput = null
    input.reset()
  }
  setup()
  const show = () => {
    const id = $('channel').selectedIndex
    if (id > 0) check(id)
    else draw(race, 3, mode, 0)
  }
  const meta = () => ({
    variant,
    gpu,
    buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
    eye: camera.position.toArray(),
    quaternion: camera.quaternion.toArray(),
    vertical: camera.fov,
    horizontal: (360 / Math.PI) * Math.atan(Math.tan((Math.PI / 360) * camera.fov) * camera.aspect),
    quality: ctx.quality(),
    sun: ctx.scene.children.find((c) => c.isDirectionalLight).intensity,
    exposure: renderer.toneMappingExposure,
    seconds: race.time,
    s: race.me.s,
    v: race.me.v,
    x: race.me.x,
    channel: channels[$('channel').selectedIndex],
    playing,
    device: lastInput?.kind,
    steer: lastInput?.steer,
    contextLost: gl.isContextLost(),
    error: gl.getError(),
  })
  function pause() {
    cancelAnimationFrame(frame)
    playing = false
    input.reset()
    $('drive').textContent = 'Ехать'
  }
  function tick(t) {
    if (!playing) return
    const dt = Math.max(0, Math.min(0.12, (t - previous) / 1000))
    previous = t
    lag += dt
    const pads = devices()
    while (lag >= h) {
      const u = input.tick(prefs, race.me, h, pads, t - (lag - h) * 1000)
      lastInput = u
      sampler.save()
      const shift = +!!u.up - +!!u.down
      if (prefs.manual && shift && shift !== race.lastShift) changeGear(race.me, shift)
      race.lastShift = shift
      race.step(h, u)
      lag -= h
    }
    draw(sampler.sample(lag / h), 3, mode, dt)
    frame = requestAnimationFrame(tick)
  }
  function drive() {
    if (testing) return
    if (playing) return pause()
    $('channel').selectedIndex = 0
    $('drive').textContent = 'Пауза'
    previous = performance.now()
    playing = true
    frame = requestAnimationFrame(tick)
  }
  // Timed rolling audit. Fixed gas and no steering on the short approach.
  // Stop before Raidillon. Wall-clock intervals and game time stay separate.
  async function benchmark() {
    pause()
    testing = true
    panel.hidden = true
    $('channel').selectedIndex = 0
    setup(853, 46)
    draw(race, 3, mode, 0)
    const chunks = []
    let stream, recorder, finished
    try {
      if (canvas.captureStream && window.MediaRecorder && MediaRecorder.isTypeSupported('video/webm')) {
        stream = canvas.captureStream()
        recorder = new MediaRecorder(stream, { mimeType: 'video/webm', videoBitsPerSecond: 18000000 })
        finished = new Promise((resolve) => (recorder.onstop = resolve))
        recorder.ondataavailable = (e) => chunks.push(e.data)
        recorder.start()
      }
      const software = /swiftshader|llvmpipe|software renderer|basic render/i.test(gpu)
      const times = []
      let t = await next()
      for (let i = 0; i < 120; i++) {
        if (document.hidden) throw new Error('Вкладка не активна')
        for (let k = 0; k < 2; k++)
          race.step(h, { gas: 0.74, brake: 0, steer: 0, assist: true, abs: true, tc: true })
        draw(race, 3, mode, 1 / 60)
        const now = await next()
        times.push(now - t)
        t = now
        if (software && i >= 2) break
      }
      const sorted = times.slice().sort((a, b) => a - b)
      const quant = (q) => sorted[Math.ceil(q * sorted.length) - 1]
      const report = {
        ...meta(),
        browser: navigator.userAgent,
        software,
        unmasked: !!ext,
        status: software || !ext ? 'HARDWARE_VALIDATION_REQUIRED' : 'REVIEW_GPU_AND_CAPTURE',
        fps: (1000 * times.length) / times.reduce((a, b) => a + b),
        p50: quant(0.5),
        p95: quant(0.95),
        p99: quant(0.99),
        frameMs: times,
      }
      if (recorder) {
        recorder.stop()
        await finished
      }
      const { zipSync, strToU8 } = await import('fflate')
      draw(race, 3, mode, 0)
      const snap = await new Promise((r) => canvas.toBlob(r))
      const files = {
        'driver.png': new Uint8Array(await snap.arrayBuffer()),
        'timing.json': strToU8(JSON.stringify(report, null, 2)),
      }
      if (chunks.length) files['motion.webm'] = new Uint8Array(await new Blob(chunks).arrayBuffer())
      file(new Blob([zipSync(files, { level: 0 })]), 'gpu.zip')
    } finally {
      if (recorder?.state === 'recording') recorder.stop()
      stream?.getTracks().forEach((t) => t.stop())
      testing = false
      panel.hidden = false
    }
  }
  for (const name of channels) $('channel').add(new Option(name, name))
  $('channel').onchange = () => {
    pause()
    show()
  }
  $('variant').value = variant
  for (const node of panel.querySelectorAll('button,select')) {
    node.addEventListener(node.tagName === 'BUTTON' ? 'click' : 'change', () => node.blur())
  }
  $('variant').onchange = (e) => {
    params.set('variant', e.target.value)
    location.search = params.toString()
  }
  $('res').textContent = width + ' × ' + viewport.innerHeight
  $('drive').onclick = drive
  $('reset').onclick = () => {
    pause()
    setup()
    draw(race, 3, mode, 0)
    if ($('channel').selectedIndex) show()
  }
  $('save').onclick = () => {
    pause()
    show()
    canvas.toBlob((data) => file(data, $('channel').value + '.png'))
  }
  $('bench').onclick = () => benchmark().catch(failure)
  $('hide').onclick = () => (panel.hidden = true)
  canvas.onclick = () => {
    if (!testing) panel.hidden = !panel.hidden
  }
  window.addEventListener('keydown', (e) => {
    if (testing || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
    if (e.code === 'KeyH') panel.hidden = !panel.hidden
    if (e.target.tagName === 'SELECT' && !panel.hidden && e.code !== 'KeyH') return
    if (e.code === 'KeyP') {
      e.preventDefault()
      drive()
    }
    if (e.code === 'KeyR') $('reset').click()
    if (playing) input.keyboard.enqueue(e.code, true, e.timeStamp)
  })
  window.addEventListener('keyup', (e) => {
    if (playing) input.keyboard.enqueue(e.code, false, e.timeStamp)
  })
  window.addEventListener('blur', pause)
  canvas.addEventListener('webglcontextlost', () => {
    pause()
    failure(Error('WebGL context lost'))
  })
  draw(race, 3, mode, 0)
  Math.random = nativeRandom
  label.hidden = true
  panel.hidden = params.has('clean')
  window.apexLab = {
    meta,
    channels,
    select(id) {
      if (!channels[id]) throw new RangeError()
      $('channel').selectedIndex = id
      $('channel').onchange()
      return meta()
    },
  }
  if (params.has('bench')) await benchmark()
}
start().catch(failure)
