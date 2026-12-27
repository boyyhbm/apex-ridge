# Воспроизведение проверок

Исходники тестов относятся к c88d82c. Результаты представлены в [отчёте](../../RACING_EXPERIENCE.md). Для тестов нужен Node 24, npm ci, Python Playwright, /usr/bin/chromium и playwright install ffmpeg. В корне проекта выполнить команды [ONLINE.md](../../ONLINE.md) и использовать локальный HTTP на 3961, локальный Worker на 3982 или Node-сервер на 3991. Для последнего варианта использовать PORT=3991 npm run server.

| Команда из корня | Проверка |
|---|---|
| `node scripts/validation/grid-lap.mjs ws://127.0.0.1:3982/grid` | Полный круг Spa |
| `node evidence/experience/eight.mjs` | Восемь участников и девятое подключение |
| `python evidence/experience/reconnect.py` | Закрытая комната и возврат гостя на Worker |
| `python evidence/experience/cruise.py` | Два профиля Chromium, короткая гонка на Node |
| `python evidence/experience/pages-link.py` | Подстановка и проверка адреса на Pages без подключения |
| `python evidence/experience/public.py https://boyyhbm.github.io/apex-ridge/` | Состояние загрузки и одиночный заезд на текущей Pages с проверкой исходного коммита игры |

Тестовые снимки и видео сохраняются в capture. Для journey.webm использовался scripts/delivery/online.py, указанный в ONLINE.md. При смене игрового коммита проверку версии следует обновлять осознанно. Серверные тесты выполняются с синтетическим вводом. Результаты проверки проводного руля и тарифных лимитов работающего облачного сервиса здесь отсутствуют.
