# Living World · архитектурный слой RC.2

Откройте [Ridge.blend](Ridge.blend) в Blender 4.3.2. Единица сцены равна метру. Все шесть зон привязаны к точкам из living/registry.js. Камеры 18, 19, 20 повторяют парк. В параметрах сцены Basis preview = 0 включает Cycles с лампами, Basis preview = 1 показывает упакованные поля освещённости. Sky gain и Lamp gain регулируются независимо. Отдельно редактируются профили фасадов, фаски и массивы солнцезащитных ламелей Geometry Nodes.

Это мастер архитектурного слоя. В нём нет всего динамического мира. Машины, декоративные посадки, сервисное оборудование и сетка ландшафта добавляются движком. Серые объекты occlusion_only участвуют в расчёте переноса света. В GLB они не экспортируются.

## Пересборка из корня проекта

Нужны Blender 4.3.2 с Cycles и glTF, Python с NumPy, Pillow и SciPy, Node 24, glTF-Transform CLI 4.5.1. Используйте отдельную рабочую копию для пересборки. Последняя команда publish заменяет редактируемый файл. До её запуска сохраните ручные изменения.

```sh
export APEX_BUILD="$(mktemp -d)"
ATLAS=1024 SAMPLES=8 blender -b --factory-startup --python-exit-code 1 -P scripts/studio/master.py
python scripts/studio/encode.py "$APEX_BUILD"
gltf-transform meshopt "$APEX_BUILD/studio.glb" living/media/studio.glb --level high --quantize-position 16 --quantize-texcoord 16
node scripts/studio/check.mjs
blender -b "$APEX_BUILD/Ridge.blend" --python-exit-code 1 -P scripts/studio/publish.py
CHECK_VIEWS=18,19,20 CHECK_PERCENT=40 CHECK_SAMPLES=2 blender -b scripts/studio/Ridge.blend --python-exit-code 1 -P scripts/studio/diagnostic.py
sh scripts/studio/resolve.sh 18 19 20
```

Последняя команда опциональна. Для неё требуются ImageMagick и oidnDenoise. Диагностические кадры 768×432 показывают геометрию, а не сравнительный рендер всего парка. Для просмотра в полном разрешении задайте CHECK_PERCENT=100 и увеличьте CHECK_SAMPLES.

UV0 задаёт масштаб отделки. UV1 (вторая координата glTF, Irradiance в Blender) содержит 118 неперекрывающихся участков стен, полов, потолков и подиумов. Поверхности принимают два расчёта DIFFUSE без цвета материала. В первом включено небо без ламп, во втором только лампы. Используются прямой и непрямой свет, три диффузных отскока. Солнце не запекается. Свет хранится в логарифмических RGB8 PNG, декодируется в линейную яркость по формуле (2^(9×x)−1)/8 и заменяет непрямой diffuse на принимающих поверхностях. В экранных материалах и на автомобилях остаётся собственная модель. Декодер проверяет пределы представления. Это предварительный расчёт для выбранных поверхностей, с ограниченной плотностью теней, без динамического пересчёта непрямого света на каждое открывание ворот.

## Остальные ресурсы

Отдельное окружение сборки должно предоставлять @gltf-transform/core, extensions и functions 4.5.1, sharp и meshoptimizer. Для воспроизведения новых CC0-ассетов нужны curl и доступ к API Poly Haven. Сетевые файлы складываются в каталог параметра 1. В игре исходники из API не запрашиваются.

```sh
node scripts/park-assets/kit.mjs "$APEX_BUILD" living/media
node living/canopy-pack.mjs "$APEX_BUILD" living/media
node living/canopy-mid.mjs
node living/terrain-check.mjs
npm run build
```

Оборудование и транспорт загружаются по расстоянию. Кузов и кабина доступны для осмотра отдельно от статического освещения. Методы контроля опубликованы в [отчёте RC.2](../../evidence/rc2/).
