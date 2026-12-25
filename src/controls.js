import { devices, identifyDevice, profile, curve, InputManager } from './input.js'
const $ = (id) => document.getElementById(id)
const labels = { auto: 'Авто', keyboard: 'Клавиатура', gamepad: 'Геймпад', wheel: 'Руль', touch: 'Экран' }
const settings = {
  sensitivity: ['Чувствительность', 0.55, 1.5, 0.05],
  speed: ['Скорость поворота', 0.8, 10, 0.1],
  returnSpeed: ['Скорость возврата', 1, 12, 0.1],
  speedSensitivity: ['Влияние скорости', 0.5, 1.6, 0.05],
  gasRise: ['Нарастание газа', 1, 9, 0.05],
  brakeRise: ['Нарастание тормоза', 2, 14, 0.1],
  dead: ['Мёртвая зона руля', 0, 0.28, 0.001],
  pedalDead: ['Мёртвая зона педалей', 0, 0.25, 0.005],
  gamma: ['Гамма отклика', 0.7, 2.5, 0.05],
  travel: ['Оборот от упора до упора, °', 180, 1440, 10],
}
const bindingNames = {
  gas: 'Газ',
  brake: 'Тормоз',
  hand: 'Ручник',
  reverse: 'Задний ход',
  up: 'Передача +',
  down: 'Передача −',
  clutch: 'Сцепление',
}
const check = (id, title, on) =>
  '<label class="toggle"><span>' +
  title +
  '</span><input id="' +
  id +
  '" type="checkbox" ' +
  (on ? 'checked' : '') +
  '></label>'
const options = (values, current) =>
  Object.entries(values)
    .map(
      ([k, name]) =>
        '<option value="' + k + '" ' + (k === current ? 'selected' : '') + '>' + name + '</option>',
    )
    .join('')
