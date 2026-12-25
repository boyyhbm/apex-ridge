# APEX RIDGE · архитектура тестовой ветки

## Eau Rouge — Raidillon · Phase II

Изменения 7c81c7a ограничены сектором и автомобилем 0. [sector-map](src/sector-map.js) хранит привязку к метрам оси. [spa](src/spa.js) отдаёт общий профиль поребриков и границы переходов для контактов [динамики](src/dynamics.js) и [геометрии](src/raidillon.js). [Свет](src/sector-sun.js) получает мировые матрицы, направление и положение машины, кеширует глубину и освобождает её при смене трассы. [Приборы](src/flat-six.js) читают состояние машины, не меняя физику. Группа рук и оба взаимозаменяемых руля имеют одну ось.

Офлайн-расчёт [Cycles](scripts/reference/render.py) отделён от графа игры. [Тест Windows](scripts/validation/build.mjs) собирает ту же функцию world и тот же модуль управления тестовым пилотом, что [Playwright](scripts/visual/harness.js). [Разбор результатов](PHASE_II_RESULTS.md) фиксирует конфигурации и границы измерений.

## Архив проверок Phase I

[Карта импортов 52 модулей](evidence/modules-final.json) · [исходная карта](evidence/modules-before.json) · [аудит](BASELINE_AUDIT.md)

## Порядок кадра

`main.js` опрашивает ввод и накапливает время. Каждый шаг `Race.step` интегрирует 1/120 с. Между последними двумя состояниями `driver.interpolator` интерполирует позу, ход колёс, руль и углы вращения. Визуальный срез передаётся в `world(canvas)` через `draw(view, cameraId, profileId, dt)`. Частота отрисовки не изменяет размер физического шага. При долгих зависаниях ограничение dt предотвращает бесконечное догоняющее вычисление. Симуляция при этом отстаёт от реального времени.

| Область | Код и граница ответственности |
|---|---|
| Рендерер и качество | [render-core.js](src/render-core.js) создаёт контекст WebGL 2, выбирает профиль, ограничивает число пикселей и сортирует граф проходов по зависимостям. Циклические и отсутствующие зависимости приводят к ошибке до старта кадра. |
| Сцена и свет | [world.js](src/world.js) соединяет подсистемы, задаёт солнце и заполняющий свет, стабилизирует область тени по сетке текселей, обновляет машины. [light.js](src/light.js) ведёт отражения и небосвод. [sky-light.js](src/sky-light.js) интегрирует рассеяние. |
| Материалы и тени | [car.js](src/car.js), [coachwork.js](src/coachwork.js), [surface.js](src/surface.js), [panels.js](src/panels.js), [lamps.js](src/lamps.js) и [pavement.js](src/pavement.js). Кузов и кабина имеют отдельные локальные карты в [body-shadows.js](src/body-shadows.js) и [cabin-shadows.js](src/cabin-shadows.js). |
| Ассеты, текстуры и LOD | [resources.js](src/resources.js) владеет загрузкой текстур и сменой разрешения. В [car.js](src/car.js) декодируются GLB и выбирается уровень детализации с гистерезисом. Пределы смены геометрии кузова и тормозов различны. |
| Окружение | [terrain.js](src/terrain.js) формирует сектора и группирует повторяющуюся геометрию. [valley.js](src/valley.js) добавляет дальний склон Spa, [forest.js](src/forest.js) размещает и отбирает ветви с учётом положения камеры. [verge.js](src/verge.js) активирует ближнюю траву, [spectators.js](src/spectators.js) переключает представление трибун. [garages.js](src/garages.js) отображает пит-лейн. |
| Камера и обработка | [camera.js](src/camera.js), [broadcast.js](src/broadcast.js), [driver.js](src/driver.js), [interior.js](src/interior.js). [temporal.js](src/temporal.js), [optics.js](src/optics.js), [exposure.js](src/exposure.js), [rain.js](src/rain.js) и [effects.js](src/effects.js) работают с HDR, глубиной, историей и оптикой. |
| Профилирование | [capture.py](scripts/visual/capture.py) и [harness.js](scripts/visual/harness.js) измеряют WebGL, CDP и Three.js вне пользовательской сборки. Графический API в игровом цикле не блокируется диагностикой. |

