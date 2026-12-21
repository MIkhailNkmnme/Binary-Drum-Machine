"""Build the Zerk Serp faces with Python 3 + fontTools. 16 ppem = one dot per pixel."""
import json
from pathlib import Path
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

# Each byte describes a row, most significant occupied column on the left.
# The Russian masters and digits are from the 511 × 256 Serp alphabet.
REGULAR = {
    '0':'0e11131519110e', '1':'040c040404040e', '2':'0e11010204081f', '3':'1e01010601110e',
    '4':'02060a121f0202', '5':'1f101e0101110e', '6':'0608101e11110e', '7':'1f010204080808',
    '8':'0e11110e11110e', '9':'0e11110f01020c', 'А':'0e11111f111111', 'Б':'1f10101e11111e',
    'В':'1e11111e11111e', 'Г':'1f101010101010', 'Д':'060a0a0a0a1f11', 'Е':'1f10101e10101f',
    'Ё':'0a001f101e101f', 'Ж':'1515150e151515', 'З':'0e11010601110e', 'И':'11111315191111',
    'Й':'0a041113151911', 'К':'11121418141211', 'Л':'07090909111111', 'М':'111b1515111111',
    'Н':'1111111f111111', 'О':'0e11111111110e', 'П':'1f111111111111', 'Р':'1e11111e101010',
    'С':'0e11101010110e', 'Т':'1f040404040404', 'У':'1111110f01010e', 'Ф':'041f1515151f04',
    'Х':'11110a040a1111', 'Ц':'12121212121f01', 'Ч':'1111110f010101', 'Ш':'1515151515151f',
    'Щ':'15151515151f01', 'Ъ':'1810080e09090e', 'Ы':'1111111d15151d', 'Ь':'1010101e11111e',
    'Э':'0e11010f01110e', 'Ю':'1215151d151512', 'Я':'0f11110f050911', 'а':'00000e010f110f',
    'б':'030c100e11110e', 'в':'00001e111e111e', 'г':'00001f10101010', 'д':'0000060a0a1f11',
    'е':'00000e111f100e', 'ё':'0a000e111f100e', 'ж':'000015150e1515', 'з':'00001e0106011e',
    'и':'00001113151911', 'й':'0a041113151911', 'к':'000011121c1211', 'л':'00000709091111',
    'м':'0000111b151111', 'н':'000011111f1111', 'о':'00000e1111110e', 'п':'00001f11111111',
    'р':'00001e11111e1010', 'с':'00000f1010100f', 'т':'00001f04040404', 'у':'00001111110f010e',
    'ф':'04040e15150e0404', 'х':'0000110a040a11', 'ц':'0000121212121f01', 'ч':'000011110f0101',
    'ш':'0000151515151f', 'щ':'0000151515151f01', 'ъ':'000018080e090e', 'ы':'000011111d151d',
    'ь':'000010101e111e', 'э':'00001e0107011e', 'ю':'000012151d1512', 'я':'00000f110f0911',
    ' ':'00', 'X':'11110a040a1111', '-':'0000001f', '+':'0004041f0404',
    'D':'1e11111111111e', 'F':'1f10101e101010', 'G':'0e11101711110f',
    'I':'07020202020207', 'J':'0701010101110e', 'L':'1010101010101f',
    'N':'11191915131311', 'Q':'0e11111115120d', 'R':'1e11111e141211',
    'S':'0f10100e01011e', 'U':'1111111111110e', 'V':'111111110a0a04',
    'W':'1111111515150a', 'Y':'11110a04040404', 'Z':'1f01020408101f',
    'b':'1010161911111e', 'd':'01010d1311110f', 'f':'0304040e040404',
    'g':'00000f11110f010e', 'h':'10101619111111', 'i':'01000101010101',
    'j':'0100010101010106', 'k':'10101214181412', 'l':'02020202020201',
    'm':'00001a15151515', 'n':'00001619111111', 'q':'00000d13110f0101',
    'r':'00000b0c080808', 's':'00000f100e011e', 't':'04040e04040403',
    'u':'0000111111130d', 'v':'00001111110a04', 'w':'0000111115150a',
    'z':'00001f0204081f', '.':'00000000000001', ',':'0000000000010102',
    ':':'000001000001', ';':'0000010000010102', '·':'00000001',
    '!':'01010101010001', '?':'0e110102040004', '…':'00000000000015',
    '/':'01010204081010', '=':'00001f001f', '×':'0000110a040a11',
    '%':'18190204081303', '(':'01020202020201', '[':'03020202020203',
    '<':'000102040201', '«':'00050a140a05', '|':'01010101010101',
    '_':'0000000000001f', '#':'0a0a1f0a1f0a0a', '°':'020502',
    '±':'0004041f0404001f', '⁄':'01010204081010', '№':'121a1d15121617',
    # U+2205: the slash extends beyond the ring, unlike the digit zero.
    '∅':'1d22454951225c',
    '²':'06010207', '³':'07010307', '∞':'00000a15150a',
}
MINI = {
    '0':'0705050507', '1':'0206020207', '2':'0701070407', '3':'0701030107',
    '4':'0505070101', '5':'0704070107', '6':'0704070507', '7':'0701010202',
    '8':'0705070507', '9':'0705070107', 'Ш':'151515151f', 'а':'0006030507',
    'г':'0007040404', 'и':'00090b0d09', 'з':'0007030107', 'Н':'0505070505',
    'е':'0007050607', 'ч':'0005070101', 'ё':'0507050607', 'т':'0007020202',
    ' ':'00', 'Ч':'0505070101', 'С':'0704040407', 'к':'0005060505',
    'р':'000705070404', 'В':'0605060506', 'с':'0007040407', 'О':'0705050507',
    'д':'00020205070f', 'н':'0005070505', 'Р':'0705070404', 'М':'111b151111',
    'Х':'0505020505',
    'А':'0205070505', 'Б':'0704060506', 'Г':'0704040404', 'Д':'0305050705',
    'Е':'0704060407', 'Ё':'0500070607', 'Ж':'15150e1515', 'З':'0601030106',
    'И':'09090b0d09', 'Й':'06090b0d09', 'К':'0505060505', 'Л':'0305050505',
    'П':'0705050505', 'Т':'0702020202', 'У':'0505070106', 'Ф':'0415151f04',
    'Ц':'0a0a0a0e01', 'Щ':'1515151f01', 'Ъ':'0c04060506', 'Ы':'09090d0b0d',
    'Ь':'0404060506', 'Э':'0601030106', 'Ю':'0a0d0d0d0a', 'Я':'0705070305',
    'б':'0304060507', 'в':'0006050607', 'ж':'00150e1515', 'й':'0600090b0d09',
    'л':'0003050505', 'м':'00111b1511', 'о':'0007050507', 'п':'0007050505',
    'у':'000505070106', 'ф':'020707070202', 'х':'0005020205', 'ц':'000a0a0e01',
    'ш':'001515151f', 'щ':'0015151f01', 'ъ':'000c060506', 'ы':'00090d0b0d',
    'ь':'0004060506', 'э':'0006030106', 'ю':'000a0d0d0a', 'я':'0007050705',
    'D':'0605050506', 'F':'0704060404', 'G':'0704050507', 'I':'0702020207',
    'J':'0101010507', 'L':'0404040407', 'N':'090d0b0909', 'Q':'0705050701',
    'R':'0605050605', 'S':'0704070107', 'U':'0505050507', 'V':'0505050502',
    'W':'111115150a', 'Y':'0505020202', 'Z':'0701020407', 'b':'0404060506',
    'd':'0101030503', 'f':'0102070202', 'g':'000705070106', 'h':'0404060505',
    'i':'0100010101', 'j':'010001010102', 'k':'0404050605', 'l':'0202020201',
    'm':'001b151515', 'n':'0006050505', 'q':'0007050701', 'r':'0007040404',
    's':'0003060106', 't':'0207020201', 'u':'0005050507', 'v':'0005050502',
    'w':'001115150a', 'z':'0007020407', '.':'0000000001', ',':'000000000102',
    ':':'00010001', ';':'000100010102', '·':'000001', '!':'0101010001',
    '?':'0601020002', '…':'0000000015', '/':'0101020404', '=':'00070007',
    '×':'00050205', '%':'0501020405', '(':'0102020201', '[':'0302020203',
    '<':'0102040201', '«':'050a140a05', '|':'0101010101', '_':'0000000007',
    '#':'0507050705', '°':'020502', '±':'0002070207', '⁄':'0101020404',
    '№':'121a151217', '²':'03010203', '³':'03010303', '∞':'000a150a',
    '∅':'0f1315191e', '-':'000007', '+':'00020702',
}
UNIT = 64


