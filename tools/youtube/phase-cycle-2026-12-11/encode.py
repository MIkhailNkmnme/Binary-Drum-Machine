"""Encode four native phases per source frame as exact per-frame pal8 PNG, 600 seconds.

python encode.py OUTPUT_FOLDER --source-proof PATH_TO_RENDER_JSON
Requires ffmpeg/ffprobe; uses only Python's standard library. No upload/UI actions.
"""
import argparse
from fractions import Fraction
import hashlib
import json
import gzip
from pathlib import Path
import subprocess
import threading

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
WIDTH, HEIGHT, COUNT = 1024, 512, 16384
FPS = Fraction(2048, 75)
FPS_TEXT = "2048/75"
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
    graph = '[0:v]' + filters + ',split[a][b];' + (
        '[a]palettegen=stats_mode=single:max_colors=256:reserve_transparent=0[p];'
        '[b][p]paletteuse=new=1:dither=none[v]')
    command = ['ffmpeg', '-hide_banner', '-nostdin', '-n', '-threads', '1',
               '-framerate', FPS_TEXT, '-start_number', '1',
               '-i', str(folder / 'frames/phase-%05d.png'), '-frames:v', str(count),
               '-map', '[v]', '-an', '-filter_complex_threads', '1', '-filter_complex', graph,
               '-c:v', 'png', '-pix_fmt', 'pal8', '-threads', '1',
               '-fps_mode', 'passthrough', '-video_track_timescale', '204800',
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
            'png', 'pal8', *geometry, FPS_TEXT, FPS_TEXT, count):
        raise RuntimeError('Unexpected codec, pixel format, geometry or timing: ' + job['name'])
    base = Fraction(video['time_base'])
    if int(video['duration_ts']) * base != Fraction(count, FPS):
        raise RuntimeError('Video stream duration is not exactly 600 seconds')
    packets = command_json(['ffprobe', '-v', 'error', '-select_streams', 'v:0',
        '-show_packets', '-show_entries', 'packet=pts,dts,duration', '-of', 'json', str(filename)])['packets']
    if len(packets) != count or any(
        int(packet['pts']) * base != Fraction(i, FPS) or
        int(packet['dts']) * base != Fraction(i, FPS) or
        int(packet['duration']) * base != Fraction(1, FPS)
        for i, packet in enumerate(packets)):
        raise RuntimeError('A packet timestamp/duration differs from exact 2048/75 fps')
    announce(job['name'] + ': all native RGBA hashes and packet times exact')
    return {'name': job['name'], 'bytes': filename.stat().st_size, 'sha256': sha256(filename),
            'nativeRgbaHashesMatched': len(hashes), 'packetTimestampsChecked': len(packets),
            'timeBase': str(base), 'durationExact': str(Fraction(count, FPS)), 'probe': probe}


def verify_full_4k(folder, video, count):
    samples = sorted(set([1, 2, 3, 4, 1024, 8192, count]))
    records = []
    for number in samples:
        source = subprocess.check_output(['ffmpeg', '-v', 'error', '-nostdin',
            '-i', str(folder / ('frames/phase-%05d.png' % number)),
            '-frames:v', '1', '-vf', 'format=rgba', '-f', 'rawvideo', '-'])
        if len(source) != WIDTH * HEIGHT * 4:
            raise RuntimeError('Unexpected PNG dimensions')
        padding_row = BACKGROUND * 4096
        expected = bytearray(padding_row * 56)
        for row in range(HEIGHT):
            start = row * WIDTH * 4
            pixels = source[start:start + WIDTH * 4]
            enlarged = b''.join(pixels[x:x + 4] * 4 for x in range(0, len(pixels), 4))
            expected.extend(enlarged * 4)
        expected.extend(padding_row * 56)
        whole_blocks, offset = divmod(number - 1, 2048)
        seconds = whole_blocks * 75  # Exact frame boundary; no decimal seek rounding.
        decoded = subprocess.check_output(['ffmpeg', '-v', 'error', '-nostdin', '-threads', '2',
            '-ss', str(seconds), '-i', str(video), '-frames:v', '1',
            '-vf', 'select=eq(n\\,%d),format=rgba' % offset, '-f', 'rawvideo', '-'])
        if decoded != expected:
            raise RuntimeError('A full 4K pixel/block/border differs at frame ' + str(number))
        records.append({'frame': number, 'rgbaSha256': hashlib.sha256(decoded).hexdigest(),
                        'all4x4BlocksExact': True, 'allPaddingPixelsExact': True})
        announce('4K frame %d: every 4x4 block and all borders exact' % number)
    return records


