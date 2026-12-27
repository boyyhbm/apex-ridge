import { readMessage } from './validate.js'
import { protocol, version, vehicles, tracks, modes } from '../content/index.js'
import { fields, sample } from '../content/wire.js'
import { chassis } from '../dynamics.js'
import { $, esc, button, select, outline } from './ui.js'

const phases = {
  lobby: 'Лобби',
  loading: 'Загрузка',
  countdown: 'Старт',
  live: 'На трассе',
  results: 'Финиш',
}
const errors = {
  message: 'Команда отклонена',
  content: 'Проверьте состав игры',
  version: 'Версии игры различаются. Обновите страницу.',
  full: 'Нет свободных мест',
  started: 'Заезд уже начался',
  missing: 'Комната не найдена',
  ready: 'Нужны два готовых участника',
  limit: 'Лимит комнат. Повторите позже.',
  room: 'Сессия истекла',
}
const local = ['localhost', '127.0.0.1'].includes(location.hostname)
const cloud = /^wss:\/\/[\w-]+\.[\w-]+\.workers\.dev\/grid$/
const defaults = local ? 'ws://127.0.0.1:3971/grid' : ''
function parse(s) {
  s =
    s
      .trim()
      .replace(/^https:/, 'wss:')
      .replace(/\/(health|grid)\/?$/, '')
      .replace(/\/$/, '') + '/grid'
  return cloud.test(s) || (local && /^ws:\/\/(127.0.0.1|localhost):\d+\/grid$/.test(s)) ? s : ''
}
export function network({ prefs: p, save, chooseTrack, chooseCar, start, exit, dialog }) {
  let stage,
    ws,
    rooms = [],
    room,
    me,
    token,
    open = false,
    active = false,
    prepared = false,
    seq = 0,
    frames = [],
    clock = 0,
    rtt = 0,
    beat,
    retry,
    attempts = 0,
    endpoint = parse(p.server || defaults),
    last = 0,
    shift = 0,
    notice = '',
    connected = false
  const invitation = new URLSearchParams(location.hash.slice(1))
  let invite = invitation.get('join')
  if (invite && invitation.has('host') && parse(invitation.get('host')) !== endpoint) endpoint = ''
  const send = (m) => {
    if (ws?.readyState === 1) ws.send(JSON.stringify(m))
  }
  const tick = () => Date.now() + clock
  const link = () =>
    location.origin +
    location.pathname +
    '#join=' +
    room.code +
    (cloud.test(endpoint) ? '&host=' + encodeURIComponent(endpoint) : '')
  function status(s) {
    notice = s
    if ($('netStatus')) $('netStatus').textContent = s
    if ($('netHud')) $('netHud').textContent = s
  }
  function disconnect() {
    clearInterval(beat)
    clearTimeout(retry)
    if (ws) {
      ws.onclose = ws.onmessage = ws.onopen = null
      ws.close()
    }
    ws = null
    connected = false
  }
  function clear() {
    room = null
    token = null
    me = null
    frames = []
    active = false
    seq = 0
    invite = null
    history.replaceState(null, '', location.pathname + location.search)
  }
  function leave() {
    send({ type: 'leave' })
    clear()
    if ($('menu').hidden) exit(true)
    else paint()
  }
  function connect() {
    disconnect()
    if (!endpoint) {
      paint()
      return
    }
    status('Подключение…')
    const socket = (ws = new WebSocket(endpoint))
    socket.onopen = () => {
      send({ type: 'hello', protocol, version, name: p.pilot.name, token })
      const ping = () => {
        send({ type: 'ping', echo: Date.now() })
        if (!room) send({ type: 'list' })
      }
      ping()
      beat = setInterval(ping, 3000)
    }
    socket.onclose = () => {
      clearInterval(beat)
      connected = false
      status('Связь потеряна · повторное подключение')
      if (attempts++ < 6) retry = setTimeout(connect, Math.min(4000, 500 * attempts))
      else {
        status('Сервер недоступен. Проверьте адрес и соединение.')
        if (!active) paint()
      }
    }
    socket.onmessage = (e) => {
      const m = readMessage(e.data, me)
      if (!m) {
        status('Неверные данные сервера')
        return
      }
      if (m.type === 'pong') {
        rtt = Date.now() - m.echo
        clock = m.t + rtt / 2 - Date.now()
        if ($('latency')) $('latency').textContent = rtt + ' мс'
      } else if (m.type === 'error') {
        status(errors[m.code] || 'Проверьте подключение')
        if (m.code === 'version') {
          disconnect()
          paint()
        }
      } else if (m.type === 'welcome') {
        const expired = !!token
        connected = true
        attempts = 0
        status(expired ? 'Сессия истекла' : 'Соединение установлено')
        if (expired) {
          clear()
          exit(true)
        }
        paint()
        if (invite) {
          send({ type: 'join', code: invite, model: p.model })
          invite = null
        }
      } else if (m.type === 'list') {
        rooms = m.rooms
        paintList()
      } else if (m.type === 'left') {
        clear()
        send({ type: 'list' })
        paint()
      } else if (m.type === 'joined') {
        me = m.id
        token = m.token
        seq = 0
        frames = []
        attempts = 0
        connected = true
        status('Подключено')
      } else if (m.type === 'room') {
        room = m.room
        if (['live', 'loading', 'countdown'].includes(room.phase)) {
          if (!active) {
            active = true
            prepared = false
            frames = []
            last = 0
            shift = 0
            chooseTrack(room.track)
            chooseCar(room.players.find((v) => v.id === me).model)
            start()
          } else if (prepared && !room.players.find((v) => v.id === me).loaded) {
            send({ type: 'loaded' })
          }
        } else {
          if (active) {
            active = false
            frames = []
            if ($('menu').hidden) exit(true)
          }
          paint()
        }
      } else if (m.type === 'snapshot') {
        if (!active) return
        for (const c of m.cars) fields.forEach((k, i) => (c[k] = c.values[i]))
        frames.push(m)
        if (frames.length > 12) frames.shift()
      }
    }
  }
  const carSelect = () =>
    select(
      'netCar',
      'Автомобиль',
      vehicles.map((m, i) => [i, m.name]),
      p.model,
    )
  function paintList() {
    if (!$('roomList')) return
    const html =
      rooms
        .map(
          (r) =>
            `<button class="pick" data-code="${r.code}">${outline(tracksFor(r))}<div>${tracksFor(r).name} · ${r.players.length}/${r.cap}<br>${modes[r.mode]} · ${phases[r.phase]}</div></button>`,
        )
        .join('') || '<p>Открытых комнат пока нет</p>'
    if ($('roomList').dataset.saved !== html) {
      $('roomList').innerHTML = html
      $('roomList').dataset.saved = html
    }
  }
  const tracksFor = (r) => ({
    ...tracks.find((t) => t.id === r.track),
    outline: circuits.find((t) => t.id === r.track).outline,
  })
  function paint() {
    if (!open || active || !stage.classList.contains('online')) return
    const header = `<small>MULTIPLAYER &nbsp; / &nbsp; GT</small><p><span id="netStatus">${esc(notice)}</span> &nbsp; <b id="latency">${rtt ? rtt + ' мс' : ''}</b></p>`
    if (!connected) {
      stage.innerHTML = `<section class="sheet">${header}<h2>Сетевой сервер</h2><p>Введите адрес сервера APEX RIDGE. При подключении он увидит имя пилота и команды управления.</p><input id="server" aria-label="Адрес сервера" placeholder="https://apex-ridge-grid.…workers.dev" value="${esc(endpoint || invitation.get('host') || '')}">${button('connect', 'Подключиться', true)}<p><a href="https://github.com/boyyhbm/apex-ridge/blob/main/ONLINE.md" target="_blank" rel="noopener">Как запустить бесплатный сервер</a></p></section>`
      $('connect').onclick = () => {
        const url = parse($('server').value)
        if (!url) return status('Нужен адрес сервера workers.dev')
        p.server = endpoint = url
        save()
        connect()
      }
      $('connect').focus()
      return
    }
    if (!room) {
      stage.innerHTML = `<div class="sheet">${header}<h2>Комнаты</h2>${carSelect()}<div class="pair"><input id="code" maxlength="8" placeholder="Код комнаты" aria-label="Код комнаты">${button('join', 'Войти')}</div><div id="roomList"></div>${button('address', 'Сменить сервер')}</div><div class="detail"><small>Новая сессия</small><h2>Создать заезд</h2>${select(
        'netTrack',
        'Трасса',
        tracks.map((t) => [t.id, t.name]),
        p.track,
      )}${select(
        'netMode',
        'Режим',
        ['practice', 'race', 'sprint'].map((k) => [k, modes[k]]),
        'race',
      )}${select(
        'netLaps',
        'Круги',
        [1, 2, 3, 5].map((n) => [n, n]),
        1,
      )}${select(
        'cap',
        'Мест',
        [2, 3, 4, 5, 6, 7, 8].map((n) => [n, n]),
        2,
      )}${select(
        'private',
        'Доступ',
        [
          [0, 'Открытая'],
          [1, 'По коду'],
        ],
        0,
      )}<p>День · сухо · Ghost — без контакта между машинами</p>${button('create', 'Создать комнату', true)}</div>`
      $('netMode').onchange = () => ($('netLaps').parentNode.hidden = $('netMode').value !== 'race')
      $('create').onclick = () =>
        send({
          type: 'create',
          model: +$('netCar').value,
          track: $('netTrack').value,
          mode: $('netMode').value,
          laps: +$('netLaps').value,
          cap: +$('cap').value,
          private: !!+$('private').value,
        })
      const join = (code) => send({ type: 'join', code, model: +$('netCar').value })
      $('join').onclick = () => join($('code').value.trim().toUpperCase())
      $('roomList').onclick = (e) => {
        const code = e.target.closest('button')?.dataset.code
        if (code) join(code)
      }
      $('address').onclick = () => {
        disconnect()
        status('')
        paint()
      }
      paintList()
      $('create').focus({ preventScroll: true })
      return
    }
    const host = room.host === me,
      results = room.phase === 'results',
      self = room.players.find((v) => v.id === me),
      track = tracksFor(room)
    stage.innerHTML = `<section class="sheet">${header}<h2>${results ? 'Результаты' : track.name}</h2><p>${modes[room.mode]} ${room.mode === 'race' ? '· ' + room.laps + ' кр.' : ''} · Ghost · ${room.players.length}/${room.cap}</p>${room.players.map((v, i) => `<div class="field">${results ? i + 1 + '. ' : ''}${esc(v.name)}${v.id === me ? ' (вы)' : ''}<b>${vehicles[v.model].short}</b><b>${results ? (typeof v.result === 'number' ? v.result.toFixed(3) + ' с' : 'DNF') : !v.connected ? 'Нет связи' : v.ready ? 'Готов' : 'В лобби'}</b></div>`).join('')}${results ? '' : carSelect() + button('ready', self.ready ? 'Снять готовность' : 'Готов', !self.ready)}${host ? button('begin', results ? 'Вернуться в лобби' : 'Старт', true) : '<p>Старт и возврат в лобби у организатора</p>'}${button('leave', 'Покинуть комнату')}</section><section class="detail"><small>${room.private ? 'По приглашению' : 'Открытая комната'}</small><h2>${room.code}</h2>${outline(track)}${button('invite', 'Скопировать приглашение')}<input id="link" aria-label="Ссылка на комнату" readonly value="${esc(link())}"></section>`
    $('leave').onclick = leave
    $('invite').onclick = async () => {
      try {
        await navigator.clipboard.writeText(link())
        status('Ссылка скопирована')
      } catch {
        $('link').select()
      }
    }
    if (!results) {
      $('netCar').value = self.model
      const ready = (ready) => send({ type: 'ready', ready, model: +$('netCar').value })
      $('netCar').onchange = () => ready(false)
      $('ready').onclick = () => ready(!self.ready)
    }
    if (host) {
      $('begin').disabled =
        !results && (room.players.length < 2 || room.players.some((p) => !p.ready || !p.connected))
      $('begin').onclick = () => send({ type: results ? 'return' : 'start' })
    }
    ;($('begin') && !$('begin').disabled ? $('begin') : $('ready') || $('leave')).focus({
      preventScroll: true,
    })
  }
  function sendInput(u) {
    if (!connected || !active || !['countdown', 'live'].includes(room.phase)) return
    const dir = +!!u.up - +!!u.down
    if (performance.now() - last < 44 && dir === shift) return
    last = performance.now()
    const { gas, brake, clutch, steer, roadAngle, direct, stability, manual, abs, tc, hand, reverse } = u
    send({
      type: 'input',
      seq: ++seq,
      gas,
      brake,
      clutch,
      steer,
      roadAngle,
      direct,
      stability,
      manual,
      abs,
      tc,
      hand,
      reverse,
      shift: dir === shift ? 0 : dir,
    })
    shift = dir
  }
  function draw(race, dt) {
    const latest = frames.at(-1),
      grid = room.players
    const raw = latest?.cars.find((c) => c.id === me)
    if (raw) {
      const age = Math.max(0, Math.min(0.1, (tick() - latest.t) / 1000)),
        local = race.me
      const target = raw.s + raw.v * age
      const mix = Math.abs(target - local.s) > 5 ? 1 : 1 - Math.exp(-dt * 13)
      for (const key of fields) {
        if (['lap', 'ratio'].includes(key)) local[key] = raw[key]
        else if (key !== 'wheelAngle') local[key] += ((key === 's' ? target : raw[key]) - local[key]) * mix
      }
      for (const key of Object.keys(local.damage)) local.damage[key] = raw.damage[key]
      race.time = latest.tick / 120
    }
    const remote = latest
      ? sample(frames, tick() - 110).cars
      : grid.map((v) => ({
          id: v.id,
          model: v.model,
          x: v.slot % 2 ? -2 : 2,
          s: -5 - Math.floor(v.slot / 2) * 7,
          v: 0,
          dx: 0,
        }))
    race.cars = [
      race.me,
      ...remote
        .filter((c) => c.id !== me)
        .map((c, i) => ({
          ...chassis(),
          circuit: race.me.circuit,
          lap: 1,
          ...Object.fromEntries(fields.filter((k) => k in c).map((k) => [k, c[k]])),
          damage: c.damage ?? chassis().damage,
          model: c.model,
          i: i + 1,
        })),
    ]
    race.online = true
    $('netHud').textContent = connected
      ? 'GHOST · ' +
        rtt +
        ' мс  /  ' +
        grid.map((v) => v.name).join(' · ') +
        (raw?.finish ? ' · Финиш, ждём участников' : '')
      : notice
  }
  return {
    open(el) {
      open = true
      stage = el
      paint()
      if (!connected && endpoint) connect()
    },
    back() {
      if (room) {
        leave()
        return true
      }
      open = false
      disconnect()
      clear()
      return false
    },
    get active() {
      return active
    },
    get phase() {
      return room?.phase
    },
    get countdown() {
      return room?.start ? Math.max(0, (room.start - tick()) / 1000) : 4
    },
    setup(r) {
      const slot = room.players.find((v) => v.id === me).slot
      r.me.x = slot % 2 ? -2 : 2
      r.me.s = -5 - Math.floor(slot / 2) * 7
      r.laps = room.mode === 'practice' ? 999 : room.laps
      r.setSurface(false)
      r.sunset = false
    },
    loaded() {
      prepared = true
      send({ type: 'loaded' })
    },
    stop() {
      send({ type: 'input', seq: ++seq, brake: 1 })
    },
    leave,
    sendInput,
    draw,
  }
}
import { circuits } from '../race.js'