# Three rows of 2 × 2 cells. Drawn at native resolution, never scaled down.
# At this size lettering uses small capitals. Wide letters get extra columns.
MICRO = {
    '0':'070507', '1':'060207', '2':'030206', '3':'070307', '4':'050701',
    '5':'060203', '6':'040707', '7':'070101', '8':'050705', '9':'070701',
    'А':'020507', 'Б':'0f0e0e', 'В':'060706', 'Г':'070404', 'Д':'030507',
    'Е':'070607', 'Ё':'050607', 'Ж':'150e15', 'З':'070307', 'И':'090b0d',
    'Й':'0b090d', 'К':'050605', 'Л':'030505', 'М':'090f09', 'Н':'050705',
    'О':'070507', 'П':'070505', 'Р':'070704', 'С':'070407', 'Т':'070202',
    'У':'050702', 'Ф':'020702', 'Х':'050205', 'Ц':'0a0a0f', 'Ч':'050701',
    'Ш':'15151f', 'Щ':'2a2a3f', 'Ъ':'0c0607', 'Ы':'090d0f', 'Ь':'040607',
    'Э':'070107', 'Ю':'171d17', 'Я':'070305',
    'D':'060506', 'F':'070604', 'G':'0f0b0f', 'I':'070207', 'J':'010507',
    'L':'040407', 'N':'0d0b09', 'Q':'070506', 'R':'060705', 'S':'030207',
    'U':'050507', 'V':'050502', 'W':'11151f', 'Y':'050202', 'Z':'0f060f',
    ' ':'00', '.':'000001', ',':'000102', ':':'010001', ';':'010102',
    '·':'000100', '!':'010001', '?':'070302', '…':'000015',
    '/':'010204', '=':'070007', '×':'050205', '%':'050205',
    '(':'010201', '[':'030203', '<':'010201', '«':'050a05', '|':'010101',
    '_':'000007', '#':'050705', '°':'020502', '±':'020707', '⁄':'010204',
    '№':'1a1713', '²':'030203', '³':'030103', '∞':'0a150a',
    '∅':'0f151e', '-':'000700', '+':'020702',
}
MICRO.update({key.lower(): pattern for key, pattern in MICRO.items()})
MICRO.update({'а':'020507', 'б':'030407', 'е':'070607', 'з':'030103', 'э':'070107'})


