# Вертикальный Ромбовый Маятник · 1 024–3 968

Сцена владельца восстановлена из [настроек](scene.json) ссылки Ромбомаятника. Высота ромба N = 1024, поле 1023 × 2047. Половины идут навстречу по вертикали, включён перескок, биты накапливаются по XOR. Раскраска идёт по сторонам от оси, в палитре `#ff0000` и `#111814`. В кадр входит сохранённая рамка GIF от (0, 0) до (1023, 516), в масштабе 1:1. В 4K каждый исходный пиксель занимает 4 × 4 пикселя.

Состояния 1024, 1028 и далее до 3968 включительно дают 737 состояний при шести состояниях в секунду. В конце ещё две секунды стоит кадр 3968 с надписью `1001100.online` по центру. Общая длительность 2:04,833. Мастер MP4 в 4096 × 2160, 24 кадра/с, H.264 и стерео AAC 48 кГц.

## Музыка из битов

[Данные кадров](frames.json) содержат количества изменившихся нулей и единиц и суммы их координат в восьми полосах каждой половины. Для каждой строки берётся каждый четвёртый столбец, со сдвигом по номеру строки. Раздельно измеряются рамка и остальная часть поля. [Генератор](../hub-rhomb-dark-score.py) группирует три состояния на долю при 120 BPM. Плотность изменений управляет акцентами и громкостью, доля единиц и их распределение выбирают ноты во фригийском ладу от ре. Когда в рамке нет изменений, ноты продолжают строиться по остальному полю.

Бас и щипковые звуки собраны из синусоид и их гармоник. Бас-барабан использует затухающую синусоиду с падением частоты. Малый барабан и тарелка используют осцилляторы и детерминированный шум с семенем 10243968. Аудиовходов нет. Анализ WAV дал −17,0 LUFS и истинный пик около −1,0 dBTP.

## Воспроизведение

Запустить из корня проекта с Node.js 24.22.3 и `@napi-rs/canvas` 0.1.88, Python 3.12.14 с NumPy 2.3.5 и Pillow 13.0.0, FFmpeg 7.0.2. Шрифт финала DejaVu Sans Mono Bold. [Движок Ромбомаятника](../../../mayatnik/mayatnik-rhomb-pendulum.js) для расчёта взят из дерева 7b8db7c5. Промежуточный RGBA занимает 1,45 ГиБ. При повторном запуске с `--resume` генератор проверяет последний записанный кадр побайтно и продолжает запись.

```bash
out=/путь/romb-vertical-1024
mkdir -p "$out"
node --expose-gc --max-old-space-size=512 tools/youtube/build-hub-rhomb-video.cjs "$out/render" \
  --scene tools/youtube/romb-vertical-1024/scene.json
python3 tools/youtube/hub-rhomb-dark-score.py "$out/render.json" "$out/romb-vertical-dark.wav"
python3 tools/youtube/romb-vertical-1024/final-title.py "$out/render.rgba" "$out/final-with-title.png"
ffmpeg -f rawvideo -pixel_format rgba -video_size 1023x516 -framerate 6 -i "$out/render.rgba" \
  -loop 1 -framerate 24 -t 2 -i "$out/final-with-title.png" -i "$out/romb-vertical-dark.wav" \
  -filter_complex_threads 1 \
  -filter_complex '[0:v]scale=4092:2064:flags=neighbor:out_color_matrix=bt709,pad=4096:2160:2:48:color=0x0b1620,format=yuv420p,setsar=1,fps=24[body];[1:v]scale=out_color_matrix=bt709,format=yuv420p,setsar=1[title];[body][title]concat=n=2:v=1:a=0[out]' \
  -map '[out]' -map 2:a:0 -r 24 -c:v libx264 -preset superfast -threads 2 -crf 16 -maxrate 50M -bufsize 100M -g 120 \
  -colorspace bt709 -color_trc bt709 -color_primaries bt709 \
  -c:a aac -b:a 256k -movflags +faststart "$out/romb-vertical-1024-3968-4k.mp4"
```

[Мастер MP4, звуковая дорожка WAV и финальный кадр](https://github.com/MIkhailNkmnme/Binary-Drum-Machine/releases/tag/romb-vertical-1024-3968-2026-11-29).

SHA-256 мастера MP4 `1dec645bd6a6c7096c90f019b8f1cf5b2e69fa36294dce3ab8f0afb92661b7a2`.

[Открытый выпуск на Mikhail Nikname](https://youtu.be/R9zr-kg9gkM). Публикация подтверждена Studio, проверки авторских прав и правил сообщества завершены без замечаний.