Граф, разрешение и временные буферы изолированы от симуляции. Адаптеры трассы и камеры пока читают модульное состояние активной трассы и объекты машин. Полной независимости ядра рендера нет. При смене трассы освобождаются геометрия, инстансы, материалы и локальная зеркальная цель. Общие карты остаются в кеше. Длительные тесты скачков памяти при многократной смене сцен ещё нужны.

## Симуляция и ввод

| Подсистема | Модель и границы |
|---|---|
| Координаты и гонка | [race.js](src/race.js) ведёт s вдоль траектории, боковое смещение, курс, ИИ, отсечки и круги. [line.js](src/line.js) строит оптимизированную по кривизне линию. [pit.js](src/pit.js) ведёт въезд, лимит скорости, остановку и обслуживание. |
| Автомобиль | [dynamics.js](src/dynamics.js) рассчитывает силы на колёсах, двигатель, передачу, дифференциал, сопротивление, прижимную силу и проекцию тяжести на продольный и поперечный уклон. [models.js](src/models.js) содержит параметры игры. |
| Контакт | [tyre.js](src/tyre.js) моделирует шину, [ride.js](src/ride.js) вертикальную динамику и профиль поребрика, [contacts.js](src/contacts.js) столкновения, [condition.js](src/condition.js) температуры, износ, повреждения. [spa.js](src/spa.js) и [spa-data.js](src/spa-data.js) дают высоты и поперечный уклон. |
| Устройства | [input.js](src/input.js) и [main.js](src/main.js) обслуживают кнопки, сенсорные элементы, геймпад, калибровку отдельных осей и педалей. Проверены виртуальные оси и пропадание устройства. Физических MOZA R3 и педалей в среде нет. Gamepad API не подтверждает управление моментом на валу. Для FFB нужны данные протокола производителя и испытательный стенд. |
| Данные и звук | [replay.js](src/replay.js) хранит позы и состояние, включая погоду. [instruments.js](src/instruments.js) формирует телеметрию. [sound.js](src/sound.js) синтезирует мотор, выхлоп, шум, скольжение и воду через Web Audio. Параметры зависят от оборотов, тяги, переключений и камеры. Лицензированных многоканальных записей в проекте нет. |

Свободное движение в пространстве потребует новой модели контакта. Сначала следует получить независимую поверхность столкновений с нормалями и типом материала. Затем можно параллельно рассчитывать позу кузова из импульсов четырёх контактных пятен, центра масс и тензора инерции. До переключения основного интегратора нужно сравнить нагрузку и ускорения на перегибе, прыжок через поребрик, торможение и восстановление после разворота. Сейчас вертикальный ход, крен и тангаж связаны с координатами дорожного полотна. Свободных шести степеней нет.

## Сборка и повторение

Запуск из корня ветки с Node.js, Python 3.12 и Chromium. Файл game.js включён в ветку. Сценарий экспорта включает GLB, карты, шрифты и лицензии. Для изолированного запуска достаточно отдать экспортированный HTML по HTTP.

```sh
npm ci
npm test
npm run build
npm run export -- ../Apex-Spa-Lab.html
python -m http.server 3000 --bind 127.0.0.1
```

Контроль из второго терминала. Барьер аппаратного рендера по умолчанию отклоняет обнаруженный программный адаптер. Только для диагностики здесь использован явный флаг --software. Не запускайте эти команды поверх принятой серии в evidence. Они сохраняют отдельные рабочие данные.

