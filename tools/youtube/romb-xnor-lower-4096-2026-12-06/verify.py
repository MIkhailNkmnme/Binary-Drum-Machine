import hashlib
import json
import subprocess
import sys
from fractions import Fraction
from pathlib import Path


def require(condition, message):
    if not condition:
        raise ValueError(message)


def verify(folder, ffmpeg, ffprobe):
    manifest = json.loads((folder / 'render.json').read_text())
    master = folder / f"romb-xnor-0001-{manifest['lastFrame']:04d}-rgb-lossless.mov"
    fps = manifest['fps']
    frames = manifest['lastFrame'] - manifest['firstFrame'] + 1
    expected_seconds = Fraction(frames, fps)
    info = json.loads(subprocess.check_output([
        ffprobe, '-v', 'error', '-show_streams', '-show_packets',
        '-show_entries', 'stream=codec_type,codec_name,pix_fmt,width,height,avg_frame_rate,nb_frames,time_base,duration_ts:packet=pts,duration',
        '-of', 'json', str(master),
    ]))
    streams = info['streams']
    require(len(streams) == 1 and streams[0]['codec_type'] == 'video', 'The master must contain one video stream.')
    stream = streams[0]
    require(
        (stream['codec_name'], stream['pix_fmt'], stream['width'], stream['height'])
        == ('png', 'rgb24', manifest['width'], manifest['height']),
        'Unexpected master format or geometry.',
    )
    tick = Fraction(stream['time_base'])
    require(Fraction(stream['avg_frame_rate']) == fps, 'Unexpected frame rate.')
    require(int(stream['nb_frames']) == frames, 'Unexpected frame count.')
    require(int(stream['duration_ts']) * tick == expected_seconds, 'Unexpected duration.')
    timeline = [(int(packet['pts']) * tick, int(packet['duration']) * tick) for packet in info['packets']]
    require(timeline == [(Fraction(n, fps), Fraction(1, fps)) for n in range(frames)], 'Frame timing changed.')

    decode = [ffmpeg, '-v', 'error', '-xerror', '-threads', '3', '-i']
    framehash = ['-map', '0:v:0', '-pix_fmt', 'rgb24', '-f', 'framehash', '-hash', 'sha256', '-']

    def decoded_hashes(file):
        output = subprocess.check_output([*decode, str(file), *framehash], text=True)
        return [row.rsplit(',', 1)[-1].strip() for row in output.splitlines() if row and not row.startswith('#')]

    expected_hashes = (folder / 'source-frame-sha256.txt').read_text().splitlines()
    require(len(expected_hashes) == frames, 'The renderer did not record the complete sequence.')
    require(decoded_hashes(folder / 'frame-0015.png') == [expected_hashes[14]], 'Preview differs from master frame 15.')
    require(decoded_hashes(master) == expected_hashes, 'Decoded master differs from the source RGB sequence.')

    with master.open('rb') as data:
        digest = hashlib.file_digest(data, 'sha256').hexdigest()
    proof = dict(
        manifest, frames=frames, duration=str(expected_seconds), seconds=float(expected_seconds), audio=False,
        sha256=digest, bytes=master.stat().st_size, rgbFramesVerified=frames,
        previewFrame=15, previewRgbSha256=expected_hashes[14],
    )
    (folder / 'verified-master.json').write_text(json.dumps(proof, indent=2) + '\n')
    print(f'{frames} RGB frames verified against the source at {fps} fps.', flush=True)


if __name__ == '__main__':
    directory, ffmpeg_path, ffprobe_path = sys.argv[1:]
    verify(Path(directory), ffmpeg_path, ffprobe_path)
