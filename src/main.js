import { interpolator } from './driver.js'
import { models } from './models.js'
import { icon } from './icons.js'
import { rpm } from './dynamics.js'
import { Race, length, frame, limit, circuits, setTrack, activeTrack, wrap } from './race.js'
import { world, preload } from './world.js'
const $ = (id) => document.getElementById(id)
const prefs = {
  laps: 3,
  model: 0,
  rivals: 5,
  level: 1,
  quality: -1,
  assist: true,
  cam: 3,
  volume: 0.55,
  sound: true,
  best: 0,
}
try {
  Object.assign(prefs, JSON.parse(localStorage.apex || '{}'))
} catch {}
function save() {
  try {
    localStorage.apex = JSON.stringify(prefs)
  } catch {}
}
document.querySelectorAll('[data-i]').forEach((n) => (n.innerHTML = icon(n.dataset.i)))
function chooseCar(id) {
  prefs.model = Number.isInteger(id) ? ((id % models.length) + models.length) % models.length : 0
  const model = models[prefs.model]
  $('menu').dataset.car = prefs.model
  $('carName').textContent = model.name
  $('carName').title =
    model.drive + ' компоновка · ' + model.mass + ' кг · база ' + Math.round(model.wheelbase * 1000) + ' мм'
  $('carClass').style.setProperty('--swatch', '#' + model.color.toString(16).padStart(6, '0'))
  $('carClass').textContent = 'GT   /   0' + (prefs.model + 1) + ' из 03'
  save()
}
$('prevCar').onclick = () => chooseCar(prefs.model - 1)
$('nextCar').onclick = () => chooseCar(prefs.model + 1)
chooseCar(prefs.model)

const select = (key, values) =>
  '<select id="' +
  key +
  '">' +
  values
    .map(
      ([id, n]) =>
        '<option value="' + id + '" ' + (prefs[key] === id ? 'selected' : '') + '>' + n + '</option>',
    )
    .join('') +
  '</select>'
for (const [key, name, symbol, values] of [
  ['laps', 'Круги', 'flag', [1, 2, 3, 5, 10].map((i) => [i, i])],
  ['rivals', 'Соперники', 'cars', Array.from({ length: 8 }, (_, i) => [i, i])],
  [
    'level',
    'Сложность',
    'level',
    [
      [0, 'Лёгкая'],
      [1, 'Средняя'],
      [2, 'Высокая'],
    ],
  ],
]) {
  const label = document.createElement('label')
  label.className = 'option'
  label.innerHTML =
    icon(symbol) +
    '<div><div class="caption">' +
    name +
    '</div><div class="value"><span></span>' +
    icon('down') +
    '</div></div>' +
    select(key, values)
  $('options').append(label)
  $(key).onchange = () => {
    prefs[key] = +$(key).value
    save()
    label.querySelector('span').textContent = $(key).selectedOptions[0].text
  }
  $(key).onchange()
}
import { keys, input, devices, snapshot, wheel, identify } from './input.js'
import { soundInit, silence, updateSound, beep } from './sound.js'
let ticket,
  state = 'menu',
  race,
  draw,
  loading,
  previous,
  remaining,
  accumulator,
  display,
  shown,
  monitor
const modal = $('modal'),
  panel = $('panel')
let dismiss
function dialog(title, content, close = () => modal.close()) {
  clearInterval(monitor)
  dismiss = close
  panel.innerHTML =
    '<div class="title">' +
    title +
    '<button class="icon" aria-label="Закрыть" id="close">' +
    icon('close') +
    '</button></div>' +
    content
  $('close').onclick = close
  if (!modal.open) modal.showModal()
}
modal.oncancel = (e) => {
  e.preventDefault()
  dismiss()
}
modal.onclose = () => {
  clearInterval(monitor)
}
const row = (a, b) => '<div class="row"><span>' + a + '</span>' + b + '</div>'
const button = (id, text, secondary = false) =>
  '<button class="' + (secondary ? 'secondary' : 'primary') + '" id="' + id + '">' + text + '</button>'
