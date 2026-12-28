import { photos } from './credits.js'
import { routes } from '../art/circuits.js'
import { signature } from '../draw.js'
import { tracks } from '../../src/content/index.js'
import { listen, direction } from '../input.js'
const $ = (id) => document.getElementById(id)
$('brand').innerHTML = '<svg viewBox="0 0 386 42">' + signature(1, 1) + '</svg>'
const idx = () => photos.findIndex((p) => p.asset === location.hash.slice(1))
const route = (p) => tracks.find((t) => t.id === p.track)
let current,
  round = 0
for (const [i, p] of photos.entries()) {
  const b = document.createElement('button')
  b.textContent = p.asset === 'paddock' ? 'Пит-лейн Спа' : route(p).name
  b.onclick = () => load(i)
  $('selections').append(b)
}
async function load(i) {
  const n = ++round
  current = (i + photos.length) % photos.length
  const p = photos[current],
    t = route(p),
    r = routes[p.track]
  const img = new Image()
  img.id = 'photo'
  img.alt = p.caption + ' · ' + t.name
  img.src = p.asset + '.webp'
  $('feedback').textContent = 'Загрузка…'
  try {
    await img.decode()
  } catch {
    if (n === round) $('feedback').textContent = 'Ошибка загрузки. Выберите кадр повторно.'
    return
  }
  if (n !== round) return
  $('feedback').textContent = ''
  $('photo').replaceWith(img)
  $('image').href = img.src
  history.replaceState(null, '', '#' + p.asset)
  $('place').textContent = t.country + '  /  ' + t.location
  $('track').textContent = t.name
  $('path').setAttribute('d', r.d)
  const { x, y } = $('path').getPointAtLength(0)
  $('finish').setAttribute('cx', x)
  $('finish').setAttribute('cy', y)
  $('features').textContent =
    t.layouts[0].name +
    '   ·   ' +
    (r.m / 1000).toFixed(3).replace('.', ',') +
    ' км   ·   ' +
    t.corners +
    ' поворотов'
  $('caption').textContent = p.caption
  const link = (url, word) => '<a target="_blank" rel="noopener" href="' + url + '">' + word + '</a>'
  $('credit').innerHTML =
    link('https://commons.wikimedia.org/wiki/File:' + p.file, p.subject) +
    '<br>© ' +
    link(p.source, p.author) +
    ' · ' +
    p.date +
    '<br>' +
    link(p.terms, p.license) +
    ' · Копия в WebP, 2880 × 1920'
  Array.from($('selections').children).forEach((b, j) => b.setAttribute('aria-pressed', j === current))
}
$('prev').onclick = () => load(current - 1)
$('next').onclick = () => load(current + 1)
listen(
  (key, type) => {
    if (key === 'Escape') location.href = '../report.html'
    else if (direction(key) >= 0 || key === 'next' || key === 'prev')
      load(current + ([0, 3].includes(direction(key)) || key === 'prev' ? -1 : 1))
    else if (type !== 'key' && key === 'Enter') $('image').click()
    else return false
    return true
  },
  () => false,
)
load(Math.max(0, idx()))
