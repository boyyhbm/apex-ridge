import {
  sections,
  directions,
  keys,
  plate,
  signature,
  pic,
  header,
  controls,
  world,
  model,
  rail,
  metadata,
} from './draw.js'
import { tracks, vehicles } from '../src/content/index.js'
import { esc } from '../src/hub/ui.js'
import { prefs, createMixer, checkGrid, launch } from './services.js'
import { legends, listen, direction, nextSection } from './input.js'

const el = (id) => document.getElementById(id)
const space = el('space'),
  review = el('review'),
  mix = el('mix'),
  progress = el('progress')
const names = Object.keys(directions),
  audio = createMixer()
const params = new URLSearchParams(location.search)
let look = names.includes(params.get('look')) ? params.get('look') : null
let current = look || (names.includes(params.get('view')) ? params.get('view') : 'world')
let index = 0,
  device = 'key',
  locked = false,
  source = 'screen',
  messageTimer,
  probe,
  checked = 0
let server = { text: 'Проверка…', color: '#b8b8b8' },
  car,
  track,
  pilot
// Keep the previous composition intact while the next high-resolution plate is downloading.
// Put the already decoded image node on screen, rather than asking SVG to decode it again.
const canvases = new Map()
let request = 0
function warm(name) {
  if (!canvases.has(name)) {
    const image = new Image()
    image.alt = ''
    image.id = 'scene'
    image.src = 'art/' + name + '.webp'
    canvases.set(
      name,
      image
        .decode()
        .then(() => image)
        .catch(() => {
          canvases.delete(name)
          return null
        }),
    )
  }
  return canvases.get(name)
}
const step = (dir) => names[(names.indexOf(current) + dir + 3) % 3]
const narrow = matchMedia('(max-aspect-ratio: 1/1)')
const commands = () => [
  ...space.querySelectorAll(narrow.matches ? '#handTop [data-action]' : '#header [data-action]'),
]
function handset() {
  const block = document.createElement('div')
  block.id = 'hand'
  const icon = (id) => '<svg viewBox="0 0 32 32" aria-hidden="true">' + pic(id, 16, 16, 29) + '</svg>'
  const btn = (id, content, label) =>
    '<button data-action="' + id + '" tabindex="-1" aria-label="' + label + '">' + content + '</button>'
  block.innerHTML =
    '<div id="handTop">' +
    '<div class="sig"><svg viewBox="0 0 386 42">' +
    signature(1, 1) +
    '</svg></div>' +
    btn('status', '', 'Проверить сеть') +
    btn('pilot', icon('pilot'), 'Профиль ' + pilot) +
    btn('sound', icon('sound'), 'Звук') +
    btn('options', icon('options'), 'Настройки') +
    btn('full', icon('full'), 'Во весь экран') +
    '</div>' +
    '<div id="handList"><p></p>' +
    sections
      .map(([key, title], n) => btn(key, '<span>0' + (n + 1) + '</span>' + title + icon('next'), title))
      .join('') +
    '<div id="handBar">' +
    btn('back', icon('left') + 'Сравнить', 'К сравнению') +
    btn('switch', 'Другой вид' + icon('next'), 'Другой вид') +
    '</div></div>'
  return block
}
function syncHand() {
  if (!el('hand')) return
  const status = el('handTop').querySelector('[data-action=status]')
  status.textContent = 'GRID · ' + server.text
  status.style.setProperty('--led', server.color)
  el('handTop').querySelector('[data-action=sound] svg').innerHTML = pic(
    audio.muted() ? 'mute' : 'sound',
    16,
    16,
    29,
  )
  el('handList').querySelector('p').textContent = sections[index][2]
  el('handList')
    .querySelectorAll('button')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.action === keys[index]))
}
narrow.addEventListener('change', () => {
  if (look && el('choices') && !locked) select(index, true)
})
const item = () =>
  space.querySelector((narrow.matches ? '#handList ' : '#choices ') + '[data-action="' + keys[index] + '"]')
