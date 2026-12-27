# Проверка игровых кадров Spa

## [The Racing Experience](RACING_EXPERIENCE.md) · 2.0.0-beta.1

[Основные экраны](evidence/experience/complete.jpg), [путь из меню](evidence/experience/journey.webm) и [два клиента](evidence/experience/sprint.mp4). Спринты проверены локально с программным WebGL. Публичный WSS и визуальная приёмка владельцем остаются открытыми.

## [Rendering 2.0 Beta](RENDERING_2.md) · 1.5.4

[Пары 1.5.3 и 1.5.4](RENDERING_2.md) в 1920×1080. [SSIM / LPIPS](evidence/crest/difference.json) — rise 0.9403 / 0.0460 · summit 0.8563 / 0.0889 · driver 0.9855 / 0.0076. Изменения при совпадающем объективе и положении автомобиля. Большее расхождение на вершине объясняется заменой посадок. [Ввод и контакты колёс](evidence/crest/inputs.json) сопоставлены с 1.5.2.

## [Rendering 2.0 Beta](RENDERING_2.md) · 1.5.3

[Шесть пар](RENDERING_2.md) сняты без интерфейса при совпадающих камерах и освещении. [Проверка](evidence/raidillon/verify.py) связывает сцены, кадры, симуляцию и тест опубликованной страницы. Обе последовательности клавиш воспроизведены и в прежней версии. Изменения траектории между версиями не обнаружены.

## [Rendering 2.0 Beta](RENDERING_2.md) · 1.5.2

[Проверка](evidence/daylight/match.py) сопоставляет кадры 1.5.1 и 1.5.2 по положению и оптике камеры, а также 13 отсчётов положения, руления, скорости и контактов. [На Pages](evidence/daylight/live/run.json) проверены смена движка, камера, клавиатура и возврат. Ролик собран из отдельных кадров, не подходит для оценки плавности.

## [Rendering 2.0 Beta](RENDERING_2.md) · 1.5.1

[Три пары камер и промежуточный кузов](RENDERING_2.md) сверены численно. Архив включает отказ от [выступающей обшивки](evidence/rendering/iterations/v1/body.png) в пользу [внутренней поверхности крыши](evidence/rendering/final/body.png). [Сравнение в браузере](evidence/rendering/final/live.json) и [заезд из меню](evidence/rendering/final/race/drive.json) выполнены на опубликованной 1.5.1. Команда проверки — python evidence/rendering/check.py.

## [Перехват руля](PHOTOREALISM_LAB.md) · 1.4.1

[Сравнение при четырёх углах и клавиатурный проезд](PHOTOREALISM_LAB.md). Проверены одинаковые параметры камеры, положение и свет. [Кадр из опубликованной лаборатории](evidence/grip/live/00.png), [видео](evidence/grip/motion/grip.mp4), [CI](evidence/grip/ci.json), [проверка материалов](evidence/grip/assets.json). Повторная проверка из корня проекта через `python evidence/grip/check.py`.

<!-- end grip -->

## [APEX Photorealism Lab](PHOTOREALISM_LAB.md) · 1.4.0

[Предыдущая версия](evidence/competitive/hd3/driver.png), [свет A](evidence/photolab/labA/00.png), [свет B](evidence/photolab/labB/00.png), [публичная версия](evidence/photolab/live/00.png) и [видео](evidence/photolab/side.mp4). Значение средней абсолютной ошибки между локальным B и публичным PNG составило 0.0000 на канал из 255. Различие ракурса между 1.3.1 и 1.4.0 исключает сравнение по пикселям как оценку качества.

<!-- end photolab -->

## Сравнительный аудит · 1.3.1

[Таблица всех промежуточных стадий](COMPETITIVE_RENDERING_AUDIT.md) · [заезд 1.2.1 и 1.3.0](evidence/competitive/compare.mp4) · [основной дневной кадр 1.3.1](evidence/competitive/hd3/driver.png).

Во время проверки 1.3.1 обнаружилось слияние нуля тахометра с сотнями спидометра, хотя сборка прошла CI. Публикация этого варианта пропущена. Изменены углы центральной шкалы и радиусы крайних цифр. [До](evidence/competitive/hotel/run.png) · [после](evidence/competitive/approved/run.png) · [геометрический тест](test/spa-seat.test.js). Для воспроизведения проверки архива запустить `python evidence/competitive/verify.py` из корня проекта с Pillow и ffprobe.

