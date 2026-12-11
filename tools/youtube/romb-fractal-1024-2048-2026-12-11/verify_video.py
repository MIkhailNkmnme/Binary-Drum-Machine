"""v0.002: verify all RGB master/4K frames against native render hashes."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
folder = Path(sys.argv[1]).resolve()
render = json.loads((folder / 'render.json').read_text(encoding='utf-8'))
expected = [frame['rgbaSha256'] for frame in render['frames']]
results = []
for filename, filtergraph in [
    ('romb-fractal-1024-2048-rgb.mov', 'format=rgba'),
    ('romb-fractal-1024-2048-4k.mov',
     'crop=4094:2046:1:57,scale=2047:1023:flags=neighbor,format=rgba')]:
    path = folder / filename
    command = ['ffmpeg', '-v', 'error', '-nostdin', '-threads', '4', '-i', str(path),
               '-vf', filtergraph, '-fps_mode', 'passthrough', '-f', 'framemd5', '-hash', 'sha256', '-']
    output = subprocess.check_output(command, text=True)
    hashes = [line.rsplit(',', 1)[1].strip() for line in output.splitlines() if line and not line.startswith('#')]
    if hashes != expected:
        raise RuntimeError('Decoded pixel mismatch or incomplete frame sequence: ' + filename)
    with path.open('rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    probe = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams',
                                               '-show_format', '-of', 'json', str(path)]))
    streams = probe['streams']
    video = next(stream for stream in streams if stream['codec_type'] == 'video')
    if len(streams) != 1 or video['r_frame_rate'] != '12/1' or int(video['nb_frames']) != 2048:
        raise RuntimeError('Unexpected stream, rate or frame count')
    if abs(float(probe['format']['duration']) - 2048 / 12) > .01:
        raise RuntimeError('Unexpected duration')
    results.append({'name': filename, 'sha256': digest, 'bytes': path.stat().st_size,
                    'nativeRgbaHashesMatched': len(hashes), 'probe': probe})
    print(filename + ': all 2048 native RGB frames match', flush=True)

# Full 4K frames at representative positions also prove all 2x2 blocks and borders.
sample_frames = [1, 314, 1024, 2048]
for frame in sample_frames:
    native = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(folder / ('png/%04d.png' % frame)),
                                     '-vf', 'format=rgba', '-f', 'rawvideo', '-'])
    background = bytes([11, 22, 32, 255])
    row_padding = background * 4096
    expected_frame = bytearray(row_padding * 57)
    for row in range(1023):
        start = row * 2047 * 4
        source_row = native[start:start + 2047 * 4]
        double_row = background + b''.join(source_row[c:c + 4] * 2 for c in range(0, len(source_row), 4)) + background
        expected_frame.extend(double_row * 2)
    expected_frame.extend(row_padding * 57)
    decoded = subprocess.check_output(['ffmpeg', '-v', 'error', '-threads', '4',
        '-ss', str((frame - 1) / 12), '-i', str(folder / 'romb-fractal-1024-2048-4k.mov'),
        '-frames:v', '1', '-vf', 'format=rgba', '-f', 'rawvideo', '-'])
    if decoded != expected_frame:
        raise RuntimeError('Full 4K integer pixels or padding differ at frame ' + str(frame))
    print('4K frame %d: every 2x2 block and border exact' % frame, flush=True)
proof = {'version': 1, 'files': results, 'integerScale': 2, 'full4kFramesMatched': sample_frames,
         'audio': False, 'durationSeconds': 2048 / 12}
(HERE / 'results/video-proof.json').write_text(json.dumps(proof, indent=2) + '\n', encoding='utf-8')