def verify_all_4k_pixels(folder, video):
    """Check every output pixel, including all repeats and border pixels, in every frame."""
    def hashes(inputs, filters):
        output = subprocess.check_output(['ffmpeg', '-v', 'error', '-nostdin', '-threads', '1',
            *inputs, '-frames:v', str(COUNT), '-filter_threads', '1', '-vf', filters,
            '-threads', '1', '-fps_mode', 'passthrough', '-f', 'framemd5', '-hash', 'sha256', '-'], text=True)
        rows = [line.split(',') for line in output.splitlines() if line and not line.startswith('#')]
        if len(rows) != COUNT or any(int(row[-2]) != 4096 * 2160 * 3 for row in rows):
            raise RuntimeError('Incomplete full 4K RGB24 sequence')
        return [row[-1].strip() for row in rows]
    announce('Calculating full 4K RGB hashes directly from every native PNG')
    expected = hashes(['-framerate', FPS_TEXT, '-start_number', '1', '-i', str(folder / 'frames/phase-%05d.png')],
        'scale=4096:2048:flags=neighbor,format=rgb24,pad=4096:2160:0:56:color=0x0b1620')
    announce('Checking every full 4K RGB pixel of every pal8 PNG video frame')
    actual = hashes(['-i', str(video)], 'format=rgb24')
    if actual != expected:
        raise RuntimeError('A complete 4K pixel changed during pal8 encoding')
    return {'framesCompared': COUNT, 'all4kPixelsExact': True, 'allPaddingPixelsExact': True,
        'all4x4BlocksExact': True, 'rgb24BytesPerFrame': 4096 * 2160 * 3,
        'orderedFrameHashesSha256': hashlib.sha256(('\n'.join(actual) + '\n').encode('ascii')).hexdigest(),
        'reference': 'Native PNG expanded with exact nearest 4x4 and 56 background rows; same expansion independently checked byte-for-byte in palette-probe.json'}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--source-proof', type=Path, default=HERE / 'results/render-video.json')
    args = parser.parse_args()
    folder, source_proof = args.folder.resolve(), args.source_proof.resolve()
    render = json.loads(source_proof.read_text(encoding='utf-8'))
    if (render['status'] != 'native-phases-rendered-and-decoded-exact' or render['mode'] != 'render'
            or render['completedFrames'] != COUNT or render['frameCount'] != COUNT
            or render['firstSourceFrame'] != 1 or render['lastSourceFrame'] != 4096 or render['sourceFrames'] != 4096
            or render['phaseOrder'] != [1, 2, 3, 4] or render['alpha'] != 'opaque' or render['background'] != '#0b1620'
            or render['fps'] != {'numerator': 2048, 'denominator': 75}
            or render['fpsExpression'] != FPS_TEXT or render['durationSeconds'] != 600
            or (render['width'], render['height']) != (WIDTH, HEIGHT)
            or render['sourceField'] != {'width': 2047, 'height': 1023}
            or render['videoPlacement'] != {'width': 4096, 'height': 2160, 'scale': 4, 'x': 0, 'y': 56}
            or render['verification']['decodedFrames'] != COUNT or not render['verification']['exactRgba']):
        raise RuntimeError('Expected the complete exact native phase render: 4096 sources, 16384 phase frames')
    if sha256(HERE / 'scene.json') != render['sourceSceneSha256']:
        raise RuntimeError('Scene differs from the completed native phase proof')
    frames_record = render['framesFile']
    if (frames_record['file'], frames_record['count'], frames_record['compression'], frames_record['format']) != (
            'render-video-frames.json.gz', COUNT, 'gzip', 'JSON array'):
        raise RuntimeError('Unexpected compressed phase manifest contract')
    frames_file = source_proof.parent / frames_record['file']
    if sha256(frames_file) != frames_record['sha256']:
        raise RuntimeError('Compressed phase manifest differs from its completed proof')
    with gzip.open(frames_file, 'rt', encoding='utf-8') as stream:
        frames = json.load(stream)
    if len(frames) != COUNT:
        raise RuntimeError('Incomplete compressed phase manifest')
    expected = []
    for index, frame in enumerate(frames):
        number, source_frame, phase = index + 1, index // 4 + 1, index % 4 + 1
        if (frame['index'], frame['number'], frame['sourceFrame'], frame['phase'],
                frame['dx'], frame['dy'], frame['decodedExactRgba']) != (
                index, number, source_frame, phase, (phase - 1) % 2, (phase - 1) // 2, True):
            raise RuntimeError('Wrong source/phase order at number %d' % number)
        name = 'frames/phase-%05d.png' % number
        if frame['png'] != name:
            raise RuntimeError('Unexpected PNG path at number %d' % number)
        filename = folder / name
        if filename.stat().st_size != frame['pngBytes'] or sha256(filename) != frame['pngSha256']:
            raise RuntimeError('PNG differs from the completed native phase proof: ' + name)
        expected.append(frame['rgbaSha256'])
    job = run_encode(folder, COUNT, 'phase-cycle-1-4096-600s-4k-pal8.mov',
        'scale=4096:2048:flags=neighbor,format=rgb24,pad=4096:2160:0:56:color=0x0b1620')
    record = verify_sequence(job, expected,
        'crop=4096:2048:0:56,scale=1024:512:flags=neighbor,format=rgba', (4096, 2160))
    samples = verify_full_4k(folder, job['partial'], COUNT)
    full_pixels = verify_all_4k_pixels(folder, job['partial'])
    job['partial'].rename(job['destination'])
    result = {'version': 1, 'status': 'encoded-and-decoded-exact', 'first': 1, 'last': COUNT,
        'firstSourceFrame': 1, 'lastSourceFrame': 4096, 'sourceFrames': 4096, 'phaseOrder': [1, 2, 3, 4],
        'frameCount': COUNT, 'fps': {'numerator': 2048, 'denominator': 75}, 'fpsExpression': FPS_TEXT,
        'durationSeconds': 600, 'durationExact': str(Fraction(COUNT, FPS)), 'audio': False,
        'sourceProof': source_proof.relative_to(ROOT).as_posix(), 'sourceProofSha256': sha256(source_proof),
        'framesFile': frames_record, 'encoderScriptSha256': sha256(Path(__file__)), 'sourceRevision': render['revision'],
        'sourceSceneSha256': render['sourceSceneSha256'], 'sourceStrobe': render['strobe'], 'sampler': render['sampler'],
        'native': {'width': WIDTH, 'height': HEIGHT, 'scale': 1},
        'delivery': {'width': 4096, 'height': 2160, 'scale': 4, 'contentWidth': 4096, 'contentHeight': 2048,
            'padding': {'left': 0, 'right': 0, 'top': 56, 'bottom': 56, 'color': '#0b1620'}},
        'files': [record], 'full4kFramesCompared': samples, 'full4kSequence': full_pixels,
        'palette': {'method': 'per-frame palettegen stats_mode=single; paletteuse new=1:dither=none',
            'exactDecodedColors': True, 'probeProofSha256': sha256(HERE / 'results/palette-probe.json')},
        'ffmpeg': subprocess.check_output(['ffmpeg', '-version'], text=True).splitlines()[0]}
    (HERE / 'results').mkdir(parents=True, exist_ok=True)
    (HERE / 'results/video-proof.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    encoding = {'version': 1, 'first': 1, 'last': COUNT, 'fps': FPS_TEXT, 'count': COUNT,
        'firstSourceFrame': 1, 'lastSourceFrame': 4096, 'phaseOrder': [1, 2, 3, 4],
        'audio': False, 'durationSeconds': 600, 'master': 'PNG exact pal8 4096x2160',
        'pixelScale': 4, 'padding': result['delivery']['padding'], 'files': [record],
        'sourceProofSha256': result['sourceProofSha256']}
    (HERE / 'results/encoding.json').write_text(json.dumps(encoding, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    announce(json.dumps({key: record[key] for key in ['name', 'bytes', 'sha256']}))


if __name__ == '__main__':
    main()