[Первая публикация](evidence/competitive/publish.log) и [финальная](evidence/competitive/publish2.log) сверены с основным URL. [Сенсорный запуск днём](evidence/competitive/touch/practice-touch.json) и [под дождём](evidence/competitive/touch2/practice-touch.json) выполнены с эмуляцией в Chromium. [Заезды](evidence/competitive/driving.json.gz) повторяют траектории 1.2.1. Вторая правка меняла только отрисовку.

<!-- end competitive -->
## Phase III · 1.2.1

[Пять сравнений по стадиям](evidence/phase3/comparison.json) · [Пример](evidence/phase3/compare.png) · [Параметры съёмки](evidence/phase3/saturation/environment.json). Ракурсы со сценами без дождя остались на 1.2.0. Отдельно проверена [последовательность движения](evidence/phase3/move/chase.json) по тем же позициям и скоростям, что в [Phase II](evidence/phase2/move/chase.json). Четыре кадра от 815,97 до 818,87 м получены с тестовым водителем. Этого недостаточно для оценки мерцания на полном круге.

| Позиция | 1.2.0 | 1.2.1 | SSIM | LPIPS | Поперечный разброс яркости |
|---|---|---|---:|---:|---:|
| Кокпит, 764 м | [До](evidence/phase3/current/showers.png) | [После](evidence/phase3/saturation/showers.png) | 0,989 | 0,005 | 0,0271 → 0,0076 |
| Кокпит, 928 м | [До](evidence/phase3/current/rain.png) | [После](evidence/phase3/saturation/rain.png) | 0,984 | 0,006 | 0,0611 → 0,0323 |
| Вид на Porsche, 946 м | [До](evidence/phase3/current/endurance.png) | [После](evidence/phase3/saturation/endurance.png) | 0,975 | 0,027 | 0,0527 → 0,0318 |

[Дополнительная пара 1080p до](evidence/phase3/hd/showers.png) и [после](evidence/phase3/v1.2.1/hd/showers.png) · [Сухой подъём 1080p](evidence/phase3/hd/driver.png). В таблице размер 768×432. [Скрипт](scripts/visual/wet_variation.py) считает корень из средней дисперсии линейной яркости по строкам в [трёх прямоугольниках](evidence/phase3/saturation/variation.json). Показатель характеризует контраст пятен в выбранной зоне. Он уменьшается и при потере фактуры. Внешние фотографии в метрику не входят.

<!-- 121 -->
## Phase III · 1.2.0

[Пять зарегистрированных сравнений](evidence/phase3/comparison.json) · [предпросмотр с ползунком](evidence/phase3/compare.png) · [настройки](evidence/phase3/current/environment.json). Игровые кадры WebGL 2, 768×432, без декоративной обработки. Проверены позиция, кватернион, угол обзора, машина, скорость, состояние заезда и графические настройки. Изменения освещения входят в предмет проверки. SSIM и LPIPS SqueezeNet измеряют разницу между версиями игры.

| Кадр | До | Промежуточный | 1.2.0 | SSIM | LPIPS |
|---|---|---|---|---:|---:|
| Въезд в дождь | [98904c3](evidence/phase3/before/showers.png) | [8d07ee5](evidence/phase3/beam/showers.png) | [Кадр](evidence/phase3/current/showers.png) | 0,846 | 0,084 |
| Endurance | [9631405](evidence/phase2/current/endurance.png) | [8d07ee5](evidence/phase3/beam/endurance.png) | [Кадр](evidence/phase3/current/endurance.png) | 0,833 | 0,147 |
| Кузов | [9631405](evidence/phase2/current/porsche.png) | [8d07ee5](evidence/phase3/beam/porsche.png) | [Кадр](evidence/phase3/current/porsche.png) | 0,999 | 0,001 |
| Кокпит | [9631405](evidence/phase2/current/driver.png) | — | [Кадр](evidence/phase3/current/driver.png) | 0,944 | 0,032 |
| Подъём | [9631405](evidence/phase2/current/rain.png) | — | [Кадр](evidence/phase3/current/rain.png) | 0,771 | 0,085 |

Отчёт собирается командой `python scripts/visual/report.py --third --lpips --html ../Apex-Spa-III-Report.html`. [Результаты и ограничения](PHASE_III.md).

<!-- end phase3 -->
## Eau Rouge — Raidillon · Phase II

