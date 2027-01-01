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
const park=[
 ['Меню Living World',22,'Ниже точка съёмки, за трибуной просматривается горная дорога. Подписи зданий закрывают часть фасадов.'],
 ['Дневная панорама',18,'Дорога уходит в долину за башней. В глубине ещё различим переход от геометрии деревьев к упрощённым силуэтам.'],
 ['Центральный павильон',0,'Проверьте стыки кровли и свет на внутренней дуге. Полированный металл на дальней части кольца остаётся слишком однородным.'],
 ['Сервисный комплекс','mr','Шесть постов со своим оборудованием. Для сравнения с фотографией сервиса лучше перейти к 05 и 18.'],
 ['Подъёмник №04','mr','У кузова появился локальный источник отражений. Открытый фронт бокса даёт более широкий блик, чем в отдельном игровом гараже.'],
 ['Поворот',20,'Слоистый профиль ограждений, новое оборудование и посадки. На наклонном ракурсе разметка ещё выглядит свежей.'],
 ['Трибуны',22,'Проверьте каркас покрытия, границы секций и проходы. Ряды кресел остаются регулярными.'],
 ['Диспетчерская APEX GRID',10,'Справа мост и въезд в комплекс. Отражения на фасаде обновляются при смене света, без постоянной съёмки движущихся машин.'],
 ['Выставочная галерея',0,'Новая защита от солнца и перекрытия. Из-за угла наблюдения часть машин скрыта ламелями.'],
 ['Парковка',12,'У близких автомобилей восстановлены полные кузова, диски и полупрозрачное стекло. Местами газон слишком ровный.'],
 ['Долина',18,'Дальний склон основан на данных высот. На открытом склоне видны перепад высот и выемка дороги. Ближний луг требует более разнообразной растительности.'],
 ['План комплекса',22,'Проследите связь парковки и горной дороги через мост. Центральное кольцо и боксы остались на общей строительной отметке.'],
 ['Западная сторона',7,'Альтернативный вид показывает въезд в сервис и упрощение дальнего леса.'],
 ['Закат',18,'Низкое солнце и свет из боксов. Запечённая подсветка рассчитана отдельно от прямого солнца.'],
 ['Ночь',10,'Подсветка парковки и павильона. Внешний край трассы и дальний въезд остаются тёмными.'],
 ['Утро',7,'Проверьте край кроны на светлом фоне и освещение фасада с противоположной стороны.'],
 ['Инженерный центр',12,'Убран ряд ламелей перед дверью, устроены площадка и переход. Свет в дальних офисах по-прежнему слабее, чем в мастерской.'],
 ['Porsche 997 в парке','mr','Крупный план в парке использует полный кузов и собственный объём отражений. Эту камеру нельзя напрямую сравнивать с боковой съёмкой мастерской.'],
 ['Экспозиция',13,'Убрана перекрывавшая колесо стойка. Центральный 997 отделён от машин для заезда. Виньетка на панели и стекло требуют проверки в движении.'],
 ['Двор павильона',0,'Второй проход по кронам и освещению площади. Между плитами мало вариаций загрязнения.']
]
const menu=[
 ['garage','Гараж · 911 C4S','mr','Выбранная машина для заезда в настоящем трёхмерном боксе. У C4S сохранился исходный компромисс кузова и салона.'],
 ['997','Контроль · 911 GT3 RS 4.0 (997)','mr','Одинаковый ракурс в WebGL лаборатории и игровом гараже на High. Рассмотрите переднее крыло, боковое стекло и контакт шин.'],
 ['audi','Гараж · Audi R8 LMS','mr','Исходный кузов, каркас и колёса гоночной машины в боксе №04. Слева прежний экран с той же Audi R8 LMS.'],
 ['bmw','Гараж · BMW M4','mr','Камера нового гаража, другая колёсная база. Слева прежний экран для сравнения композиции.'],
 ['boot','Загрузка парка'],['profile','Профиль'],['collection','Коллекция автомобилей'],['garage-r8','Гараж после поворота камеры'],['circuit','Автодромы'],['drive','Подготовка заезда'],['rooms','APEX GRID'],['browse','Открытые комнаты'],['create','Создание комнаты'],['join','Подключение по коду'],['lobby','Лобби'],['settings','Настройки'],['controls','Калибровка и управление'],['track-load','Загрузка трассы'],['solo','Стартовая решётка'],['pause','Пауза'],['results','Результаты'],
 ['cold','Первый вход · модель 997',13,'Слева зафиксирован сбой на прямом входе в RC.2. Справа та же камера после исправления. В обоих случаях загрузка полной сетки была намеренно задержана до третьего кадра. Сравните контур крыла, диски, фары и стыки дверей.'],
 ['compare-18','Бокс 04 · Low и High','mr','Слева режим Low 1280×720. Справа High 1920×1080. Сравните оптику, тени и оборудование.'],
 ['compare-19','Экспозиция · Low и High',13,'Слева режим Low 1280×720. Справа High 1920×1080. Сравните кривизну кузова, тонкие стойки, зеркала и ветви за окном.']
]
const shots=[...park.map(([name,ref,msg],i)=>[String(i+1).padStart(2,'0'),name,ref,msg]),...menu]
const $=id=>document.getElementById(id)
const select=$('group'), split=$('split')
let stats={}
shots.forEach(([key,name],i)=>select.add(new Option(String(i+1).padStart(2,'0')+'   '+name,key)))
function slide(n){
  split.value=n
  $('before').style.clipPath='inset(0 '+(100-n)+'% 0 0)'
  $('bar').style.left=n+'%'
  $('bar').hidden=n==0||n==100
  $('old').hidden=n<12
  $('new').hidden=n>88
  for(const [key,flag] of [['oldOnly',n==100],['newOnly',n==0],['wipe',n>0&&n<100]])$(key).setAttribute('aria-pressed',String(flag))
}
function data(key){
  const v=stats[key]
  if(key.startsWith('compare-')){ $('counter').textContent='Chromium · Low 1280×720 / High 1920×1080 · WebGL 2'; return }
  $('counter').textContent=v?'High  ·  '+v.size.join('×')+'  ·  '+v.calls+' вызовов отрисовки  ·  '+v.triangles.toLocaleString('ru')+' треугольников  ·  '+v.textures+' текстур':'Chromium  ·  1920×1080  ·  WebGL 2'
}
function render(){
  const [key,name,ref,text]=shots.find(([k])=>k===location.hash.slice(1))||shots[0]
  select.value=key
  const lab=key==='997',gameCar=['garage','garage-r8','bmw','audi'].includes(key)
  const quality=key.startsWith('compare-'),cold=key==='cold',n=key.slice(-2)
  const b=cold?'cold-old.webp':quality?'low-'+n+'.webp':lab?'../../fidelity/webgl.png':'../rc/'+(gameCar?'garage':key)+'.webp'
  $('old').textContent=$('oldOnly').textContent=cold?'До':quality?'Low':lab?'Lab II':'RC.1'
  $('new').textContent=$('newOnly').textContent=cold?'После':quality?'High':'RC.2'
  $('heading').textContent=name
  $('detail').textContent=text||'Запись из основной игры. На двух снимках могут отличаться автомобиль, участники, условия заезда и момент перехода.'
  $('raw').href=$('after').src=cold?'cold-new.webp':quality?'high-'+n+'.webp':lab?'997.png':key+'.webp'
  $('original').href=$('before').src=b
  $('photo').hidden=ref===undefined
  $('photo').href=pictures[ref]||'#'
  $('cycles').hidden=!lab&&!['18','19','20'].includes(key)
  $('cycles').href=lab?'../../fidelity/cycles.png':'cycles-'+key+'.png'
  $('initial').hidden=!['17','20','06'].includes(key)
  $('initial').href='pass1-'+key+'.webp'
  $('open').href='../../'+(cold?'?view=19':quality?'?view='+n:lab?'?inspection=997':+key<=20?'?view='+Number(key):'')
  slide(cold||quality?50:0);data(key)
}
function shift(n){location.hash=shots[(select.selectedIndex+n+shots.length)%shots.length][0]}
select.onchange=()=>location.hash=select.value
window.onhashchange=render
$('prev').onclick=()=>shift(-1)
$('next').onclick=()=>shift(1)
split.oninput=()=>slide(Number(split.value))
$('oldOnly').onclick=()=>slide(100)
$('newOnly').onclick=()=>slide(0)
$('wipe').onclick=()=>slide(50)
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():$('viewer').requestFullscreen()
if(!$('viewer').requestFullscreen)$('full').hidden=true
document.onkeydown=e=>{
  if([select,split].includes(e.target))return
  if(e.key==='ArrowRight')shift(1)
  if(e.key==='ArrowLeft')shift(-1)
}
render()
fetch('cost.json').then(r=>r.json()).then(v=>{stats=v;data(select.value)})