def add_ink_layers(font, layers):
    # Keep the primary diagonal as the monochrome fallback. Both colour
    # layers inherit the current foreground, including hover and disabled.
    from fontTools.colorLib.builder import buildCOLR, buildCPAL
    from fontTools.ttLib.tables.otTables import PaintFormat

    def ink(name, alpha):
        return dict(Format=PaintFormat.PaintGlyph, Glyph=name,
                    Paint=dict(Format=PaintFormat.PaintSolid, PaletteIndex=0xffff, Alpha=alpha))

    paints = {
        name: ink(name, 1.0) if second is None else dict(Format=PaintFormat.PaintColrLayers,
                   Layers=[ink(name, 1.0), ink(second, 0.5)])
        for name, second in layers.items()
    }
    font['CPAL'] = buildCPAL([[(1, 1, 1, 1)]])
    font['COLR'] = buildCOLR(paints, version=1, glyphMap=font.getReverseGlyphMap())


def glyph(rows, width, height, second=False, *, folded=False, narrow=False):
    """Fold each diagonal pair into a 2 × 1 or 1 × 2 stroke on the pixel grid."""
    dots = ((1, 0), (0, 1)) if second else ((0, 0), (1, 1))
    if folded and narrow:
        # Both diagonals collapse onto the same original bit. Draw it once.
        dots = ((0, 0),)
    pitch = 1 if folded else 2
    pen = TTGlyphPen(None)
    for row, mask in enumerate(rows):
        for col in range(width):
            if not mask & (1 << (width - col - 1)):
                continue
            for dx, dy in dots:
                x = (col if narrow else 1 + 2 * col + dx) * UNIT
                y = ((height - row) * pitch - 1 - (0 if folded else dy)) * UNIT
                pen.moveTo((x, y))
                pen.lineTo((x, y + UNIT))
                pen.lineTo((x + UNIT, y + UNIT))
                pen.lineTo((x + UNIT, y))
                pen.closePath()
    return pen.glyph()