```sh
python -m venv ../visual-env
. ../visual-env/bin/activate
pip install -r scripts/visual/requirements.txt
pip install --extra-index-url https://download.pytorch.org/whl/cpu torch==2.6.0+cpu torchvision==0.21.0+cpu lpips==0.1.4
node scripts/visual/simulation.mjs . > ../simulation.json
node scripts/visual/clock_check.mjs
node scripts/visual/panel_lod.mjs
python scripts/sector.py
python scripts/visual/export_check.py ../Apex-Spa-Lab.html --software
python scripts/visual/smoke.py http://localhost:3000/ ../ui-check
python scripts/visual/capture.py . ../current --software
python scripts/visual/capture.py . ../hd --software --scenes close cockpit --width 1920 --height 1080 --quality 2
python scripts/visual/capture.py . ../movement --software --drive --scenes speed --frames 3 --width 480 --quality 5
python scripts/visual/capture.py . ../live --software --live --drive --scenes day --frames 8 --warmup 2 --width 480 --quality 0
python scripts/visual/capture.py . ../paced --software --live --paced --scenes eau-rouge --warmup 2 --frames 8 --width 480 --quality 0
python scripts/visual/backend.py . ../prototype --software
python scripts/visual/report.py --lpips --html Apex-Spa-Report.html
python scripts/visual/verify.py
python scripts/visual/report_check.py
```

В режиме --paced автоматический водитель из [pilot.mjs](scripts/visual/pilot.mjs) использует тот же закон управления, что и при проверке полного круга. Для каждого вызова requestAnimationFrame шаг по часам ограничен 120 мс, как в игре. Регистратор сохраняет число шагов по 1/120 с и отдельно время, отброшенное при перегрузке. Временная метка изображения соответствует состоянию после интерполяции между шагами. Измеряется цикл симуляции и рендера без DOM-интерфейса гонки и звука. В режиме --drive камера получает строго два шага симуляции на кадр.

[Отдельный тест часов](scripts/visual/clock_check.mjs) сравнивает раз в секунду 15 показанных состояний при 30, 60 и 144 Гц. Направление каждого колеса представлено синусом и косинусом, чтобы два угла, отличающиеся на полный оборот, считались эквивалентными. При 144 Гц на границе 15 секунд накопитель из-за округления провёл 1799 шагов и интерполировал почти с единичным весом. При 30 и 60 Гц он выполнил 1800 шагов с почти нулевым весом. Максимальное расхождение отображаемых компонент составило [6,4 × 10⁻¹⁴](evidence/clock.json). При искусственной задержке 1,12 с каждый запуск отбросил 1 с.

Команда sector.py восстанавливает таблицу высот по локальным CSV с помощью NumPy и SciPy. Для визуальных тестов достаточно сохранённого файла src/valley-data.js.

Для полной регенерации отчёта создайте отдельное дерево с текущей версией скриптов. Подставьте дерево игрового кода соответствующей ревизии в первый аргумент capture.py и каталог evidence/before, evidence/after, evidence/seams, evidence/final или evidence/woodland во второй. У каждого дерева должна быть своя установленная версия Three. Для серий в репозитории использованы 2cf62b8, c9c3f32, 94d5015, 28371ee и 065c755 соответственно. В исходном замере ещё не было счётчика CDP ThreadTime. Старый снимок подписи камеры можно сравнить с новой расширенной записью по общим полям. Для LPIPS при первом запуске нужны веса SqueezeNet из torchvision. Утилита сравнения работает и без них, если убрать флаг --lpips.

Отдельные снимки 1920 × 1080 для evidence/hd сделаны на 065c755 с параметрами --scenes close cockpit --width 1920 --height 1080 --quality 2. Для повтора в evidence/hd-joints указаны d79589d и те же параметры с --scenes close. [Расчёт проекции](scripts/visual/panel_lod.mjs) повторяет выбор поверхности по сохранённой камере и положению машины. Значения для двух возможных исходных состояний учитывают гистерезис.
