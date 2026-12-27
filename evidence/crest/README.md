# Spa · 8502b0b

[Описание вариантов и ссылки на кадры](../../RENDERING_2.md)

Каталоги base, tall, layer, trim, pad и coverage содержат контроль 1.5.3 и варианты A–E в 1120×630. Эталонные пары в 1920×1080 хранятся в ../raidillon/final и final. Версия 1.5.4 в 640×360 проверялась также в движении, через опубликованную страницу и автономный диагностический комплект.

Для воспроизведения запустить команды из корня проекта с установленными зависимостями Node, Python, Chromium и Playwright. Для проверки сходства нужны NumPy, Pillow, SciPy, torch, torchvision, LPIPS и веса SqueezeNet 1.1. Рабочая копия сравниваемой версии 42534dc должна иметь собственные зависимости Node. Метаданные инструментов записаны рядом с PNG.

```bash
node evidence/crest/inputs.mjs /path/to/42534dc
python evidence/crest/roots.py
python scripts/visual/capture.py . /tmp/crest --manifest scripts/visual/crest.json --engine local --plain --width 1920 --warmup 0 --quality 2 --scenes rise summit driver
python scripts/visual/capture.py . /tmp/move --manifest evidence/crest/motion.json --engine local --plain --width 640 --warmup 0 --quality 2 --drive --frames 12 --playback-hz 10
python evidence/crest/difference.py
python evidence/crest/verify.py
```

Используйте --software для диагностического рендера в отсутствие GPU. Скрипт public.py ожидает публикацию именно 1.5.4. Два последних скрипта читают сохранённые снимки и протоколы. В архиве отсутствуют сторонние изображения GT7 и −34°. Внешние ориентиры перечислены в [каталоге источников](../phase2/references.json).
