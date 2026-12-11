"""Compare exact per-frame pal8 PNG and RGB PNG on 64 native phase frames.

No system palette: palettegen stats_mode=single + paletteuse new=1:dither=none.
Every decoded 4K RGB byte is checked against explicit native-pixel 4x4 expansion.
"""
import argparse
from fractions import Fraction
import hashlib
import json
from pathlib import Path
import subprocess

HERE = Path(__file__).resolve().parent
COUNT, WIDTH, HEIGHT = 64, 1024, 512
FPS = Fraction(2048, 75)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def read_exact(stream, size):
    output = bytearray()
    while len(output) < size:
        chunk = stream.read(size - len(output))
        if not chunk:
            raise RuntimeError('Incomplete decoded native RGBA frame')
        output.extend(chunk)
    return bytes(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    args = parser.parse_args()
    folder = args.folder.resolve()
    source_proof = HERE / 'results/render-gif.json'
    render = json.loads(source_proof.read_text(encoding='utf-8'))
    frames = render['frames'][:COUNT]
    if len(frames) != COUNT or (render['width'], render['height']) != (WIDTH, HEIGHT):
        raise RuntimeError('Expected 64 complete native phase frames')
    for index, frame in enumerate(frames):
        filename = folder / ('frames/phase-%05d.png' % (index + 1))
        if frame['number'] != index + 1 or sha(filename) != frame['pngSha256']:
            raise RuntimeError('PNG differs from native phase proof')
    pattern = str(folder / 'frames/phase-%05d.png')
    native = subprocess.Popen(['ffmpeg', '-v', 'error', '-nostdin', '-threads', '1',
        '-framerate', str(FPS), '-start_number', '1', '-i', pattern, '-frames:v', str(COUNT),
        '-threads', '1', '-pix_fmt', 'rgba', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE)
    expected, colors = [], []
    background = bytes([11, 22, 32]) * 4096 * 56
    try:
        for index, frame in enumerate(frames):
            rgba = read_exact(native.stdout, WIDTH * HEIGHT * 4)
            if digest(rgba) != frame['rgbaSha256']:
                raise RuntimeError('Native PNG decoded RGBA differs')
            palette = {rgba[i:i + 4] for i in range(0, len(rgba), 4)}
            if len(palette) > 255 or any(pixel[3] != 255 for pixel in palette):
                raise RuntimeError('Expected <=255 opaque native colours; background needs at most one extra')
            expanded = {pixel: pixel[:3] * 4 for pixel in palette}
            full = hashlib.sha256(background)
            for row in range(HEIGHT):
                source_row = rgba[row * WIDTH * 4:(row + 1) * WIDTH * 4]
                rgb_row = b''.join(expanded[source_row[i:i + 4]] for i in range(0, len(source_row), 4))
                full.update(rgb_row * 4)
            full.update(background)
            expected.append(full.hexdigest())
            colors.append(len(palette | {bytes([11, 22, 32, 255])}))
        if native.stdout.read(1) or native.wait() != 0:
            raise RuntimeError('Unexpected native decoder tail/status')
    finally:
        native.stdout.close()
        if native.poll() is None:
            native.terminate()
            native.wait()
    print('Native 4x4 expansion hashes ready for all 64 complete 4K frames', flush=True)
    records = []
    for pixel_format in ['rgb24', 'pal8']:
        destination = folder / ('phase-palette-probe-64-' + pixel_format + '.mov')
        partial = destination.with_suffix('.partial.mov')
        if destination.exists() or partial.exists():
            raise RuntimeError('Probe output exists; not overwritten')
        command = ['ffmpeg', '-hide_banner', '-nostdin', '-n', '-threads', '1',
            '-framerate', str(FPS), '-start_number', '1', '-i', pattern,
            '-frames:v', str(COUNT), '-an', '-filter_complex_threads', '1', '-filter_threads', '1']
        base = 'scale=4096:2048:flags=neighbor,format=rgb24,pad=4096:2160:0:56:color=0x0b1620'
        if pixel_format == 'pal8':
            command += ['-filter_complex', '[0:v]' + base + ',split[a][b];'
                '[a]palettegen=stats_mode=single:max_colors=256:reserve_transparent=0[p];'
                '[b][p]paletteuse=new=1:dither=none[v]', '-map', '[v]']
        else:
            command += ['-vf', base, '-map', '0:v:0']
        command += ['-c:v', 'png', '-pix_fmt', pixel_format, '-threads', '1', '-fps_mode', 'passthrough',
            '-video_track_timescale', '204800', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1',
            '-colorspace', 'rgb', '-color_range', 'pc', '-movflags', '+faststart', str(partial)]
        with (folder / (destination.name + '.log')).open('wb') as log:
            subprocess.run(command, stdout=log, stderr=log, check=True)
        print('Decoding every complete 4K RGB pixel: ' + pixel_format, flush=True)
        output = subprocess.check_output(['ffmpeg', '-v', 'error', '-nostdin', '-threads', '1',
            '-i', str(partial), '-vf', 'format=rgb24', '-filter_threads', '1', '-threads', '1',
            '-fps_mode', 'passthrough', '-f', 'framemd5', '-hash', 'sha256', '-'], text=True)
        rows = [line.split(',') for line in output.splitlines() if line and not line.startswith('#')]
        if ([row[-1].strip() for row in rows] != expected
                or any(int(row[-2]) != 4096 * 2160 * 3 for row in rows)):
            raise RuntimeError('A complete 4K pixel changed: ' + pixel_format)
        probe = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams',
            '-show_format', '-of', 'json', str(partial)], text=True))
        if len(probe['streams']) != 1:
            raise RuntimeError('Unexpected extra stream')
        stream = probe['streams'][0]
        if (stream['codec_name'], stream['pix_fmt'], stream['width'], stream['height'],
                stream['r_frame_rate'], stream['avg_frame_rate'], int(stream['nb_frames'])) != (
                'png', pixel_format, 4096, 2160, str(FPS), str(FPS), COUNT):
            raise RuntimeError('Unexpected codec/pixel format/geometry/timing')
        timebase = Fraction(stream['time_base'])
        packets = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_packets',
            '-show_entries', 'packet=pts,dts,duration', '-of', 'json', str(partial)], text=True))['packets']
        if (int(stream['duration_ts']) * timebase != COUNT / FPS or len(packets) != COUNT or any(
                int(packet['pts']) * timebase != index / FPS or int(packet['dts']) * timebase != index / FPS
                or int(packet['duration']) * timebase != 1 / FPS for index, packet in enumerate(packets))):
            raise RuntimeError('Timing differs from exact rational phase timing')
        partial.rename(destination)
        records.append({'name': destination.name, 'bytes': destination.stat().st_size, 'sha256': sha(destination),
            'pixFmt': pixel_format, 'all4kRgbPixelsExact': True, 'frameCount': COUNT,
            'packetTimestampsChecked': COUNT, 'durationExact': str(COUNT / FPS), 'command': command, 'probe': probe})
    result = {'version': 1, 'status': 'both-formats-every-4k-pixel-and-timestamp-exact', 'frameCount': COUNT,
        'fps': str(FPS), 'sourceProofSha256': sha(source_proof), 'probeScriptSha256': sha(Path(__file__)),
        'expected4kRgbHashes': expected, 'colorsPer4kFrame': colors, 'files': records,
        'pal8ToRgbSizeRatio': records[1]['bytes'] / records[0]['bytes'],
        'paletteMethod': 'per-frame palettegen stats_mode=single:max_colors=256:reserve_transparent=0; paletteuse new=1:dither=none',
        'expectedPixels': 'Explicit native RGBA pixel to exact RGB 4x4 block; top/bottom 56 rows #0b1620'}
    (HERE / 'results/palette-probe.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({'files': [{k: f[k] for k in ['name', 'bytes', 'sha256']} for f in records],
        'pal8ToRgbSizeRatio': result['pal8ToRgbSizeRatio']}), flush=True)


if __name__ == '__main__':
    main()
