# Чёрный треугольник 5.8 · зелёные биты

Исходник — чёрный ромб «Треугъ» в Хабе, поле 3 (треугольник 5.8). Рендер запускает штатный HubTrianglePlayback из коммита `1dbf2989`, выбирает только поле 3, использует режим края «Край» и запрашивает последовательно каждый кадр. Поле 2047×1024 показано в положении Хаба, без сдвига, зеркала или изменения масштаба. Единицы окрашены в `#4dff00`, нули и пустота в `#000000`.

[Кадр 416](frame-0416.png) имеет SHA-256 распакованных RGB-пикселей `221abcbfc924ccb7c70ce9bbff5f9606cb8834f9755933933cce96d75813cfca`. Видео начинается с кадра 0 Хаба и содержит 3072 последовательных состояния (общие шаги 1–3072), 12 кадров/с, 4:16. После края нумерация Хаба начинает новый круг без очистки поля. MOV с PNG-кадрами RGB. Без аудио.

## Просмотр в браузере

[Смотреть без скачивания](https://1001100.online/tools/youtube/hub-triangle-58-green-2026-12-06/watch.html). В MP4 сохранены все 3072 кадра, 12 кадров/с. Справа добавлен один чёрный столбец для чётной ширины. Для точного сравнения пикселей используется RGB-мастер.

```sh
ffmpeg -i hub-triangle-58-green-0001-3072-rgb-lossless.mov -map 0:v:0 -an \
  -vf "pad=2048:1024:0:0:black,scale=out_color_matrix=bt709,format=yuv420p" \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:v libx264 -preset veryfast -crf 19 -maxrate 5M -bufsize 10M \
  -movflags +faststart hub-triangle-58-green-watch.mp4
```

## Исходный кадр и проход вверх

[Кадр 0 Хаба](hub-frame-0000.png) совпадает с первым кадром видео по всем пикселям. В нижней строке 1024 единицы. В режиме «Снизу ↑» Ромбового Маятника первая строка над ней вычисляется как XOR соседних единиц, поэтому сверху получаются нули. [Результат прохода](mayatnik-base-up.png) · [Проверка](results/base-up-preview.json) · [Открыть режим в Маятнике](https://1001100.online/mayatnik/romb.html#romb=eyJ2ZXJzaW9uIjoyLCJzZXR0aW5ncyI6eyJyb3dzIjoyMDQ4LCJmYWN0b3IiOjEsImhlaWdodEZhY3RvciI6ImZyYWN0aW9uIiwiaGVpZ2h0RnJhY3Rpb24iOnsibnVtZXJhdG9yIjoxLCJkZW5vbWluYXRvciI6Miwic3VidHJhY3RPbmUiOmZhbHNlfSwiaG9yaXpvbnRhbE1vdGlvbiI6Im9mZiIsInZlcnRpY2FsTW90aW9uIjoib2ZmIiwidHJpYW5nbGVPbmx5Ijp0cnVlLCJ0cmlhbmdsZVNpZGUiOiJib3RoIiwiYnVpbGRNb2RlIjoieG9yIiwidmVydGV4Um91dGUiOiJiYXNlVXAiLCJiaXRQYWxldHRlIjpbIiMwMDAwMDAiLCIjNGRmZjAwIl0sImZpZWxkQmFja2dyb3VuZCI6ImJsYWNrIiwic2hvd1ZlcnRleEZsYXNoIjpmYWxzZSwic2hvd1ZlcnRleE91dGxpbmUiOmZhbHNlLCJzdHJvYmVBdXRvIjpmYWxzZX0sImZyYW1lIjoxLCJsYXAiOjAsInJvdXRlcyI6W1tbMCxmYWxzZV1dLFtbMCxmYWxzZV1dLFtbMCxmYWxzZV1dXSwiY2FtZXJhcyI6W10sInBoYXNlIjp7ImZhY3RvciI6MCwicGFnZSI6MX19).

[Сверка всего видео](results/verified-master.json) · [SHA-256 каждого RGB-кадра](results/rgb-frame-sha256.txt).

[Скачать RGB-мастер и кадры](https://github.com/MIkhailNkmnme/Binary-Drum-Machine/releases/tag/hub-triangle-58-green-2026-12-06).

## Сборка

Нужны Node.js, jsdom из [зависимостей рендера](../romb-center-4096-2026-12-06/package-lock.json) и FFmpeg.

```sh
release=tools/youtube/hub-triangle-58-green-2026-12-06
node "$release/render.cjs" /path/to/runtime /path/to/output preview /path/to/ffmpeg
node "$release/render.cjs" /path/to/runtime /path/to/output preview /path/to/ffmpeg 0
node "$release/render.cjs" /path/to/runtime /path/to/output up-preview /path/to/ffmpeg
node "$release/render.cjs" /path/to/runtime /path/to/output film /path/to/ffmpeg 3072
python3 "$release/verify.py" /path/to/output /path/to/ffmpeg /path/to/ffprobe
```
