# XOR-бинокль ЧБ

Два встречных ромба XOR при N = 2048. Поле 4095 × 2048, белый цвет соответствует 0, чёрный — 1. В начале видна вся высота поля, потом в кадре только фиксированное центральное окно. Верхняя часть называется «Врата битпространства». [Исследование](https://1001100.online/issledovanie/bitnokol/)

## Воспроизведение сборки

Понадобится Node.js 22 с зависимостями из [готового lock-файла](../../tools/youtube/romb-center-4096-2026-12-06/package-lock.json), Python 3.11 и FFmpeg с PNG и libx264. Параметры взяты из `scene.json`, точная ссылка сохранена в `source-url.txt`. `render.cjs` загружает исходники Маятника из коммита `55e04ee590524c9c45e94186dfef80f064ba6498`. Расчёт начинается с пустого поля. Каждый проход входит в видео отдельным состоянием, исходный шаг проигрывателя 23 в монтаж не переносится.

```sh
node issledovanie/bitnokol/render.cjs "$runtime" "$output" film ffmpeg cold
node issledovanie/bitnokol/render.cjs "$runtime" "$output/study" study 4098 cold
python3 issledovanie/bitnokol/finish.py "$output" --runtime "$runtime"
python3 issledovanie/bitnokol/append-overview.py "$output"
```

Мастер использует PNG RGB в MOV. В движущихся частях один бит занимает один пиксель. Правый столбец дополняет ширину 2047 до 2048. Во вступлении всё поле уменьшено до ширины ролика и дополнено схемами. В финале шесть секунд показывается весь кадр 1024 с подписями верха, низа и стыка. Интернет-версия в MP4 и точный MOV лежат в одном выпуске. Объяснения сделаны титрами и схемами, аудиодорожки и сторонние материалы отсутствуют.

`results/field-data.json` содержит положения вершин и хеши опорных кадров. `results/period-study.json` содержит диапазон проверки, периодические сравнения строк, распределения по столбцам и проверку зеркальности. `results/video-verification.json` подтверждает число видеокадров и точность RGB в пяти опорных местах монтажа. `results/video-together-verification.json` также фиксирует заключительный кадр.


## Стык в один ряд

Контрольный сценарий `control/scene.json` меняет только `singleMiddleRow`. Ссылка
`control/source-url.txt` открывает кадр 1024. Ширина 4095, встречное движение, XOR
соседей в нижней части и отсутствие переноса за боковые края совпадают с черновиком.
В нижней части движущегося видео 1023 строки поля, до 1024 добавляется чёрная строка.

```sh
node issledovanie/bitnokol/render.cjs "$runtime" "$output" film ffmpeg cold single
node issledovanie/bitnokol/render.cjs "$runtime" "$output/study" study 4098 cold single
node issledovanie/bitnokol/render.cjs "$runtime" "$output/study" compare 2048 cold
python3 issledovanie/bitnokol/finish.py "$output" --runtime "$runtime" --single
```

`compare` запускает два поля из пустой решётки и сравнивает значения в опорных кадрах.
Верх сравнивается напрямую. Для сравнения низа пропускается широкая строка 1024
версии с двумя рядами. В метрике без смещения сравниваются все общие координаты
в нижней части, включая пустые клетки, нули и единицы как три разных состояния.
`finish.py --single` использует нативный кроп, проверяет RGB кадры, добавляет подписанное
изображение обеих частей и собирает веб-версию. Ролик без звуковой дорожки.


## Стык в один ряд, поле 2N

Сценарий `wide/scene.json` увеличивает ширину до 4096. Стык по-прежнему состоит
из одной общей строки. В движущихся частях используется вся ширина окна в
2048 бит, а в нижнем фрагменте кадр дополняется одной чёрной строкой до высоты 1024. В остальном порядок глав и частота совпадают с предыдущим роликом.

```sh
node issledovanie/bitnokol/render.cjs "$runtime" "$output" film ffmpeg cold wide
node issledovanie/bitnokol/render.cjs "$runtime" "$output/study" study 1026 cold wide
python3 issledovanie/bitnokol/finish.py "$output" --runtime "$runtime" --wide
```