function settings(close) {
  dialog(
    'Настройки',
    row(
      'Графика',
      select('quality', [
        [-1, 'Авто'],
        [0, 'Экономичная'],
        [1, 'Высокая'],
        [2, 'Ультра'],
      ]),
    ) +
      row(
        'Камера',
        select('cam', [
          [0, 'За машиной'],
          [1, 'Дальняя'],
          [2, 'От капота'],
          [3, 'Из-за руля'],
          [4, 'Кино'],
        ]),
      ) +
      row(
        'Помощь в поворотах',
        '<input type="checkbox" id="assist" ' + (prefs.assist ? 'checked' : '') + '>',
      ) +
      row(
        'Громкость',
        '<input type="range" min="0" max="1" step=".05" id="volume" value="' + prefs.volume + '">',
      ) +
      button('done', 'Готово'),
    close,
  )
  for (const k of ['quality', 'cam', 'assist', 'volume'])
    $(k).oninput = () => {
      prefs[k] = k === 'assist' ? $(k).checked : +$(k).value
      if (k === 'volume') prefs.sound = !!prefs.volume
      refreshSound()
      save()
    }
  $('done').onclick = dismiss
}
$('settings').onclick = () => settings()
function controls(close) {
  const back = () => controls(close)
  dialog(
    'Управление',
    row('Газ / тормоз', '<b>W / S &nbsp; или &nbsp; ↑ / ↓</b>') +
      row('Поворот', '<b>A / D &nbsp; или &nbsp; ← / →</b>') +
      row('Ручной тормоз', '<b>Пробел</b>') +
      row('Камера / на трассу', '<b>C / R</b>') +
      row('Кино · вращение / зум', '<b>Мышь / колесо</b>') +
      row('Скрыть приборы', '<b>H</b>') +
      row('Пауза', '<b>Esc / P</b>') +
      '<p>Геймпад — левый стик и курки RT / LT. На сенсорном экране используйте кнопки внизу.</p>' +
      '<p class="attribution">3D-модели · JK3Dstudios, Todor Malakchiev, GRIP420, SDC PERFORMANCE, layne · <a target="_blank" rel="noopener" href="licenses/cars.txt">CC BY 4.0 и источники</a></p>' +
      '<p class="attribution">Конфигурации трасс · Tomislav Bacinger. Высоты · Open-Meteo, Copernicus DEM. <a target="_blank" rel="noopener" href="licenses/circuits.txt">Источники</a></p>' +
      button('calibrate', 'Настроить руль · MOZA R3', true) +
      (prefs.wheel ? button('forget', 'Сбросить привязку руля', true) : ''),
    close,
  )
  $('calibrate').onclick = () => calibrate(back)
  if ($('forget'))
    $('forget').onclick = () => {
      delete prefs.wheel
      save()
      back()
    }
}
$('controls').onclick = () => controls()
function calibrate(back) {
  const stages = [
    'Поставьте руль по центру. Полностью отпустите обе педали.',
    'Поверните руль до левого упора и удерживайте.',
    'Поверните руль до правого упора и удерживайте.',
    'Верните руль в центр. Полностью нажмите только газ и удерживайте.',
    'Отпустите газ. Полностью нажмите только тормоз и удерживайте.',
    'Проверьте движения руля и педалей на индикаторах.',
  ]
  let step = 0,
    rest,
    mapping = {}
  dialog(
    'Руль и педали',
    '<p id="devices"></p><p id="step"></p><div id="levels"></div><p id="error" style="color:#ff998b"></p>' +
      button('next', 'Далее') +
      button('again', 'Сначала', true) +
      '<p>Подключите руль по USB, запустите MOZA Pit House и нажмите кнопку на руле. Нужна поддержка Gamepad API в браузере. Силовая отдача недоступна.</p>',
    back,
  )
  function render() {
    $('error').textContent = ''
    $('step').textContent = stages[step]
    $('next').textContent = step === 5 ? 'Сохранить' : step === 0 ? 'Запомнить центр' : 'Запомнить положение'
    $('levels').innerHTML =
      step === 5
        ? ['Руль', 'Газ', 'Тормоз']
            .map((n, i) => row(n, '<progress id="progress' + i + '" max="1"></progress>'))
            .join('')
        : ''
  }
  function poll() {
    const pads = devices()
    $('devices').textContent = pads.map((p) => p.id).join(' · ') || 'Браузер пока не обнаружил контроллер.'
    $('next').disabled = !pads.length
    if (step === 5) {
      const { steer, gas, brake } = wheel(mapping, snapshot(pads))
      ;[(steer + 1) / 2, gas, brake].forEach((v, i) => ($('progress' + i).value = v))
    }
  }
  $('again').onclick = () => {
    step = 0
    mapping = {}
    render()
  }
  $('next').onclick = () => {
    const vals = snapshot(devices())
    if (step === 0) rest = vals
    else if (step === 5) {
      prefs.wheel = mapping
      save()
      back()
      return
    } else {
      const binding = identify(rest, vals, step >= 3 ? [mapping.left.key] : [])
      const conflict = (a, b) => a.key === b.key && (a.max - a.rest) * (b.max - b.rest) > 0
      if (
        !binding ||
        (step === 2 && (mapping.left.key !== binding.key || conflict(mapping.left, binding))) ||
        (step === 4 && conflict(mapping.gas, binding))
      ) {
        $('error').textContent = 'Не удалось отличить движение оси. Проверьте положение и повторите.'
        return
      }
      mapping[['', 'left', 'right', 'gas', 'brake'][step]] = binding
    }
    step++
    render()
    poll()
  }
  render()
  poll()
  monitor = setInterval(poll, 75)
}
function refreshSound() {
  $('sound').innerHTML = icon(prefs.sound ? 'volume' : 'mute')
  $('sound').setAttribute('aria-pressed', String(prefs.sound))
}
refreshSound()
$('sound').onclick = () => {
  prefs.sound = !prefs.sound
  if (!prefs.volume) prefs.volume = 0.55
  refreshSound()
  save()
}
if (!document.fullscreenEnabled) $('full').hidden = true
$('full').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
document.onfullscreenchange = () => ($('full').innerHTML = icon(document.fullscreenElement ? 'exit' : 'full'))
function camera() {
  if (race) race.orbit = null
  prefs.cam = (prefs.cam + 1) % 5
  save()
}
function pause() {
  if (state !== 'race' && state !== 'paused') return
  cancelAnimationFrame(ticket)
  state = 'paused'
  keys.clear()
  silence()
  dialog(
    'Пауза',
    button('resume', 'Продолжить') +
      button('restart', 'Заново', true) +
      button('change', 'Настройки', true) +
      button('bind', 'Управление', true) +
      button('exit', 'Главное меню', true),
    resume,
  )
  $('resume').onclick = resume
  $('change').onclick = () => settings(pause)
  $('bind').onclick = () => controls(pause)
  $('restart').onclick = start
  $('exit').onclick = exit
}
function resume() {
  modal.close()
  state = 'race'
  previous = performance.now()
  ticket = requestAnimationFrame(loop)
}
function exit() {
  modal.close()
  keys.clear()
  silence()
  state = 'menu'
  $('race').hidden = true
  $('menu').hidden = false
}
let drag
const orbit = () => (race.orbit ??= { angle: -0.578, height: 0.615, range: 5.73 })
$('race').addEventListener('pointerdown', (e) => {
  if (prefs.cam !== 4 || state !== 'race' || e.target.closest('button')) return
  $('race').setPointerCapture(e.pointerId)
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ...orbit() }
})
$('race').addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId || prefs.cam !== 4 || state !== 'race') return
  const rig = orbit()
  rig.angle = drag.angle - (e.clientX - drag.x) * 0.006
  rig.height = Math.min(3.9, Math.max(0.32, drag.height + (e.clientY - drag.y) * 0.006))
})
$('race').addEventListener('lostpointercapture', () => (drag = null))
$('race').addEventListener(
  'wheel',
  (e) => {
    if (prefs.cam !== 4 || state !== 'race') return
    const rig = orbit()
    rig.range = Math.min(8, Math.max(4.4, rig.range + e.deltaY * 0.004))
  },
  { passive: true },
)
$('camera').onclick = camera
$('pause').onclick = pause
window.addEventListener('keydown', (e) => {
  if (e.repeat) return
  if (
    state === 'menu' &&
    !modal.open &&
    !e.target.closest('select') &&
    ['ArrowLeft', 'ArrowRight'].includes(e.code)
  ) {
    chooseCar(prefs.model + (e.code === 'ArrowRight' ? 1 : -1))
    return
  }
  if (state === 'race') {
    e.preventDefault()
    keys.add(e.code)
    if (e.code === 'Escape' || e.code === 'KeyP') pause()
    if (e.code === 'KeyC') camera()
    if (e.code === 'KeyH') $('race').classList.toggle('clean')
    if (e.code === 'KeyR' && remaining <= 0) {
      race.reset()
      display.save()
    }
  } else if (state === 'paused' && e.code === 'KeyP' && $('resume')) resume()
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', () => {
  keys.clear()
  if (state === 'race') pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'race') pause()
})
window.addEventListener('gamepaddisconnected', () => {
  if (state === 'race') pause()
})
for (const el of document.querySelectorAll('[data-key]')) {
  el.onpointerdown = (e) => {
    el.setPointerCapture(e.pointerId)
    keys.add(el.dataset.key)
  }
  el.onpointercancel = el.onlostpointercapture = el.onpointerup = () => keys.delete(el.dataset.key)
  el.oncontextmenu = (e) => e.preventDefault()
}
const map = $('map').getContext('2d')
let route, coords
function projection(track) {
  const xs = track.outline.map((p) => p[0]),
    zs = track.outline.map((p) => p[2])
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...zs),
    bottom = Math.max(...zs)
  const scale = Math.min(450 / (right - left), 300 / (bottom - top))
  return (x, z) => [255 + (x - (left + right) * 0.5) * scale, 180 + (z - (top + bottom) * 0.5) * scale]
}
const distance = (track) => (track.length / 1000).toFixed(3).replace('.', ',') + ' км'
function chooseTrack(id) {
  const track = setTrack(id)
  const project = projection(track)
  coords = (s) => {
    const { p } = frame(s)
    return project(p.x, p.z)
  }
  route = new Path2D()
  for (let s = 0; s < length; s += 4) route.lineTo(...coords(s))
  route.closePath()
  prefs.records ??= { alpine: prefs.best }
  prefs.track = track.id
  $('menu').dataset.track = track.id
  $('trackTitle').innerHTML = {
    spa: 'SPA<span>FRANCORCHAMPS</span>',
    monza: 'MONZA',
    spielberg: 'RED BULL <br>RING',
    alpine: 'ALPINE <br>RING',
  }[track.id]
  $('length').textContent = distance(track)
  $('country').textContent = track.country
  $('flag').className = 'flag ' + track.id
  document.title = 'Apex Ridge — ' + track.name
  save()
}
$('chooseTrack').onclick = () => {
  dialog(
    'Выбор трассы',
    circuits
      .map((track) => {
        const project = projection(track)
        const path = track.outline
          .filter((p, i) => !(i % 2))
          .map(([x, , z]) => project(x, z).map(Math.round).join(','))
          .join(' ')
        const best = prefs.records[track.id]
        return (
          '<button class="track" data-route="' +
          track.id +
          '" aria-pressed="' +
          (prefs.track === track.id) +
          '"><svg viewBox="0 0 510 360" aria-hidden="true"><path d="M' +
          path +
          'Z" stroke="currentColor" fill="none" stroke-width="14" stroke-linejoin="round"/></svg><span><strong>' +
          track.name +
          '</strong><span class="location"><span class="flag ' +
          track.id +
          '"></span>' +
          track.country +
          ' · ' +
          distance(track) +
          '</span>' +
          (best ? '<small>Лучший ' + time(best) + '</small>' : '') +
          '</span>' +
          icon('right') +
          '</button>'
        )
      })
      .join(''),
  )
  for (const button of panel.querySelectorAll('[data-route]'))
    button.onclick = () => {
      chooseTrack(button.dataset.route)
      modal.close()
    }
}
chooseTrack(prefs.track)
function minimap() {
  map.clearRect(0, 0, 510, 360)
  map.lineWidth = 19
  map.strokeStyle = '#0007'
  map.stroke(route)
  map.lineWidth = 10
  map.strokeStyle = '#ffffffda'
  map.stroke(route)
  for (let i = race.cars.length - 1; i >= 0; i--) {
    const c = race.cars[i]
    map.beginPath()
    map.arc(...coords(c.s), i ? 8 : 13, 0, Math.PI * 2)
    map.fillStyle = i ? 'white' : '#ff392d'
    map.fill()
    map.strokeStyle = i ? '#000' : 'white'
    map.lineWidth = 3
    map.stroke()
  }
}
const time = (s) => {
  const ms = Math.round(s * 1000)
  return Math.floor(ms / 60000) + ':' + ((ms % 60000) / 1000).toFixed(3).padStart(6, '0')
}
function hud() {
  $('race').classList.toggle('inside', prefs.cam === 3)
  $('race').classList.toggle('intro', remaining > 0 && prefs.cam === 0 && innerWidth / innerHeight > 1.18)
  $('race').classList.toggle('cinema', prefs.cam === 4)
  const m = race.me
  if ($('position').dataset.value !== race.position + '/' + race.cars.length) {
    $('position').dataset.value = race.position + '/' + race.cars.length
    $('position').innerHTML = race.position + '<em> / ' + race.cars.length + '</em>'
  }
  if ($('lap').dataset.value !== m.lap + '/' + race.laps) {
    $('lap').dataset.value = m.lap + '/' + race.laps
    $('lap').innerHTML = m.lap + '<em> / ' + race.laps + '</em>'
  }
  $('speed').textContent = Math.round(m.v * 3.6)
  $('gear').textContent = m.ratio
  $('rev').style.setProperty('--rpm', Math.min(100, rpm(m) / 81) + '%')
  $('clock').textContent = time(race.time - race.lapStart)
  const best = prefs.records[prefs.track]
  $('best').textContent = best ? 'Лучший  ' + time(best) : ''
  const sector = activeTrack.sectors.findLast(([s]) => s <= wrap(m.s, length))
  $('corner').textContent = sector && m.s >= 0 ? sector[1] : ''
  const count = remaining > 0 ? Math.ceil(remaining) : race.time < 0.77 ? 'СТАРТ' : ''
  if (count !== shown) {
    shown = count
    $('count').classList.toggle('num', typeof count === 'number')
    $('count').textContent = count
    if (count) beep(remaining > 0 ? 450 : 910)
  }
  const recommended = limit(m.s)
  $('hint').textContent =
    remaining > 0 || (m.v < 2 && !prefs.wheel)
      ? matchMedia('(pointer:coarse)').matches
        ? 'Удерживайте газ'
        : prefs.wheel
          ? 'Нажмите на газ'
          : 'W / ↑ — газ     ·     A D / ← → — руль     ·     S / ↓ — тормоз'
      : Math.abs(m.x) > 6.4
        ? 'Обочина · R — на трассу'
        : m.v > recommended + 2
          ? 'Тормозите · ' + Math.round(recommended * 3.6) + ' км/ч'
          : race.splits.length && race.time - race.lapStart < 3
            ? 'Круг за ' + time(race.splits.at(-1))
            : ''
  minimap()
}
function finish() {
  state = 'finish'
  silence()
  keys.clear()
  dialog(
    race.position === 1 && race.cars.length > 1 ? 'Победа!' : 'Финиш',
    row('Место', '<b>' + race.position + ' из ' + race.cars.length + '</b>') +
      row('Время гонки', '<b>' + time(race.lapStart) + '</b>') +
      race.splits.map((v, i) => row('Круг ' + (i + 1), '<b>' + time(v) + '</b>')).join('') +
      button('restart', 'Ещё заезд') +
      button('exit', 'Главное меню', true),
    exit,
  )
  $('restart').onclick = start
  $('exit').onclick = exit
}
function loop(t) {
  if (state !== 'race') return
  const dt = Math.max(0, Math.min((t - previous) / 1000, 0.12))
  previous = t
  const controls = input(prefs)
  if (remaining > 0) remaining -= dt
  else {
    accumulator += dt
    while (accumulator >= 1 / 120) {
      const lap = race.splits.length
      if (accumulator < 2 / 120) display.save()
      race.step(1 / 120, controls)
      if (race.splits.length > lap) {
        prefs.records[prefs.track] = Math.min(prefs.records[prefs.track] || Infinity, race.splits.at(-1))
        save()
      }
      accumulator -= 1 / 120
    }
  }
  updateSound(prefs, race, controls)
  race.countdown = remaining
  draw(display.sample(accumulator * 120), prefs.cam, prefs.quality, dt)
  hud()
  if (race.finished) finish()
  else ticket = requestAnimationFrame(loop)
}
async function start() {
  if (state === 'loading') return
  modal.close()
  keys.clear()
  soundInit()
  state = 'loading'
  const btn = $('start'),
    html = btn.innerHTML
  btn.disabled = true
  btn.textContent = 'Загрузка трассы…'
  try {
    if (!draw) {
      loading ??= Promise.all([preload(), document.fonts.ready])
      await loading
      draw = world($('view'))
    }
    race = new Race(prefs.laps, prefs.rivals, prefs.level, prefs.model)
    display = interpolator(race)
    accumulator = 0
    remaining = 3
    shown = null
    $('menu').hidden = true
    $('race').hidden = false
    $('race').classList.remove('clean')
    race.countdown = remaining
    draw(race, prefs.cam, prefs.quality, 0)
    hud()
    resume()
  } catch (e) {
    console.error(e)
    loading = null
    exit()
    dialog(
      'Ошибка загрузки',
      '<p>Проверьте соединение и поддержку WebGL 2. Включите аппаратное ускорение в браузере и повторите запуск.</p>',
    )
  } finally {
    btn.innerHTML = html
    btn.disabled = false
  }
}
$('start').onclick = start
