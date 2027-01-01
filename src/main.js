import { startLights, gridFrame, gridPresent, gridInput } from './hub/lights-out.js'
import { steeringTorque } from './steering-torque.js'
import { recorder } from './replay.js'
import { estimate, station, PIT } from './pit.js'
import { logger, instruments } from './instruments.js'
import { interpolator } from './driver.js'
import { models } from './models.js'
import { icon } from './icons.js'
import { rpm, changeGear } from './dynamics.js'
import { Race, length, frame, limit, circuits, setTrack, activeTrack, wrap } from './race.js'
import { world, preload } from './world.js'
const $ = (id) => document.getElementById(id)
const prefs = {
  laps: 3,
  model: 0,
  rivals: 5,
  level: 1,
  quality: -1,
  plain: false,
  manual: false,
  autoClutch: true,
  device: 'auto',
  assist: false,
  abs: true,
  tc: true,
  damage: true,
  line: false,
  condition: false,
  telemetry: false,
  cam: 3,
  surface: 0,
  light: 1,
  grid: 0,
  volume: 0.55,
  sound: true,
  best: 0,
}
try {
  Object.assign(prefs, JSON.parse(localStorage.apex || '{}'))
} catch {}
// Private sector practice. Leave the regular grid and personal records intact.
const query = new URLSearchParams(location.search)
const practice = query.get('sector') === 'raidillon'
if (practice)
  Object.assign(prefs, {
    track: 'spa',
    model: 0,
    cam: query.get('view') === 'chase' ? 0 : 3,
    plain: true,
    grid: 0,
    rivals: 0,
    surface: query.has('rain') ? 1 : 0,
    light: +query.has('sunset'),
  })