const focused = () => document.activeElement?.dataset?.action
function notify(text) {
  el('notice').hidden = false
  el('notice').textContent = text
  clearTimeout(messageTimer)
  messageTimer = setTimeout(() => (el('notice').hidden = true), 3200)
}
function preferences() {
  const p = prefs()
  car = vehicles[p.model] || vehicles[0]
  track = tracks.find((t) => t.id === p.track) || tracks[0]
  const name = String(p.pilot?.name || 'Гость')
  pilot = esc(
    name === 'Пилот' ? 'Гость' : Array.from(name).slice(0, 9).join('') + (name.length > 9 ? '…' : ''),
  )
  document.body.classList.toggle('still', !!p.still)
}
function paintHeader() {
  if (!look || !el('header')) return
  const cmd = commands().indexOf(document.activeElement)
  el('header').innerHTML = header(look === 'model', pilot, server, audio.muted())
  syncHand()
  if (cmd >= 0) commands()[cmd].focus()
}
function testServer(force = false) {
  if (!look || probe || !navigator.onLine || Date.now() - checked < (force ? 6000 : 60000)) return
  checked = Date.now()
  probe = checkGrid((result) => {
    server = result
    if (!result.text.includes('Проверка')) probe = null
    paintHeader()
  })
}
function showReview() {
  request++
  look = null
  current = names.includes(current) ? current : 'world'
  review.hidden = false
  progress.hidden = space.hidden = true
  space.replaceChildren()
  audio.music(false)
  history.replaceState(null, '', '?view=' + current)
  compare()
  el('editions').querySelector('[aria-pressed=true]').focus({ preventScroll: true })
}
function compare() {
  const [id, title, copy] = directions[current]
  const address = '?look=' + current
  history.replaceState(null, '', '?view=' + current)
  el('description').textContent = copy
  el('try').href = el('open').href = address
  const url =
    source === 'original'
      ? 'proofs/beta5.webp'
      : 'proofs/' + (source === 'proof' ? '' : 'live-') + current + '.webp'
  el('picture').alt = source === 'original' ? 'Главное меню beta.5' : id + ' · ' + title
  el('picture').src = el('fullsize').href = url
  if (!navigator.connection?.saveData) warm(current)
  el('open').title = 'Открыть ' + id + ' · ' + title
  el('message').textContent = ''
  for (const node of document.querySelectorAll('[data-view]'))
    node.setAttribute('aria-pressed', node.dataset.view === current)
  for (const node of document.querySelectorAll('[data-source]'))
    node.setAttribute('aria-pressed', node.dataset.source === source)
}
el('brand').innerHTML = '<svg viewBox="0 0 386 42">' + signature(1, 1) + '</svg>'
for (const [id, [letter, title]] of Object.entries(directions)) {
  const b = document.createElement('button')
  b.dataset.view = id
  b.innerHTML = '<span>' + letter + '</span>' + title
  b.onclick = () => {
    current = id
    audio.cue('step')
    if (source === 'original') source = 'screen'
    compare()
  }
  el('editions').append(b)
}
for (const button of document.querySelectorAll('[data-source]'))
  button.onclick = () => {
    source = button.dataset.source
    audio.cue('step')
    compare()
  }
