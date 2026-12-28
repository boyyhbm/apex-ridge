// The three artboards share cut lettering, a 32-unit pictogram set and a 1920 × 1080 safe frame.
// This file has no DOM dependencies. atelier/proof.mjs also renders the artwork for print review.
import { routes } from './art/circuits.js'
const ink = '#191d20',
  red = '#e83f21',
  ivory = '#fffefa'
export const directions = {
  world: ['A', 'Гоночный парк', 'Маршрут по территории комплекса. Выберите здание на панораме.'],
  model: ['B', 'Рельеф', 'Архитектурный макет. Номера указателя связаны с объектами на столе.'],
  pits: [
    'C',
    'Из боксов',
    'Автомобиль в центре кадра. Дуга слева работает как селектор на приборной панели.',
  ],
}
export const sections = [
  ['drive', 'Заезд', 'Практика и одиночная гонка'],
  ['online', 'APEX GRID', 'Сетевые заезды и комнаты друзей'],
  ['studio', 'Гараж', 'Осмотр и выбор автомобиля'],
  ['circuits', 'Автодромы', 'Конфигурации трасс и рекорды круга'],
  ['cars', 'Коллекция', 'Каталог и сравнение автомобилей'],
]
export const keys = sections.map((a) => a[0])
const icons = {
  drive:
    '<path d="M5 29V4h23v17H5"/><path fill="currentColor" stroke="none" d="M5 4h6v6H5zm11.5 0h6v6h-6zm-5.7 5.7h5.8v5.7h-5.8zm11.5 0H28v5.7h-5.7zM5 15.4h6V21H5zm11.5 0h6V21h-6z"/>',
  online:
    '<path d="M9 10V4h14v9a7 7 0 0 1-14 0v-3M9 7H3v3q0 7 7 7M23 7h6v3q0 7-7 7m-6 3v5m-6 3h12m-9 0 3-3 3 3"/>',
  studio: '<path d="M3 27V10l13-6 13 6v17M7 27V13h18v14M7 17h18M7 21h18M7 25h18"/>',
  circuits:
    '<path d="M4 20 17 6c4-5 12 0 9 6l-3 6c-2 4 2 6 0 9-2 3-5 2-7-2l-1-2q-1-2-4 0l-3 2c-4 2-7-2-4-5ZM8 12l5 4"/>',
  cars: '<path d="M4 19l3-7 3-1h12l3 1 3 7v7h-4v-2H8v2H4v-7Zm1-1h22M4 15H2m26 0h2M8 21h2m12 0h2M10 6h12"/>',
  pilot: '<path d="M3 20v-3C3 0 27-1 29 16v8l-8 3H5l-2-4h14l4-7H4m11 1-2 6"/>',
  full: '<path d="M4 12V5h8m8 0h8v7m0 8v7h-8m-8 0H4v-7"/>',
  options:
    '<path d="M4 9h6m6 0h12M4 23h12m6 0h6"/><circle cx="13" cy="9" r="3.3"/><circle cx="19" cy="23" r="3.3"/>',
  sound: '<path d="M4 12h5l8-7v22l-8-7H4zM21 11q5 5 0 10m4-14q9 9 0 18"/>',
  mute: '<path d="M4 12h5l8-7v22l-8-7H4zM22 13l7 7m0-7-7 7"/>',
  left: '<path d="M5 16h22M14 7l-9 9 9 9"/>',
  next: '<path d="M5 16h22M18 7l9 9-9 9"/>',
}
const grp = (x, y, content, attr = '') => `<g transform="translate(${x} ${y})" ${attr}>${content}</g>`
const text = (x, y, s, size = 22, w = 600, anchor = 'start', spacing = 0, attrs = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${w}" text-anchor="${anchor}" letter-spacing="${spacing}" ${attrs}>${s}</text>`
const line = (x, y, w, h = 0, o = 0.32, z = 1) =>
  `<path d="M${x} ${y}l${w} ${h}" stroke="currentColor" stroke-width="${z}" opacity="${o}"/>`
const dot = (x, y, r, f, attrs = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${attrs}/>`
export const pic = (name, x, y, size, color = 'currentColor') =>
  grp(
    x - size / 2,
    y - size / 2,
    `<g color="${color}" transform="scale(${size / 32})" fill="none" stroke="currentColor" stroke-width="2.05" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</g>`,
  )
const ridge = `<path d="M0 39 36 0h12L38 39H26l6-20-18 20zm43 0L53 0h27Q96 0 91 14q-3 10-15 11l10 14H71L60 21l1-5h13q5 0 6-4 1-3-4-3H62l-8 30Z"/><path fill="${red}" d="M1 22 21 0h10L11 22Z"/>`
const letters =
  'M0 21 11 1h3l11 20M6 14h13M32 21V1h14c9 0 8 12 0 12H32M81 1H62v19h19M62 10h16M90 1l20 20m0-20L90 21M136 21V1h14c8 0 8 11 0 11h-14m12 0 8 9M167 1v20M179 1h10c15 0 15 19 0 19h-10zM232 5c-6-7-22-6-22 6s16 12 22 6v-6h-10M263 1h-19v19h19m-19-10h16'
export const signature = (x, y, s = 1) =>
  grp(
    x,
    y,
    `<g transform="scale(${s})">${ridge}<path transform="translate(113 9) skewX(-10) scale(1.02 1)" d="${letters}" fill="none" stroke="currentColor" stroke-width="3.6"/></g>`,
  )
const action = (
  cmd,
  x,
  y,
  w,
  h,
  body,
  label,
) => `<g data-action="${cmd}" role="button" aria-label="${label}" tabindex="0">
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" fill-opacity="0" class="hit"/>${body}</g>`
const tag = (x, y, s, width = 52) =>
  grp(
    x,
    y,
    `<rect x="0" y="-19" width="${width}" height="31" rx="4" fill="none" stroke="currentColor" stroke-opacity=".74" stroke-width="1.5"/>` +
      text(width / 2, 3, s, 17, 800, 'middle', 0),
  )
const id = (i) => '0' + (i + 1)
const defs = `<defs>
<linearGradient id="bay"><stop stop-color="#090e11" stop-opacity=".85"/><stop offset=".62" stop-color="#080c11" stop-opacity=".77"/><stop offset="1" stop-color="#0a111c" stop-opacity="0"/></linearGradient>
<linearGradient id="top" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#08111a" stop-opacity=".85"/><stop offset="1" stop-color="#0a111c" stop-opacity="0"/></linearGradient>
<linearGradient id="base" x1="0" y1="1" x2="0" y2="0"><stop stop-color="#080c11" stop-opacity=".98"/><stop offset=".42" stop-color="#080c11" stop-opacity=".78"/><stop offset="1" stop-color="#080c11" stop-opacity="0"/></linearGradient>
<linearGradient id="paper"><stop stop-color="#fbf5eb" stop-opacity=".7"/><stop offset="1" stop-color="#fcf5ee" stop-opacity="0"/></linearGradient>
<filter id="lift" x="-60%" y="-70%" width="220%" height="260%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="7"/></filter>
</defs>`
export function header(light, pilot, server, mute) {
  const toolbar =
    action(
      'status',
      -164,
      -30,
      322,
      60,
      dot(-136, 0, 5, server.color) +
        text(-119, 7, 'APEX GRID', 18, 800, 'start', 1.8) +
        line(5, -11, 0, 22, 0.55) +
        text(24, 7, server.text, 18, 700),
      'Проверить APEX GRID',
    ) +
    line(171, -16, 0, 32, 0.48) +
    action('pilot', 187, -30, 214, 60, pic('pilot', 220, 0, 31) + text(248, 7, pilot, 21, 700), 'Профиль') +
    [
      ['sound', mute ? 'mute' : 'sound', 'Звук меню'],
      ['options', 'options', 'Настройки игры'],
      ['full', 'full', 'Во весь экран'],
    ]
      .map(([cmd, p, label], i) => action(cmd, 412 + i * 68, -30, 60, 60, pic(p, 442 + i * 68, 0, 31), label))
      .join('')
  return (
    signature(77, 51, 0.84) +
    grp(1256, 67, (light ? '<path d="M-190-33h797v66h-797Z" fill="#fcf7ed" opacity=".96"/>' : '') + toolbar)
  )
}
export function world(f) {
  const nodes = [
    [1008, 423, 566],
    [1618, 222, 353],
    [449, 543, 681],
    [392, 263, 397],
    [1480, 648, 800],
  ]
  return sections
    .map(([k, label], i) => {
      const [x, y, z] = nodes[i],
        on = f === i,
        r = on ? 48 : 35,
        width = [116, 166, 126, 186, 182][i],
        gap = z - y
      const cap = grp(
        0,
        r + 8,
        `<path fill="${on ? ivory : '#11171c'}" d="M${-width / 2} 0h${width}v40h-${width}Z" opacity="${on ? 1 : 0.92}"/>` +
          text(0, 28, label, 22, 800, 'middle', 0, 'fill="' + (on ? ink : ivory) + '"'),
      )
      const art =
        dot(0, 6, r + 4, '#10151b', 'filter="url(#lift)" opacity=".55"') +
        dot(
          0,
          0,
          r,
          on ? red : '#151e26',
          'stroke="#fff" stroke-opacity="' + (on ? '1' : '.75') + '" stroke-width="' + (on ? 3 : 1.6) + '"',
        ) +
        (on ? dot(0, 0, r + 8, 'none', 'stroke="white" stroke-width="2"') : '') +
        pic(k, 0, 0, on ? 45 : 34) +
        cap
      return grp(
        x,
        y,
        line(0, r + 47, 0, gap - r - 47, 0.98, 2) +
          dot(0, gap, 5, ivory, 'stroke="#171719" stroke-width="1"') +
          `<ellipse cx="0" cy="${gap}" rx="16" ry="6" fill="none" stroke="white" stroke-width="1.6"/>` +
          action(k, -width / 2 - 9, -60, width + 18, 172, art, label),
      )
    })
    .join('')
}
export function model(f) {
  const nodes = [
    [1114, 180],
    [1524, 190],
    [1260, 405],
    [825, 232],
    [793, 545],
  ]
  return (
    text(79, 262, 'ПУТЕВОДИТЕЛЬ', 16, 800, 'start', 4) +
    line(80, 292, 393) +
    sections
      .map(([key, label], i) => {
        const on = f === i,
          color = on ? '#c83216' : ink,
          [x, y] = nodes[i]
        const entry =
          text(0, 6, id(i), 18, 700) +
          text(60, 12, label, 36, on ? 800 : 600, 'start', -1) +
          (on ? pic('next', 366, 0, 42) : '')
        const pin =
          dot(0, 0, 25, on ? red : ink, 'stroke="#fff9ef" stroke-width="2"') +
          text(0, 7, id(i), 18, 800, 'middle', 0, 'fill="white"')
        return (
          grp(
            79,
            337 + i * 92,
            line(0, 46, 393, 0, 0.26) +
              action(key, -12, -43, 421, 87, grp(0, 0, entry, `fill="${color}" color="${color}"`), label),
          ) +
          grp(
            x,
            y,
            `<path d="M0 24V72" stroke="${ink}" stroke-width="1.7"/>` +
              dot(0, 74, 5, ink, 'stroke="white"') +
              action(key, -34, -34, 68, 68, pin, label),
          )
        )
      })
      .join('')
  )
}
export function dialPoint(i, r) {
  const theta = (i - 2) * 0.295
  return [r * Math.cos(theta) - 295, 465 + r * Math.sin(theta)]
}
export function rail(f) {
  const curve = 'M' + Array.from({ length: 61 }, (_, i) => dialPoint(i / 15, 400).join(' ')).join('L')
  const rotary = '<path d="' + curve + '" stroke="#f8eee0" fill="none" stroke-width="1.5" opacity=".58"/>'
  return (
    rotary +
    sections
      .map(([key, label], i) => {
        const on = f === i,
          [x, y] = dialPoint(i, 400)
        const point = on
          ? dot(0, 0, 9, '#ff5532') + dot(0, 0, 15, 'none', 'stroke="white" stroke-width="2"')
          : dot(0, 0, 5, ivory)
        return grp(
          x,
          y,
          action(
            key,
            -21,
            -48,
            353,
            96,
            point +
              grp(
                0,
                0,
                pic(key, 62, 0, on ? 45 : 33) +
                  text(105, 10, label, on ? 32 : 25, on ? 800 : 600, 'start', -0.4),
                `opacity="${on ? 1 : 0.86}"`,
              ),
            label,
          ),
        )
      })
      .join('')
  )
}
export function metadata(f, look, track, car) {
  const [k, s, d] = sections[f],
    r = routes[track.id],
    info = track.name + '   ·   ' + car.name
  if (look === 'model')
    return text(79, 813, d, 21, 700) + text(79, 858, track.name, 23, 800) + text(79, 891, car.name, 19, 600)
  if (look === 'pits')
    return (
      text(81, 883, s, 42, 800, 'start', -1) +
      text(82, 928, d, 23, 600) +
      text(1836, 889, track.name, 24, 800, 'end') +
      text(1836, 927, car.name, 21, 600, 'end')
    )
  return grp(
    82,
    916,
    text(0, -10, s, 48, 800, 'start', -1.6) +
      text(1, 33, d, 24, 500) +
      (r
        ? `<path transform="translate(1280 -55) scale(.32)" d="${r.d}" stroke-width="7" stroke="currentColor" stroke-linejoin="round" fill="none"/>`
        : '') +
      line(1456, -46, 0, 77, 0.48) +
      text(1755, -12, track.name, 25, 800, 'end') +
      text(1755, 26, car.name, 21, 500, 'end'),
  )
}
export function controls({ back = 'Esc', ok = 'Enter', move = '← ↑ ↓ →', prev = 'Q / E' } = {}) {
  return (
    line(80, 984, 1758, 0, 0.48) +
    grp(
      80,
      1031,
      action(
        'back',
        -12,
        -28,
        226,
        52,
        tag(0, 0, back, 52) + text(68, 4, 'К сравнению', 19, 700),
        'К сравнению',
      ) +
        action(
          'switch',
          238,
          -28,
          280,
          52,
          tag(250, 0, prev, 88) + text(354, 4, 'Другой вид', 19, 700),
          'Следующий вариант',
        ) +
        tag(1340, 0, move, 104) +
        text(1460, 4, 'Раздел', 19, 700) +
        action(
          'confirm',
          1558,
          -28,
          210,
          52,
          tag(1580, 0, ok, 72) + text(1668, 4, 'Открыть', 19, 800),
          'Открыть раздел',
        ),
    )
  )
}
export function plate(
  look,
  {
    f = 0,
    pilot = 'Гость',
    server = { text: 'Проверка…', color: '#b8b8b8' },
    car,
    track,
    mute = false,
    hints,
    src,
    live = false,
  },
) {
  const light = look === 'model',
    fg = light ? ink : ivory
  const framing = light
    ? '<path d="M0 0h800v1080H0Z" fill="url(#paper)"/><path d="M0 952h1920v128H0Z" fill="#faf5ed" opacity=".96"/>'
    : '<rect width="1920" height="238" fill="url(#top)"/><rect width="1920" height="' +
      (look === 'pits' ? 323 : 352) +
      '" y="' +
      (look === 'pits' ? 757 : 728) +
      '" fill="url(#base)"/>'
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1920 1080" width="1920" height="1080" color="${fg}" fill="${fg}" font-family="Manrope" aria-label="APEX RIDGE · ${directions[look][1]}">
    ${defs}${live ? '' : `<image id="scene" width="1920" height="1080" preserveAspectRatio="xMidYMid slice" xlink:href="${src || 'art/' + look + '.webp'}"/>`}${framing}${look === 'pits' ? '<rect width="582" height="1080" fill="url(#bay)"/>' : ''}
    <g id="header">${header(light, pilot, server, mute)}</g>
    <g id="choices">${{ world, model, pits: rail }[look](f)}</g>
    <g id="details">${metadata(f, look, track, car)}</g>
    <g id="controls">${controls(hints)}</g></svg>`
}
