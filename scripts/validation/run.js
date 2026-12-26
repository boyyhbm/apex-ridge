import start from '../visual/harness.js'
import sector from '../visual/sector.json'
import rendering from '../visual/rendering.json'
import { strToU8, zipSync } from 'fflate'

const scenes = LAB_RENDERING ? rendering : sector
const $ = (q) => document.querySelector(q)
const canvas = $('canvas'),
  status = $('#msg'),
  bar = $('progress')
const next = () => new Promise(requestAnimationFrame)
const data = {
  revision: LAB_REVISION,
  engine: LAB_RENDERING ? 'Rendering 2.0 · local' : 'Legacy',
  browser: navigator.userAgent,
  created: new Date().toISOString(),
  scenes: [],
  visibility: [],
  errors: [],
}
const files = {}
const msg = (progress, text) => {
  bar.value = progress
  status.textContent = text
}
function stats(rows) {
  const summary = {}
  for (const key of ['intervalMs', 'gpuMs', 'submitMs', 'triangles', 'calls', 'heap']) {
    const v = rows
      .map((r) => r[key])
      .filter(Number.isFinite)
      .sort((a, b) => a - b)
    const at = (f) => v[Math.max(0, Math.ceil(f * v.length) - 1)]
    summary[key] = v.length ? { samples: v.length, p50: at(0.5), p95: at(0.95), p99: at(0.99) } : null
  }
  return { fps: (1000 * rows.length) / rows.reduce((s, r) => s + r.intervalMs, 0), ...summary }
}
function save() {
  files['report.json'] = strToU8(JSON.stringify(data, null, 2))
  const link = $('#export')
  link.href = URL.createObjectURL(new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' }))
  link.hidden = false
  link.click()
}
document.addEventListener('visibilitychange', () =>
  data.visibility.push({ at: performance.now(), state: document.visibilityState }),
)
window.addEventListener('error', (e) => data.errors.push(e.message))
async function record(soft) {
  const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) =>
    window.MediaRecorder?.isTypeSupported(t),
  )
  if (!mime || !canvas.captureStream) throw Error('Для записи WebM нужен Chrome или Edge с MediaRecorder')
  const stream = canvas.captureStream(60)
  try {
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 16000000 })
    const chunks = []
    const done = new Promise((yes, no) => {
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      recorder.onstop = yes
      recorder.onerror = (e) => no(e.error)
    })
    window.setup(
      LAB_RENDERING
        ? { ...scenes.find((s) => s.id === 'chase'), s: 837 }
        : scenes.find((s) => s.id === 'approach'),
    )
    recorder.start()
    const frames = await window.profileFrames([0, soft ? 8 : 300])
    await next()
    await new Promise((resolve) => setTimeout(resolve, 300))
    recorder.stop()
    await done
    const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer())
    if (!bytes.length) throw Error('Браузер не записал видео')
    files['sector.webm'] = bytes
    data.video = {
      mime,
      bytes: bytes.length,
      requestedFrames: frames.length,
      startM: frames[0].s,
      endM: frames.at(-1).s,
    }
  } finally {
    stream.getTracks().forEach((t) => t.stop())
  }
}
async function run() {
  const attrs = { powerPreference: 'high-performance', antialias: true }
  // These are two tests on separate contexts. A successful strict request
  // alone never overrides an explicit software device name.
  const strict = document
    .createElement('canvas')
    .getContext('webgl2', { ...attrs, failIfMajorPerformanceCaveat: true })
  data.strictContext = !!strict
  strict?.getExtension('WEBGL_lose_context')?.loseContext()
  const gl = canvas.getContext('webgl2', attrs)
  if (!gl) throw Error('WebGL 2 недоступен. Проверьте аппаратное ускорение в Chrome или Edge.')
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const id = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
  const soft = /swiftshader|llvmpipe|warp\b|software|basic render|lavapipe|softpipe/i.test(id)
  data.gpu = id
  data.acceleration = soft
    ? 'software'
    : debug && strict && /nvidia|radeon|amd|intel|apple|adreno|mali|geforce/i.test(id)
      ? 'hardware-likely'
      : 'unknown'
  $('#gpu').textContent = id
  msg(4, 'Загрузка машины и трассы…')
  const viewport = { innerWidth: soft ? 640 : 1920, innerHeight: soft ? 360 : 1080, devicePixelRatio: 1 }
  let png
  const options = {
    quality: soft && !LAB_RENDERING ? 0 : 2,
    plain: true,
    viewport,
    paced: true,
    snapshot() {
      png = new Promise((yes, no) =>
        canvas.toBlob((b) => (b ? yes(b) : no(Error('PNG недоступен'))), 'image/png'),
      )
    },
  }
  data.mode = LAB_RENDERING
    ? 'Rendering 2.0 · ' + (soft ? 'SwiftShader / Software · 640 × 360' : '1920 × 1080')
    : soft
      ? 'Software smoke · Low'
      : 'Ultra · 1920 × 1080'
  data.renderer = await start(options)
  const set = soft && !LAB_RENDERING ? scenes.filter((s) => ['chase', 'driver'].includes(s.id)) : scenes
  for (const [index, s] of set.entries()) {
    msg(7 + index * 5, data.mode + ' · Кадр ' + (index + 1) + ' / ' + set.length + ' · ' + s.id)
    await next()
    window.setup(s)
    const warm = soft ? 1 : 6
    for (let k = -warm; k <= 0; k++) await window.renderFrame([k, k === -warm])
    files[s.id + '.png'] = new Uint8Array(await (await png).arrayBuffer())
    data.scenes.push({ id: s.id, ...window.meta() })
  }
  msg(52, 'Замер частоты и времени кадров · ' + data.mode)
  await next()
  data.runs = []
  for (const key of soft ? ['chase'] : ['chase', 'driver']) {
    window.setup({ ...scenes.find((s) => s.id === key), s: LAB_RENDERING ? 808 : 690, speed: 53 })
    const rows = (await window.profileFrames([soft ? 1 : 30, soft ? 4 : 360])).filter((r) => r.i >= 0)
    const summary = stats(rows)
    data.runs.push({ camera: key, summary, rows })
    msg(74, 'Обработка замеров · ' + key)
  }
  const latest = data.runs.at(-1).summary
  $('#result').textContent = soft
    ? 'Программный рендер. Аппаратная проверка не пройдена.'
    : latest.fps.toFixed(1) + ' FPS · p95 ' + latest.intervalMs.p95.toFixed(2) + ' мс'
  msg(86, 'Запись отдельного проезда · WebM')
  await record(soft)
  data.comparable =
    data.acceleration === 'hardware-likely' &&
    !data.visibility.length &&
    !document.hidden &&
    !data.errors.length &&
    (!LAB_RENDERING ||
      data.runs.every((run) => run.rows.every((row) => row.clampedSeconds === 0 && !row.impact))) &&
    data.scenes.every((s) => s.buffer.join('x') === '1920x1080' && s.quality === 2 && s.hdr && s.shadows)
  msg(
    100,
    (data.comparable ? 'Замеры готовы' : 'Диагностический запуск') + ' · В архиве сохранены JSON, PNG и WebM',
  )
}
run()
  .catch((e) => {
    data.errors.push(String(e))
    msg(100, 'Неполная проверка. ' + e.message)
  })
  .finally(save)
