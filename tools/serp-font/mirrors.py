"""Exact, full-cell mirror catalogue for Azbuk. Run with Python + fontTools."""
import csv
import json
import runpy
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'azbuk'
FONTS = OUT / 'fonts'
RUS = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'
DIGITS = '0123456789'
AXES = ('↔', '↕')
read_ttf = runpy.run_path(str(ROOT / 'issledovanie/serp-micro/build.py'))['read']


def sources():
    for suffix, height in [('', 7), ('Mini', 5), ('Micro', 3)]:
        name = ('Серп ' + suffix).strip()
        part = '-' + suffix.lower() if suffix else ''
        raw = (FONTS / f'serp{part}-rows.js').read_text(encoding='utf8')
        data = json.loads(raw.split(' = ', 1)[1].strip().removesuffix(';'))
        bits, pixels = {}, {}
        ttf = read_ttf(suffix, height * 2)
        assert ttf.keys() == data.keys()
        for ch, rec in data.items():
            if suffix == 'Micro':
                w = len(rec) // height
                rows = [rec[i:i+w] for i in range(0, len(rec), w)]
            else:
                w = rec[0]
                rows = [format(v, f'0{w}b') for v in rec[1:]]
                rows.extend(['0' * w] * (height - len(rows)))
            bits[ch] = tuple(rows)
            raster = []
            for row in rows:
                for stroke in ('21', '12'):
                    raster.append('0' + ''.join(stroke if b == '1' else '00' for b in row) + '0')
            # The TTF reader also returns the space reserved under the baseline.
            expected = raster + ['0' * (2*w+2)] * (len(ttf[ch])-len(raster))
            assert expected == ttf[ch], (name, ch)
            pixels[ch] = tuple(raster)
        yield name, 'биты', bits
        yield name, 'пиксели', pixels
    raw = (FONTS / 'drafting-type-b.js').read_text(encoding='utf8')
    packed = json.loads(raw.split('const packed = ', 1)[1].split('};', 1)[0].rstrip().rstrip(',') + '}')
    yield 'Чертёжный · тип Б', 'клетки', {
        ch: tuple(format(int(row, 16), f'0{w}b') for row in code.split())
        for ch, (w, _, code) in packed.items()
    }


def compare(masks):
    by_shape = defaultdict(list)
    for ch, shape in masks.items():
        if any(set(row) - {'0'} for row in shape):
            by_shape[shape].append(ch)
    for ch, shape in masks.items():
        if shape not in by_shape:
            continue
        w, h = len(shape[0]), len(shape)
        assert all(len(row) == w for row in shape)
        axes = []
        for horizontal_flip in (True, False):
            reflected = tuple(row[::-1] for row in shape) if horizontal_flip else shape[::-1]
            restored = tuple(row[::-1] for row in reflected) if horizontal_flip else reflected[::-1]
            assert restored == shape
            diff = sum(a != b for row, mirror in zip(shape, reflected) for a, b in zip(row, mirror))
            axes.append((diff, tuple(by_shape.get(reflected, ()))))
        yield ch, w, h, axes


def main():
    lines = [
        '# АзъБукъ · зеркальность четырёх шрифтов', '',
        '[Редактор](../Zerkalius-azbuk.html) · [Все знаки и расхождения](mirrors.tsv) · [Расчёт](../tools/serp-font/mirrors.py)', '',
        '↔ — отражение относительно вертикальной оси, меняются левая и правая стороны. '
        '↕ — отражение относительно горизонтальной оси, меняются верх и низ.', '',
        'Сравниваем каждую исходную матрицу целиком. При начале в верхнем левом углу диапазоны равны '
        '0…W−1 и 0…H−1, центр ((W−1)/2, (H−1)/2). Для ↔ меняем x на W−1−x, для ↕ меняем y на H−1−y. '
        'Не сдвигаем рисунок, не отрезаем пустые края. Совпадение требует одинаковых размеров и нулевой разницы во всех клетках. '
        'Пробелы и другие пустые знаки исключены. Считаем символы по кодам Unicode, включая разные буквы одинакового рисунка.', '',
        'У Серпа биты задают рисунок до развёртывания. У пикселей яркость диагоналей 100% и 50%, '
        'есть два боковых поля. Одиночное отражение меняет диагонали местами. '
        'Поэтому даже у симметричной битовой буквы пиксели после отражения отличаются. '
        'Пиксели сверены с обоими слоями TTF. Для Чертёжного проверены клетки редактора до экранного преобразования сетки. '
        'Пользовательские правки браузера в расчёт не входят.', '',
        '| Шрифт | Уровень | Непустых | ↔ | ↕ | Обе симметрии |',
        '|---|---|---:|---:|---:|---:|']
    details = []
    with (OUT / 'mirrors.tsv').open('w', encoding='utf-8-sig', newline='') as f:
        writer = csv.writer(f, delimiter='\t', lineterminator='\n')
        writer.writerow(['Шрифт','Уровень','Знак','Unicode','Ширина','Высота','Различий ↔','Совпадает с ↔','Различий ↕','Совпадает с ↕'])
        for name, layer, masks in sources():
            records = list(compare(masks))
            same = [set(), set()]
            pairs = [set(), set()]
            for ch, w, h, axes in records:
                row = [name, layer, ch, f'U+{ord(ch):04X}', w, h]
                for axis, (diff, matches) in enumerate(axes):
                    if not diff:
                        same[axis].add(ch)
                    else:
                        for other in matches:
                            pairs[axis].add(tuple(sorted((ch, other))))
                    row.extend([diff, ' '.join(matches)])
                writer.writerow(row)
            stats = [len(records), len(same[0]), len(same[1]), len(same[0] & same[1])]
            lines.append('| ' + ' | '.join([name, layer, *map(str, stats)]) + ' |')
            print(name, layer, stats)
            if layer == 'пиксели':
                continue
            details.extend(['', f'## {name} · {layer}', '', '| Набор | ↔ | ↕ | Обе |', '|---|---|---|---|'])
            for label, chars in [('Русские прописные', RUS), ('Русские строчные', RUS.lower()), ('Цифры', DIGITS)]:
                cols = [' '.join(ch for ch in chars if ch in group) or '—' for group in (*same, same[0] & same[1])]
                details.append('| ' + ' | '.join([label, *cols]) + ' |')
                print(label, cols)
            details.extend(['', 'Пары, где после отражения получается другой рисунок из набора', ''])
            for axis, label in enumerate(AXES):
                text = ', '.join(f'`{a}` и `{b}`' for a,b in sorted(pairs[axis]))
                details.append(f'- {label} — ' + (text or 'нет пар'))
                print(label, text[:160])
    (OUT/'mirrors.md').write_text('\n'.join(lines + details) + '\n', encoding='utf8')


if __name__ == '__main__':
    main()
