const $ = (id) => document.getElementById(id)
const root = 'proofs/v7/'
const pictures = {
  0: 'https://www.porsche-leipzig.com/fileadmin/_processed_/a/d/csm_csm_KV_Event_81c9e0de8a_74c1f46daf.jpg',
  7: 'https://www.porsche-leipzig.com/fileadmin/_processed_/b/2/csm_Porsche-Track-Experience_Precision_PorscheLeipzig_170922_2498c_b6e3670f27.jpg',
  10: 'https://www.porsche-leipzig.com/fileadmin/_processed_/b/3/csm_Startseite_B2B_3890a9b87f.jpg',
  12: 'https://www.porsche-leipzig.com/fileadmin/_processed_/f/3/csm_Porsche-Leipzig-Schnellladepark_ca80e2dae1.jpg',
  13: 'https://www.porsche-leipzig.com/fileadmin/_processed_/0/9/csm_Porsche-Leipzig-Newsletter_006b1283fb.jpg',
  18: 'https://www.redbullring.com/en/wp-content/uploads/sites/1/2025/09/Red-Bull-Ring-Fahrerlebnisse-Porsche-Cayman-S-scaled.jpg',
  20: 'https://www.spa-francorchamps.be/assets/cache/a52f8eca-f70a-404e-8635-86a97a34a715/getasset-r8.jpg',
  22: 'https://www.spa-francorchamps.be/assets/cache/5470fa52-b9bc-4537-b485-d6b9a99abc38/image.jpg',
}
const shots = [
  [
    'Главная панорама',
    22,
    'Вместо сплошной стены хвои за трибуной открылась долина. Положение зон и управление сохранены.',
    'Сопоставьте линию гор и масштаб переднего плана с иллюстрацией A. Статус GRID отражает условия съёмки.',
  ],
  [
    'Дневной облёт без интерфейса',
    13,
    'Новые ряды склонов, просвет между лесистыми отрогами и воздушная перспектива.',
    'Обратите внимание на кромки посадок и плоскую площадку под зданиями.',
  ],
  [
    'Центральный павильон',
    13,
    'Появились входные группы, лестницы, профили, этажи, светильники и выставочные платформы.',
    'На изгибе стекла одна точка отражения на весь двор даёт ошибку перспективы.',
  ],
  [
    'Гараж',
    7,
    'Вместо одинакового инвентаря в боксах стоят подъёмники, компрессоры и шины. Изменены материалы фасада.',
    'Сравните конструкцию кровли и промышленные полы. Движение ворот остаётся условным.',
  ],
  [
    'Внутри бокса',
    7,
    'Отдельная сетка для машины на ближней дистанции. Подсветка рабочих зон влияет на пол и кузов.',
    'У стёкол упрощена оптика. На стенде инструменты ещё читаются как условные формы.',
  ],
  [
    'Автодром',
    20,
    'Вдоль дуги трассы появились следы торможения, решётки водоотвода и защитное ограждение.',
    'Тёмные полосы наката прерываются регулярно, износ асфальта пока недостаточно разнообразен.',
  ],
  [
    'Трибуны',
    18,
    'Секции получили отдельные кресла с профилированной спинкой, ступени, поручни и буквы секторов.',
    'Проверьте тонкие перила и ряды на расстоянии. Вдали остаётся объединённая геометрия.',
  ],
  [
    'APEX GRID',
    0,
    'Корпус башни виден на фоне склонов разной высоты. Фасады получают отражения комплекса.',
    'Цилиндрическая часть башни отражает окружение из двора. Для неё нужен отдельный захват.',
  ],
  [
    'Автомобильная галерея',
    10,
    'Реальные сетки машин с раздельными материалами, световые линии и захват окружения у входа.',
    'Издалека видны повторения ливрей, на ближнем плане салон и оптика ещё упрощены.',
  ],
  [
    'Парковка',
    12,
    'Освобождены проезд и полоса безопасности, добавлены стопоры, фонари и озеленение.',
    'У травы и покрытия ещё слишком ровная граница. Сравните с масштабом автомобилей.',
  ],
  [
    'Лес и долина',
    22,
    'Плотность леса зависит от высоты, уклона, влажности и профиля долины. Рельеф продолжается более двух километров.',
    'Посмотрите на контур дальних вершин. Силуэты крон повторяются, сложной эрозии скал ещё нет.',
  ],
  [
    'План комплекса',
    22,
    'Вид сверху показывает расположение зданий, схему подъездов и реальные интервалы посадок.',
    'Под этим углом особенно заметны плоскости дальней растительности и регулярность дорожной сети.',
  ],
  [
    'Западный склон',
    22,
    'Боковой вид показывает параллакс гор и разные планы за зданиями.',
    'Сравните плотность ближней и дальней посадки за границей комплекса.',
  ],
  [
    'Закат',
    0,
    'Направление солнца, подсветка помещений и локальные отражения перестраиваются вместе.',
    'Проверьте контраст в тени зданий. Прямой свет рассчитывается от одного солнца.',
  ],
  [
    'Ночной режим',
    0,
    'Активны световые ряды в мастерской и залах. Рядом с фонарями остаются световые пятна.',
    'Часть уличных светильников использует маски на земле. Полного расчёта многократных отражений нет.',
  ],
]
const modes = ['До / после', 'Только beta.7', 'Концепт A', 'Cycles', 'Свет', 'Облёт', 'К боксам']
const codes = ['compare', 'after', 'art', 'cycles', 'light', 'flight', 'service']
const make = (id, name, fn) => {
  const el = document.createElement('button')
  el.textContent = name
  el.onclick = fn
  $(id).append(el)
}
let current = 1,
  mode = 0,
  experiment = 0
