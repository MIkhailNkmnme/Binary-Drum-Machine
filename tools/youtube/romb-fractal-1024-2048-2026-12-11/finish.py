"""v0.002: lossless RGB master and integer 2x 4K delivery from the native PNGs."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

HERE = Path(__file__).resolve().parent


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    args = parser.parse_args()
    folder = args.folder.resolve()
    render = json.loads((folder / 'render.json').read_text(encoding='utf-8'))
    if (render['width'], render['height'], render['count'], render['fps']) != (2047, 1023, 2048, 12):
        raise RuntimeError('Unexpected render geometry or frame count')
    common = ['ffmpeg', '-hide_banner', '-nostdin', '-n', '-threads', '2', '-framerate', '12',
              '-start_number', '1', '-i', str(folder / 'png/%04d.png'), '-frames:v', '2048', '-an']
    master = folder / 'romb-fractal-1024-2048-rgb.mov'
    video = folder / 'romb-fractal-1024-2048-4k.mov'
    jobs = [
        (master, ['-c:v', 'png', '-pix_fmt', 'rgb24', '-threads', '4']),
        (video, ['-vf', 'scale=4094:2046:flags=neighbor,format=rgb24,pad=4096:2160:1:57:color=0x0b1620',
                 '-c:v', 'png', '-pix_fmt', 'rgb24',
                 '-threads', '4', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1',
                 '-colorspace', 'rgb', '-color_range', 'pc', '-movflags', '+faststart'])]
    records = []
    for target, options in jobs:
        partial = target.with_name(target.stem + '.partial' + target.suffix)
        subprocess.run(common + options + [str(partial)], check=True)
        partial.rename(target)
        probe = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams',
                                                   '-show_format', '-of', 'json', str(target)]))
        records.append({'name': target.name, 'bytes': target.stat().st_size,
                        'sha256': digest(target), 'probe': probe})
        print(json.dumps({k: records[-1][k] for k in ['name', 'bytes', 'sha256']}), flush=True)
    result = {'version': 1, 'first': 1, 'last': 2048, 'fps': 12, 'count': 2048,
              'audio': False, 'master': 'PNG RGB 2047x1023', 'delivery': 'PNG lossless RGB 4096x2160',
              'pixelScale': 2, 'padding': {'left': 1, 'right': 1, 'top': 57, 'bottom': 57},
              'files': records}
    (HERE / 'results').mkdir(exist_ok=True)
    (HERE / 'results/encoding.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
