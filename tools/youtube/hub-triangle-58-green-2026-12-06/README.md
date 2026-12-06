# Чёрный треугольник 5.8 · зелёные биты

Исходник — чёрный ромб «Треугъ» в Хабе, поле 3 (треугольник 5.8). Рендер запускает штатный HubTrianglePlayback из коммита `1dbf2989`, выбирает только поле 3, использует режим края «Край» и запрашивает последовательно каждый кадр. Поле 2047×1024 показано в положении Хаба, без сдвига, зеркала или изменения масштаба. Единицы окрашены в `#4dff00`, нули и пустота в `#000000`.

[Кадр 416](frame-0416.png) имеет SHA-256 распакованных RGB-пикселей `221abcbfc924ccb7c70ce9bbff5f9606cb8834f9755933933cce96d75813cfca`. Диапазон видео 1–3072, 12 кадров/с, 4:16. MOV с PNG-кадрами RGB. Без аудио.

## Сборка

Нужны Node.js, jsdom из [зависимостей рендера](../romb-center-4096-2026-12-06/package-lock.json) и FFmpeg.

```sh
release=tools/youtube/hub-triangle-58-green-2026-12-06
node "$release/render.cjs" /path/to/runtime /path/to/output preview /path/to/ffmpeg
node "$release/render.cjs" /path/to/runtime /path/to/output film /path/to/ffmpeg 3072
```