def master_rows(master):
    pixels = {ch: bytes.fromhex(pattern) for ch, pattern in master.items()}
    for left, right in zip('([<«/', ')]>»\\'):
        width = max(pixels[left]).bit_length()
        pixels[right] = [int(f'{row:0{width}b}'[::-1], 2) for row in pixels[left]]
    for key, source in zip('ABCEHKMOPTXaceopxy−–—‑  ', 'АВСЕНКМОРТХасеорху----  '):
        pixels[key] = pixels[source]
    return pixels


def glyph_width(ch, rows, digit_width):
    return digit_width if ch.isascii() and ch.isdigit() else max(1, max(rows).bit_length())


def export_serp_rows():
    """Use the font masters for the editable masks and current Micro download."""
    folder = Path(__file__).resolve().parents[2] / 'azbuk/fonts'
    for master, digit_width, filename, name in [
        (REGULAR, 5, 'serp-rows.js', 'AzbukSerpRows'),
        (MINI, 3, 'serp-mini-rows.js', 'AzbukSerpMiniRows'),
    ]:
        glyphs = {ch: [glyph_width(ch, rows, digit_width), *rows]
                  for ch, rows in master_rows(master).items()}
        (folder / filename).write_text(
            '// Generated by tools/serp-font/build.py. Width followed by row masks.\n'
            f'window.{name} = ' + json.dumps(glyphs, ensure_ascii=False) + ';\n',
            encoding='utf-8')

    # Keep the research snapshot separate from the editor's current font.
    atlas = {}
    for ch, rows in sorted(master_rows(MICRO).items()):
        width = glyph_width(ch, rows, 3)
        atlas[ch] = ''.join(f'{row:0{width}b}' for row in rows).ljust(3 * width, '0')
    (folder / 'serp-micro-rows.js').write_text(
        '// Generated by tools/serp-font/build.py. Three bit rows per glyph.\n'
        'window.AzbukSerpMicro = ' + json.dumps(atlas, ensure_ascii=False) + ';\n',
        encoding='utf-8')
    ru = 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'
    en = 'abcdefghijklmnopqrstuvwxyz'
    order = dict.fromkeys(ru + ru.upper() + '0123456789' + en + en.upper() + ''.join(atlas))
    lines = ['Символ\tUnicode\tШирина\tВысота\tБиты\tВсего\tЕдиниц\tНулей']
    for ch in order:
        if ch in atlas:
            bits = atlas[ch]
            lines.append(f"{ch}\tU+{ord(ch):04X}\t{len(bits)//3}\t3\t{bits}\t{len(bits)}\t{bits.count('1')}\t{bits.count('0')}")
    (folder / 'serp-micro.tsv').write_text('\n'.join(lines) + '\n', encoding='utf-8-sig')


