"""v0.002: encode completed PNGs while the independent native renderer continues."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import time

HERE = Path(__file__).resolve().parent
folder = Path(sys.argv[1]).resolve()
jobs = [
    ('romb-fractal-1024-2048-rgb.mov', ['-c:v', 'png', '-pix_fmt', 'rgb24', '-threads', '2']),
    ('romb-fractal-1024-2048-4k.mov',
     ['-vf', 'scale=4094:2046:flags=neighbor,format=rgb24,pad=4096:2160:1:57:color=0x0b1620',
      '-c:v', 'png', '-pix_fmt', 'rgb24', '-threads', '2',
      '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1', '-colorspace', 'rgb',
      '-color_range', 'pc', '-movflags', '+faststart'])]
processes = []
try:
    for name, options in jobs:
        target = folder / name
        partial = target.with_name(target.stem + '.partial' + target.suffix)
        if target.exists() or partial.exists():
            raise RuntimeError('An output exists; do not start a second encoder')
        log = (folder / (name + '.encoding.log')).open('wb')
        command = ['ffmpeg', '-hide_banner', '-nostdin', '-n', '-threads', '2',
                   '-f', 'image2pipe', '-framerate', '12', '-i', '-', '-frames:v', '2048', '-an']
        process = subprocess.Popen(command + options + [str(partial)], stdin=subprocess.PIPE,
                                   stdout=subprocess.DEVNULL, stderr=log)
        processes.append((process, log, partial, target))
    for frame in range(1, 2049):
        ready = folder / ('png/%04d.png' % (frame + 1)) if frame < 2048 else folder / 'render.json'
        start = time.monotonic()
        while not ready.exists():
            if any(process.poll() is not None for process, *_ in processes):
                raise RuntimeError('Encoder exited before the input stream ended')
            if time.monotonic() - start > 1800:
                raise RuntimeError('Native renderer has not produced a frame for 30 minutes')
            time.sleep(1)
        data = (folder / ('png/%04d.png' % frame)).read_bytes()
        for process, *_ in processes:
            process.stdin.write(data)
        if frame == 1 or frame % 128 == 0:
            print('Encoded input frame %d/2048 into native master and 4K' % frame, flush=True)
    for process, log, partial, target in processes:
        process.stdin.close()
    records = []
    for process, log, partial, target in processes:
        if process.wait() != 0:
            raise RuntimeError('Encoding failed; see local encoding log')
        log.close()
        partial.rename(target)
        with target.open('rb') as stream:
            digest = hashlib.file_digest(stream, 'sha256').hexdigest()
        probe = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams',
                                                   '-show_format', '-of', 'json', str(target)]))
        records.append({'name': target.name, 'bytes': target.stat().st_size, 'sha256': digest, 'probe': probe})
    render = json.loads((folder / 'render.json').read_text(encoding='utf-8'))
    if (render['width'], render['height'], render['count'], render['fps']) != (2047, 1023, 2048, 12):
        raise RuntimeError('Unexpected render geometry or timing')
    result = {'version': 1, 'first': 1, 'last': 2048, 'fps': 12, 'count': 2048,
              'audio': False, 'master': 'PNG RGB 2047x1023', 'delivery': 'PNG lossless RGB 4096x2160',
              'pixelScale': 2, 'padding': {'left': 1, 'right': 1, 'top': 57, 'bottom': 57}, 'files': records}
    (HERE / 'results').mkdir(exist_ok=True)
    (HERE / 'results/encoding.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8')
    print(json.dumps([{k: r[k] for k in ['name', 'bytes', 'sha256']} for r in records]), flush=True)
finally:
    for process, log, *_ in processes:
        if process.poll() is None:
            process.terminate()
            process.wait()
        log.close()
