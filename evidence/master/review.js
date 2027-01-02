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
pictures.mr='https://www.manthey-racing.com/sites/default/files/2026-02/MR24_041909230300468JS_JS.jpg'
const shots=[
  ['01','Меню Living World',22],
  ['02','Дневная панорама',18],
  ['03','Центральный павильон',0],
  ['04','Сервисный комплекс','mr'],
  ['05','Подъёмник №04','mr'],
  ['06','Поворот',20],
  ['07','Трибуны',22],
  ['08','Диспетчерская APEX GRID',10],
  ['09','Выставочная галерея',0],
  ['10','Парковка',12],
  ['11','Долина',18],
  ['12','План комплекса',22],
  ['13','Западная сторона',7],
  ['14','Закат',18],
  ['15','Ночь',10],
  ['16','Утро',7],
  ['17','Инженерный центр',12],
  ['18','Porsche 997 в парке','mr'],
  ['19','Экспозиция',13],
  ['20','Двор павильона',0],
  ['garage','Гараж · 911 C4S','mr'],
  ['997','Контроль · 911 GT3 RS 4.0 (997)','mr'],
  ['audi','Гараж · Audi R8 LMS','mr'],
  ['bmw','Гараж · BMW M4','mr'],
  ['boot','Загрузка парка',null],
  ['profile','Профиль',null],
  ['collection','Коллекция автомобилей',null],
  ['garage-r8','Гараж после поворота камеры',null],
  ['circuit','Автодромы',null],
  ['drive','Подготовка заезда',null],
  ['rooms','APEX GRID',null],
  ['browse','Открытые комнаты',null],
  ['create','Создание комнаты',null],
  ['join','Подключение по коду',null],
  ['lobby','Лобби',null],
  ['settings','Настройки',null],
  ['controls','Калибровка и управление',null],
  ['track-load','Загрузка трассы',null],
  ['solo','Стартовая решётка',null],
  ['pause','Пауза',null],
  ['results','Результаты',null],
  ['graphics','Графика и энергосбережение',null],
  ['cold','Галерея · отложенная загрузка 997',13],
  ['touch-park','Касание · карта',null],
  ['touch-drive','Касание · старт',null],
  ['touch-grid','Касание · APEX GRID',null],
  ['touch-code','Касание · ввод кода',null],
  ['touch-create','Касание · комната',null]
]
const details=[
 'Новая точка обзора показывает и подъездную дорогу, и дальний перевал. В режиме AUTO стартовый пресет зависит от измерений на устройстве.',
 'Один ракурс на двух версиях. Сравните границу крон, форму склонов и тени на дороге. Передний план по-прежнему геометрически регулярный.',
 'Внутренний двор и свет на дуге павильона. Кровля по-прежнему чище реальной металлической поверхности.',
 'Сервисный ряд из шести постов. Детали мастерской подгружаются при приближении. Удалённые фасады используют общую отделку.',
 'Справа видны светильники и оборудование бокса, слева часть соседнего автомобиля. За проёмом важно видеть оба соседних бокса. В High основной проход занимает 81 вызов, тени и обновления отражений указаны отдельно.',
 'Тон щебня, дорожная кромка и накат на дуге. Проверьте разделительную линию в движении на своём дисплее.',
 'Проверьте проходы, опоры и кресла. Ряды остаются слишком регулярными для заполненной трибуны.',
 'В отражении башни используется окружение комплекса. Кубическая карта обновляется при смене среды. Отражение движущегося транспорта запаздывает.',
 'Снаружи видны выставочный зал и подиумы. Для проверки оптики вблизи выберите 19.',
 'При приближении меняются модели автомобилей. Вдали остаются упрощённые кузова. На парковке заметно повторение некоторых силуэтов.',
 'Дорога идёт через выемки в склоне. Сравните откосы у дальней петли и группы камней. На Low меняется детализация крон. Дальние гребни остаются сглаженными.',
 'Вид сверху показывает транспортные связи. Центральная площадка и боксы остаются на одной высотной отметке.',
 'Боковой свет выявляет разницу между объёмными ветвями и дальними проекциями крон.',
 'Низкое солнце и запечённый свет помещений. Проверьте яркость белого металла и степень затемнения под навесом.',
 'Выделены освещённые проёмы, парковка и входы. За пределами площадки дорога освещена слабее.',
 'Кроны на светлом горизонте. На малом внутреннем разрешении могут пропадать тонкие ветви.',
 'На входе исправлено пересечение вывески с перекрытием. Хорошо видны непрерывные вертикальные рёбра и отражения первого этажа.',
 'Бокс 04 в парке. Ближний 997 остаётся в кадре при отсечении других зданий. Сравните лобовое стекло и характер блика у фары.',
 'Зал и локальные отражения. Главный экспонат меняет детализацию по пресету. У дальних машин проще ободья и салон.',
 'Внутренняя площадь, освещение под навесом и тени на мощении. Раскладка плит ещё заметно регулярная.',
 'Игровой 911 Carrera 4S. Осмотрите линию стекла и колесо. Модель C4S отличается от выставочной 997.',
 'Экспонат 997 в отдельной сцене игрового гаража. Сравните световые полосы на капоте и стекле с ракурсом парка 18.',
 'Audi R8 LMS в боксе. Обратите внимание на кромки дисков и прозрачность стекла.',
 'BMW M4 в том же боксе. Форма кузова и колёсная база отличаются от Audi.',
 'Запуск парка. Длина линии зависит от реальной загрузки ресурсов.',
 'Сведения пилота и личные результаты. У нового профиля рекорды пустые.',
 'Каталог показывает карточку выбранного автомобиля и компактный список доступных моделей.',
 'Камера после поворота внутри бокса. Правый стик управляет осмотром.',
 'Схема, профиль высоты и длина конфигурации для выбранного автодрома.',
 'Сопоставьте параметры старта, выбранную машину и трассу.',
 'Вход в APEX GRID. Проверяйте доступность сервера по текущему индикатору в игре.',
 'Экран поиска в сессии, где нет доступных публичных комнат.',
 'Параметры заезда и графика выбранного автодрома.',
 'Код вводится с клавиатуры или экранными клавишами.',
 'Два реальных клиента в тестовой комнате. Коды на снимках уже недействительны.',
 'Параметры игры поверх парка. Для независимого управления качеством самого парка используйте M.',
 'Калибровка и кривая отклика. Аппаратная проверка MOZA R3 остаётся открытой.',
 'При съёмке один настоящий запрос модели был приостановлен для фиксации перехода.',
 'Вид пилота. Сцена парка освобождается перед одиночным заездом.',
 'Пауза одиночной игры. Сетевая гонка не останавливается по команде одного клиента.',
 'Итог серверного спринта двух клиентов в сеансе записи.',
 'Новый экран без прямого аналога в RC.2. Сохранено пользовательское ограничение 90 кадров/с, при энергосбережении действует потолок 30.',
 'В обоих кадрах загрузка кузова 997 намеренно задержана до третьего кадра. После декодирования в новом кадре отрисована сетка coupe. Проверку можно повторить через evidence/rc2/cold.py.',
 'Слева и справа две сборки RC.3. В новой раскладке карта показывает сенсорные подсказки сразу при входе.',
 'Сравнение на 844 × 390. В новой версии основной запуск и настройки помещаются на одном экране.',
 'Сетевая служба и действия по входу в комнату видны одновременно.',
 'Цифровая и буквенная клавиатура расположена справа. Кнопка входа остаётся рядом с полем кода.',
 'Название комнаты и кнопка создания слева, параметры справа. Проверены четыре горизонтальных размера окна Chromium.'
]
const el=id=>document.getElementById(id)
el('orbit').oninput=e=>{
 const i=Number(e.target.value)
 el('angle').src='angle-'+i+'.webp'
 el('pose').textContent=String(i+1).padStart(2,'0')+' / 12'
}
const select=el('scene'), tier=el('tier'),split=el('split')
const grades=['eco','low','medium','high','ultra','cinematic']
let data,oldData
function caption(){
 const series=el('timing')
 series.hidden=true
 const k=select.value, o=data?.[tier.value]?.[k], before=oldData?.[k]
 if(!o){el('numbers').textContent='';return}
 const frames=o.trace
 const peak=Math.max(...frames.map(f=>f.calls))
 series.hidden=false
 el('timing-head').textContent='Нагрузка при переходе · '+frames.length+' кадра · пик '+peak.toLocaleString('ru-RU')+' выз.'
 el('timing-data').replaceChildren(...frames.map((f,i)=>{
   const row=document.createElement('tr')
   for(const v of [i+1, f.passes.main.calls, f.passes.shadow.calls, f.passes.reflection.calls, f.calls,f.triangles]){
     const cell=document.createElement('td')
     cell.textContent=v.toLocaleString('ru-RU')
     row.append(cell)
   }
   return row
 }))
 const q=o.active, n=v=>v.toLocaleString('ru-RU'), block=a=>n(a.calls)+' / '+n(a.triangles)
 el('numbers').textContent='Буфер '+o.size.join(' × ')+' · Вызовы отрисовки / треугольники. Основной проход '+block(q.main)+', тени '+block(q.shadow)+', отражения '+block(q.reflection)+'. Весь кадр '+block(o)+'. Оценка памяти '+Math.round(o.trace.at(-1).memoryEstimate.total/1048576)+' МиБ.'+(tier.value==='high'&&before?' В RC.2 весь кадр '+block(before)+'.':'')
}
function divider(){
 const value=Number(split.value)
 el('stage').style.setProperty('--pct',value+'%')
 el('bar').hidden=!(value>0&&value<100)
 el('left').hidden=value<16
 el('right').hidden=value>84
 el('only').textContent=value===0?'Сравнить':'Только RC.3'
}
function render(){
 const i=select.selectedIndex,[key,title,ref]=shots[i]
 const scene=i<20, isNew=key==='graphics', touch=key.startsWith('touch-')
 el('stage').style.aspectRatio=touch?'844 / 390':'16 / 9'
 el('left').textContent=touch?'RC.3 · до':'RC.2'
 el('old').textContent=touch?'До адаптации':'RC.2 в полном размере'
 const has=['01','02','18','19'].includes(key)
 const presets=has?grades:key==='11'?['eco','low','medium','high']:['high']
 const grade=presets.includes(tier.value)?tier.value:'high'
 tier.replaceChildren(...presets.map(g=>new Option(g==='eco'?'ECO':g[0].toUpperCase()+g.slice(1),g)))
 tier.hidden=presets.length<2
 tier.value=grade
 el('right').textContent='RC.3'+(scene?' · '+tier.selectedOptions[0].text:'')
 el('now').src=el('full').href=(grade==='high'?'':grade+'-')+key+'.webp'
 el('old').hidden=el('past').hidden=el('only').hidden=split.hidden=isNew
 if(!isNew)el('past').src=el('old').href=touch?key+'-before.webp':key==='cold'?'../rc2/cold-new.webp':'../rc2/'+key+(key==='997'?'.png':'.webp')
 if(isNew)split.value=0
 if(!isNew&&el('stage').dataset.key==='graphics')split.value=44
 el('stage').dataset.key=key
 el('photo').hidden=!pictures[ref]
 if(pictures[ref])el('photo').href=pictures[ref]
 el('run').hidden=!scene
 if(scene)el('run').href='../../?view='+Number(key)
 el('notes').textContent=details[i]
 history.replaceState(null,'','#'+key)
 caption()
 divider()
}
select.replaceChildren(...shots.map(([k,t],i)=>new Option(String(i+1).padStart(2,'0')+'  ·  '+t,k)))
const go=delta=>{select.selectedIndex=(select.selectedIndex+delta+shots.length)%shots.length;render()}
el('prev').onclick=()=>go(-1)
el('next').onclick=()=>go(1)
el('only').onclick=()=>{split.value=Number(split.value)?0:44;divider()}
split.oninput=divider
select.onchange=tier.onchange=render
document.onkeydown=e=>{
 if(e.code==='BracketLeft')go(-1)
 if(e.code==='BracketRight')go(1)
}
select.value=shots.find(x=>x[0]===location.hash.slice(1))?.[0]||'02'
render()
Promise.all(['cost.json','../rc2/cost.json'].map(url=>fetch(url).then(r=>r.json()))).then(pair=>{
 ;[data,oldData]=pair
 caption()
})