def build(family, master, height, digit_width, *, folded=False, narrow=False, icon_width=None):
    pixels = master if icon_width else master_rows(master)
    cmap = {ord(c): f'uni{ord(c):04X}' for c in pixels}
    outlines = {'.notdef': glyph([7] + [5] * (height - 2) + [7], 3, height, folded=folded, narrow=narrow)}
    step = (1 if narrow else 2) * UNIT
    advances = {'.notdef': 4 * step}
    layers = {}
    alternates = []
    for char, rows in pixels.items():
        width = icon_width or glyph_width(char, rows, digit_width)
        name = cmap[ord(char)]
        outlines[name] = glyph(rows, width, height, folded=folded, narrow=narrow)
        advances[name] = (width + 1) * step
        if (folded or narrow) and any(rows):
            # A solid COLR layer keeps the same pixel rasterizer as the open face.
            layers[name] = None
        elif any(rows):
            second = name + '.secondary'
            outlines[second] = glyph(rows, width, height, second=True)
            advances[second] = advances[name]
            # ss01 reuses the other diagonal with the same advance. PaintGlyph
            # references the raw outlines, so the two COLR layers never recurse.
            layers[name] = second
            layers[second] = name
            alternates.append(f"sub {name} by {second};")
    font = FontBuilder(16 * UNIT, isTTF=True)
    font.setupGlyphOrder(list(outlines))
    font.setupCharacterMap(cmap)
    font.setupGlyf(outlines)
    # setupGlyf computes xMin. Keep each glyph's designed left bearing,
    # including the three-pixel margin of the 12-pixel digit 1.
    font.setupHorizontalMetrics({
        name: (advance, getattr(outlines[name], 'xMin', 0))
        for name, advance in advances.items()
    })
    # Allow the eighth row of р, у, ф, ц and щ in a 16-pixel line.
    ascent = ((17 + height) // 2 if folded else {7: 14, 5: 13, 3: 11}[height]) * UNIT
    descent = 16 * UNIT - ascent
    font.setupHorizontalHeader(ascent=ascent, descent=-descent)
    slug = family.replace(' ', '')
    revision = '1.4' if alternates else '1.3'
    font.setupNameTable(dict(familyName=family, styleName='Regular',
                             uniqueFontIdentifier=slug+'-Regular-'+revision,
                             fullName=family+' Regular', psName=slug+'-Regular',
                             version='Version '+revision))
    font.setupOS2(sTypoAscender=ascent, sTypoDescender=-descent,
                  usWinAscent=ascent, usWinDescent=descent,
                  sxHeight=(1 if folded else 2) * max(3, height - 2) * UNIT,
                  sCapHeight=(1 if folded else 2) * height * UNIT)
    font.setupPost()
    add_ink_layers(font.font, layers)
    if alternates:
        addOpenTypeFeaturesFromString(font.font, "feature ss01 { " + " ".join(alternates) + " } ss01;")
    font.font['head'].fontRevision = float(revision)
    font.font.recalcTimestamp = False
    font.font['head'].created = font.font['head'].modified = 3880137600
    font.save(Path(__file__).resolve().parents[2] / '_fonts' / (slug + '.ttf'))


def build_icons():
    # One fixed 5 x 5 mask per icon. Both diagonals use the same ink layers
    # and ss01 alternates as the Serp letters. Keep leading blank columns.
    icons = {
        '↖': [30, 24, 20, 18, 1], '↑': [4, 14, 21, 4, 4], '↗': [15, 3, 5, 9, 16],
        '←': [4, 8, 31, 8, 4], '◈': [4, 10, 21, 10, 4], '→': [4, 2, 31, 2, 4],
        '↙': [1, 18, 20, 24, 30], '↓': [4, 4, 21, 14, 4], '↘': [16, 9, 5, 3, 15],
        '⛶': [27, 17, 0, 17, 27], '↻': [13, 19, 23, 16, 14], '⏻': [4, 21, 21, 17, 14],
        '⇄': [2, 31, 0, 31, 8], '▦': [31, 21, 31, 21, 31],
        '‹': [2, 4, 8, 4, 2], '›': [8, 4, 2, 4, 8],
        '✓': [0, 1, 18, 12, 8], '×': [17, 10, 4, 10, 17],
    }
    build('Zerk Serp Icons', icons, 5, 5, icon_width=5)


def build_compressions():
    build('Zerk Serp Both', REGULAR, 7, 5, folded=True, narrow=True)
    for family, master, height in [('Zerk Serp Mini', MINI, 5), ('Zerk Serp Micro', MICRO, 3)]:
        build(family + ' Fold', master, height, 3, folded=True)
        build(family + ' Narrow', master, height, 3, narrow=True)
        build(family + ' Both', master, height, 3, folded=True, narrow=True)


if __name__ == '__main__':
    export_serp_rows()
    build('Zerk Serp', REGULAR, 7, 5)
    build('Zerk Serp Fold', REGULAR, 7, 5, folded=True)
    build('Zerk Serp Narrow', REGULAR, 7, 5, narrow=True)
    build('Zerk Serp Mini', MINI, 5, 3)
    build('Zerk Serp Micro', MICRO, 3, 3)
    build_compressions()
    build_icons()
