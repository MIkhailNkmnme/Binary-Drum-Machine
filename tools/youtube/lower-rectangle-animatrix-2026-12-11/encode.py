"""Encode the ordinary 1–512 frames followed by Animatrix, without rerendering.

python encode.py OUTPUT_FOLDER --source-proof PATH_TO_RENDER_JSON
Requires ffmpeg/ffprobe; uses only Python's standard library. No upload/UI actions.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from fractions import Fraction
import hashlib
import json
from pathlib import Path
import subprocess
import threading

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
WIDTH, HEIGHT, FPS = 1023, 512, 3
BACKGROUND = bytes([11, 22, 32, 255])
PRINT_LOCK = threading.Lock()


def announce(message):
    with PRINT_LOCK:
        print(message, flush=True)


def sha256(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def command_json(command):
    return json.loads(subprocess.check_output(command, encoding='utf-8'))


def run_encode(folder, count, name, filters):
    destination = folder / name
    partial = destination.with_name(destination.stem + '.partial.mov')
    if destination.exists() or partial.exists():
        raise RuntimeError('Output already exists: ' + str(destination))
    command = ['ffmpeg', '-hide_banner', '-nostdin', '-n', '-threads', '2',
               '-framerate', str(FPS), '-start_number', '1',
               '-i', str(folder / 'frames/frame-%04d.png'), '-frames:v', str(count),
               '-map', '0:v:0', '-an', '-vf', filters, '-c:v', 'png', '-pix_fmt', 'rgb24',
               '-threads', '2', '-fps_mode', 'passthrough', '-video_track_timescale', '90000',
               '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1',
               '-colorspace', 'rgb', '-color_range', 'pc', '-movflags', '+faststart',
               '-progress', 'pipe:1', '-nostats', str(partial)]
    log_path = folder / (name + '.encoding.log')
    with log_path.open('wb') as log:
        process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=log,
                                   text=True, encoding='utf-8', creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        last = -64
        try:
            for line in process.stdout:
                key, _, value = line.strip().partition('=')
                if key == 'frame' and int(value) >= last + 64:
                    last = int(value)
                    announce('%s: encoded %d/%d' % (name, last, count))
            if process.wait() != 0:
                raise RuntimeError('Encoding failed; see ' + str(log_path))
        finally:
            process.stdout.close()
            if process.poll() is None:
                process.terminate()
                process.wait()
    # Keep the file labelled partial until its full decoded sequence is verified.
    return {'name': name, 'partial': partial, 'destination': destination, 'command': command}


def verify_sequence(job, expected, filters, geometry):
    filename = job['partial']
    count = len(expected)
    announce(job['name'] + ': decoding all %d frames' % count)
    output = subprocess.check_output(['ffmpeg', '-v', 'error', '-nostdin', '-threads', '2',
        '-i', str(filename), '-vf', filters, '-fps_mode', 'passthrough',
        '-f', 'framemd5', '-hash', 'sha256', '-'], text=True)
    rows = [line.split(',') for line in output.splitlines() if line and not line.startswith('#')]
    hashes = [row[-1].strip() for row in rows]
    if hashes != expected:
        mismatch = next((i for i, (left, right) in enumerate(zip(hashes, expected)) if left != right), None)
        raise RuntimeError('Decoded RGBA mismatch/count at %s: frame %s; count %d' % (job['name'], mismatch, len(hashes)))
    probe = command_json(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(filename)])
    streams = probe['streams']
    if len(streams) != 1 or streams[0]['codec_type'] != 'video':
        raise RuntimeError('Unexpected audio or additional streams')
    video = streams[0]
    if (video['codec_name'], video['pix_fmt'], video['width'], video['height'],
        video['r_frame_rate'], video['avg_frame_rate'], int(video['nb_frames'])) != (
            'png', 'rgb24', *geometry, '3/1', '3/1', count):
        raise RuntimeError('Unexpected codec, pixel format, geometry or timing: ' + job['name'])
    base = Fraction(video['time_base'])
    if int(video['duration_ts']) * base != Fraction(count, FPS):
        raise RuntimeError('Video stream duration is not exactly frameCount/3 seconds')
    packets = command_json(['ffprobe', '-v', 'error', '-select_streams', 'v:0',
        '-show_packets', '-show_entries', 'packet=pts,dts,duration', '-of', 'json', str(filename)])['packets']
    if len(packets) != count or any(
        int(packet['pts']) * base != Fraction(i, FPS) or
        int(packet['dts']) * base != Fraction(i, FPS) or
        int(packet['duration']) * base != Fraction(1, FPS)
        for i, packet in enumerate(packets)):
        raise RuntimeError('A packet timestamp/duration differs from exact 3 fps')
    announce(job['name'] + ': all native RGBA hashes and packet times exact')
    return {'name': job['name'], 'bytes': filename.stat().st_size, 'sha256': sha256(filename),
            'nativeRgbaHashesMatched': len(hashes), 'packetTimestampsChecked': len(packets),
            'timeBase': str(base), 'durationExact': str(Fraction(count, FPS)), 'probe': probe}


def verify_full_4k(folder, video, count):
    samples = sorted(set([1, 447, 512, 513, count]))
    records = []
    for number in samples:
        source = subprocess.check_output(['ffmpeg', '-v', 'error', '-nostdin',
            '-i', str(folder / ('frames/frame-%04d.png' % number)),
            '-frames:v', '1', '-vf', 'format=rgba', '-f', 'rawvideo', '-'])
        if len(source) != WIDTH * HEIGHT * 4:
            raise RuntimeError('Unexpected PNG dimensions')
        padding_row = BACKGROUND * 4096
        expected = bytearray(padding_row * 56)
        for row in range(HEIGHT):
            start = row * WIDTH * 4
            pixels = source[start:start + WIDTH * 4]
            enlarged = BACKGROUND * 2 + b''.join(pixels[x:x + 4] * 4 for x in range(0, len(pixels), 4)) + BACKGROUND * 2
            expected.extend(enlarged * 4)
        expected.extend(padding_row * 56)
        seconds, offset = divmod(number - 1, FPS)
        decoded = subprocess.check_output(['ffmpeg', '-v', 'error', '-nostdin', '-threads', '2',
            '-ss', str(seconds), '-i', str(video), '-frames:v', '1',
            '-vf', 'select=eq(n\\,%d),format=rgba' % offset, '-f', 'rawvideo', '-'])
        if decoded != expected:
            raise RuntimeError('A full 4K pixel/block/border differs at frame ' + str(number))
        records.append({'frame': number, 'rgbaSha256': hashlib.sha256(decoded).hexdigest(),
                        'all4x4BlocksExact': True, 'allPaddingPixelsExact': True})
        announce('4K frame %d: every 4x4 block and all borders exact' % number)
    return records


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--source-proof', type=Path, default=ROOT / 'tools/mayatnik-journal/lower-rectangle-animatrix-20261211/results/render.json')
    args = parser.parse_args()
    folder, source_proof = args.folder.resolve(), args.source_proof.resolve()
    render = json.loads(source_proof.read_text(encoding='utf-8'))
    frames = render['frames']
    count = len(frames)
    if (render['status'] != 'rendered-and-decoded-exact' or render['alpha'] != 'opaque'
            or render['background'] != '#0b1620' or not render['transition']['exactRgba']
            or render['pngVerification'] != {'decodedFrames': count, 'exactRgba': True}):
        raise RuntimeError('Native renderer proof is not complete or has unexpected pixels')
    if (render['width'], render['height'], render['fpsRequested']) != (WIDTH, HEIGHT, FPS) or count <= 512:
        raise RuntimeError('Expected native 1023x512 ordinary frames followed by Animatrix')
    cycle = render['cycle']
    mu, period = cycle['mu'], cycle['lambda']
    if not isinstance(mu, int) or not isinstance(period, int) or mu < 1 or period < 1:
        raise RuntimeError('Invalid exact cycle proof')
    if render['frameCount'] != count or count != 512 + mu + period - 1 or cycle['firstRepeatedPass'] != mu + period:
        raise RuntimeError('Combined count must include the transient and exactly one complete cycle')
    segments = [
        {'kind': 'pendulum', 'firstNumber': 1, 'lastNumber': 512, 'firstFrame': 1, 'lastFrame': 512},
        {'kind': 'animatrix', 'firstNumber': 513, 'lastNumber': count, 'firstPass': 1, 'lastPass': mu + period - 1},
    ]
    if len(render['segments']) != 2 or any(
        any(actual.get(key) != value for key, value in required.items())
        for actual, required in zip(render['segments'], segments)):
        raise RuntimeError('Unexpected combined segment ranges')
    prefix_proof = ROOT / 'tools/mayatnik-journal/lower-rectangle-512-20261211/results/render.json'
    original = json.loads(prefix_proof.read_text(encoding='utf-8'))['frames']
    if len(original) != 512:
        raise RuntimeError('Original ordinary prefix proof is incomplete')
    expected = []
    for index, frame in enumerate(frames, 1):
        ordinary = index <= 512
        if (frame['index'], frame['number'], frame['segment'], frame['frame'], frame['pass']) != (
                index - 1, index, 'pendulum' if ordinary else 'animatrix',
                index if ordinary else None, None if ordinary else index - 512):
            raise RuntimeError('Unexpected frame/pass timeline at number %d' % index)
        if ordinary and any(frame[key] != original[index - 1][key] for key in ['pngSha256', 'rgbaSha256']):
            raise RuntimeError('Ordinary prefix differs from the preserved original at frame %d' % index)
        filename = folder / ('frames/frame-%04d.png' % index)
        if sha256(filename) != frame['pngSha256']:
            raise RuntimeError('Source PNG differs from native renderer proof: ' + filename.name)
        expected.append(frame['rgbaSha256'])
    specs = [
        ('lower-rectangle-animatrix-native-rgb.mov', 'format=rgb24'),
        ('lower-rectangle-animatrix-4k-rgb.mov', 'scale=4092:2048:flags=neighbor,format=rgb24,pad=4096:2160:2:56:color=0x0b1620'),
    ]
    with ThreadPoolExecutor(max_workers=2) as pool:
        jobs = list(pool.map(lambda spec: run_encode(folder, count, *spec), specs))
    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(verify_sequence, jobs[0], expected, 'format=rgba', (WIDTH, HEIGHT)),
                   pool.submit(verify_sequence, jobs[1], expected,
                    'crop=4092:2048:2:56,scale=1023:512:flags=neighbor,format=rgba', (4096, 2160))]
        records = [future.result() for future in futures]
    samples = verify_full_4k(folder, jobs[1]['partial'], count)
    for job in jobs:
        job['partial'].rename(job['destination'])
    result = {'version': 1, 'status': 'encoded-and-decoded-exact', 'first': 1, 'last': count,
        'frameCount': count, 'fps': FPS, 'durationSeconds': count / FPS, 'durationExact': str(Fraction(count, FPS)),
        'audio': False, 'sourceProof': str(source_proof.relative_to(ROOT)).replace('\\', '/'),
        'sourceProofSha256': sha256(source_proof), 'encoderScriptSha256': sha256(Path(__file__)),
        'segments': segments, 'cycle': cycle, 'ordinaryPrefixPngsPreserved': 512,
        'prefixProofSha256': sha256(prefix_proof),
        'sourceRevision': render['revision'], 'sourceSceneSha256': render['sourceSceneSha256'],
        'cycleProofSha256': render['cycleProofSha256'], 'transition': render['transition'],
        'native': {'width': WIDTH, 'height': HEIGHT, 'scale': 1},
        'delivery': {'width': 4096, 'height': 2160, 'scale': 4, 'contentWidth': 4092, 'contentHeight': 2048,
            'padding': {'left': 2, 'right': 2, 'top': 56, 'bottom': 56, 'color': '#0b1620'}},
        'files': records, 'full4kFramesCompared': samples,
        'ffmpeg': subprocess.check_output(['ffmpeg', '-version'], text=True).splitlines()[0]}
    (HERE / 'results').mkdir(parents=True, exist_ok=True)
    (HERE / 'results/video-proof.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    encoding = {'version': 1, 'first': 1, 'last': count, 'fps': FPS, 'count': count,
        'audio': False, 'master': 'PNG lossless RGB 1023x512', 'delivery': 'PNG lossless RGB 4096x2160',
        'pixelScale': 4, 'padding': result['delivery']['padding'], 'files': records,
        'sourceProofSha256': result['sourceProofSha256'], 'segments': segments, 'cycle': cycle}
    (HERE / 'results/encoding.json').write_text(json.dumps(encoding, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    announce(json.dumps([{key: record[key] for key in ['name', 'bytes', 'sha256']} for record in records]))


if __name__ == '__main__':
    main()
