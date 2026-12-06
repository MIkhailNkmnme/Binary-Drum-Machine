# Ромбовый Маятник · Углы вниз · Стробоскоп 17/1

Из [сохранённой сцены](../../../issledovanie/romb-403-xor/scene.json) рассчитаны состояния 1–512. Большой треугольник 1023×512 сохраняет исходные пиксели. Сверху к нему примыкают две повёрнутые на 180° фазы (1,0) и (0,1). Кадр с полями занимает 1080×576. [Макет кадра 416](frame-0416.png) сохраняет исходную чёрно-белую палитру.

Каждое состояние поля длится одну секунду. Мастер содержит 17 408 кадров при 34 кадрах/с, по два видеокадра на каждую из 17 фаз инверсии. Нечётное число смен сохраняет непрерывное чередование при переходе на следующее состояние поля. Инвертируются только записанные биты. Оба файла идут без звуковой дорожки и без аудиовходов.

Мастер хранит PNG RGB24 в MOV. Копия для YouTube удваивает RGB-пиксели ближайшим соседом и сохраняется в H.264 2160×1152. После сборки проверяются число кадров, длительность и временные метки. Декодированные RGB-кадры мастера сверяются с контрольными суммами исходных растров.

## Повторить выпуск

Нужны Node.js с `node:zlib.crc32`, зависимости из [зафиксированного package-lock](../romb-center-4096-2026-12-06/package-lock.json), Python, FFmpeg и FFprobe.

```sh
render=tools/youtube/romb-upper-sides-2026-12-06
node "$render/generate.cjs" /path/to/runtime /path/to/output --film /path/to/ffmpeg
python3 "$render/finish.py" master /path/to/output --ffmpeg /path/to/ffmpeg --ffprobe /path/to/ffprobe
python3 "$render/finish.py" encode /path/to/output --ffmpeg /path/to/ffmpeg
python3 "$render/finish.py" delivery /path/to/output --ffmpeg /path/to/ffmpeg --ffprobe /path/to/ffprobe
```

## Готовый ролик

[Смотреть на YouTube](https://youtu.be/FW4pphFbLU4) · [Скачать RGB-мастер и MP4](https://github.com/MIkhailNkmnme/Binary-Drum-Machine/releases/tag/romb-upper-sides-2026-12-06).

YouTube подтвердил открытый просмотр и входной файл H.264 2160×1152 при 34 кадрах/с. RGB-мастер доступен одним MOV. У MP4 три части и манифест сборки. Все контрольные суммы доступны в [results](results).