Текущая проверка 9631405 включает [девять пар и промежуточные стадии](phase2.html), [условия, исходники и выводы](PHASE_II_RESULTS.md), [поэтапные метрики](evidence/phase2/summary.json). Позиции 755, 815, 885, 1004, 847, 943, 843, 928 м и дополнительный [обратный план](phase2.html#endurance) на 946 м. Для каждой пары сверяются ориентация, позиция, экспозиция, FOV, атмосфера, состояние машины и размер буфера. В список сравнений не входят внешние изображения и Cycles. Последовательность [в движении](evidence/phase2/move) получена с физикой и фиксированным шагом. Дополнительно можно сопоставить [замену панели](phase2.html#hd-lane) и [сглаживание выезда](phase2.html#hd) на 885 м в 1080p, а также [три проезда](phase2.html#chase) по четырём одинаковым тактам съёмки. Для дополнительных пар сверяются снимки, состояние и шаги симуляции. SHA-256 и численные различия записываются в поле extra. На [первом](evidence/phase2/move/chase-0000.png) и [втором](evidence/phase2/move/chase-0001.png) кадрах изменилась резкость тонких линий слева и контура листвы. Различия могут зависеть от накопления истории в начале сцены. Визуальная приёмка стабильности на длинной дистанции остаётся открытой.

## Архив проверок Phase I

В каждой строке пять PNG из Chromium без интерфейса и две внешние ссылки. Источники для ручной проверки взяты из галерей [PlayStation](https://www.playstation.com/en-us/games/gran-turismo-7/) и [Circuit de Spa-Francorchamps](https://www.spa-francorchamps.be/en/). На них другие условия, машины или участки. Они не входят в игру или в расчёт метрик.

Параметры заезда, выбранная камера, скорость и погода заданы в [scenes.json](scripts/visual/scenes.json). Все пять запусков используют одну машину игрока без повреждений. Положение камеры задано относительно машины или точки телеобъектива. Координаты в мире изменились вслед за высотами, местами поменялся и угол обзора. Метрики показывают размер изменения изображения, включая сдвиг проекции. Они не оценивают реализм.

SSIM рассчитан по яркости Rec.709 в пространстве кодовых значений PNG с гауссовым окном 11×11 и σ 1,5. LPIPS использует SqueezeNet v0.1 на RGB в диапазоне от −1 до 1. В таблице приведены различия между исходной версией и 065c755. Исправление нормалей d79589d проверено отдельно на крупном плане 1080p ниже. [Все пять сравнений, MAE и доля крайних тонов](evidence/visual.json).

| Сцена | Исходная | Итерация | До правки стыков | До правки леса | Текущая | Референсы | SSIM | LPIPS |
|---|---|---|---|---|---|---|---:|---:|
| [Ясный день](evidence/woodland/day.json) | [2cf62b8](evidence/before/day.png) | [c9c3f32](evidence/after/day.png) | [94d5015](evidence/seams/day.png) | [28371ee](evidence/final/day.png) | [065c755](evidence/woodland/day.png) | [GT7](https://gmedia.playstation.com/is/image/SIEPDC/gran-turismo-7-screenshot-sugo-circuit-07-en-20nov26?$800px$) · [Spa](https://www.spa-francorchamps.be/assets/cache/166b3aac-0295-4eec-a315-3c18d33b276b/dsc-6805-1.jpg) | 0.659 | 0.132 |
| [Eau Rouge](evidence/woodland/eau-rouge.json) | [2cf62b8](evidence/before/eau-rouge.png) | [c9c3f32](evidence/after/eau-rouge.png) | [94d5015](evidence/seams/eau-rouge.png) | [28371ee](evidence/final/eau-rouge.png) | [065c755](evidence/woodland/eau-rouge.png) | [GT7](https://gmedia.playstation.com/is/image/SIEPDC/gran-turismo-7-screenshot-ps5-06-en-05aug21?$800px$) · [Spa](https://www.spa-francorchamps.be/assets/cache/d65a659c-2b36-4866-92c7-d260727dd835/512x450/demi-hero2.jpg) | 0.693 | 0.093 |
| [Raidillon](evidence/woodland/raidillon.json) | [2cf62b8](evidence/before/raidillon.png) | [c9c3f32](evidence/after/raidillon.png) | [94d5015](evidence/seams/raidillon.png) | [28371ee](evidence/final/raidillon.png) | [065c755](evidence/woodland/raidillon.png) | [GT7](https://gmedia.playstation.com/is/image/SIEPDC/gran-turismo-7-screenshot-spec-iv-02-en-20nov26?$800px$) · [Spa](https://www.spa-francorchamps.be/assets/cache/a52f8eca-f70a-404e-8635-86a97a34a715/getasset-r8.jpg) | 0.436 | 0.349 |
| [Прямая Kemmel](evidence/woodland/speed.json) | [2cf62b8](evidence/before/speed.png) | [c9c3f32](evidence/after/speed.png) | [94d5015](evidence/seams/speed.png) | [28371ee](evidence/final/speed.png) | [065c755](evidence/woodland/speed.png) | [GT7](https://gmedia.playstation.com/is/image/SIEPDC/gran-turismo-7-screenshot-sugo-circuit-07-en-20nov26?$800px$) · [Spa](https://www.spa-francorchamps.be/assets/cache/b90cfd5e-3110-4eaa-8750-9656fe68944a/2026-04-05-csf-bdg-167.jpg) | 0.486 | 0.177 |
| [Телекамера](evidence/woodland/tv.json) | [2cf62b8](evidence/before/tv.png) | [c9c3f32](evidence/after/tv.png) | [94d5015](evidence/seams/tv.png) | [28371ee](evidence/final/tv.png) | [065c755](evidence/woodland/tv.png) | [GT7](https://gmedia.playstation.com/is/image/SIEPDC/gran-turismo-7-screenshot-spec-iv-02-en-20nov26?$800px$) · [Spa](https://www.spa-francorchamps.be/assets/cache/a52f8eca-f70a-404e-8635-86a97a34a715/getasset-r8.jpg) | 0.498 | 0.370 |
| [911 · передняя часть](evidence/woodland/close.json) | [2cf62b8](evidence/before/close.png) | [c9c3f32](evidence/after/close.png) | [94d5015](evidence/seams/close.png) | [28371ee](evidence/final/close.png) | [065c755](evidence/woodland/close.png) | [GT7](https://gmedia.playstation.com/is/image/SIEPDC/gran-turismo-7-screenshot-spec-iv-03-en-20nov26?$800px$) · [Spa](https://www.spa-francorchamps.be/assets/cache/b90cfd5e-3110-4eaa-8750-9656fe68944a/2026-04-05-csf-bdg-167.jpg) | 0.446 | 0.149 |
| [911 · статика](evidence/woodland/still.json) | [2cf62b8](evidence/before/still.png) | [c9c3f32](evidence/after/still.png) | [94d5015](evidence/seams/still.png) | [28371ee](evidence/final/still.png) | [065c755](evidence/woodland/still.png) | [GT7](https://gmedia.playstation.com/is/image/SIEPDC/gran-turismo-7-screenshot-sugo-circuit-07-en-20nov26?$800px$) · [Spa](https://www.spa-francorchamps.be/assets/cache/b90cfd5e-3110-4eaa-8750-9656fe68944a/2026-04-05-csf-bdg-167.jpg) | 0.509 | 0.145 |
| [Закат](evidence/woodland/sunset.json) | [2cf62b8](evidence/before/sunset.png) | [c9c3f32](evidence/after/sunset.png) | [94d5015](evidence/seams/sunset.png) | [28371ee](evidence/final/sunset.png) | [065c755](evidence/woodland/sunset.png) | [GT7](https://gmedia.playstation.com/is/image/SIEPDC/gran-turismo-7-screenshot-ps5-06-en-05aug21?$800px$) · [Spa](https://www.spa-francorchamps.be/assets/cache/0012c5eb-ae30-48b6-8adc-5983c81a8266/rp-12h-spa-saturday-0154.jpg) | 0.530 | 0.173 |
| [Стартовая решётка](evidence/woodland/grid.json) | [2cf62b8](evidence/before/grid.png) | [c9c3f32](evidence/after/grid.png) | [94d5015](evidence/seams/grid.png) | [28371ee](evidence/final/grid.png) | [065c755](evidence/woodland/grid.png) | [GT7](https://gmedia.playstation.com/is/image/SIEPDC/gran-turismo-7-screenshot-sugo-circuit-07-en-20nov26?$800px$) · [Spa](https://www.spa-francorchamps.be/assets/cache/0012c5eb-ae30-48b6-8adc-5983c81a8266/rp-12h-spa-saturday-0154.jpg) | 0.686 | 0.085 |
| [Из кокпита](evidence/woodland/cockpit.json) | [2cf62b8](evidence/before/cockpit.png) | [c9c3f32](evidence/after/cockpit.png) | [94d5015](evidence/seams/cockpit.png) | [28371ee](evidence/final/cockpit.png) | [065c755](evidence/woodland/cockpit.png) | [GT7](https://gmedia.playstation.com/is/image/SIEPDC/gran-turismo-7-screenshot-ps5-06-en-05aug21?$800px$) · [Spa](https://www.spa-francorchamps.be/assets/cache/d65a659c-2b36-4866-92c7-d260727dd835/512x450/demi-hero2.jpg) | 0.825 | 0.063 |
| [Мокрый подъём](evidence/woodland/wet.json) | [2cf62b8](evidence/before/wet.png) | [c9c3f32](evidence/after/wet.png) | [94d5015](evidence/seams/wet.png) | [28371ee](evidence/final/wet.png) | [065c755](evidence/woodland/wet.png) | [GT7](https://gmedia.playstation.com/is/image/SIEPDC/gran-turismo-7-screenshot-sugo-circuit-04-en-20nov26?$800px$) · [Spa](https://www.spa-francorchamps.be/assets/cache/a52f8eca-f70a-404e-8635-86a97a34a715/getasset-r8.jpg) | 0.453 | 0.200 |
| [911 · после торможения](evidence/woodland/wet-body.json) | [2cf62b8](evidence/before/wet-body.png) | [c9c3f32](evidence/after/wet-body.png) | [94d5015](evidence/seams/wet-body.png) | [28371ee](evidence/final/wet-body.png) | [065c755](evidence/woodland/wet-body.png) | [GT7](https://gmedia.playstation.com/is/image/SIEPDC/gran-turismo-7-screenshot-sugo-circuit-04-en-20nov26?$800px$) · [Spa](https://www.spa-francorchamps.be/assets/cache/8f9eceac-e94d-4ae9-a0e4-6e03610f12bf/25-22-revesz-ahead-elite-ferrari.jpg) | 0.561 | 0.141 |

## Цена детализации леса и рельефа

Разница между 28371ee и 065c755. В двух версиях совпадают матрицы камер, режимы, погода и параметры движения. Изменения числа вызовов и треугольников учитывают все проходы, включая отражения. Их нельзя использовать для прямой оценки затрат времени на GPU.

| Сцена | Изменение вызовов | Изменение треугольников | SSIM | LPIPS |
|---|---:|---:|---:|---:|
| Ясный день | +5 | +42860 | 0.868 | 0.023 |
| Eau Rouge | +5 | +37220 | 0.964 | 0.005 |
| Raidillon | +5 | +45740 | 0.908 | 0.019 |
| Прямая Kemmel | +5 | +64940 | 0.749 | 0.066 |
| Телекамера | +3 | +32660 | 0.994 | 0.002 |
| 911 · передняя часть | +5 | +40460 | 0.818 | 0.047 |
| 911 · статика | +3 | +30740 | 0.897 | 0.025 |
| Закат | +5 | +43820 | 0.762 | 0.067 |
| Стартовая решётка | +5 | +32900 | 0.993 | 0.002 |
| Из кокпита | +5 | +46460 | 0.932 | 0.012 |
| Мокрый подъём | +5 | +39260 | 0.942 | 0.021 |
| 911 · после торможения | +5 | +34340 | 0.868 | 0.036 |

Воспроизведение описано в [ENGINE_ARCHITECTURE.md](ENGINE_ARCHITECTURE.md). Ручная оценка и дефекты разбиты [по категориям](VISUAL_GAP_ANALYSIS.md). Для вывода о мерцании нужны серии движущихся кадров, для независимой приёмки нужны наблюдатели и аппаратный рендер.

## Контроль зазоров 911 на крупном плане

Увеличение разрешения активировало углубления в геометрии, отсутствующие в основной серии. [До исправления](evidence/hd/close.png) видны зубчатые швы на двери и капоте. [Повторная съёмка d79589d](evidence/hd-joints/close.png) при тех же параметрах камеры, машины и света после правки шага нормалей. [Параметры кадра](evidence/hd-joints/close.json) и [проверка выбора геометрии](evidence/panel-lod.json).

## Дополнительные кадры 1920 × 1080

Дополнительные снимки 065c755 в WebGL 2 при нативном размере буфера, Ultra, Chromium SwiftShader. По одному прогревочному и одному записанному кадру. Сравнение SSIM и LPIPS выше использует только основную серию 640 × 360.

- [911 · передняя часть](evidence/hd/close.png) · [параметры](evidence/hd/close.json) · 460 вызовов · 1029096 треугольников
- [Из кокпита](evidence/hd/cockpit.png) · [параметры](evidence/hd/cockpit.json) · 595 вызовов · 1424844 треугольников
