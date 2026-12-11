"""100 exact 4K wallpaper palettes, alternating native Pendulum strobe (v0.001)."""
import argparse
import hashlib
import json
from fractions import Fraction
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
W, H, NW, NH, SCALE, PX, PY = 4096, 2160, 1023, 512, 4, 2, 56
COLORS = ['#e1f2ec', '#8f7b87', '#21627e', '#191d1e']


def digest(blob):
    return hashlib.sha256(blob).hexdigest()


def write_json(file, data):
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def read_json(file):
    return json.loads(file.read_text(encoding='utf-8-sig'))


def rgb(color):
    return [int(color[i:i + 2], 16) for i in (1, 3, 5)]


def render(source, output):
    source = source.resolve(strict=True)
    output = output.resolve()
    manifest = read_json(source / 'manifest.json')
    if len(manifest['files']) != 100 or manifest['source']['frame'] != 2048:
        raise ValueError('Expected exactly 100 verified palettes of ordinary frame2048')
    class_bytes = (source / 'class-map.u8').read_bytes()
    if len(class_bytes) != NW * NH or digest(class_bytes) != manifest['source']['classGeometrySha256']:
        raise ValueError('Native class map differs')
    classes = np.frombuffer(class_bytes, dtype=np.uint8).reshape(NH, NW)
    expanded = np.repeat(np.repeat(classes, SCALE, axis=0), SCALE, axis=1)
    if set(np.unique(classes)) != {0, 1, 2, 3}:
        raise ValueError('Unexpected source classes')
    native_rgba = (source / 'native-frame-2048.rgba').read_bytes()
    if digest(native_rgba) != manifest['source']['nativeRgbaSha256']:
        raise ValueError('Native RGBA differs')
    native = np.frombuffer(native_rgba, np.uint8).reshape(NH, NW, 4)
    native_palette = np.array([rgb(c) + [255] for c in COLORS], dtype=np.uint8)
    if not np.array_equal(native, native_palette[classes]):
        raise ValueError('Native class ownership/color map differs')
    # The four source colors have unique settings roles; no RGB ownership collision.
    scene_path = ROOT / 'tools/mayatnik-journal/lower-rectangle-512-20261211/scene.json'
    scene = read_json(scene_path)
    if digest(scene_path.read_bytes()) != manifest['source']['sceneSha256']:
        raise ValueError('Scene differs from wallpaper source')
    settings = scene['settings']
    if settings['bitPalette'] != [COLORS[2], COLORS[0]] or settings['patternPalette'][0] != COLORS[1] or settings['patternAxisColor'] != COLORS[3]:
        raise ValueError('Source color roles differ from native strobe mapping')
    engine = ROOT / 'mayatnik/mayatnik-rhomb-pendulum.js'
    engine_text = engine.read_text(encoding='utf-8')
    rule_start = engine_text.index('  function screenInk(')
    rule = engine_text[rule_start:engine_text.index('\n  }', rule_start) + 4]
    if 'ink ^ 0x00ffffff' not in rule or 'colorWords[1-bit]' not in rule:
        raise ValueError('Native strobe rule changed; review before rendering')
    output.mkdir(parents=True, exist_ok=True)
    frames_dir = output / 'frames'
    frames_dir.mkdir(exist_ok=True)
    frames = []
    for index, item in enumerate(manifest['files'], 1):
        if item['index'] != index or [p['source'] for p in item['palette']] != COLORS:
            raise ValueError('Source palette order changed')
        source_path = source / item['file']
        source_bytes = source_path.read_bytes()
        if digest(source_bytes) != item['sha256']:
            raise ValueError('Source wallpaper SHA mismatch')
        with Image.open(source_path) as image:
            if image.size != (W, H):
                raise ValueError('Source wallpaper dimensions differ')
            original = np.array(image.convert('RGBA'))
        if digest(original.tobytes()) != item['rgbaSha256']:
            raise ValueError('Source wallpaper RGBA differs')
        palette = np.array([rgb(p['target']) + [255] for p in item['palette']], np.uint8)
        expected = np.empty((H, W, 4), np.uint8)
        expected[:] = palette[3]
        expected[PY:PY + NH*SCALE, PX:PX + NW*SCALE] = palette[expanded]
        if not np.array_equal(original, expected):
            raise ValueError('Source 4x pixels/padding differs')
        active = index % 2 == 0
        strobe_palette = palette.copy()
        if active:
            strobe_palette[[0, 2]] = palette[[2, 0]]  # unpainted: colorWords[1-bit]
            strobe_palette[[1, 3], :3] = 255 - palette[[1, 3], :3]  # painted: XORffffff
            expected[PY:PY + NH*SCALE, PX:PX + NW*SCALE] = strobe_palette[expanded]
        file = f'frame-{index:03d}.png'
        target = frames_dir / file
        if target.exists():
            raise FileExistsError(f'Refusing to overwrite completed frame: {target}')
        if active:
            Image.fromarray(expected).save(target, format='PNG', compress_level=6)
        else:
            target.write_bytes(source_bytes)
        with Image.open(target) as image:
            decoded = np.array(image.convert('RGBA'))
        if not np.array_equal(decoded, expected):
            raise ValueError('Decoded output differs from exact mapped frame')
        # Independent block and padding checks use decoded pixels, not the encoder input.
        content = decoded[PY:PY + NH*SCALE, PX:PX + NW*SCALE]
        for dy in range(SCALE):
            for dx in range(SCALE):
                if not np.array_equal(content[dy::SCALE, dx::SCALE], strobe_palette[classes]):
                    raise ValueError('Decoded 4x4 blocks differ')
        if not (np.all(decoded[:PY] == palette[3]) and np.all(decoded[H-PY:] == palette[3]) and
                np.all(decoded[:, :PX] == palette[3]) and np.all(decoded[:, W-PX:] == palette[3])):
            raise ValueError('Padding must remain original, including strobe frames')
        frames.append({'index': index, 'file': 'frames/' + file, 'source': item['file'], 'paletteIndex': index,
                       'paletteName': item['name'], 'strobeActive': active, 'time': str(Fraction(index-1, 3)),
                       'duration': '1/3', 'sourcePngSha256': item['sha256'],
                       'pngSha256': digest(target.read_bytes()), 'rgbaSha256': digest(decoded.tobytes()),
                       'bytes': target.stat().st_size, 'originalPalette': item['palette'],
                       'outputPalette': ['#' + ''.join(f'{int(v):02x}' for v in row[:3]) for row in strobe_palette],
                       'paddingColor': item['palette'][3]['target']})
        if index % 10 == 0:
            print(json.dumps({'rendered': index, 'total': 100}), flush=True)
    proof = {'version': '0.001', 'status': '100-frames-rendered-and-pixel-verified',
             'source': {'engine': 'ordinary-rhomb-pendulum', 'frame': 2048,
                        'wallpaperManifestSha256': digest((source/'manifest.json').read_bytes()),
                        'nativeClassMapSha256': digest(class_bytes), 'nativeEngineRevision': manifest['source']['revision'],
                        'sceneSha256': manifest['source']['sceneSha256']},
             'strobe': {'rule': rule, 'ruleFile': 'mayatnik/mayatnik-rhomb-pendulum.js',
                        'ruleFileSha256': digest(engine.read_bytes()), 'paintedClasses': [1, 3], 'bitClasses': [2, 0],
                        'oddFrames': 'original', 'evenFrames': 'bit-color swap and painted RGB XORffffff',
                        'padding': 'original palette background, unchanged in either state', 'bits': True, 'paint': True},
             'geometry': manifest['geometry'], 'fps': '3', 'frameCount': 100, 'paletteCount': 100,
             'duration': '100/3', 'audio': False,
             'verification': {'decodedPngs': 100, 'everyRgbaByte': True, 'every4x4Block': True,
                              'everyPaddingPixel': True, 'allSourceWallpaperHashes': True, 'newPaletteEveryFrame': True,
                              'originalFrames': 50, 'nativeStrobeFrames': 50}, 'frames': frames}
    write_json(output/'render-manifest.json', proof)
    write_json(HERE/'results/render.json', proof)
    print(json.dumps({'complete': True, 'output': str(output), 'frames': 100, 'seconds': '100/3'}), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', type=Path, default=ROOT.parent/'archive/renders/wallpapers-frame2048-20261211')
    parser.add_argument('--output', type=Path, default=ROOT.parent/'archive/renders/wallpapers-strobe-20261211')
    args = parser.parse_args()
    render(args.source, args.output)
