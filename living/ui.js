import { signature, pic } from '../atelier/draw.js'
import { icon } from '../src/icons.js'
import { routes } from '../atelier/art/circuits.js'
import { vehicles, tracks } from '../src/content/index.js'
import { prefs, load } from '../atelier/services.js'
import { park, times, quality } from './registry.js'

export const $ = (id) => document.getElementById(id)
const glyph = (k) => '<svg aria-hidden="true" viewBox="0 0 32 32">' + pic(k, 16, 16, 30) + '</svg>'
const tool = (id, title, svg, hint = '') =>
  '<button id="pk-' + id + '" title="' + title + '" aria-label="' + title + '">' + svg + hint + '</button>'
const logo = '<svg class="pk-logo" aria-label="APEX RIDGE" viewBox="0 0 388 41">' + signature(1, 1) + '</svg>'
const sliders = { environment: 'Окружение', music: 'Музыка', effects: 'Отклик' }
const bar = (id, label, v) =>
  '<label>' +
  label +
  '<input id="pk-' +
  id +
  '" type="range" min="0" max="100" step="5" value="' +
  v +
  '"><output>' +
  v +
  '</output></label>'
export function plate(root, opt, audio) {
  root.innerHTML = `
 <div id="pk-world"></div>
 <div class="pk-overlay">
 <div class="pk-top">${logo}<nav aria-label="Инструменты парка">
 ${tool('grid', 'Сетевые заезды', '<i></i><b>APEX GRID</b>', '<small>Проверка…</small>')}
 ${tool('pilot', 'Профиль', glyph('pilot'), '<span></span>')}
 ${tool('time', 'Время суток', icon('sun'), '<span></span>')}
 ${tool('mix', 'Графика парка и звук · M', glyph('sound'))}
 ${tool('controls', 'Настройка управления', icon('wheel'))}
 ${tool('setup', 'Настройки игры', glyph('options'))}
 ${tool('full', 'Во весь экран · F', glyph('full'))}</nav></div>
 <svg id="pk-leads" aria-hidden="true">${park.map((s) => `<g id="lead-${s.id}"><path/><ellipse rx="9" ry="3.6"/><circle r="2.1"/></g>`).join('')}</svg>
 <nav id="pk-pins" aria-label="Пространства гоночного парка">${park.map((s) => `<button data-space="${s.id}" aria-label="${s.title}" id="pin-${s.id}"><i>${glyph(s.id === 'settings' ? 'options' : s.id)}</i><b>${s.title}</b><u></u></button>`).join('')}</nav>
 <div class="pk-bottom">
 <div class="pk-story"><div aria-live="polite"><span id="pk-zone"></span><strong id="pk-title"></strong><small id="pk-sub"></small></div>
 <div id="pk-pass"><svg viewBox="0 0 385 280"><path stroke="currentColor" fill="none" stroke-width="8" stroke-linejoin="round"/></svg><div><b></b><small></small></div></div></div>
 <div class="pk-line" id="pk-hints"></div></div></div>
 <div id="pk-load">${logo}<div class="load-track"><svg viewBox="0 0 385 280"><path stroke="currentColor" fill="none" stroke-width="4"/></svg></div>
 <div class="load-stage"><span id="pk-task">APEX MOTORSPORT PARK</span><progress value="0" max="100"></progress></div>
 <nav aria-label="Быстрый переход"><button id="pk-load-go">Заезд</button><button id="pk-load-grid">APEX GRID</button></nav></div>
 <div id="pk-veil"></div>
 <section id="pk-panel" aria-label="Оформление парка" hidden>
 <div><b>Гоночный парк</b><button aria-label="Закрыть" id="pk-close">${icon('close')}</button></div>
 <label>Свет<select id="pk-light">${times.map((t) => '<option>' + t + '</option>').join('')}</select></label>
 <label>Качество<select id="pk-level">${quality.map((q) => '<option>' + q.label + '</option>').join('')}<option>ECO</option><option>Авто</option><option>Свой</option></select></label>
 <small id="pk-result"></small>
 <fieldset id="pk-custom" hidden>
 <label>Детализация<select id="pk-detail">${quality.map(q=>'<option>'+q.label+'</option>').join('')}</select></label>
 <label>Масштаб 3D<select id="pk-scale">${[.6,.75,.9,1].map(s=>'<option value="'+s+'">'+100*s+'%</option>').join('')}</select></label>
 <label>Тени<select id="pk-shadows">${[512,1024,2048,4096].map(s=>'<option>'+s+'</option>').join('')}</select></label>
 <label>Адаптация 3D<input id="pk-dynamic" type="checkbox"></label>
 </fieldset>
 <label>Частота меню<select id="pk-fps"><option value="">По профилю</option>${[30,60,90,120].map(s=>'<option value="'+s+'">'+s+' FPS</option>').join('')}<option value="0">Без лимита</option></select></label>
 <label>Экономия заряда<input type="checkbox" id="pk-battery"></label>
 <label>Быстрые переходы<input type="checkbox" id="pk-fast"></label>
 <div><b>Звук</b><small id="pk-muted"></small></div>
 ${Object.entries(sliders)
   .map(([k, l]) => bar(k, l, audio.mix[k]))
   .join('')}
 <a href="?meter" target="_blank" rel="noopener">Диагностика графики ↗</a>
 <a href="living/credits.txt" target="_blank" rel="noopener">APEX RIDGE · 2.0 RC 3 &nbsp; / &nbsp; Авторы ↗</a></section>
 <div id="pk-notice" hidden></div>
 <button id="pk-reveal" hidden>Вернуть меню</button>`
  $('pk-level').selectedIndex = ({eco:5,auto:6,custom:7})[opt.mode]??opt.quality
  $('pk-custom').hidden=opt.mode!=='custom'
  $('pk-detail').selectedIndex=opt.quality
  for(const name of ['scale','shadows','fps']) $('pk-'+name).value=opt[name]??''
  for(const name of ['dynamic','battery']) $('pk-'+name).checked=opt[name]
  $('pk-light').selectedIndex = opt.time
  $('pk-fast').checked = opt.fast
  for (const k in sliders)
    $('pk-' + k).oninput = (e) => {
      audio.set(k, +e.target.value)
      e.target.nextElementSibling.value = e.target.value
    }
  $('pk-full').hidden = !document.fullscreenEnabled
}
export function passport() {
  const p = prefs(),
    car = vehicles[p.model] || vehicles[0],
    track = tracks.find((t) => t.id === p.track) || tracks[0]
  $('pk-pass')
    .querySelector('path')
    .setAttribute('d', routes[track.id]?.d || '')
  $('pk-load').querySelector('.load-track path').setAttribute('d',routes[track.id]?.d || '')
  $('pk-pass').querySelector('b').textContent = track.name
  $('pk-pass').querySelector('small').textContent = car.name
  $('pk-pilot').querySelector('span').textContent =
    p.pilot?.name === 'Пилот' ? 'Гость' : p.pilot?.name || 'Гость'
  $('pk-muted').textContent = p.sound === false ? 'Звук в игре выключен' : ''
}
// A Windows Xbox ID also contains "Wireless Controller". Only use the
// unbranded name for a legacy DualShock when it is the entire device ID.
export function padStyle(id) {
  return /sony|dualsense|dualshock|playstation|054c|^wireless controller$/i.test(id) ? 'ps' : 'pad'
}
const keys = {
  key: ['← ↑ ↓ →', 'Пробел', 'Q / E', 'Enter', 'Esc', 'Мышь'],
  pad: ['D-pad', 'X', 'LB / RB', 'A', 'B', 'RS'],
  ps: ['D-pad', '□', 'L1 / R1', '×', '○', 'RS'],
  touch: ['‹  ›', '＋', '‹ / ›', '→', '↩', 'Свайп'],
}
export function hints(device, close, detailView=false) {
  const [ar, z, bump, ok, b, cam] = keys[device]
  const k = (id, b, text) => '<button data-pk="' + id + '"><kbd>' + b + '</kbd>' + text + '</button>'
  $('pk-hints').innerHTML =
    k('move', close ? bump : ar, 'Раздел') +
    k('look', cam, 'Камера') +
    k('zoom', z, detailView ? 'Панорама' : close ? 'Осмотр' : 'Ближе') +
    k('reset', b, 'Назад') +
    k('enter', ok, 'Открыть')
}
