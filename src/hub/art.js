import { assetURL } from '../asset-url.js'
import { icon } from '../icons.js'
const paths = {
  drive:
    '<path fill="currentColor" stroke="none" d="M5 5h4v4H5zm8 0h4v4h-4zM9 9h4v4H9zm8 0h4v4h-4zM5 13h4v4H5zm8 0h4v4h-4z"/><path d="M4 22V4h18v13H4"/>',
  online: '<path d="M2 19h20M6 3H3v8h5v5h8v-5h5V3h-3M8 3h8v5l-4 3-4-3zM12 11v5"/>',
  studio: '<path d="M2 21V7l10-4 10 4v14M5 21V10h14v11m-14-7h14m-14 3.5h14"/>',
  circuits:
    '<path d="M16 3 3.5 10c-3 2-1 6 2 5l4-1q2-.5 3 1l2 5c1 2 5 1 5-2l-1-6q0-2 2-3c4-3 1-9-4-6Z"/><path d="m8 6 2 4"/>',
  cars: '<path d="M2 7h20M5 4h14M3 19V9.5h18V19zM7 16h10l-1.5-3h-7z"/>',
}
export const pict = (k) =>
  paths[k]
    ? '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.55">' +
      paths[k] +
      '</svg>'
    : icon(k)
const artURL = (file) => new URL(assetURL(file), document.baseURI).href
export const board = (v) => artURL(v.portrait || v.cover)
export const concept =
  { world: 'world', editorial: 'editorial', hq: 'hq' }[new URLSearchParams(location.search).get('concept')] ||
  'hq'
export const picture = (file) => 'url("' + artURL(file) + '")'
export function headquarters(stage, menu, tabs, car, track, go, garage) {
  const details = {
    drive: [track.name, track.layouts[0].name + ' · ' + (track.length / 1000).toFixed(3) + ' км'],
    online: ['APEX GRID', 'Практика, спринт и гонка по кругам'],
    studio: [car.manufacturer, 'Осмотр автомобиля · 360°'],
    circuits: ['Автодромы', 'Конфигурации и рекорды круга'],
    cars: ['Коллекция', 'Характеристики и сравнение'],
  }
  const name = car.name.replace(car.manufacturer + ' ', '')
  menu.dataset.concept = concept
  stage.innerHTML =
    '<div class="identity"><div class="maker">' +
    car.manufacturer +
    '</div><h1>' +
    name +
    '</h1><p>' +
    car.maximumKW +
    ' кВт <i></i> ' +
    car.drivetrain +
    ' <i></i> ' +
    car.mass +
    ' кг</p></div><div class="selection"><div class="context" aria-live="polite"></div><nav class="dock" aria-label="Главное меню">' +
    tabs
      .map(
        ([k, a, b]) =>
          '<button id="' +
          k +
          '" data-route="' +
          k +
          '">' +
          pict(k) +
          '<span><b>' +
          b +
          '</b><small>' +
          a +
          '</small></span></button>',
      )
      .join('') +
    '</nav></div><div class="rotateCar"></div>'
  stage.querySelector('.rotateCar').append(garage)
  const buttons = [...stage.querySelectorAll('[data-route]')]
  function focus(button) {
    const [label, caption] = details[button.id]
    if (button.classList.contains('lit')) return
    for (const el of buttons) el.classList.toggle('lit', el === button)
    menu.dataset.point = button.id
    stage.querySelector('.context').innerHTML = '<b>' + label + '</b><span>' + caption + '</span>'
  }
  for (const b of buttons) {
    b.onfocus = b.onpointerenter = () => focus(b)
    b.onclick = () => go(b.id)
  }
  stage.querySelector('.dock').onpointerleave = () =>
    focus(buttons.find((el) => el === document.activeElement) || buttons[0])
  focus(buttons[0])
}
