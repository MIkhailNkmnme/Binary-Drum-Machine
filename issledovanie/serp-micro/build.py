"""Rebuild masks.json from the published TTF masters with fontTools."""
import json
from pathlib import Path
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
RUS = "абвгдеёжзийклмнопрстуфхцчшщъыьэюя"
DIGITS = "0123456789"
LAT = "abcdefghijklmnopqrstuvwxyz"
SETS = [RUS, DIGITS, RUS+DIGITS, RUS+DIGITS+LAT, RUS+RUS.upper()]


def raster(font, glyph):
    # Every contour in these faces is one axis-aligned pixel at 16 ppem.
    table = font["glyf"]
    coords, ends, flags = table[glyph].getCoordinates(table)
    unit = font["head"].unitsPerEm // 16
    assert 16 * unit == font["head"].unitsPerEm
    start, points = 0, set()
    for end in ends:
        corners = set(coords[start:end+1])
        x, y = min(corners)
        assert corners == {(x+dx,y+dy) for dx in (0,unit) for dy in (0,unit)}
        assert x % unit == y % unit == 0
        points.add((x//unit, -y//unit-1))
        start = end+1
    return points


def read(face, height):
    font = TTFont(HERE.parents[1] / "_fonts" / ("ZerkSerp"+face+".ttf"))
    unit = font["head"].unitsPerEm // 16
    masks = {}
    for code, name in font.getBestCmap().items():
        advance = font["hmtx"][name][0]
        assert advance % unit == 0
        width = advance // unit
        primary = raster(font, name)
        secondary = raster(font, name+".secondary") if name+".secondary" in font["glyf"] else set()
        assert not (primary & secondary)
        assert all(0 <= x < width and -height <= y < 2 for x,y in primary|secondary)
        rows = ["".join("2" if (x,y) in primary else "1" if (x,y) in secondary else "0"
                        for x in range(width)) for y in range(-height, 2)]
        masks[chr(code)] = rows
    return masks


def report(masks, alphabet):
    missing = "".join(ch for ch in alphabet if ch not in masks)
    alphabet = [ch for ch in alphabet if ch in masks]
    groups = {}
    for ch in alphabet:
        groups.setdefault(tuple(masks[ch]), []).append(ch)
    same = ["".join(group) for group in groups.values() if len(group)>1]
    # Read a row of glyphs as a stream of entire vertical columns.
    columns = {ch:tuple(zip(*masks[ch])) for ch in alphabet}
    prefixes = [[a,b] for a,x in columns.items() for b,y in columns.items()
                if len(x) < len(y) and x == y[:len(x)]]
    return {"prefixes":prefixes, "missing":missing, "total":len(alphabet), "unique":len(alphabet)-sum(map(len,same)), "patterns":len(groups), "same":same}


if __name__ == "__main__":
    data = {}
    for face, height in [("Micro", 6), ("Mini", 10), ("Fold", 7), ("", 14)]:
        masks = read(face, height)
        reports = [report(masks, abc) for abc in SETS]
        print(face or "Regular", [(s["unique"], s["total"], len(s["prefixes"])) for s in reports])
        counts = {}
        chars = [ch for ch in masks if ch.isalpha() or ch in DIGITS]
        for label, alphabet in [("alphanumeric", chars), ("all", list(masks))]:
            group = report(masks, alphabet)
            group["bright"] = sum(row.count("2") for c in alphabet for row in masks[c])
            group["dim"] = sum(row.count("1") for c in alphabet for row in masks[c])
            counts[label] = group
        data[face or "Regular"] = dict(masks=masks,reports=reports,counts=counts)
    micro = data["Micro"]["masks"]
    groups = data["Micro"]["counts"]
    taken = {tuple(rows) for rows in micro.values() if len(rows[0]) == 8 and "2" in "".join(rows)}
    groups["occupied3x3"] = len(taken)
    print("Micro 3x3", len(taken), "free", 511-len(taken))
    for name in ("alphanumeric","all"):
        info = groups[name]
        print(name, info["total"], info["patterns"], info["bright"], info["dim"])
    # An opt-in experiment: exchange diagonal weights for digits only.
    phase = {ch:[row.translate(str.maketrans("12","21")) for row in rows] if ch in DIGITS else rows
             for ch,rows in micro.items()}
    groups["phase"] = report(phase, RUS+DIGITS)
    print("Phase coding", groups["phase"])
    # Compare pairs of rows with the actual Fold outlines, including descenders.
    full = data["Regular"]["masks"]
    folded = data["Fold"]["masks"]
    assert full.keys() == folded.keys()
    for ch, rows in full.items():
        pairs = ["".join(map(max, zip(a,b))) for a,b in zip(rows[::2],rows[1::2])]
        assert pairs + ["0"*len(rows[0])] == folded[ch], ch
    print("Folded exactly:", len(full))
    (HERE/"masks.json").write_text(json.dumps(data,ensure_ascii=False,indent=1)+"\n",encoding="utf-8")

    # Thumbnail shows the middle ambiguity, Cyrillic о and decimal zero.
    dots = []
    for src, x0, color in [('о', 3, '#60e7ff'), ('0', 33, '#ffcc72')]:
        for y, row in enumerate(data["Micro"]["masks"][src]):
            for x, value in enumerate(row):
                if value != "0":
                    dots.append(f'<rect x="{x0+3*x}" y="{10+3*y}" width="3" height="3" '
                                f'fill="{color}" opacity="{int(value)/2}"/>')
    (HERE/'preview.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="39">'
        '<rect width="60" height="39" fill="#06121c"/>'+''.join(dots)+'</svg>\n', encoding='utf-8')

    # Read every bit from the real raster, then check all four pixels of
    # every source cell, both margins and the two unused descender rows.
    atlas = {}
    for ch, rows in micro.items():
        width = len(rows[0]) // 2 - 1
        bits = "".join("1" if row[1+2*x] == "2" else "0"
                       for row in rows[:6:2] for x in range(width))
        rebuilt = []
        for y in range(6):
            stroke = "12" if y % 2 else "21"
            rebuilt.append("0" + "".join(stroke if bits[(y//2)*width+x] == "1" else "00"
                                        for x in range(width)) + "0")
        rebuilt += ["0" * (2*width+2)] * 2
        assert rows == rebuilt, ch
        atlas[ch] = bits
    dest = HERE.parents[1]/"azbuk/fonts/serp-micro-rows.js"
    dest.write_text("// Generated by issledovanie/serp-micro/build.py from ZerkSerpMicro.ttf.\n"
                    "window.AzbukSerpMicro = " + json.dumps(atlas,ensure_ascii=False) + ";\n", encoding="utf-8")
    print("Micro signs reassembled",len(atlas), "bits",sum(map(len,atlas.values())), "ones",sum(b.count("1") for b in atlas.values()))

    letters = RUS + RUS.upper() + DIGITS + LAT + LAT.upper()
    order = [c for c in dict.fromkeys(letters+"".join(atlas)) if c in atlas]
    lines = ["Символ\tUnicode\tШирина\tВысота\tБиты\tВсего\tЕдиниц\tНулей"]
    for c in order:
        b = atlas[c]
        lines.append(f"{c}\tU+{ord(c):04X}\t{len(b)//3}\t3\t{b}\t{len(b)}\t{b.count('1')}\t{b.count('0')}")
    (HERE/'bits.tsv').write_text("\n".join(lines)+"\n",encoding="utf-8-sig")
