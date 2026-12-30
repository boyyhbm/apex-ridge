import { views } from './cameras.js'
const e = (id) => document.getElementById(id)
const labels = { r: 'WebGL Reference', b: 'Blender Cycles', t: 'WebGL Realtime' }
const comments = [
  'Бокс 04. Смотрите на линии ламп в боковом стекле и нижнюю кромку двери. Уровень отражений остался разным для двух моделей стекла.',
  'Проём ворот. Сравните яркость пола и переход от света мастерской к дневному свету. У карт интерьера направление света зафиксировано.',
  'Выезд. Проверьте тень в месте стыка плитки с наружным покрытием. Кузов переключается с внутреннего источника отражений на внешний.',
  'Солнце. В Realtime капот отражает светлое небо. В Reference его затемняют кроны. Сравните с Cycles, где тени под бампером глубже.',
  'Лес. Важно, насколько читается тёмное колесо на фоне арки и как меняется насыщенность листвы.',
  'Асфальт. Микрорельеф в Cycles частично теряется при подавлении шума. В браузере карты смешиваются с резиновым накатом в шейдере.',
  'Поребрик. Секции приподняты, кромки имеют поперечный скос. Хорошо видны различия шероховатости и износа.',
  'Отбойник. Сравните канавки стальных листов и линии сетки. Мелкие ячейки всё ещё чувствительны к углу наблюдения.',
  'Подлесок. В Cycles ветви затеняют нижний ярус гораздо сильнее. В WebGL у корней не хватает контактных теней и заметны плоские ветви.',
  'Откос. У ближней скалы есть объём. Цвет и переход к лесной подстилке в рендерерах различаются.',
  'Панорама. Сравните плотность древостоя, границы посадок и перспективу. В браузере дальние посадки отсекаются по расстоянию.',
  'Высота 50 м. Здесь проще заметить повторяемость крон и границы покрытия. Рельеф адаптирован из данных SPW.',
  'Место водителя. Сравните видимость через стекло. Приборы выставочной модели не выводят телеметрию.',
  'Преследование. Обратите внимание на контакт шин с дорогой и освещение нижней части бампера.',
  'Поворот. Сравните читаемость автомобиля в свету и в тени. Линии ограждения и кромки поребрика показывают разницу сглаживания.',
  'Возвращение. Машина развёрнута для осмотра. Сравните освещённость потолка в глубине бокса и равномерность покрытия у въезда.',
]
const buttons = [...document.querySelectorAll('button[data-pair]')]
let pair = 'br'
const choices = e('views')
for (const [i, v] of views.entries())
  choices.add(new Option(String(i + 1).padStart(2, '0') + ' · ' + v.label, i + 1))
choices.value = String(Math.max(1, Math.min(16, parseInt(location.hash.slice(1)) || 1)))
let counts
function counters() {
  if (!counts) return
  e('counts').replaceChildren()
  for (const key of ['r', 't']) {
    const row = e('counts').insertRow(),
      v = counts[key][choices.value]
    row.insertCell().textContent = labels[key]
    for (const n of [
      v.triangles.vehicle,
      v.triangles.environment,
      v.submitted,
      v.calls,
      v.texturesMiB,
      v.buffersMiB,
    ]) {
      row.insertCell().textContent = n.toLocaleString('ru')
    }
  }
  e('cost').hidden = false
}
fetch('cost.json')
  .then((res) => res.json())
  .then((data) => {
    counts = data
    counters()
  })
  .catch(() => {
    e('cost').hidden = true
  })
function refresh() {
  counters()
  const n = choices.value
  history.replaceState(null, '', '#' + n)
  e('go').href = './?view=' + n + '&mode=' + (pair === 'bt' ? 'realtime' : 'reference')
  e('note').textContent = comments[n - 1]
  for (const b of buttons) {
    b.classList.toggle('active', b.dataset.pair === pair)
    b.setAttribute('aria-pressed', String(b.dataset.pair === pair))
  }
  for (const [i, k] of [...pair].entries()) {
    const link = e(i ? 'b' : 'a'),
      img = e(i ? 'right' : 'left')
    link.textContent = labels[k] + ' · PNG ↗'
    img.alt = labels[k] + ' · ' + views[n - 1].label
    img.src = link.href = 'views/' + k + n.padStart(2, '0') + '.png'
  }
}
e('cut').oninput = () => document.querySelector('figure').style.setProperty('--cut', e('cut').value + '%')
choices.onchange = refresh
for (const button of buttons)
  button.onclick = () => {
    pair = button.dataset.pair
    refresh()
  }
refresh()