const nav = document.querySelector('nav'),
  video = document.querySelector('video')
nav.id = 'cameras'
const pad = (n) => String(n).padStart(2, '0')
const tests = ['Двор · A / B', 'Двор · B / C', 'Бокс · A / B', 'Бокс · B / C']
modes.forEach((s, i) => make('modes', s, () => show(i, i === 4 ? 0 : current)))
function align() {
  const v = Number($('slider').value)
  $('mask').style.clipPath = 'inset(0 ' + (100 - v) + '% 0 0)'
  $('rule').style.left = v + '%'
}
$('slider').oninput = align
function pressed(parent, num) {
  Array.from(parent.children).forEach((el, i) => {
    el.setAttribute('aria-pressed', String(i === num))
    if (i === num)
      parent.scrollLeft = el.offsetLeft - parent.offsetLeft - parent.clientWidth / 2 + el.clientWidth / 2
  })
}
function show(m, i) {
  mode = m
  if (mode === 4) experiment = (i + tests.length) % tests.length
  else if (mode < 2) current = (i + shots.length) % shots.length
  else if (mode === 2) current = 0
  else if (mode === 3) current = 2
  const split = m !== 1 && m < 5,
    film = m > 4
  const active = m === 4 ? experiment : current
  const [title, photo, changes, limits] = shots[current]
  const n = pad(current + 1)
  let left = 'before' + n + '.webp',
    right = 'after' + n + '.webp'
  let a = 'beta.6',
    b = 'beta.7'
  let note = changes,
    issue = limits,
    category = 'Chromium · High · 1920 × 1080'
  let label = title,
    ref = photo
  if (m === 2) {
    left = '../../../atelier/proofs/live-world.webp'
    a = 'Иллюстрация A'
    note = 'Слева утверждённая художественная иллюстрация. Справа интерактивный парк в браузере.'
    issue =
      'Оцените соотношение двора, трассы, гор и леса. Композиции различаются, пиксельное совпадение не предполагается.'
  }
  if (m === 3) {
    left = 'cycles.webp'
    a = 'Cycles · 1280 × 720'
    category = 'Диагностика света'
    note =
      'Слева изолированная архитектура из той же сцены в Blender Cycles, 6 сэмплов. Справа браузер с растительностью.'
    issue =
      'В Cycles упрощены материалы, исключены альфа-маски, листва и мелкие инстансы. Сравните тень во дворе и отражения в торцах.'
  }
  if (m === 4) {
    const k = experiment % 2,
      cam = experiment < 2 ? '03' : '05'
    a = k ? 'B' : 'A'
    b = k ? 'C' : 'B'
    left = a + cam + '.webp'
    right = (k ? 'hybrid' : 'B') + cam + '.webp'
    category = 'Пробные кадры · 960 × 540'
    ref = cam === '03' ? 13 : 7
    label = tests[experiment]
    note =
      'A — динамическое освещение. B — расчёт доступа света неба и первого отскока, светильники в помещениях. C — тот же свет с локальными картами отражений.'
    issue =
      'Пробы сняты в процессе реконструкции, до переноса боксов. Проверьте освещение под крышей, капот и окна.'
  }
  if (film) {
    right = codes[m] + '.mp4'
    category = 'Покадровая съёмка · 896 × 504 · 10 кадров/с'
    label = m === 5 ? 'Дуга над комплексом' : 'Подлёт к сервису'
    note =
      m === 5
        ? 'Режим Low. Смена ракурса и движение автомобилей на демонстрационной дороге.'
        : 'Режим Medium. Приближение к открытым боксам с переключением детализации автомобилей.'
    issue =
      'Без звука. Каждый кадр отрисован WebGL. Темп воспроизведения задан при сборке ролика и не измеряет быстродействие GPU.'
    ref = m === 5 ? 22 : 7
  }
  pressed($('modes'), m)
  nav.replaceChildren()
  const list = m === 4 ? tests : shots.map(([name], i) => pad(i + 1) + ' ' + name)
  const sequence = m < 2 || m === 4
  nav.hidden = !sequence
  nav.style.display = sequence ? 'flex' : 'none'
  if (sequence) list.forEach((s, j) => make('cameras', s, () => show(m, j)))
  pressed(nav, active)
  $('number').textContent = sequence ? pad(active + 1) + ' / ' + list.length : ''
  for (const key of ['prev', 'next']) $(key).hidden = !sequence
  for (const key of ['mask', 'rule', 'slider', 'left', 'right', 'prior']) $(key).hidden = !split
  $('shot').hidden = film
  video.hidden = !film
  $('title').textContent = label
  $('lead').textContent = category
  $('text').textContent = note
  $('issue').textContent = issue
  $('link').href = root + right
  $('link').textContent = film ? 'Видео ↗' : 'Кадр целиком ↗'
  $('photo').href = pictures[ref]
  $('open').href = './?view=' + (m === 4 ? (experiment < 2 ? 3 : 5) : film ? (m === 5 ? 2 : 4) : current + 1)
  video.pause()
  if (film) {
    video.src = root + right
    video.play().catch(() => {})
  } else {
    $('shot').src = root + right
    $('shot').alt = 'APEX RIDGE · ' + b + ' · ' + label
    $('left').textContent = a
    $('right').textContent = b
    $('prior').href = root + left
    if (split) {
      $('mask').src = root + left
      $('mask').alt = a + ' · ' + label
    }
    align()
  }
  history.replaceState(null, '', '#' + codes[m] + '-' + pad(active + 1))
}
function move(step) {
  if (mode < 2 || mode === 4) show(mode, (mode === 4 ? experiment : current) + step)
}
$('prev').onclick = () => move(-1)
$('next').onclick = () => move(1)
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input,video') || e.ctrlKey || e.altKey || e.metaKey) return
  if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
    e.preventDefault()
    move(e.key === 'ArrowRight' ? 1 : -1)
  }
})
function navigate() {
  const [key, index] = location.hash.slice(1).split('-')
  show(
    Math.max(0, codes.indexOf(key)),
    Number.isSafeInteger(Number(index)) && Number(index) > 0 ? Number(index) - 1 : 1,
  )
}
addEventListener('hashchange', navigate)
navigate()