el('pick').onclick = async () => {
  const text = 'APEX RIDGE · Выбираю ' + directions[current].slice(0, 2).join(' — ') + ' · ' + el('try').href
  try {
    await navigator.clipboard.writeText(text)
    el('message').textContent = 'Скопировано. Вставьте в чат.'
  } catch {
    el('message').textContent = text
  }
}
el('try').onclick = el('open').onclick = (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return
  e.preventDefault()
  audio.cue('accept')
  show(current)
}
async function show(name) {
  const turn = ++request
  current = name
  const scene = await warm(name)
  if (turn !== request || locked) return
  if (!scene) {
    if (!look || !space.firstChild) showReview()
    else current = look
    notify('Не удалось загрузить иллюстрацию. Повторите выбор, когда сеть станет доступна.')
    return
  }
  look = name
  preferences()
  history.replaceState(null, '', '?look=' + look)
  const frame = document.createElement('div')
  frame.className = 'frame'
  frame.append(scene)
  const drawing = document.createElement('template')
  drawing.innerHTML = plate(look, {
    f: index,
    pilot,
    server,
    car,
    track,
    mute: audio.muted(),
    hints: legends[device],
    live: true,
  })
  space.replaceChildren(frame, drawing.content, handset())
  space.dataset.look = look
  review.hidden = progress.hidden = true
  space.hidden = false
  select(index, true)
  testServer()
  audio.music(true)
}
function select(n, focus = false) {
  if (index !== n) {
    index = n
    audio.cue('step')
    el('choices').innerHTML = { world, model, pits: rail }[look](index)
    el('details').innerHTML = metadata(index, look, track, car)
  }
  for (const option of el('choices').querySelectorAll('[data-action]')) {
    option.setAttribute('aria-pressed', option.dataset.action === keys[n])
    option.tabIndex = option === item() ? 0 : -1
  }
  syncHand()
  const scene = el('scene')
  // Only a slight change in framing. Keep the anchors registered to the buildings.
  const x = look === 'pits' ? (n - 2) * 0.22 : 0
  scene.style.transform = 'translate(' + x + '%,0) scale(' + (look === 'pits' ? 1.012 : 1) + ')'
  if (focus) item().focus({ preventScroll: true })
}
function fullscreen() {
  try {
    const req = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
    req.catch(() => notify('Браузер ограничил полноэкранный режим'))
  } catch {
    notify('Полный экран недоступен в этом браузере')
  }
}
function execute(cmd) {
  if (!cmd || locked) return
  if (cmd === 'back') {
    audio.cue('back')
    return showReview()
  }
  if (cmd === 'switch') {
    audio.cue('switch')
    return show(step(1))
  }
  if (cmd === 'full') return fullscreen()
  if (cmd === 'status') return testServer(true)
  if (cmd === 'sound') {
    audio.cue('accept')
    mix.showModal()
    el('effects').focus()
    return
  }
  const route = cmd === 'confirm' ? keys[index] : cmd
  if (![...keys, 'options', 'pilot'].includes(route)) return
  request++
  current = look
  locked = true
  audio.cue('accept')
  audio.music(false)
  progress.hidden = false
  progress.textContent =
    sections.find(([key]) => key === route)?.[1] || (route === 'pilot' ? 'Профиль' : 'Настройки')
  // Don't deliver the held confirmation button to the newly opened game.
  const pressedAt = performance.now()
  const start = () => {
    if ([...(navigator.getGamepads?.() || [])].some((p) => p?.buttons[0]?.pressed)) {
      if (performance.now() - pressedAt < 2300) return setTimeout(start, 40)
      locked = false
      progress.hidden = true
      notify('Отпустите кнопку подтверждения и повторите выбор')
      audio.music(true)
      return
    }
    launch(
      route,
      (failed) => {
        locked = false
        audio.cue('back')
        show(look)
        if (failed) notify('Не удалось открыть игру. Проверьте соединение и попробуйте снова.')
      },
      () => (progress.hidden = true),
      audio.cue,
    )
  }
  start()
}
space.addEventListener('click', (e) => {
  const cmd = e.target.closest('[data-action]')?.dataset.action
  if (keys.includes(cmd)) select(keys.indexOf(cmd))
  execute(cmd)
})
space.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || !look || locked) return
  const n = keys.indexOf(e.target.closest('[data-action]')?.dataset.action)
  if (n >= 0 && n !== index) select(n, true)
})
for (const [key, out] of [
  ['effects', 'level'],
  ['music', 'tune'],
]) {
  el(key).value = audio.mix[key]
  el(out).value = el(key).value + '%'
  el(key).oninput = () => {
    audio.set(key, +el(key).value)
    el(out).value = el(key).value + '%'
  }
}
mix.onclose = () => {
  paintHeader()
  item()?.focus()
  audio.cue('back')
}
function keysDown(key, type) {
  if (look && !space.firstChild) {
    if (key === 'Escape') showReview()
    return true
  }
  const dir = direction(key),
    confirm = key === 'Enter'
  if (device !== type) {
    device = type
    if (look) el('controls').innerHTML = controls(legends[device])
  }
  if (mix.open) {
    const choices = [...mix.querySelectorAll('input,button')]
    const n = choices.indexOf(document.activeElement)
    if (key === 'Escape' || confirm) mix.close()
    else if (dir === 0 || dir === 2) choices[(n + (dir ? 1 : 2)) % 3].focus()
    else if ((dir === 1 || dir === 3) && n < 2 && n >= 0) {
      const field = choices[n]
      field.value = +field.value + (dir === 1 ? 5 : -5)
      field.oninput()
    } else return false
    return true
  }
  if (!look) {
    if (key === 'next' || key === 'prev' || ([0, 2].includes(dir) && document.activeElement.dataset.view)) {
      current = step(key === 'prev' || [0, 3].includes(dir) ? -1 : 1)
      if (source === 'original') source = 'screen'
      compare()
      document.querySelector('[aria-pressed=true][data-view]').focus()
      audio.cue('step')
    } else if (dir === 1 && document.activeElement.dataset.view) el('try').focus()
    else if (confirm && document.activeElement.dataset.view) show(current)
    else if (confirm && type !== 'key') document.activeElement.click()
    else if (dir >= 0) {
      const buttons = [...review.querySelectorAll('button,a')]
      buttons[
        (buttons.indexOf(document.activeElement) + ([0, 3].includes(dir) ? -1 : 1) + buttons.length) %
          buttons.length
      ].focus()
    } else return false
    return true
  }
  audio.music(true)
  const top = commands(),
    pos = top.indexOf(document.activeElement)
  if (key === 'Escape') execute('back')
  else if (key === 'full') execute('full')
  else if (key === 'next' || key === 'prev') {
    audio.cue('switch')
    show(step(key === 'next' ? 1 : -1))
  } else if (confirm) execute(focused() || keys[index])
  else if (dir >= 0) {
    if (pos >= 0) {
      if (dir === 2) select(index, true)
      else if (dir !== 0) top[(pos + (dir === 1 ? 1 : -1) + top.length) % top.length].focus()
    } else {
      const next = nextSection(look, index, dir)
      if (next === 'bar') top[1].focus()
      else select(next, true)
    }
  } else return false
  return true
}
listen(keysDown, () => locked)
document.addEventListener('visibilitychange', () => {
  audio.music(!!look && !locked)
  if (look && !document.hidden && !locked) testServer()
})
addEventListener('pointerdown', () => audio.music(!!look && !locked))
addEventListener('offline', () => {
  probe?.()
  probe = null
  checked = 0
  server = { text: 'Нет сети', color: '#ff975d' }
  paintHeader()
})
addEventListener('online', () => testServer())
setInterval(() => {
  if (!look || locked || document.hidden || probe || Date.now() - checked < 120000) return
  server = { text: 'Проверить', color: '#b8b8b8' }
  paintHeader()
}, 15000)
if (!navigator.onLine) server = { text: 'Нет сети', color: '#ff975d' }
if (look) show(look)
else showReview()
