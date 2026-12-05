# Фрактальный Маятник · кадры 0–9128

Заказ владельца 5 декабря 2026: точная сцена по ссылке, все кадры 0–9128, собственная музыка и публикация public на резервном YouTube `binary`. **[Видео опубликовано на YouTube](https://youtu.be/KN4IB3T5lg4).** API подтвердил `public`, `processing=succeeded` и правильный резервный канал; независимый YouTube oEmbed вернул HTTP200 с совпадающим названием и автором. **[Архив MP4 в GitHub Release](https://github.com/MIkhailNkmnme/Binary-Drum-Machine/releases/tag/fractal-9128-music-2026-12-05)** сохранён двумя частями с подтверждёнными GitHub размерами и SHA-256.

- Вход: [source-url.txt](source-url.txt), декодированная [scene.json](scene.json). Старое состояние не содержит скорости нижних и общего прохода: скорость нижних 1, новый общий проход выключен.
- 9129 состояний. Скорость ползунка 35 даёт 264 мс на тик, шаг сцены 2. С сохранением каждого состояния частота `250/33` = 7,575757… кадра/с, длительность 1205,028 с.
- N2048, уровень8: 6561 верхняя фигура, 3280 нижних промежутков. Основной треугольник2047×1024. XOR, обе группы движения включены. Все цвета и параметры из ссылки сохраняются.
- [render.cjs](render.cjs) использует настоящий `advanceFrame` и `exportFramePixels` рабочего движка. Рендер читает HTML, движок и модули из закреплённого Git-коммита `2e2fb185`, версия0.251; хеш будет в render-manifest. Последующее добавление новой кнопки1/2 в сайте не меняет уже загруженный процесс.
- Движок рисует точные пиксели в исходном2047×1024. Промежуточный MKV — lossless H.264 RGB. Для YouTube целое увеличение2× до4094×2048, ближайший сосед, H.264 высокого качества и AAC. Кадры не обрезаются.
- [score.py](score.py) получает статистику единиц/нулей и изменений в1024 фиксированных точках шахматной решётки, по8 горизонтальным полосам. Ноты и аранжировка новые; синтезаторы — собственные функции [hub-rhomb-dark-score.py](../hub-rhomb-dark-score.py). Синусы/FM, вычисленные огибающие и шум с фиксированным seed10243968; внешних аудиовходов нет. СтереоPCM48kHz,6336сэмплов на кадр, длительность точно равна видео.
- Выполнены расчёт → синтез музыки → MP4 → метаданные/полное декодирование → API-загрузка на Binary Drum Machine → независимая проверка публичной ссылки → GitHub Release. Доказательства: [MP4](verified-manifest.json), [YouTube API](youtube-status.json), [публичный oEmbed](public-verification.json), [архив и SHA-256](release-proof.json). Тесты сайта, синтаксические и браузерные прогоны не выполнялись. Прослушивание и субъективная приёмка остаются владельцу.

Зависимости `jsdom26.1.0`, `@napi-rs/canvas0.1.81` закреплены в package-lock; Python использует numpy. FFmpeg отдельно. Runtime вне Git, готовые видео/WAV в `Downloads/fractal-9128-2026-12-05/`.

```powershell
node tools/youtube/fractal-9128-2026-12-05/render.cjs --runtime <runtime> --output <новый-lossless.mkv> --fps 250/33 --scale 1
python tools/youtube/fractal-9128-2026-12-05/score.py <score-features.json> <новый-score.wav>
```

Описание публикации: [youtube-description.txt](youtube-description.txt). OAuth/ключи и квитанции с URL сессии загрузки в Git не включаются.

## Промежуточные кадры

Просмотрены при изготовлении: кадры512,2048 и8192. Это вычисленные состояния видео, не проверка браузерного интерфейса. Native-рендер полного интервала завершён успешно: [render-manifest.json](render-manifest.json), музыка — [score-manifest.json](score-manifest.json). [Конечный MP4](verified-manifest.json) полностью декодирован без ошибок, 9129 кадров и стереозвук подтверждены.

![Кадр512](previews/frame-0512.png)

![Кадр2048](previews/frame-2048.png)

API5декабря подтвердил reserve binary UCfSuKG2l-kwR5faL9TsStyg и разрешение длинных загрузок. Исходный MP4 длится1205.028с; YouTube показывает округлённые20:06. Публичный oEmbed проверен без cookies и без скачивания медиа. yt-dlp не подтвердил метаданные; успешная независимая проверка выполнена официальным oEmbed, это явно записано в proof.
## Архив готового MP4

`archive_release.py <папка-вывода>` принимает только файл из verified-manifest с успешным полным декодированием, сверяет SHA-256 и сохраняет его в GitHub Release. По [ограничению GitHub](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases#storage-and-bandwidth-quotas) каждый файл выпуска меньше 2 GiB. Здесь каждый файл ограничен 1900 MiB: большой MP4 передаётся последовательными сырыми частями `.part001`, `.part002` и далее. Это точные байты исходного MP4, без дополнительного кодирования. GitHub подтверждает размер и SHA-256 каждой части; `archive-manifest.json` содержит порядок, ссылки и SHA-256 целого. `release-proof.json` появляется только после успешной отправки всех частей. Существующие отличающиеся файлы не заменяются автоматически.

Для сборки большого файла скачать все части и manifest в одну пустую папку и выполнить там Python:

```python
import hashlib
import json
from pathlib import Path

base = Path('.')
manifest = json.loads((base / 'archive-manifest.json').read_text(encoding='utf-8'))
destination = base / manifest['file']
with destination.open('xb') as output:
    for part in manifest['parts']:
        digest = hashlib.sha256()
        size = 0
        with (base / part['file']).open('rb') as source:
            while block := source.read(2 * 1024 * 1024):
                output.write(block)
                digest.update(block)
                size += len(block)
        if size != part['bytes'] or 'sha256:' + digest.hexdigest() != part['digest']:
            raise RuntimeError('Часть архива не совпала: ' + part['file'])
with destination.open('rb') as source:
    digest = hashlib.file_digest(source, 'sha256').hexdigest()
if destination.stat().st_size != manifest['bytes'] or 'sha256:' + digest != manifest['digest']:
    raise RuntimeError('SHA-256 собранного MP4 не совпал')
print(destination, 'SHA-256 подтверждён')
```
