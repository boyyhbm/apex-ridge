import { signature } from '../../atelier/draw.js'
import { models } from '../models.js'
import { circuits, activeTrack } from '../race.js'
import { modes, manufacturers } from '../content/index.js'
import { board, headquarters, picture, pict } from './art.js'
import { platform } from './platform.js'
import { icon } from '../icons.js'
import { navigation } from './nav.js'
import { inspect } from './showroom.js'
import { $, esc, button, select, outline, elevation } from './ui.js'

export function shell({ prefs: p, save, chooseCar, chooseTrack, time, start, online }) {
  const menu = $('menu'),
    stage = $('stage'),
    options = $('options'),
    garage = $('garage'),
    launch = $('start')
  const campus = $('park')
  const brand = menu.querySelector('.brand')
  brand.innerHTML = '<svg aria-label="APEX RIDGE" viewBox="0 0 388 41">' + signature(1,1) + '</svg>'
  $('back').insertAdjacentHTML('beforeend', '<span>Назад</span>')
  const profile = (p.pilot ??= {
    id: crypto.randomUUID?.() ?? String(Date.now()),
    name: 'Пилот',
    favorites: [],
    history: [],
  })
  const notify = platform()
  $('gridState').onclick = () => go('online')
  $('gridState').title = online.configured ? 'Подключиться к серверу' : 'Выбрать сервер'
  let current = 'home',
    last,
    cleanup,
    prev = 'home'
  const tabs = [
    ['drive', 'Drive', 'Заезд'],
    ['online', 'Multiplayer', 'APEX GRID'],
    ['studio', 'Garage', 'Гараж'],
    ['circuits', 'Circuits', 'Автодромы'],
    ['cars', 'Collection', 'Коллекция'],
  ]
  const prefsList = (id, title, list) =>
    select(
      id,
      title,
      list.map((n, i) => [i, n]),
      p[id],
    )
  function identity() {
    $('pilot').innerHTML = '<b>' + esc(Array.from(profile.name)[0].toUpperCase()) + '</b>' + esc(profile.name)
    menu.classList.toggle('still', !!p.still)
    if (campus && current === 'home') menu.style.removeProperty('--cover')
    else menu.style.setProperty('--cover', 'url("' + board(models[p.model]) + '")')
  }
  const search = (id, label) =>
    `<label class="lookup"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15L22 22"/></svg><input id="${id}" type="search" placeholder="${label}" aria-label="${label}"></label>`
  const passport = () =>
    `<div class="passport"><small>${models[p.model].category} &nbsp; / &nbsp; ${models[p.model].drivetrain}</small><strong>${models[p.model].name}</strong><span>${models[p.model].maximumKW} кВт &nbsp; · &nbsp; ${models[p.model].mass} кг</span></div>`
  const trackLength = (t) => (t.length / 1000).toFixed(3).replace('.', ',')
  const countForm = (n, one, few, many) => {
    const units = n % 10
    if (n % 100 >= 11 && n % 100 <= 14) return many
    return units === 1 ? one : units >= 2 && units <= 4 ? few : many
  }
  let studioSelect
  let inspectOnce = !window.apexAssets && new URLSearchParams(location.search).get('inspection') === '997'
  function carBy(d) {
    chooseCar(p.model + d)
    if (current === 'studio') studioSelect(false)
    else go(current)
  }
  function back() {
    if (current === 'studio' && menu.hasAttribute('data-inspect')) {
      $('cleanCar').click()
      return
    }
    if (current === 'online' && online.back()) return
    if (current !== 'home')
      go(
        current === 'profile'
          ? 'home'
          : prev === 'drive' && ['studio', 'circuits'].includes(current)
            ? 'drive'
            : 'home',
      )
  }
  const quiet = navigation({ menu, modal: $('modal'), back, change: carBy, prefs: p })
  function go(id) {
    if (current !== id) {
      prev = current
      last = current
      current = id
    }
    cleanup?.()
    cleanup = null
    identity()
    menu.dataset.screen = id
    delete menu.dataset.point
    delete stage.dataset.grid
    menu.style.setProperty('--circuit', picture(activeTrack.image || 'paddock.webp'))
    $('back').hidden = id === 'home'
    $('pilot').disabled = id === 'online'
    $('gridState').disabled = id === 'online'
    stage.className = 'page ' + id
    document.getElementById('dayPeriod').parentElement.append(garage, options, launch)
    stage.innerHTML = ''
    stage.scrollTop = 0
    stage.hidden = false
    const v = models[p.model],
      t = activeTrack
    if (id === 'home') {
      if (campus) {
        // Keep the park's native click destinations, without painting a second
        // home, scheduling an intro, or downloading its promotional art.
        stage.hidden = true
        for (const [key, , name] of tabs) {
          const trigger = document.createElement('button')
          trigger.id = key
          trigger.textContent = name
          trigger.onclick = () => go(key)
          stage.append(trigger)
        }
        quiet()
        return
      }
      headquarters(stage, menu, tabs, v, t, go, garage)
    } else if (id === 'drive') {
      const free = p.mode === 'practice'
      stage.innerHTML = `<div class="sheet"><small>Заезд &nbsp; / &nbsp; ${free ? 'Практика' : 'Стартовая решётка'}</small><h2>${t.name}</h2><div class="trackrow">${outline(t)}<div><b>${t.country} · ${trackLength(t)} км</b><br>${t.layouts[0].name} · ${t.weather[p.surface]} · ${p.light ? 'Закат' : 'День'}</div></div><div class="pair">${button('route', pict('circuits')+'Сменить трассу')}${button('vehicle', icon('cars')+v.short)}</div>${select(
        'soloMode',
        'Режим',
        [
          ['solo', modes.solo],
          ['practice', modes.practice],
        ],
        p.mode,
      )}<div id="gridOptions"></div>${prefsList('conditions', 'Покрытие', t.weather)}${prefsList('lighting', 'Свет', ['День', 'Закат'])}<div class="pair">${button('tune', icon('level')+'Помощники')}${button('checkDevice', icon('wheel')+'Устройство')}</div><div id="goRace"></div></div>${passport()}`
      $('gridOptions').append(options)
      $('gridOptions').hidden = free
      $('goRace').append(launch)
      launch.innerHTML = icon('flag') + (free ? 'На тренировку' : 'На старт') + icon('go')
      $('soloMode').onchange = (e) => {
        p.mode = e.target.value
        save()
        go(id)
      }
      $('vehicle').onclick = () => go('studio')
      $('route').onclick = () => go('circuits')
      $('tune').onclick = () => $('settings').click()
      $('checkDevice').onclick = () => $('controls').click()
      for (const [k, key] of [
        ['lighting', 'light'],
        ['conditions', 'surface'],
      ]) {
        $(k).value = p[key]
        $(k).onchange = (e) => {
          p[key] = +e.target.value
          save()
          go(id)
          $(k).focus()
        }
      }
    } else if (id === 'studio') {
      stage.innerHTML = `<div class="booth"><canvas id="turntable" aria-label="Обзор автомобиля"></canvas><small role="status">Загрузка мастерской…</small></div>
        <div class="bayHead">
          <div><small>Гараж &nbsp; / &nbsp; 04</small><div id="cycler"></div><strong id="museumName">911 GT3 RS 4.0 <span>997</span></strong></div>
          <div class="bayTools">
            ${button('exhibit04','Экспонат 04')}${button('cleanCar',icon('cam')+'<span>Осмотр</span><kbd>H</kbd>')}
          </div>
        </div>
        <div class="bayFoot">
          <div class="lens">
            ${button('spinL',icon('left'))}${button('resetCar','360°')}${button('spinR',icon('right'))}
            <span class="orbitHint">RS</span>
            ${button('pullCar','−')}${button('pushCar','+')}
          </div>
          <div class="factsBar"><div id="bayValues"></div>${button('useCar','К заезду'+icon('go'),true)}</div>
          <p id="bayNote"></p>
        </div>`
      $('exhibit04').hidden = !!window.apexAssets
      $('cycler').append(garage)
      const canvas = $('turntable')
      let booth, exhibit = inspectOnce
      inspectOnce=false
      const show=(museum)=>{
        exhibit=museum
        const car=models[p.model]
        $('cycler').hidden=museum
        $('museumName').hidden=!museum
        $('useCar').hidden=museum
        $('exhibit04').textContent=museum?'Мой автомобиль':'Экспонат 04'
        $('exhibit04').setAttribute('aria-pressed',String(museum))
        $('bayValues').innerHTML=museum
          ? '<b>Porsche 911 GT3 RS 4.0</b>'
          : stats(car)
        $('bayNote').textContent=museum
          ? 'Выставочная модель 997. Для заезда выбран '+car.name+'.'
          : 'Параметры симуляции'+(car.id==='ar-91'?' · Здесь 992 Aerokit. В Rendering 2.0 кузов 991 с салоном 992.':'')
        booth?.select(museum?'997':p.model)
      }
      studioSelect=show
      show(exhibit)
      $('exhibit04').onclick=()=>show(!exhibit)
      $('useCar').onclick = () => go('drive')
      $('cleanCar').onclick = () => {
        menu.toggleAttribute('data-inspect')
        if(!menu.hasAttribute('data-inspect'))$('cleanCar').focus()
      }
      canvas.ondblclick=()=>$('cleanCar').click()
      const move = (id,name,x,z=0) => {
        $(id).setAttribute('aria-label',name)
        $(id).onclick=()=>canvas.rotateBy?.(x,0,z)
      }
      move('spinL','Повернуть влево',-.29)
      move('spinR','Повернуть вправо',.29)
      move('pushCar','Приблизить',0,-.16)
      move('pullCar','Отдалить',0,.16)
      $('resetCar').setAttribute('aria-label','Восстановить ракурс')
      $('resetCar').onclick=()=>canvas.resetView?.()
      try {
        booth=inspect(canvas,exhibit?'997':p.model)
      } catch(e) {
        console.warn(e)
        canvas.nextElementSibling.textContent='Мастерская недоступна · проверьте WebGL 2'
      }
      cleanup=()=>{
        menu.removeAttribute('data-inspect')
        studioSelect=null
        booth?.dispose()
      }
    } else if (id === 'circuits') {
      const km = trackLength(t)
      stage.innerHTML = `<section class="sheet"><small>${t.region} &nbsp; / &nbsp; ${circuits.length} ${countForm(circuits.length,'трасса','трассы','трасс')}</small><h2>Автодромы</h2>${search('find','Трасса или страна')}<div id="routes"></div></section><section class="detail"><div class="destination" role="img" aria-label="Трасса в игре · ${t.name}"></div><small>${t.country} &nbsp; / &nbsp; ${t.location}</small><h2>${t.name}</h2><div class="routeData">${outline(t)}<div class="facts"><div class="routeMetrics"><b>${km}<span>км</span></b>${t.corners ? '<b>' + t.corners + '<span>' + countForm(t.corners,'поворот','поворота','поворотов') + '</span></b>' : ''}</div>${t.clockwise === null ? '' : (t.clockwise ? 'По часовой стрелке' : 'Против часовой стрелки') + '<br>'}${t.weather.join(' · ')}<br>Практика · Гонка · Спринт<div class="personalBest">Личный рекорд &nbsp; <b>${p.records[t.id] ? time(p.records[t.id]) : '—'}</b></div></div></div>${elevation(t)}${select(
        'config',
        'Конфигурация',
        t.layouts.map((l) => [l.id, l.name]),
        t.id,
      )}${button('driveFrom', 'К заезду', true)}</section>`
      const list = () => {
        $('routes').innerHTML =
          circuits
            .filter((r) =>
              (r.name + ' ' + r.country + ' ' + r.location)
                .toLowerCase()
                .includes($('find').value.toLowerCase()),
            )
            .map(
              (r) =>
                `<button class="pick ${r === t ? 'chosen' : ''}" data-track="${r.id}">${outline(r)}<span><b>${r.name}</b><em>${r.country} · ${r.location}</em></span></button>`,
            )
            .join('') || '<p>Нет совпадений</p>'
      }
      list()
      $('find').oninput = list
      $('routes').onclick = (e) => {
        const b = e.target.closest('button')
        if (b) {
          const query = $('find').value
          chooseTrack(b.dataset.track)
          go(id)
          $('find').value = query
          $('find').dispatchEvent(new Event('input'))
          stage.querySelector('.chosen')?.focus()
        }
      }
      $('config').onchange = (e) => {
        chooseTrack(e.target.value)
        go(id)
      }
      $('driveFrom').onclick = () => go('drive')
    } else if (id === 'cars') {
      stage.innerHTML = `<section class="sheet"><small>Автомобили &nbsp; / &nbsp; ${models.length}</small><h2>Коллекция</h2>${search('search','Марка или модель')}<details id="filterCars"><summary>Фильтры и сортировка <span id="matches"></span></summary>${[
        ['make', 'Марка', manufacturers],
        ['driveBy', 'Привод', [...new Set(models.map((v) => v.drivetrain))]],
        ['classBy', 'Класс', [...new Set(models.map((v) => v.category))]],
      ]
        .map(([k, n, items]) => select(k, n, [['', 'Все'], ...items.map((a) => [a, a])]))
        .join('')}${select('power', 'Мощность', [
        ['0', 'Любая'],
        ['400', 'от 400 кВт'],
        ['450', 'от 450 кВт'],
      ])}${select('order', 'Показать', [
        ['name', 'По названию'],
        ['power', 'По мощности'],
        ['fav', 'Избранное'],
      ])}</details><div id="catalog"></div></section><div class="detail"><div class="modelPlate" role="img" aria-label="Иллюстрация · ${v.name}"></div><small>${v.manufacturer} / ${v.category}</small><h2>${v.name}</h2>${select('versus', 'Сравнить с', [['', '—'], ...models.flatMap((m, i) => (m === v ? [] : [[i, m.short]]))])}<div id="spec"></div><div class="pair">${button('fav', '')}${button('present', 'В гараж', true)}</div></div>`
      const favorites = profile.favorites
      const list = () => {
        $('fav').textContent = favorites.includes(v.id) ? 'Убрать из избранного' : 'В избранное'
        $('catalog').innerHTML =
          [...models]
            .filter(
              (m) =>
                (!$('make').value || m.manufacturer === $('make').value) &&
                (!$('classBy').value || m.category === $('classBy').value) &&
                (!$('driveBy').value || m.drivetrain === $('driveBy').value) &&
                m.maximumKW >= +$('power').value &&
                m.name.toLowerCase().includes($('search').value.toLowerCase()) &&
                ($('order').value !== 'fav' || favorites.includes(m.id)),
            )
            .sort((a, b) =>
              $('order').value === 'power' ? b.maximumKW - a.maximumKW : a.name.localeCompare(b.name),
            )
            .map(
              (m) =>
                `<button class="pick ${m === v ? 'chosen' : ''}" data-model="${models.indexOf(m)}"><img alt="" loading="lazy" src="${esc(board(m))}"><span><em>${m.manufacturer}</em><b>${m.name.replace(m.manufacturer + ' ', '')}</b></span><strong class="powerFigure">${m.maximumKW} кВт</strong></button>`,
            )
            .join('') || '<p>Нет совпадений</p>'
        $('matches').textContent = $('catalog').querySelectorAll('button').length + ' / ' + models.length
      }
      stage.querySelector('.sheet').oninput = list
      list()
      $('catalog').onclick = (e) => {
        const i = e.target.closest('[data-model]')?.dataset.model
        if (i != null) {
          const expanded = $('filterCars').open
          const filters = [...stage.querySelectorAll('.sheet input,.sheet select')].map((f) => [
            f.id,
            f.value,
          ])
          chooseCar(+i)
          go(id)
          $('filterCars').open = expanded
          filters.forEach(([k, a]) => ($(k).value = a))
          $('search').dispatchEvent(new Event('input', { bubbles: true }))
          stage.querySelector('.chosen')?.focus()
        }
      }
      $('fav').onclick = () => {
        const i = favorites.indexOf(v.id)
        if (i === -1) favorites.push(v.id)
        else favorites.splice(i, 1)
        save()
        list()
      }
      $('versus').onchange = () => {
        const versus = models[$('versus').value]
        $('spec').classList.toggle('comparing', !!versus)
        $('spec').innerHTML = stats(v, versus)
      }
      $('versus').onchange()
      $('present').onclick = () => go('studio')
    } else if (id === 'profile') {
      stage.innerHTML = `<div class="sheet"><div class="profileVehicle" role="img" aria-label="Иллюстрация · ${v.name}"></div><small>Профиль пилота &nbsp; / &nbsp; Гость</small><h2>${esc(profile.name)}</h2><label>Имя пилота<input id="nickname" maxlength="20" value="${esc(profile.name)}"></label><p>Данные хранятся на этом устройстве.</p>${button('saveName', 'Сохранить', true)}</div><div class="detail"><small>Личные рекорды</small><h2>Время круга</h2>${circuits.map((t) => `<div class="field">${outline(t)}<span>${t.name}<em>${t.country} · ${trackLength(t)} км</em></span><b>${p.records[t.id] ? time(p.records[t.id]) : '—'}</b></div>`).join('')}<small>Последние финиши</small><div class="history">${profile.history.map((h) => `<div class="field">${esc(h.track)} · ${esc(h.car)}<b>${time(h.time)}</b></div>`).join('') || '<p>Здесь появятся результаты ваших гонок.</p>'}</div></div>`
      $('saveName').onclick = () => {
        profile.name = $('nickname').value.trim() || 'Пилот'
        save()
        go('home')
      }
    } else if (id === 'online') online.open(stage)
    if (id === 'home')
      (stage.querySelector('[data-route="' + last + '"]') || $('drive')).focus({ preventScroll: true })
    else if (id === 'drive') launch.focus({ preventScroll: true })
    else if (id === 'studio') ($('useCar').hidden ? $('exhibit04') : $('useCar')).focus({preventScroll:true})
    else if (id !== 'online')
      (stage.querySelector('.chosen') || stage.querySelector('button'))?.focus({ preventScroll: true })
  }
  function stats(v, w) {
    const data = [
      ['Мощность', (v) => v.maximumKW + ' кВт'],
      ['Момент', (v) => v.torque + ' Н·м'],
      ['Масса', (v) => v.mass + ' кг'],
      ['Привод', (v) => v.drivetrain],
      ['Передачи', (v) => v.ratios.length - 1],
      ['Год модели', (v) => v.year ?? '—'],
      ['Компоновка', (v) => v.drive],
    ]
    return data
      .map(
        ([n, fn]) =>
          `<div class="field"><span>${n}</span><b>${fn(v)}</b>${w ? '<b>' + fn(w) + '</b>' : ''}</div>`,
      )
      .join('')
  }
  $('pilot').onclick = () => go('profile')
  $('back').onclick = back
  $('prevCar').onclick = () => carBy(-1)
  $('nextCar').onclick = () => carBy(1)
  $('modal').addEventListener('close', () => {
    identity()
    notify?.()
    if (current === 'drive' && !menu.hidden && !$('modal').open && !menu.classList.contains('loading'))
      go('drive')
  })
  function busy(on) {
    if (on) {
      // A warm restart can add and remove the loading class in the same task.
      // Release menu resources synchronously, before any race GPU work.
      menu.dispatchEvent(new Event('apex:track-load'))
      menu.style.setProperty('--circuit', picture(activeTrack.image || 'paddock.webp'))
      $('loadWhere').textContent = 'Загрузка  /  ' + activeTrack.country
      let layout = $('loadMap')
      if (!layout) {
        layout = document.createElement('div')
        layout.id = 'loadMap'
        $('waiting').append(layout)
      }
      layout.innerHTML = outline(activeTrack) + '<strong>' + trackLength(activeTrack) + ' км</strong>'
      $('loadName').textContent = activeTrack.name
      $('loadCar').textContent = activeTrack.layouts[0].name + '  /  ' + models[p.model].name
      quiet()
      cleanup?.()
      cleanup = null
    }
    menu.classList.toggle('loading', on)
    $('waiting').hidden = !on
  }
  const intro = $('opening')
  const done = () => {
    intro.remove()
  }
  intro.onclick = done
  if (campus) done()
  else {
  const art = new Image()
  art.src = board(models[p.model])
  let n = 0
  Promise.allSettled(
    [art.decode(), document.fonts.ready].map((q) =>
      q.finally(() => {
        $('openingProgress')?.setAttribute('value', ++n)
      }),
    ),
  ).then(done)
  if (sessionStorage.apexBoot) done()
  sessionStorage.apexBoot = '1'
  }
  go(location.hash.startsWith('#join=') ? 'online' : 'home')
  save()
  return {
    busy,
    go,
    record(race) {
      profile.history.unshift({ car: models[p.model].short, track: activeTrack.name, time: race.lapStart })
      profile.history.length = Math.min(12, profile.history.length)
      save()
    },
  }
}
