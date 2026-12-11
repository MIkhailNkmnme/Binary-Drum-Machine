"""Encode and fully verify the 100-frame RGB/PNG MOV master (v0.001)."""
import argparse
import hashlib
import json
import subprocess
from fractions import Fraction
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]


def digest_file(file):
    with file.open('rb') as handle:
        return hashlib.file_digest(handle, 'sha256').hexdigest()


def read_json(file):
    return json.loads(file.read_text(encoding='utf-8-sig'))


def write_json(file, value):
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def run(command):
    subprocess.run(command, check=True)


def inspect(file, ffprobe, codec, pixel_format):
    probe = json.loads(subprocess.check_output([ffprobe, '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(file)]))
    if len(probe['streams']) != 1:
        raise ValueError('Expected exactly one video stream and no audio')
    video = probe['streams'][0]
    if (video['codec_type'], video['codec_name'], video['width'], video['height'], video['pix_fmt']) != ('video', codec, 4096, 2160, pixel_format):
        raise ValueError('Video codec/dimensions/pixel format differs')
    if int(video['nb_frames']) != 100 or Fraction(video['avg_frame_rate']) != 3:
        raise ValueError('Frame count/rate differs')
    if Fraction(video['time_base']) * video['duration_ts'] != Fraction(100, 3):
        raise ValueError('Exact video duration differs')
    packets = json.loads(subprocess.check_output([ffprobe, '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pts,duration', '-of', 'json', str(file)]))['packets']
    timestamps = sorted((Fraction(p['pts']) * Fraction(video['time_base']), Fraction(p['duration']) * Fraction(video['time_base'])) for p in packets)
    if timestamps != [(Fraction(i, 3), Fraction(1, 3)) for i in range(100)]:
        raise ValueError('Not every palette has its exact 1/3-second interval')
    return {'codec': codec, 'pixelFormat': pixel_format, 'width': 4096, 'height': 2160, 'frames': 100,
            'fps': '3', 'duration': '100/3', 'audio': False, 'everyPacketTimingExact': True,
            'timeBase': video['time_base'], 'durationTicks': video['duration_ts']}


def verify_master(movie, manifest, ffmpeg):
    process = subprocess.Popen([ffmpeg, '-hide_banner', '-loglevel', 'error', '-xerror', '-threads', '2', '-i', str(movie),
                                '-map', '0:v:0', '-fps_mode', 'passthrough', '-pix_fmt', 'rgba', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE)
    frame_bytes = 4096 * 2160 * 4
    proofs = []
    try:
        for frame in manifest['frames']:
            # A buffered read may still return fewer bytes at EOF; reject any incomplete frame.
            data = process.stdout.read(frame_bytes)
            if len(data) != frame_bytes:
                raise ValueError('Incomplete decoded MOV frame')
            digest = hashlib.sha256(data).hexdigest()
            if digest != frame['rgbaSha256']:
                raise ValueError('MOV pixel mismatch at frame ' + str(frame['index']))
            proofs.append({'index': frame['index'], 'rgbaSha256': digest, 'exact': True})
            if frame['index'] % 20 == 0:
                print(json.dumps({'decodedExact': frame['index'], 'total': 100}), flush=True)
        if process.stdout.read(1):
            raise ValueError('Unexpected additional MOV frame')
        if process.wait() != 0:
            raise ValueError('MOV decoder failed')
    finally:
        process.stdout.close()
        if process.poll() is None:
            process.kill()
            process.wait()
    return proofs


def encode(folder, ffmpeg, ffprobe, reuse=False):
    folder = folder.resolve(strict=True)
    manifest = read_json(folder/'render-manifest.json')
    if manifest['frameCount'] != 100 or manifest['fps'] != '3' or manifest['audio']:
        raise ValueError('Unexpected render manifest')
    for frame in manifest['frames']:
        if digest_file(folder/frame['file']) != frame['pngSha256']:
            raise ValueError('Input PNG changed')
    movie = folder/'pendulum-frame2048-100-palettes-native-strobe-4k-3fps.mov'
    preview = folder/'pendulum-frame2048-100-palettes-native-strobe-4k-3fps.mp4'
    base = [ffmpeg, '-hide_banner', '-loglevel', 'error', '-n', '-framerate', '3', '-i', str(folder/'frames/frame-%03d.png'),
            '-frames:v', '100', '-an']
    if not (reuse and movie.exists()):
        run(base + ['-c:v', 'png', '-threads', '4', '-pix_fmt', 'rgb24', '-compression_level', '6',
                    '-video_track_timescale', '3000', '-movie_timescale', '3000', '-movflags', '+faststart', str(movie)])
    print('MOV encoded; decoding every frame for exact RGBA comparison', flush=True)
    movie_info = inspect(movie, ffprobe, 'png', 'rgb24')
    proofs = verify_master(movie, manifest, ffmpeg)
    movie_info.update(file=movie.name, bytes=movie.stat().st_size, sha256=digest_file(movie),
                      lossless=True, decodedExactFrames=len(proofs), everyRgbaByte=True, framesProof=proofs)
    # Convenience copy only: YUV420 H.264 is explicitly lossy; the RGB master is canonical.
    if not (reuse and preview.exists()):
        run(base + ['-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-threads', '4',
                    '-preset', 'fast', '-crf', '12', '-g', '9', '-color_primaries', 'bt709', '-color_trc', 'bt709',
                    '-colorspace', 'bt709', '-video_track_timescale', '3000', '-movie_timescale', '3000', '-movflags', '+faststart', str(preview)])
    preview_info = inspect(preview, ffprobe, 'h264', 'yuv420p')
    run([ffmpeg, '-hide_banner', '-loglevel', 'error', '-xerror', '-threads', '2', '-i', str(preview), '-f', 'null', '-'])
    preview_info.update(file=preview.name, bytes=preview.stat().st_size, sha256=digest_file(preview),
                        lossless=False, purpose='H.264 convenience copy; not a pixel-exact master', fullDecode=True)
    proof = {'version': '0.001', 'status': 'master-exact-and-convenience-copy-decoded',
             'renderManifestSha256': digest_file(folder/'render-manifest.json'), 'audio': False,
             'master': movie_info, 'convenience': preview_info,
             'runtime': {'ffmpeg': subprocess.check_output([ffmpeg, '-version'], text=True).splitlines()[0],
                         'ffprobe': subprocess.check_output([ffprobe, '-version'], text=True).splitlines()[0]}}
    write_json(folder/'encode-manifest.json', proof)
    write_json(HERE/'results/encode.json', proof)
    print(json.dumps({'complete': True, 'master': str(movie), 'convenience': str(preview), 'decodedExactFrames': 100}), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--folder', type=Path, default=ROOT.parent/'archive/renders/wallpapers-strobe-20261211')
    parser.add_argument('--ffmpeg', default='ffmpeg')
    parser.add_argument('--ffprobe', default='ffprobe')
    parser.add_argument('--reuse', action='store_true', help='Verify existing media instead of encoding it again')
    args = parser.parse_args()
    encode(args.folder, args.ffmpeg, args.ffprobe, args.reuse)
