# Медиа GitHub Pages · v0.002

67 самых больших ZIP/MP4 из Git перенесены на существующий публичный домен R2. Их оригиналы остаются в репозитории. Перенос этих файлов освободил в артефакте Pages 889 445 639 байт.

`manifest.json` содержит `version: 1` и `files`: `path` относительно корня Git, `bytes`, полный `sha256`, `key` и `url`. Ключ `pages-media/<полный SHA-256>/<имя>` неизменяем. `results/verified.json` содержит для каждого завершённого файла `path`, `sha256`, `url`, `publicSha256`, `publicBytes`, `verified: true`, `verifiedAt`. Запись означает чтение всех байтов через публичный HTTPS-адрес и совпадение SHA-256 с локальным оригиналом.

В разделе `pinnedSources` того же манифеста хранятся два набора признаков для синтеза музыки к видео от 5 декабря. Их прямые адреса закреплены за коммитом `56f7d2d6300de06e108c18c4b02b1a955707cd94`. Публичные файлы целиком прочитаны и сверены с байтами Git. Это освобождает в артефакте Pages ещё 6 730 383 байта. Старый адрес в браузере открывает закреплённый оригинал через `asset-redirects.json`. Для программного чтения используйте прямые ссылки. [Фрактальный маятник](https://raw.githubusercontent.com/MIkhailNkmnme/Binary-Drum-Machine/56f7d2d6300de06e108c18c4b02b1a955707cd94/tools/youtube/fractal-9128-2026-12-05/score-features.json) · [Фрактальные ромбы](https://raw.githubusercontent.com/MIkhailNkmnme/Binary-Drum-Machine/56f7d2d6300de06e108c18c4b02b1a955707cd94/tools/youtube/fractal-rhombs-9128-2026-12-05/score-features.json)

Запуск публикации из корня репозитория в PowerShell:

```powershell
./tools/pages-media/publish.ps1
```

Обёртка использует существующий профиль `%APPDATA%/Zerkalius/connections` и Python из `%LOCALAPPDATA%/Zerkalius/media-publish/venv`. DPAPI credentials передаются только окружению дочернего процесса; в репозиторий и журнал не записываются. Одновременно запускать только один publisher. Четыре рабочих потока передают отдельные файлы; единая блокировка защищает атомарное обновление proof. `HEAD` проверяет существующий объект, `PUT If-None-Match: *` запрещает перезапись. После сетевой ошибки следующий заход снова проверяет `HEAD`. При повторном запуске уже подтверждённые URL/размеры/SHA пропускаются, незавершённые файлы продолжаются с проверки объекта. Частичной публикации недостаточно для сборки Pages.

Для сборки Ромба 2 с совместимостью iOS 10 ещё два архивных отчёта рендера закреплены за коммитом `30a2e1a9e62b9377ae920a13517cac84660f76d6`. Манифест хранит публичные адреса и SHA-256. Это освободило 3 330 288 байт для планшетной версии. [Покадровый отчёт](https://raw.githubusercontent.com/MIkhailNkmnme/Binary-Drum-Machine/30a2e1a9e62b9377ae920a13517cac84660f76d6/tools/youtube/primary-lower-4096-2026-12-11/results/render.json) · [Сжатый отчёт фаз](https://raw.githubusercontent.com/MIkhailNkmnme/Binary-Drum-Machine/30a2e1a9e62b9377ae920a13517cac84660f76d6/tools/youtube/phase-cycle-2026-12-11/results/render-video-frames.json.gz)

Сборка публикуемого артефакта:

```powershell
npm ci --prefix tools/romb-tablet --ignore-scripts --no-audit --no-fund
python tools/pages-media/build.py --output <новый-каталог>
```

Сборщик берёт только `git ls-files`, проверяет исходные размеры/SHA и соответствие полного proof, сохраняет `.nojekyll`, не включает `.git*`, создаёт `asset-redirects.json`. Лимит сборки — 980 000 000 байт. Workflow публикует только этот каталог. Git-файлы не удаляются и не перемещаются.

`results/link-rewrites.json` перечисляет изменённые потребители. HTML `video/source`, обычные ссылки и `music/catalog.json` направлены прямо на R2. Генератор музыкального каталога разрешает пути через манифест; генератор телефона также учитывает R2 при выводе `source` и ссылок. Исторические JSON-подтверждения, пути локальных генераторов, имена внутри ZIP и исходные media manifests оставлены как описание файлов в Git. Это не адреса активных браузерных плееров. Регенерация изменённого медиа требует отдельного обновления SHA-манифеста и новой публикации, а не перезаписи старого R2-объекта.

404-страница обеспечивает переход по старым адресам при открытии в браузере. Это клиентский переход, а не HTTP redirect: старые внешние встраивания `<video src="старый-адрес">`, программы скачивания и запросы `fetch` он не восстанавливает. Внутренние плееры используют новые прямые адреса. Cross-origin `download` может открывать MP4 в браузере; для сохранения доступна штатная команда плеера/браузера. Проверка доставки медиа не является проверкой приложений или визуальной приёмкой.

Ограничение опубликованного сайта 1 GB и таймаут развёртывания 10 минут описаны в [официальных лимитах GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). Публикация подготовленного артефакта описана в [руководстве по собственному workflow Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).
