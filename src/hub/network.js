import { picture, pict } from './art.js'
import { updateRoom } from './grid-results.js'
import { gridClock } from './grid-clock.js'
import { gridRoute } from './grid-route.js'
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
  rate: 'Слишком много попыток. Подождите минуту.',
}
export function network({ signalPhase, prefs: p, save, chooseTrack, chooseCar, start, exit, dialog }) {
  const invitation = new URLSearchParams(location.hash.slice(1))
  const { initial, defaults, parse, fragment } = gridRoute(location.hostname, p.server, invitation)
  let page = 'main'
  const alias = (r) => r.short || r.code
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
    rtt = 0,
    beat,
    retry,
    attempts = 0,
    endpoint = initial,
    last = 0,
    shift = 0,
    notice = '',
    connected = false
  let invite = invitation.get('join')
  // A hash-only navigation doesn't start a new document. Run the normal
  // invitation flow, including confirmation of an unfamiliar Worker origin.
  window.addEventListener('hashchange', () => {
    if (!room && (!$('menu').hidden || $('park')?.hidden === false) && location.hash.startsWith('#join=')) location.reload()
  })
  const send = (m) => {
    if (ws?.readyState === 1) ws.send(JSON.stringify(m))
  }
  const clock = gridClock()
  const tick = clock.serverTime
  const link = () => location.origin + location.pathname + fragment(alias(room), endpoint)
  function status(s) {
    notice = s
    $('gridState').dataset.state = connected ? 'live' : attempts ? 'lost' : ''
    $('gridState').title = s || 'APEX GRID'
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
    $('gridState').dataset.state = ''
    $('gridState').title = endpoint ? 'Подключиться к APEX GRID' : 'Сервер не выбран'
  }
  function clear() {
    page = 'main'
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
    if (!active && !room) paint()
    const socket = (ws = new WebSocket(endpoint))
    socket.onopen = () => {
      send({ type: 'hello', protocol, version, name: p.pilot.name, token })
      const ping = () => {
        send(clock.ping())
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
        if (room) {
          clear()
          if ($('menu').hidden) exit(true)
        }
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
        const measured = clock.pong(m)
        if (measured === undefined) return
        rtt = measured
        if ($('latency')) $('latency').textContent = rtt + ' мс'
      } else if (m.type === 'error') {
        status(errors[m.code] || 'Проверьте подключение')
        if (m.code === 'version') {
          disconnect()
          paint()
        }
      } else if (m.type === 'welcome') {
        rooms = []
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
        // A voluntary leave already cleared the local state. A late ACK must not
        // discard a new deep link typed in the same tab, or reset a new form.
        if (!room) {
          send({ type: 'list' })
          return
        }
        const wasDriving = active
        clear()
        if (wasDriving) exit(true)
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
        room = updateRoom(room, m.room)
        if (['live', 'loading', 'countdown'].includes(room.phase)) {
          if(active && prepared) signalPhase?.()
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
        .map((r) => {
          const track = tracksFor(r)
          const available = allowed(r)
          return (
            '<button class="pick" data-code="' +
            r.code +
            '" ' +
            (available ? '' : 'disabled') +
            '>' +
            outline(track) +
            '<div><b>' +
            esc(r.title || track.name) +
            '</b><br>' +
            track.name +
            ' · ' +
            modes[r.mode] +
            '</div><span>' +
            r.players.length +
            '/' +
            r.cap +
            ' · ' +
            phases[r.phase] +
            '</span></button>'
          )
        })
        .join('') || '<p>Открытых комнат пока нет. Создайте первую или войдите по коду.</p>'
    const list = $('roomList')
    if (list.dataset.saved !== html) {
      const current = document.activeElement?.dataset.code
      list.innerHTML = html
      list.dataset.saved = html
      if (current) list.querySelector('[data-code="' + current + '"]')?.focus()
    }
  }
  const tracksFor = (r) => circuits.find((t) => t.id === r.track)
  const allowed = (r) =>
    r.players.length < r.cap && (r.phase === 'lobby' || (r.mode === 'practice' && r.phase === 'live'))
  const go = (tab) => {
    page = tab
    paint()
  }
  function paint() {
    if (!open || active || !stage.classList.contains('online')) return
    const layout = room ? (room.phase === 'results' ? 'results' : 'lobby') : connected ? page : 'server'
    stage.dataset.grid = layout
    const header =
      '<div class="gridHead"><div class="gridLogo">APEX <em>GRID</em></div><p role="status"><span id="netStatus">' +
      esc(notice) +
      '</span> &nbsp; <b id="latency">' +
      (connected && rtt ? rtt + ' мс' : '') +
      '</b></p></div>'
    const sheet = (html, aside = '') => {
      stage.innerHTML = '<section class="sheet">' + header + html + '</section>' + aside
    }
    function meeting(track) {
      const area = $('meeting')
      area.style.backgroundImage = picture(track.image || 'paddock.webp')
      area.innerHTML = outline(track) + '<div><small>' + esc(track.country) + '</small><b>' + esc(track.name) + '</b></div>'
    }
    if (!connected) {
      const url = endpoint || invitation.get('host') || ''
      sheet(
        '<h2>' +
          (endpoint ? 'Подключение' : 'Сетевая игра') +
          '</h2><p>' +
          (endpoint
            ? 'Соединение с сервером APEX GRID.'
            : url
              ? 'Подтвердите адрес из приглашения. Сервер увидит имя пилота и ввод.'
              : 'Выберите общий сервер или укажите адрес организатора.') +
          '</p><label>Адрес сервера<input id="server" aria-label="Адрес сервера" placeholder="https://apex-ridge-grid.…workers.dev" value="' +
          esc(url) +
          '"></label>' +
          button('connect', endpoint ? 'Повторить подключение' : 'Подключиться', true) +
          (endpoint !== defaults ? button('shared', 'Вернуться на общий сервер') : '') +
          '<p><a href="https://github.com/boyyhbm/apex-ridge/blob/main/ONLINE.md" target="_blank" rel="noopener">Как начать заезд с другом</a></p>',
      )
      if ($('shared'))
        $('shared').onclick = () => {
          clear()
          delete p.server
          endpoint = defaults
          attempts = 0
          save()
          connect()
        }
      $('connect').onclick = () => {
        const url = parse($('server').value)
        if (!url) return status('Нужен адрес сервера workers.dev')
        p.server = endpoint = url
        attempts = 0
        save()
        connect()
      }
      $('server').onkeydown = (e) => {
        if (e.key === 'Enter') $('connect').click()
      }
      $('connect').focus({ preventScroll: true })
      return
    }
    const change = (tab) => () => go(tab)
    const join = (code) => send({ type: 'join', code, model: +($('netCar')?.value ?? p.model) })
    if (!room) {
      if (page === 'main') {
        sheet(
          '<h2>Сетевая игра</h2><div class="gridMenu">' +
            button('quick', pict('go') + 'Быстрый вход', true) +
            button('browse', pict('online') + 'Открытые комнаты') +
            button('host', pict('drive') + 'Создать комнату') +
            button('byCode', pict('circuits') + 'Войти по коду') +
            '</div><p>До 8 пилотов · Ghost &nbsp; / &nbsp; Без контакта машин</p>' +
            button('address', 'Сменить сервер'),
        )
        $('quick').onclick = () => {
          const best = rooms.filter(allowed).sort((a, b) => b.players.length - a.players.length)[0]
          if (!best) {
            status('Свободных комнат пока нет')
            send({ type: 'list' })
            return
          }
          join(best.code)
        }
        $('browse').onclick = change('list')
        $('host').onclick = change('create')
        $('byCode').onclick = change('code')
        $('address').onclick = () => {
          disconnect()
          endpoint = ''
          status('')
          paint()
        }
        $('quick').focus({ preventScroll: true })
      } else if (page === 'list') {
        sheet(
          '<h2>Открытые комнаты</h2>' +
            carSelect() +
            '<div id="roomList"></div><div class="pair">' +
            button('byCode', 'По коду') +
            button('host', 'Создать комнату', true) +
            '</div>',
        )
        $('roomList').onclick = (e) => {
          const code = e.target.closest('button')?.dataset.code
          if (code) join(code)
        }
        $('host').onclick = change('create')
        $('byCode').onclick = change('code')
        paintList()
        send({ type: 'list' })
        ;(stage.querySelector('#roomList button:enabled') || $('host')).focus({ preventScroll: true })
      } else if (page === 'code') {
        sheet(
          '<h2>Вход по коду</h2><input id="code" maxlength="8" autocomplete="off" spellcheck="false" aria-label="Код комнаты" placeholder="— — — — — —"><div id="keypad">' +
            Array.from('23456789ABCDEFGHJKMNPQRSTUVWXYZ')
              .map((k) => '<button data-key="' + k + '">' + k + '</button>')
              .join('') +
            '<button data-key="del" aria-label="Стереть">⌫</button></div>' +
            button('join', 'Войти в комнату', true),
        )
        const input = $('code')
        input.oninput = () => {
          input.value = input.value.toUpperCase().replace(/[^0-9A-Z]/g, '')
        }
        input.onkeydown = (e) => {
          if (e.key === 'Enter') $('join').click()
        }
        $('keypad').onclick = (e) => {
          const k = e.target.dataset.key
          if (k) {
            input.value = k === 'del' ? input.value.slice(0, -1) : (input.value + k).slice(0, 8)
          }
        }
        $('join').onclick = () => {
          const v = input.value.trim().toUpperCase()
          if (!/^(?:[2-9A-HJKMNP-Z]{6}|[A-F0-9]{8})$/.test(v)) return status('Проверьте код приглашения')
          join(v)
        }
        if ($('menu').dataset.device === 'key') input.focus({ preventScroll: true })
        else $('keypad').querySelector('button').focus()
      } else {
        sheet(
          '<h2>Новая комната</h2><input aria-label="Название комнаты" placeholder="Название комнаты" id="roomName" maxlength="32">' +
            carSelect() +
            select(
              'netTrack',
              'Автодром',
              tracks.map((t) => [t.id, t.name]),
              p.track,
            ) +
            select(
              'netMode',
              'Режим',
              ['practice', 'race', 'sprint'].map((k) => [k, modes[k]]),
              'race',
            ) +
            select(
              'netLaps',
              'Круги',
              [1, 2, 3, 5].map((n) => [n, n]),
              1,
            ) +
            select(
              'cap',
              'Пилоты',
              [2, 3, 4, 5, 6, 7, 8].map((n) => [n, n]),
              2,
            ) +
            select(
              'private',
              'Доступ',
              [
                [0, 'Открытая'],
                [1, 'По приглашению'],
              ],
              0,
            ) +
            '<p>День · сухо · Ghost</p>' +
            button('create', 'Создать комнату', true),
          '<section class="detail"><div id="meeting"></div></section>',
        )
        $('netTrack').onchange = () => meeting(tracksFor({track: $('netTrack').value}))
        $('netTrack').onchange()
        $('roomName').value = p.pilot.name + ' · GT'
        $('netMode').onchange = () => ($('netLaps').parentNode.hidden = $('netMode').value !== 'race')
        $('create').onclick = () =>
          send({
            type: 'create',
            title: $('roomName').value,
            model: +$('netCar').value,
            track: $('netTrack').value,
            mode: $('netMode').value,
            laps: +$('netLaps').value,
            cap: +$('cap').value,
            private: !!+$('private').value,
          })
        $('create').focus({ preventScroll: true })
      }
      return
    }
    const host = room.host === me,
      results = room.phase === 'results',
      rows = results ? room.classification : room.players,
      self = room.players.find((v) => v.id === me),
      track = tracksFor(room)
    const code = esc(alias(room))
    const entry = (v, i) =>
      '<div class="field"><em>' +
      (i + 1).toString().padStart(2, '0') +
      '</em><span>' +
      esc(v.name) +
      (v.id === me ? ' (вы)' : '') +
      (v.id === room.host && !results ? ' · Автор' : '') +
      '</span><b>' +
      vehicles[v.model].short +
      '</b><b class="' +
      (v.ready ? 'ready' : '') +
      '">' +
      (results
        ? typeof v.result === 'number'
          ? v.result.toFixed(3) + ' с'
          : 'DNF'
        : !v.connected
          ? 'Нет связи'
          : v.ready
            ? 'Готов'
            : 'В лобби') +
      '</b></div>'
    sheet(
      '<h2>' +
        (results ? 'Результаты' : esc(room.title || track.name)) +
        '</h2><p>' +
        track.name +
        ' · ' +
        modes[room.mode] +
        (room.mode === 'race' ? ' · ' + room.laps + ' кр.' : '') +
        ' · Ghost · ' +
        rows.length +
        '/' +
        room.cap +
        '</p><div id="roster">' +
        rows.map(entry).join('') +
        '</div>' +
        (results
          ? ''
          : carSelect() + button('ready', self.ready ? 'Снять готовность' : 'Готов', !self.ready)) +
        (host
          ? button('begin', results ? 'Вернуться в лобби' : 'Старт', true)
          : '<p>Старт и возврат в лобби у организатора</p>') +
        button('leave', 'Покинуть комнату'),
      '<section class="detail"><small>' +
        (room.private ? 'По приглашению' : 'Открытая комната') +
        '</small><h2 id="roomCode">' +
        code +
        '</h2>' +
        '<div id="meeting"></div><div class="pair">' +
        button('copyCode', 'Копировать код') +
        button('invite', 'Скопировать ссылку') +
        '</div><input id="link" aria-label="Ссылка на комнату" readonly value="' +
        esc(link()) +
        '"></section>',
    )
    meeting(track)
    $('leave').onclick = leave
    const copy = (value, msg) => async () => {
      try {
        await navigator.clipboard.writeText(value)
        status(msg)
      } catch {
        $('link').value = value
        $('link').select()
        status('Скопируйте выделенный текст')
      }
    }
    $('invite').onclick = copy(link(), 'Ссылка скопирована')
    $('copyCode').onclick = copy(alias(room), 'Код скопирован')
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
    if (performance.now() - last < 50 && dir === shift) return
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
      ? 'GRID · GHOST · ' +
        rtt +
        ' мс  /  ' +
        grid.map((v) => v.name).join(' · ') +
        (raw?.finish ? ' · Финиш, ждём участников' : '')
      : notice
  }
  return {
    get configured() {
      return !!endpoint
    },
    open(el) {
      page = 'main'
      attempts = 0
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
      if (page !== 'main' && connected) {
        page = 'main'
        paint()
        return true
      }
      open = false
      if (!endpoint) endpoint = parse(p.server) || defaults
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
    get startDelta() {
      return room?.phase==='countdown'?clock.remaining(room)*1000:room?.start-clock.serverTime()
    },
    get countdown() {
      return clock.remaining(room)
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
      send(clock.ping())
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