export function controlsView(prefs, save, show, help, button, row) {
  const brain = new InputManager()
  const selected = prefs.device || 'auto'
  const kind = selected === 'auto' ? prefs.editProfile || 'keyboard' : selected
  const usb = devices().find(
    (pad) =>
      identifyDevice(pad) === kind ||
      (kind === 'wheel' && prefs.wheel?.left.key.startsWith(JSON.stringify([pad.id]).slice(0, -1) + ',')),
  )
  const deviceKey = usb ? JSON.stringify([kind, usb.id]) : null
  const p = profile(prefs, kind, usb?.id)
  const params = Object.keys(settings).filter((k) => k in p)
  const aids = [
    ['assist', 'Помощь рулём · меньше угол'],
    ['stability', 'Стабилизация ESC'],
    ['abs', 'Антиблокировка ABS'],
    ['tc', 'Контроль тяги TC'],
    ['autoClutch', 'Автосцепление'],
    ['autoGear', 'Автокоробка'],
  ]
  const toggled = (k) =>
    k === 'autoGear' ? !prefs.manual : k === 'stability' ? (prefs.stability ?? kind !== 'wheel') : prefs[k]
  const bindings = p.buttons ? Object.keys(p.buttons) : []
  const caption =
    kind === 'wheel'
      ? 'Укажите такой же угол, как в драйвере руля. Педали калибруются от свободного положения до упора.'
      : kind === 'gamepad'
        ? 'Левый стик и курки. Номера кнопок приведены по Gamepad API.'
        : 'Для проверки нажмите W, A, S, D или стрелки. Скорости указаны в долях полного хода за секунду.'
  const html =
    '<div id="inputGrid"><section>' +
    row('Устройство', '<select id="device">' + options(labels, selected) + '</select>') +
    (selected === 'auto'
      ? row(
          'Настроить профиль',
          '<select id="editProfile">' +
            options(Object.fromEntries(Object.entries(labels).slice(1)), kind) +
            '</select>',
        )
      : '') +
    '<div id="scope"><canvas id="response" width="520" height="174"></canvas><div id="activeDevice"></div>' +
    ['Руль', 'Газ', 'Тормоз']
      .map(
        (name, i) =>
          '<label>' +
          name +
          '<progress max="1" id="axis' +
          i +
          '"></progress><output id="pc' +
          i +
          '"></output></label>',
      )
      .join('') +
    '</div><p id="usb"></p><p>' +
    caption +
    '</p>' +
    button('calibrate', 'Калибровка руля и педалей', true) +
    (prefs.wheel ? button('forget', 'Удалить привязки рулей', true) : '') +
    '<details><summary>Клавиши и источники</summary>' +
    help +
    '</details></section><section><div class="settingLabel">' +
    labels[kind] +
    (usb ? ' · USB-профиль</div>' : ' · профиль</div>') +
    params
      .map((k) => {
        const [title, min, max, step] = settings[k]
        return (
          '<label class="tune">' +
          title +
          '<output id="n' +
          k +
          '">' +
          p[k] +
          '</output><input type="range" min="' +
          min +
          '" max="' +
          max +
          '" step="' +
          step +
          '" value="' +
          p[k] +
          '" id="p' +
          k +
          '"></label>'
        )
      })
      .join('') +
    (kind === 'wheel'
      ? check('invert', 'Инверсия руля', p.invert)
      : kind === 'gamepad'
        ? check('rumble', 'Вибрация геймпада', p.rumble)
        : '') +
    (bindings.length
      ? '<details><summary>Назначение кнопок</summary>' +
        bindings
          .map((k) =>
            row(
              bindingNames[k],
              '<select id="b' +
                k +
                '">' +
                options(
                  Object.fromEntries([[-1, 'Откл.'], ...Array.from({ length: 48 }, (_, i) => [i, 'B' + i])]),
                  String(p.buttons[k]),
                ) +
                '</select>',
            ),
          )
          .join('') +
        '</details>'
      : '') +
    '<details><summary>Помощники и трансмиссия</summary>' +
    aids.map(([key, title]) => check('aid' + key, title, toggled(key))).join('') +
    '<p>Сцепление вручную · левый Shift или назначенная кнопка. Передачи · Q / E.</p></details>' +
    button('resetProfile', 'Сбросить профиль', true) +
    '</section></div>'
  const wire = () => {
    const refresh = () => {
      save()
      show()
    }
    for (const id of ['device', 'editProfile'])
      if ($(id))
        $(id).onchange = (e) => {
          prefs[id] = e.target.value
          refresh()
        }
    const persist = () => {
      if (deviceKey) prefs.hardwareProfiles = { ...prefs.hardwareProfiles, [deviceKey]: p }
      else prefs.profiles = { ...prefs.profiles, [kind]: p }
      save()
    }
    for (const k of params)
      $('p' + k).oninput = (e) => {
        p[k] = +e.target.value
        $('n' + k).textContent = p[k]
        persist()
      }
    for (const k of bindings)
      $('b' + k).onchange = (e) => {
        p.buttons = { ...p.buttons, [k]: +e.target.value }
        persist()
      }
    for (const [key] of aids)
      $('aid' + key).onchange = (e) => {
        if (key === 'autoGear') prefs.manual = !e.target.checked
        else prefs[key] = e.target.checked
        save()
      }
    for (const k of ['rumble', 'invert'])
      if ($(k))
        $(k).onchange = (e) => {
          p[k] = e.target.checked
          persist()
        }
    $('resetProfile').onclick = () => {
      if (deviceKey && prefs.hardwareProfiles) delete prefs.hardwareProfiles[deviceKey]
      else if (prefs.profiles) delete prefs.profiles[kind]
      refresh()
    }
    const panel = $('inputGrid')
    panel.tabIndex = -1
    panel.focus({ preventScroll: true })
    const receive = (e) => {
      if (e.target.matches('input,select') || !/^Key[WASD]$|^Arrow/.test(e.code)) return
      e.preventDefault()
      brain.keyboard.keys[e.type === 'keydown' ? 'add' : 'delete'](e.code)
    }
    panel.onkeydown = panel.onkeyup = receive
    panel.onfocusout = () => brain.keyboard.reset()
    const ctx = $('response').getContext('2d')
    return () => {
      const pads = devices()
      let u
      for (let n = 0; n < 6; n++) u = brain.tick(prefs, { model: prefs.model, v: 0 }, 1 / 120, pads)
      $('activeDevice').textContent =
        labels[u.kind] + ' · ' + Math.round(((u.roadAngle * 180) / Math.PI) * 10) / 10 + '°'
      $('usb').textContent =
        pads
          .map(
            (p) =>
              p.id +
              ' · ' +
              (labels[identifyDevice(p)] || 'USB') +
              ' · ' +
              p.axes.map((a, i) => 'A' + i + ' ' + a.toFixed(2)).join('  ') +
              ' ' +
              p.buttons.map((b, i) => (b.value > 0.1 ? 'B' + i : '')).join(''),
          )
          .join(' / ') || 'USB · нажмите кнопку на контроллере для обнаружения'
      ;[u.steer, u.gas, u.brake].forEach((v, i) => {
        $('axis' + i).value = i ? v : (v + 1) / 2
        $('pc' + i).textContent = Math.round(100 * v) + '%'
      })
      ctx.clearRect(0, 0, 520, 174)
      ctx.lineWidth = 3
      ctx.strokeStyle = '#56616c'
      ctx.beginPath()
      ctx.moveTo(15, 9)
      ctx.lineTo(15, 160)
      ctx.lineTo(263, 160)
      ctx.stroke()
      ctx.strokeStyle = '#7ae5bf'
      ctx.beginPath()
      for (let i = 0; i <= 240; i++) ctx.lineTo(i + 16, 158 - 142 * curve(i / 240, p))
      ctx.stroke()
      ctx.save()
      ctx.translate(397, 85)
      ctx.rotate(u.roadAngle * models[prefs.model].lock)
      ctx.strokeStyle = '#e3e7ed'
      ctx.lineWidth = 10
      ctx.beginPath()
      ctx.arc(0, 0, 62, 0, 2 * Math.PI)
      ctx.moveTo(-60, 0)
      ctx.lineTo(60, 0)
      ctx.moveTo(0, 0)
      ctx.lineTo(0, 60)
      ctx.stroke()
      ctx.strokeStyle = '#ff5444'
      ctx.beginPath()
      ctx.moveTo(0, -54)
      ctx.lineTo(0, -70)
      ctx.stroke()
      ctx.restore()
    }
  }
  return { html, wire }
}
import { models } from './models.js'
