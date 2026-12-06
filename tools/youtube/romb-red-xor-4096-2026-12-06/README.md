# Ромбовый Маятник · Красный XOR

Сцена из [ссылки владельца](source-url.txt) сохранена в [scene.json](scene.json). Движок v0.267 вычисляет все проходы. В готовом видео видны чётные состояния 2, 4, …, 4096. Это 2048 кадров при 6 кадрах/с и длительность 341⅓ секунды. Палитра берётся из ссылки. В кадре зафиксирована область исходного центрального треугольника размером 2047×1024. С подписью и краевой колонкой мастер имеет размер 2048×1080.

Мастер сохраняет PNG RGB24 в MOV. Подпись расположена ниже области битов. Ось и контур проходят только по свободным пикселям внутри области кадрирования. Звук мастера — стерео PCM 48 кГц. Музыка синтезируется по состояниям битов в восьми полосах центрального треугольника.

Для YouTube каждый пиксель RGB-мастера удваивается по обеим осям ближайшим соседом. Итог содержит 4096×2160 пикселей, H.264 и стерео AAC. Проверка сравнивает контрольные суммы всех декодированных кадров мастера с исходными RGBA. Для версии YouTube проверяются кадры, метки показа и полное декодирование.

## Повторить сборку

Установить зависимости Node.js из [package-lock](../romb-center-4096-2026-12-06/package-lock.json) в отдельный runtime. Нужны также Python с NumPy, FFmpeg и FFprobe.

```sh
node tools/youtube/romb-center-4096-2026-12-06/render.cjs \
  --runtime /path/to/runtime --engine a94fae4b \
  --scene tools/youtube/romb-red-xor-4096-2026-12-06/scene.json \
  --count 2048 --fps 6 --lossless --output /path/to/out/rgb-video.mov
python3 tools/youtube/romb-center-4096-2026-12-06/score.py /path/to/out/score-features.json /path/to/out/score.wav
python3 tools/youtube/romb-red-xor-4096-2026-12-06/finish.py /path/to/out
```

## Готовый ролик

[YouTube](https://youtu.be/qzYcZxq4r_g) подтвердил открытый доступ на канале Binary Drum Machine (Zerkalius). [Релиз с RGB-мастером и копией 4K](https://github.com/MIkhailNkmnme/Binary-Drum-Machine/releases/tag/romb-red-xor-4096-2026-12-06) содержит MOV целиком и MP4 в трёх частях с манифестом сборки. Контрольные суммы, исходные признаки партитуры и два последовательных кадра видео сохранены в [results](results).