// The previous default actively steered towards the track. New input
// semantics opt into that assistance separately from ABS and traction control.
if (!prefs.wheelPhysics) {
  prefs.assist = false
  prefs.wheelPhysics = 1
}
function save() {
  if (practice) return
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
  $('carClass').textContent = model.category + '   /   ' + (prefs.model + 1) + ' из ' + models.length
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
import { InputManager, InputCalibration, devices, snapshot, wheel, identify } from './input.js'
import { controlsView } from './controls.js'
const inputs = new InputManager()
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
const toggles = [
  ['line', 'Оптимальная траектория', 'L', 'Зелёный — газ, жёлтый — сброс, красный — торможение'],
  ['telemetry', 'Телеметрия', 'T', 'Педали, перегрузки, мощность и запись CSV'],
  ['condition', 'Состояние машины', 'V', 'Топливо, износ и температуры по колёсам'],
  ['plain', 'Чистое изображение', '', 'Без свечения, зерна, размытия и виньетки'],
  ['damage', 'Повреждения', '', 'Влияют на аэродинамику, мотор и подвеску'],
  ['assist', 'Помощь в поворотах', '', 'Снижение предельного угла руля на скорости'],
  ['abs', 'Антиблокировка', 'ABS', 'Защита колёс от блокировки'],
  ['tc', 'Контроль тяги', 'TC', 'Ограничение пробуксовки при разгоне'],
  ['manual', 'Ручная коробка', 'Q / E', 'Вниз и вверх с защитой от перекрутки'],
]
function toggle([key, title, shortcut, detail]) {
  return (
    '<label class="toggle"><span>' +
    title +
    (shortcut ? ' <kbd>' + shortcut + '</kbd>' : '') +
    '<span>' +
    detail +
    '</span></span><input type="checkbox" role="switch" aria-label="' +
    title +
    '" id="' +
    key +
    '" ' +
    (prefs[key] ? 'checked' : '') +
    '></label>'
  )
}
const paintInstruments = instruments()
let history, tape
function updateLightLabel() {
  $('dayPeriod').textContent = prefs.light === 1 ? 'Закат' : 'День'
}
function applyOptions() {
  updateLightLabel()
  if (state !== 'paused' && state !== 'race' && state !== 'loading') return
  if (!race) return
  for (const car of race.cars) car.damageEnabled = prefs.damage
  race.setSurface(!online.active && prefs.surface !== 0, prefs.surface === 2)
  race.plain = !!prefs.plain
  race.sunset = !online.active && prefs.light === 1
  if (prefs.line) {
    race.line = race.ideal
    race.line.update(race.me, race.time, true)
  } else race.line = null
}
function settings(close) {
  dialog(
    'Настройки',
    '<div id="settingsGrid"><section><div class="settingLabel">Индикация и заезд</div>' +
      toggles.slice(0, 5).map(toggle).join('') +
      '</section><section><div class="settingLabel">Управление</div>' +
      toggles.slice(5).map(toggle).join('') +
      '</section></div><div class="viewSettings">' +
      row(
        'Графика',
        select('quality', [
          [-1, 'Авто'],
          [0, 'Экономичная'],
          [5, 'Средняя'],
          [1, 'Высокая'],
          [2, 'Ультра'],
          [3, 'Кинематографическая'],
          [4, 'Reference'],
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
          [5, 'ТВ у трассы'],
        ]),
      ) +
      row(
        'Покрытие',
        select('surface', [
          [0, 'Сухое'],
          [1, 'Мокрое'],
          [2, 'После дождя'],
        ]),
      ) +
      row(
        'Старт',
        select('grid', [
          [0, 'С решётки'],
          [1, 'Из боксов'],
        ]),
      ) +
      row(
        'Освещение',
        select('light', [
          [0, 'День'],
          [1, 'Закат'],
        ]),
      ) +
      row(
        'Громкость',
        '<input aria-label="Громкость" type="range" min="0" max="1" step=".05" id="volume" value="' +
          prefs.volume +
          '">',
      ) +
      '</div>' +
      row(
        'Музыка меню',
        '<input type="range" min="0" max="1" step=".05" id="music" value="' + (prefs.music ?? 0.27) + '">',
      ) +
      row('Отключить анимацию', '<input type="checkbox" id="still" ' + (prefs.still ? 'checked' : '') + '>') +
      button('done', 'Готово'),
    close,
  )
  for (const key of [
    'quality',
    'cam',
    'surface',
    'light',
    'grid',
    'volume',
    'music',
    'still',
    ...toggles.map(([k]) => k),
  ]) {
    const el = $(key)
    el.oninput = () => {
      prefs[key] = el.type === 'checkbox' ? el.checked : +el.value
      if (key === 'volume') prefs.sound = !!prefs.volume
      applyOptions()
      refreshSound()
      save()
    }
  }
  $('done').onclick = dismiss
}
function dataButton() {
  return history?.rows.length ? button('csv', 'Скачать телеметрию · CSV', true) : ''
}
$('settings').onclick = () => settings()
function controls(close) {
  const back = () => controls(close)
  const help =
    row('Газ / тормоз', '<b>W / S &nbsp; или &nbsp; ↑ / ↓</b>') +
    row('Поворот', '<b>A / D &nbsp; или &nbsp; ← / →</b>') +
    row('Ручной тормоз / задний ход', '<b>Пробел / B</b>') +
    row('Траектория / телеметрия / состояние', '<b>L / T / V</b>') +
    row('Передача вниз / вверх', '<b>Q / E</b>') +
    row('Камера / на трассу', '<b>C / R</b>') +
    row('Кино · вращение / зум', '<b>Мышь / колесо</b>') +
    row('Пит-стоп / ТВ у трассы', '<b>I / F</b>') +
    row('Скрыть приборы', '<b>H</b>') +
    row('Пауза', '<b>Esc / P</b>') +
    '<p>Геймпад — левый стик и курки RT / LT. На сенсорном экране используйте кнопки внизу.</p>' +
    '<p class="attribution">3D-модели · JK3Dstudios, Todor Malakchiev, GRIP420, SDC PERFORMANCE, layne · <a target="_blank" rel="noopener" href="licenses/cars.txt">CC BY 4.0 и источники</a></p>' +
    '<p class="attribution">Конфигурации трасс · Tomislav Bacinger. Высоты · Open-Meteo, Copernicus DEM, SPW. <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>. <a target="_blank" rel="noopener" href="licenses/circuits.txt">Источники</a></p>'
  const view = controlsView(prefs, save, back, help, button, row)
  dialog('Управление', view.html, close)
  const poll = view.wire()
  poll()
  monitor = setInterval(poll, 50)
  $('calibrate').onclick = () => calibrate(back)
  if ($('forget'))
    $('forget').onclick = () => {
      delete prefs.wheel
      delete prefs.wheels
      for (const k of Object.keys(prefs.hardwareProfiles || {}))
        if (JSON.parse(k)[0] === 'wheel') delete prefs.hardwareProfiles[k]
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
    '<p id="devices"></p><p id="step"></p><select id="axisChoice" aria-label="Выбор оси"></select><div id="levels"></div><p id="error" style="color:#ff998b"></p>' +
      button('next', 'Далее') +
      button('again', 'Сначала', true) +
      '<p>Подключите руль по USB, запустите MOZA Pit House и нажмите кнопку на руле. Нужна поддержка Gamepad API в браузере. Силовая отдача недоступна.</p>',
    back,
  )
  function render() {
    $('error').textContent = ''
    $('step').textContent = stages[step]
    $('next').textContent = step === 5 ? 'Сохранить' : step === 0 ? 'Запомнить центр' : 'Запомнить положение'
    $('axisChoice').hidden = step === 0 || step === 5
    $('axisChoice').replaceChildren(new Option('Автовыбор оси', ''))
    if (rest) Object.keys(rest).forEach((k) => $('axisChoice').add(new Option(k, k)))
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
      InputCalibration.save(prefs, mapping)
      prefs.device = 'auto'
      prefs.editProfile = 'wheel'
      save()
      back()
      return
    } else {
      const chosen = $('axisChoice').value
      const binding = identify(
        chosen ? { [chosen]: rest[chosen] } : rest,
        vals,
        step >= 3 ? [mapping.left.key] : [],
      )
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
  prefs.cam = (prefs.cam + 1) % 6
  save()
}
$('pit').onclick = () => pitMenu()
function pitMenu(fromPause = false) {
  if (race.pit.active) return
  const p = race.pit
  if (!fromPause) pause()
  const back = fromPause ? pause : resume
  dialog(
    'Пит-стоп',
    '<p>Въезд справа перед стартовой прямой. Снизьте скорость до 120 км/ч за 230 м до линии старта. Ассистент заведёт машину в бокс №10 и вернёт на трассу.</p>' +
      [
        ['tyres', 'Смена шин', 'Прогретый комплект · 78 °C'],
        ['fuel', 'Дозаправка', 'До 66 литров'],
        ['repair', 'Ремонт', 'Кузов, подвеска и двигатель'],
      ]
        .map(
          ([key, title, description]) =>
            '<label class="toggle"><span>' +
            title +
            '<span>' +
            description +
            '</span></span><input id="' +
            key +
            '" type="checkbox" ' +
            (p.plan[key] ? 'checked' : '') +
            '></label>',
        )
        .join('') +
      row('Время в боксе', '<b id="estimate"></b>') +
      button('confirmPit', p.queued ? 'Сохранить план' : 'Вызвать команду') +
      (p.queued ? button('cancelPit', 'Отменить пит-стоп', true) : ''),
    back,
  )
  const plan = { ...p.plan }
  const refresh = () => {
    for (const k of Object.keys(plan)) plan[k] = $(k).checked
    $('estimate').textContent = '≈ ' + estimate(race.me, plan).toFixed(1) + ' с'
    $('confirmPit').disabled = !Object.values(plan).some(Boolean)
  }
  for (const k of Object.keys(plan)) $(k).onchange = refresh
  refresh()
  $('confirmPit').onclick = () => {
    p.request(plan)
    back()
  }
  if ($('cancelPit'))
    $('cancelPit').onclick = () => {
      p.queued = false
      back()
    }
}
function pitHUD() {
  const p = race.pit,
    c = race.me,
    s = station(c.s, length)
  $('pit').disabled = p.active
  $('pit').classList.toggle('on', p.active || p.queued)
  $('pitInfo').hidden = !(p.active || p.queued)
  if (!p.active && !p.queued) return
  if (p.active) $('hint').textContent = ''
  let label, detail
  if (!p.active) {
    const to = s >= -226 && s <= -205 ? 0 : wrap(-226 - c.s, length)
    label = 'ПИТ-СТОП  ·  ' + Math.round(to) + ' м'
    detail = to < 370 && c.v > 33.33 ? 'Тормозите до 120 км/ч' : 'Въезд справа  ·  до 120 км/ч'
  } else if (p.phase === 'service') {
    label = 'БОКС 10   ·   ' + p.remaining.toFixed(1) + ' с'
    detail = [
      p.plan.tyres ? 'Шины' : '',
      p.plan.fuel ? 'Топливо' : '',
      p.plan.repair ? 'Ремонт' : '',
      p.penalty ? '+5 с' : '',
    ]
      .filter(Boolean)
      .join('  ·  ')
    $('pitClock').value = 1 - p.remaining / p.duration
  } else if (p.phase === 'exit') {
    label = s < 82 ? 'ВЫЕЗД  ·  60 КМ/Ч' : 'ВЫЕЗД НА ТРАССУ'
    detail = s > 110 ? 'Примите управление через ' + Math.round(158 - s) + ' м' : 'Автоматический выезд'
  } else {
    label = 'БОКС 10  ·  ' + Math.max(0, Math.round(PIT.box - s)) + ' м'
    detail = p.penalty ? 'Превышение лимита  ·  +5 с' : 'Ассистент  ·  лимит 60 км/ч'
  }
  $('pitLabel').textContent = label
  $('pitDetail').textContent = detail
  $('pitClock').hidden = p.phase !== 'service'
}
function watchReplay() {
  const back = state === 'finish' ? finish : pause
  modal.close()
  state = 'replay'
  const controls = $('replayPanel'),
    seek = $('seek')
  controls.classList.remove('unobtrusive')
  $('view').onclick = () => controls.classList.toggle('unobtrusive')
  let cursor = 0,
    last = performance.now(),
    playing = true,
    speed = 1,
    cam = 5,
    dirty = true
  $('hud').hidden = true
  controls.hidden = false
  seek.max = tape.duration
  seek.value = 0
  $('replayView').textContent = 'ТВ'
  $('slow').textContent = '1×'
  $('playback').textContent = 'Ⅱ'
  const setPlay = (on) => {
    playing = on
    $('playback').textContent = on ? 'Ⅱ' : '▶'
    if (!playing) silence()
  }
  $('playback').onclick = () => {
    if (cursor >= tape.duration) cursor = 0
    setPlay(!playing)
  }
  $('slow').onclick = () => {
    speed = speed === 1 ? 0.5 : speed === 0.5 ? 0.25 : 1
    $('slow').textContent = speed + '×'
  }
  $('replayView').onclick = () => {
    cam = cam === 5 ? 0 : cam === 0 ? 3 : 5
    $('replayView').textContent = cam === 5 ? 'ТВ' : cam === 0 ? 'Авто' : 'Руль'
    dirty = true
  }
  $('stopReplay').onclick = () => {
    cancelAnimationFrame(ticket)
    silence()
    $('view').onclick = null
    controls.hidden = true
    $('hud').hidden = false
    state = 'paused'
    draw(race, prefs.cam, prefs.quality, 0)
    back()
  }
  seek.oninput = () => {
    cursor = +seek.value
    dirty = true
  }
  function replayFrame(t) {
    if (state !== 'replay') return
    const dt = Math.max(0, Math.min(0.12, (t - last) / 1000))
    last = t
    if (playing || dirty) {
      if (playing) cursor = Math.min(tape.duration, cursor + dt * speed)
      const view = tape.sample(cursor)
      draw(view, cam, prefs.quality, dirty ? 0 : dt * speed)
      dirty = false
      if (playing) updateSound({ ...prefs, cam }, view, { gas: view.me.gas })
      seek.value = cursor
      $('replayTime').textContent = time(view.time)
      if (cursor >= tape.duration) setPlay(false)
    }
    ticket = requestAnimationFrame(replayFrame)
  }
  ticket = requestAnimationFrame(replayFrame)
}
function pause() {
  if (state !== 'race' && state !== 'paused') return
  clearInterval(onlineClock)
  cancelAnimationFrame(ticket)
  state = 'paused'
  inputs.reset()
  silence()
  if (online.active) {
    online.stop()
    dialog(
      'Сессия продолжается',
      button('resume', 'Вернуться на трассу') + button('disconnect', 'Покинуть комнату', true),
      resume,
    )
    $('resume').onclick = resume
    $('disconnect').onclick = online.leave
    return
  }
  dialog(
    'Пауза',
    button('resume', 'Продолжить') +
      button('restart', 'Заново', true) +
      (!race.pit.active ? button('call', race.pit.queued ? 'Изменить пит-стоп' : 'Пит-стоп', true) : '') +
      button('change', 'Настройки', true) +
      button('bind', 'Управление', true) +
      (tape.duration > 0.1 ? button('watch', 'ТВ-повтор', true) : '') +
      dataButton() +
      button('exit', 'Главное меню', true),
    resume,
  )
  $('resume').onclick = resume
  if ($('call')) $('call').onclick = () => pitMenu(true)
  $('change').onclick = () => settings(pause)
  $('bind').onclick = () => controls(pause)
  $('restart').onclick = start
  if ($('watch')) $('watch').onclick = watchReplay
  if ($('csv')) $('csv').onclick = () => history.download()
  $('exit').onclick = exit
}
function resume() {
  modal.close()
  state = 'race'
  previous = lastPaint = performance.now()
  clearInterval(onlineClock)
  if (online.active) onlineClock = setInterval(() => simulate(performance.now()), 12)
  ticket = requestAnimationFrame(loop)
}
function exit(networkReturn = false) {
  lamps.reset()
  clearInterval(onlineClock)
  cancelAnimationFrame(ticket)
  modal.close()
  inputs.reset()
  silence()
  state = 'menu'
  $('race').hidden = true
  $('menu').hidden = false
  hub.go(networkReturn === true ? 'online' : 'home')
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
  if (state === 'replay') {
    if (e.code === 'KeyH' && !e.repeat) $('replayPanel').classList.toggle('unobtrusive')
    const id = { Escape: 'stopReplay', Space: 'playback', KeyC: 'replayView' }[e.code]
    if (id) {
      e.preventDefault()
      if (!e.repeat) $(id).click()
    }
    return
  }
  if (e.repeat) return
  if (gridInput(state, $('race').hidden, online.active)) {
    e.preventDefault()
    inputs.keyboard.enqueue(e.code, true, e.timeStamp)
    if (state !== 'race') return
    if (e.code === 'Escape' || e.code === 'KeyP') pause()
    if (e.code === 'KeyC') camera()
    if (e.code === 'KeyF') {
      if (prefs.cam !== 5) prefs.drivingView = prefs.cam
      prefs.cam = prefs.cam === 5 ? (prefs.drivingView ?? 3) : 5
      save()
    }
    if (!online.active && e.code === 'KeyI') pitMenu()
    if (e.code === 'KeyH') race.hideLine = $('race').classList.toggle('clean')
    const quick = { KeyL: 'line', KeyT: 'telemetry', KeyV: 'condition' }[e.code]
    if (quick) {
      prefs[quick] = !prefs[quick]
      save()
      applyOptions()
    }
    if (!online.active && e.code === 'KeyR' && remaining <= 0) {
      race.reset()
      display.save()
    }
  } else if (state === 'paused' && e.code === 'KeyP' && $('resume')) resume()
})
window.addEventListener('keyup', (e) => {
  if (gridInput(state, $('race').hidden, online.active)) inputs.keyboard.enqueue(e.code, false, e.timeStamp)
})
window.addEventListener('blur', () => {
  inputs.reset()
  if (state === 'race') pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'race') pause()
})
window.addEventListener('gamepaddisconnected', (e) => {
  if (
    state === 'race' &&
    (inputs.devices.owner === 'wheel' || inputs.devices.device?.index === e.gamepad.index)
  )
    pause()
})
for (const el of document.querySelectorAll('[data-key]')) {
  el.onpointerdown = (e) => {
    el.setPointerCapture(e.pointerId)
    inputs.touch.pointer(el.dataset.key, true, e)
  }
  el.onpointercancel =
    el.onlostpointercapture =
    el.onpointerup =
      (e) => inputs.touch.pointer(el.dataset.key, false, e)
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
  updateLightLabel()
  document.title = 'Apex Ridge — ' + track.name
  save()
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
const lamps=startLights($('count'))
function updateCount() {
  if(online.active){
    const ms=online.startDelta
    lamps.sync(online.phase,ms)
    remaining=online.countdown
  }
  const count =
    online.active && online.phase === 'loading'
      ? 'Ожидание'
      : remaining > 0
        ? Math.ceil(remaining)
        : (online.active?online.startDelta > -770 : race.time < 0.77)
          ? 'СТАРТ'
          : ''
  if (count !== shown) {
    shown = count
    $('count').classList.toggle('num', typeof count === 'number')
    $('count').textContent = count
    if (count) beep(remaining > 0 ? 450 : 910)
  }
}
function hud() {
  $('race').classList.toggle('inside', prefs.cam === 3)
  $('race').classList.toggle('intro', remaining > 0 && prefs.cam === 0 && innerWidth / innerHeight > 1.18)
  $('race').classList.toggle('cinema', prefs.cam === 4)
  const m = race.me
  $('race').classList.toggle('manual', prefs.manual)
  if ($('position').dataset.value !== race.position + '/' + race.cars.length) {
    $('position').dataset.value = race.position + '/' + race.cars.length
    $('position').innerHTML = race.position + '<em> / ' + race.cars.length + '</em>'
  }
  if ($('lap').dataset.value !== m.lap + '/' + race.laps) {
    $('lap').dataset.value = m.lap + '/' + race.laps
    $('lap').innerHTML = m.lap + '<em> / ' + race.laps + '</em>'
  }
  $('speed').textContent = Math.round(m.v * 3.6)
  $('gear').textContent = m.reverse ? 'R' : m.ratio
  $('rev').style.setProperty('--rpm', Math.min(100, rpm(m) / 81) + '%')
  $('clock').textContent = time(race.time - race.lapStart)
  const best = prefs.records[prefs.track]
  $('best').textContent = best ? 'Лучший  ' + time(best) : ''
  const sector = activeTrack.sectors.findLast(([s]) => s <= wrap(m.s, length))
  $('corner').textContent = sector && m.s >= 0 ? sector[1] : ''
  updateCount()
  const recommended = race.line?.speed(m.s) ?? limit(m.s)
  paintInstruments(race, prefs, history)
  $('hint').textContent =
    remaining > 0 || (m.v < 2 && !prefs.wheel)
      ? matchMedia('(pointer:coarse)').matches
        ? 'Удерживайте газ'
        : prefs.wheel
          ? 'Нажмите на газ'
          : 'W / ↑ — газ     ·     A D / ← → — руль     ·     S / ↓ — тормоз'
      : m.fuel <= 0
        ? 'Нет топлива · начните новый заезд'
        : Math.cos(m.heading) < -0.25
          ? 'Обратное направление · R — на трассу'
          : Math.abs(m.x) > 6.4
            ? 'Обочина · R — на трассу'
            : m.v > recommended + 2
              ? 'Тормозите · ' + Math.round(recommended * 3.6) + ' км/ч'
              : race.splits.length && race.time - race.lapStart < 3
                ? 'Круг за ' + time(race.splits.at(-1))
                : ''
  pitHUD()
  minimap()
}
function finish() {
  hub.record(race)
  state = 'finish'
  silence()
  inputs.reset()
  dialog(
    race.position === 1 && race.cars.length > 1 ? 'Победа!' : 'Финиш',
    row('Место', '<b>' + race.position + ' из ' + race.cars.length + '</b>') +
      row('Время гонки', '<b>' + time(race.lapStart) + '</b>') +
      race.splits.map((v, i) => row('Круг ' + (i + 1), '<b>' + time(v) + '</b>')).join('') +
      button('restart', 'Ещё заезд') +
      (tape.duration > 0.1 ? button('watch', 'ТВ-повтор', true) : '') +
      dataButton() +
      button('exit', 'Главное меню', true),
    exit,
  )
  $('restart').onclick = start
  if ($('watch')) $('watch').onclick = watchReplay
  if ($('csv')) $('csv').onclick = () => history.download()
  $('exit').onclick = exit
}
// Do not starve control packets between slow WebGL presents. The two
// schedulers share one timestamp and one fixed-step accumulator.
let onlineClock, lastPaint, slowGrid=false, gridView
const gridKey = () => [prefs.cam, prefs.quality, innerWidth, innerHeight, race.cars.length, race.orbit?.angle, race.orbit?.height, race.orbit?.range].join('/')
function simulate(t) {
  if (state !== 'race') return
  const elapsed = t - previous
  const dt = Math.max(0, Math.min(elapsed / 1000, 0.12))
  previous = t
  const pads = devices()
  if (online.active) {
    if(remaining>0||shown) updateCount()
    else remaining=online.countdown
  }
  if (remaining > 0) {
    if (!online.active) remaining -= dt
    else if (online.phase === 'countdown') online.sendInput(inputs.tick(prefs, race.me, 1 / 120, pads, t))
  } else {
    accumulator += dt
    while (accumulator >= 1 / 120) {
      const sampleStart = prefs.telemetry ? performance.now() : 0
      const controls = inputs.tick(prefs, race.me, 1 / 120, pads, t - accumulator * 1000 + 1000 / 120)
      if (online.active) online.sendInput(controls)
      const sampleEnd = prefs.telemetry ? performance.now() : 0
      if (prefs.manual && !race.pit.active) {
        const shift = +!!controls.up - +!!controls.down
        if (shift && shift !== race.lastShift) changeGear(race.me, shift)
        race.lastShift = shift
      }

      const lap = race.splits.length
      if (accumulator < 2 / 120) display.save()
      race.step(1 / 120, controls)
      tape.tick(race)
      if (prefs.telemetry) {
        const sample = inputs.telemetry.sample
        const queue = sample.sourceMs ? Math.max(0, sampleEnd - sample.sourceMs) : null
        const torque = steeringTorque(race.me)
        const bounded = inputs.feedback.monitor.update(
          torque,
          performance.now(),
          controls.direct && !race.pit.active,
        )
        race.inputs = {
          ...sample,
          frameMs: elapsed,
          inputCpuMs: sampleEnd - sampleStart,
          eventAgeMs: queue ?? race.inputs?.eventAgeMs ?? -1,
          torqueEstimateNm: torque,
          monitorNm: bounded,
        }
        history.tick(race)
      }
      if (race.splits.length > lap && !practice && !online.active) {
        prefs.records[prefs.track] = Math.min(prefs.records[prefs.track] || Infinity, race.splits.at(-1))
        save()
      }
      accumulator -= 1 / 120
    }
  }
  inputs.feedback.update(race, prefs, inputs.devices, t)
}
function loop(t) {
  if (state !== 'race') return
  const dt = Math.max(0, Math.min((t - lastPaint) / 1000, 0.12))
  lastPaint = t
  if (!online.active || t > previous) simulate(t)
  updateSound(prefs, race, inputs.last)
  race.countdown = remaining
  race.line?.update(race.me, race.time)
  if (online.active) {
    online.draw(race, dt)
    try {
      const view=remaining>0 ? gridKey() : ''
      if(gridFrame(slowGrid,online.phase,remaining,gridView,view)){
        draw(race, prefs.cam, prefs.quality, dt)
        gridView=view
      }
      hud()
    } finally {
      race.cars = [race.me]
    }
  } else {
    draw(display.sample(accumulator * 120), prefs.cam, prefs.quality, dt)
    hud()
  }
  if (race.finished && !online.active) finish()
  else ticket = requestAnimationFrame(loop)
}
async function start() {
  if (state === 'loading') return
  modal.close()
  inputs.reset()
  soundInit()
  const remote = online.active
  state = 'loading'
  hub.busy(true)
  const btn = startButton,
    html = btn.innerHTML
  btn.disabled = true
  btn.textContent = 'Загрузка трассы…'
  try {
    if (!draw) {
      loading ??= Promise.all([
        preload((loaded, total) => {
          $('loadTrack').max = total
          $('loadTrack').value = loaded
        }),
        document.fonts.ready,
      ])
      await loading
      draw = world($('view'))
    }
    if (remote && !online.active) {
      exit(true)
      return
    }
    race = remote
      ? new Race(999, 0, 1, prefs.model)
      : new Race(
          prefs.mode === 'practice' ? 999 : prefs.laps,
          prefs.mode === 'practice' ? 0 : prefs.rivals,
          prefs.level,
          prefs.model,
        )
    if (remote) online.setup(race)
    else if (practice && prefs.track === 'spa' && prefs.grid === 0) {
      const shift = 717 - race.me.s
      for (const car of race.cars) {
        car.s += shift
        car.heading = 0
      }
      race.me.x = -0.48
    } else if (prefs.grid === 1) race.pit.startInside(race.me)
    tape = recorder()
    history = logger()
    applyOptions()
    tape.tick(race)
    display = interpolator(race)
    accumulator = 0
    remaining = 3
    shown = null
    $('menu').hidden = true
    $('race').hidden = false
    $('pit').hidden = remote
    $('netHud').hidden = !remote
    $('race').classList.remove('clean')
    race.countdown = remaining
    if (remote) {
      remaining = 4
      online.draw(race, 0)
    }
    draw(race, prefs.cam, prefs.quality, 0)
    hud()
    if (remote) {
      const entered=race
      gridView=gridKey()
      race.cars = [race.me]
      slowGrid=await gridPresent($('view').getContext('webgl2'),
        ()=>race===entered && state==='loading' && online.phase==='loading')
      if(race!==entered || state!=='loading' || !online.active)return
      online.loaded()
    }
    resume()
  } catch (e) {
    console.error(e)
    loading = null
    if (remote) online.leave()
    else exit()
    dialog(
      'Ошибка загрузки',
      '<p>Проверьте соединение и поддержку WebGL 2. Включите аппаратное ускорение в браузере и повторите запуск.</p>',
    )
  } finally {
    btn.innerHTML = html
    hub.busy(false)
    btn.disabled = false
  }
}
const startButton = $('start')
startButton.onclick = start
import { shell } from './hub/shell.js'
import { network } from './hub/network.js'
const online = network({ signalPhase:()=>{if(state==='race')updateCount()}, prefs, save, chooseTrack, chooseCar, start, dialog, exit })
const hub = shell({ prefs, save, chooseCar, chooseTrack, time, start, online })
if (query.get('concept') === 'rail') $('menu').classList.add('rail')
