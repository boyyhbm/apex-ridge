import { planar, lightBay, bayLens } from '../src/hub/bay04.js'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import { materialLibrary } from '../src/visual/materials.js'
import { lamps } from './optical.js'
const params = new URLSearchParams(location.search)
const light = Object.hasOwn(lamps, params.get('light')) ? params.get('light') : 'day'
const realtime = params.get('mode') === 'realtime'
const capture = params.has('capture')
let view = Number(params.get('view'))
if (!Number.isInteger(view) || view < 1 || view > 12) view = 1
const noCar = { value: view === 11 }
const $ = (id) => document.getElementById(id)
const canvas = document.querySelector('canvas'),
  progress = document.querySelector('progress')
const state = document.body.dataset
const xyz = ([x, y, z]) => new T.Vector3(x, z, -y)
function fail(reason) {
  console.error(reason)
  state.stage = 'unavailable'
  $('message').textContent = 'Не удалось открыть мастерскую. Проверьте подключение и поддержку WebGL 2.'
  $('retry').hidden = false
  progress.hidden = true
  $('loader').hidden = false
}
$('retry').onclick = () => location.reload()
canvas.addEventListener('webglcontextlost', () => fail('WebGL context lost'))
const library = materialLibrary(light, noCar)
const { surfaces } = library
async function start() {
  const r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  const scene = new T.Scene(),
    eye = new T.PerspectiveCamera(36, 1, 0.04, 52)
  const mirror = realtime ? null : planar(r, scene)
  eye.layers.enable(1)
  const manager = new T.LoadingManager()
  manager.onProgress = (_, loaded, total) => {
    progress.max = total
    progress.value = loaded
    $('message').textContent = 'Ресурсы · ' + loaded + ' / ' + total
  }
  const model = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder)
  const bitmap = new T.TextureLoader(manager),
    maps = {}
  const ktx =
    realtime && new KTX2Loader(manager).setTranscoderPath('basis/').setWorkerLimit(2).detectSupport(r)
  const keys = Object.values(surfaces).flatMap(([k]) =>
    ['Diffuse', 'Rough', 'nor_gl'].map((s) => k + '_' + s),
  )
  const timing = performance.now(),
    decode = {}
  const [poses, hdr, car, building, tools, transfer, sky] = await Promise.all([
    fetch('cameras.json').then((r) => r.json()),
    new HDRLoader(manager).loadAsync(light + '.hdr'),
    ...[realtime ? 'compact' : 'coupe', 'shell', realtime ? 'service-lod' : 'service'].map(async (k) => {
      const response = await fetch(k + '.glb')
      if (!response.ok) throw Error(k + ' missing')
      const data = await response.arrayBuffer()
      const start = performance.now()
      const gltf = await model.parseAsync(data, '')
      decode[k] = Math.round(performance.now() - start)
      return gltf.scene
    }),
    fetch('display.rgba').then((r) => r.arrayBuffer()),
    new HDRLoader(manager).loadAsync('sky.hdr'),
    ...[...keys, 'empty', 'ground', 'rear', 'plates', 'west', 'south', 'vault'].map(async (k) => {
      const fallback = () => bitmap.loadAsync(k + (keys.includes(k) ? '.webp' : '.png'))
      const t =
        ktx && k.startsWith('garage_floor_')
          ? await ktx.loadAsync(k + '.ktx2').catch(fallback)
          : await fallback()
      if (keys.includes(k)) {
        t.wrapS = t.wrapT = T.RepeatWrapping
        t.flipY = false
      }
      t.anisotropy = Math.min(realtime ? 2 : 4, r.capabilities.getMaxAnisotropy())
      if (k.endsWith('_Diffuse')) t.colorSpace = T.SRGBColorSpace
      maps[k] = t
    }),
  ])
  if (ktx) ktx.dispose()
  const pose = { mm: poses[view - 1][3], aim: poses[view - 1][2], eye: poses[view - 1][1] }
  state.decodeMs = JSON.stringify(decode)
  state.assetsMs = Math.round(performance.now() - timing)
  state.quality = realtime ? 'realtime' : 'reference'
  state.light = light
  $('message').textContent = 'Подготовка отражений'
  const {lut,blend,cache} = lightBay({r, scene, mirror, library, light, noCar, realtime, hdr, sky, transfer, building, tools, maps, car})
  state.pipeline = blend ? 'linear' : 'display'
  const controller = new T.PerspectiveCamera(),
    controls = new OrbitControls(controller, canvas)
  controls.minDistance = 0.36
  controls.maxDistance = 8.5
  controls.minPolarAngle = 0.14
  controls.maxPolarAngle = Math.PI * 0.64
  controls.enableDamping = false
  controls.screenSpacePanning = true
  controls.zoomSpeed = 0.8
  controls.rotateSpeed = 0.64
  controls.target.copy(xyz(pose.aim))
  controller.position.copy(xyz(pose.eye))
  controls.update()
  let recorded = null
  car.visible = !noCar.value
  const gl = r.getContext()
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  let query
  const tex = new Set([...Object.values(maps), hdr, sky, lut])
  for (const mat of cache.values()) for (const val of Object.values(mat)) if (val?.isTexture) tex.add(val)
  state.approxTexMiB = (
    Array.from(tex).reduce(
      (s, t) =>
        s +
        (t.isCompressedTexture
          ? t.mipmaps.reduce((n, m) => n + m.data.byteLength, 0)
          : (t.image?.width || 0) *
            (t.image?.height || 0) *
            (t.image?.depth || 1) *
            (t.type === T.HalfFloatType ? 8 : 4) *
            (t.generateMipmaps ? 4 / 3 : 1)),
      0,
    ) / 1048576
  ).toFixed(2)
  const before = performance.now()
  await r.compileAsync(scene, eye)
  state.warmupMs = Math.round(performance.now() - before)
  const adjust = bayLens(controller,controls,eye,canvas,pose)
  const frame = () => {
    adjust()
    const t = controls.target
    state.view = view
    const start = performance.now()
    const sample = timer && !query
    if (sample) {
      query = gl.createQuery()
      gl.beginQuery(timer.TIME_ELAPSED_EXT, query)
    }
    r.info.reset()
    if (mirror) mirror.draw(eye, t)
    if (blend) blend(scene, eye)
    else r.render(scene, eye)
    state.cpuMs = (performance.now() - start).toFixed(2)
    if (sample) {
      gl.endQuery(timer.TIME_ELAPSED_EXT)
      const poll = () => {
        if (gl.isContextLost()) return
        if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return setTimeout(poll, 120)
        if (!gl.getParameter(timer.GPU_DISJOINT_EXT))
          state.gpuMs = (gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6).toFixed(2)
        gl.deleteQuery(query)
        query = null
      }
      setTimeout(poll, 120)
    }
    state.stage = 'ready'
    state.frame = String(1 + Number(state.frame || 0))
    state.resolution = canvas.width + '×' + canvas.height
    state.draws = r.info.render.calls
    state.triangles = r.info.render.triangles
  }
  r.info.autoReset = false
  let pending = 0
  function invalidate() {
    if (!recorded && !pending)
      pending = requestAnimationFrame(() => {
        pending = 0
        frame()
      })
  }
  const resize = () => {
    r.setPixelRatio(Math.min(window.devicePixelRatio, Math.sqrt(10000000 / (innerWidth * innerHeight))))
    const gate = view === 2 && innerWidth / innerHeight > 1.3
    const w = gate ? Math.min(innerWidth, innerHeight * 1.5) : innerWidth
    const h = gate ? w / 1.5 : innerHeight
    canvas.style.width = w + 'px'
    canvas.style.height = h + 'px'
    r.setSize(w, h, false)
    invalidate()
  }
  window.addEventListener('resize', resize)
  controls.addEventListener('change', invalidate)
  const reset = () => {
    const [, eye, aim, mm] = poses[view - 1]
    pose.mm = mm
    controls.target.copy(xyz(aim))
    controller.position.copy(xyz(eye))
    noCar.value = view === 11
    car.visible = !noCar.value
    controls.update()
    invalidate()
  }
  const pick = (key, value) => {
    const u = new URL(location.href)
    u.searchParams.set(key, value)
    return u
  }
  $('view').value = view
  $('light').value = light
  $('mode').value = state.quality
  $('view').onchange = () => {
    view = Number($('view').value)
    history.replaceState(null, '', pick('view', view))
    reset()
    resize()
    canvas.focus()
  }
  for (const id of ['light', 'mode']) $(id).onchange = () => location.assign(pick(id, $(id).value))
  if (capture)
    window.captureBay = ({ n, w, h, path }) => {
      if (pending) cancelAnimationFrame(pending)
      pending = 0
      recorded = true
      view = n
      reset()
      if (path) {
        const [x, y, z, tx, ty, tz, mm] = path
        controller.position.copy(xyz([x, y, z]))
        controls.target.copy(xyz([tx, ty, tz]))
        pose.mm = mm
        controls.update()
      }
      if (w !== canvas.width || h !== canvas.height) {
        r.setPixelRatio(1)
        r.setSize(w, h, false)
      }
      frame()
      recorded = null
      return canvas.toDataURL()
    }
  $('reset').onclick = reset
  function hide(touch = false) {
    $('lab').classList.toggle('clean')
    $('lab').classList.toggle('touch', touch)
  }
  $('restore').onclick = () => hide()
  $('hide').onclick = () => hide(matchMedia('(pointer:coarse)').matches)
  canvas.ondblclick = () => {
    if ($('lab').classList.contains('clean')) hide()
  }
  if (!document.fullscreenEnabled) $('full').hidden = true
  function fullscreen() {
    ;(document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
    ).catch(() => {})
  }
  $('full').onclick = fullscreen
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'SELECT' || e.altKey || e.ctrlKey || e.metaKey) return
    const k = e.code
    if (k === 'KeyR') return reset()
    if (k === 'KeyH' && !e.repeat) return hide()
    if (k === 'KeyF' && !e.repeat && !$('full').hidden) return fullscreen()
    const offset = controller.position.clone().sub(controls.target)
    const spherical = new T.Spherical().setFromVector3(offset)
    if (k === 'ArrowLeft' || k === 'ArrowRight') spherical.theta += 0.055 * (k === 'ArrowLeft' ? -1 : 1)
    else if (k === 'ArrowDown' || k === 'ArrowUp') spherical.phi += 0.043 * (k === 'ArrowDown' ? 1 : -1)
    else if (k === 'Minus' || k === 'Equal') spherical.radius *= k === 'Minus' ? 1.09 : 1 / 1.09
    else if (['KeyW', 'KeyS', 'KeyA', 'KeyD'].includes(k)) {
      const lateral = k === 'KeyA' || k === 'KeyD'
      controller.updateMatrixWorld()
      const step = new T.Vector3().setFromMatrixColumn(controller.matrix, lateral ? 0 : 1)
      controls.target.addScaledVector(step, k === 'KeyA' || k === 'KeyS' ? -0.1 : 0.1)
    } else return
    e.preventDefault()
    controller.position.copy(controls.target).add(offset.setFromSpherical(spherical))
    controls.update()
    invalidate()
  })
  resize()

  requestAnimationFrame(() => {
    if (state.stage === 'ready') $('loader').hidden = true
  })
}
start().catch(fail)
