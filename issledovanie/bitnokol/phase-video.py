#!/usr/bin/env python3
"""Pack all corner phases of the color film while retaining its RGB and score."""

import argparse
from hashlib import file_digest, sha256
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import numpy as np

from finish import FPS, SRGB_TO_BT709


def digest(path):
    with path.open('rb') as source:
        return file_digest(source, 'sha256').hexdigest()


def pack(pixels, stride):
    height, width, channels = pixels.shape
    return (pixels.reshape(height // stride, stride, width // stride, stride, channels)
            .transpose(1, 0, 3, 2, 4).reshape(pixels.shape))


def unpack(pixels, stride):
    height, width, _ = pixels.shape
    result = np.empty_like(pixels)
    h, w = height // stride, width // stride
    for y in range(stride):
        for x in range(stride):
            result[y::stride, x::stride] = pixels[y * h:(y + 1) * h, x * w:(x + 1) * w]
    return result


def raw_frames(ffmpeg, source, frame_bytes, expected_count):
    with subprocess.Popen([*ffmpeg, '-threads', '2', '-i', source, '-map', '0:v:0',
                           '-threads', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1'],
                          stdout=subprocess.PIPE) as reader:
        try:
            for frame in range(expected_count):
                data = reader.stdout.read(frame_bytes)
                if len(data) != frame_bytes:
                    raise ValueError(f'Missing pixels in video frame {frame}.')
                yield data
            if reader.stdout.read(1) or reader.wait():
                raise ValueError(f'Unexpected frame count or failed decode for {source}.')
        finally:
            if reader.poll() is None:
                reader.kill()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=lambda value: Path(value).resolve())
    parser.add_argument('output', type=Path)
    parser.add_argument('stride', type=int, choices=(2, 4))
    parser.add_argument('--ffmpeg', default='ffmpeg')
    parser.add_argument('--ffprobe', default='ffprobe')
    parser.add_argument('--font', default='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')
    args = parser.parse_args()
    ffmpeg = [args.ffmpeg, '-hide_banner', '-nostdin', '-loglevel', 'error']
    probe = [args.ffprobe, '-v', 'error', '-count_packets', '-show_streams', '-of', 'json']
    source_report = json.loads(Path(__file__).with_name('color').joinpath(
        'results', 'video-verification.json').read_text())
    if digest(args.source) != source_report['master']['sha256']:
        raise ValueError('Use the verified RGB master of the color XOR binoculars.')

    stride = args.stride
    width = source_report['master']['width']
    height = source_report['master']['height']
    shape = height, width, 3
    frame_bytes = height * width * 3
    frame_count = source_report['total_frames']
    intro_end = source_report['intro_frames']
    lower_end = source_report['chapters'][3][0]
    upper_start = lower_end + source_report['part_two_title_frames']
    upper_end = source_report['chapters'][4][0]
    layout_card_start = intro_end - 48
    preview_frame = intro_end + 512 - 1
    if width % stride or height % stride or source_report['fps'] != FPS:
        raise ValueError('The source raster and frame rate must match the phase grid.')

    def transform_frame(index):
        return intro_end <= index < lower_end or upper_start <= index < upper_end

    def command(*items, **kwargs):
        return subprocess.run([*ffmpeg, *items], check=True, **kwargs).stdout

    def read_stats(path):
        streams = json.loads(subprocess.check_output([*probe, path]))['streams']
        video = next(stream for stream in streams if stream['codec_type'] == 'video')
        audio = next(stream for stream in streams if stream['codec_type'] == 'audio')
        if (int(video['nb_read_packets']) != frame_count or video['avg_frame_rate'] != f'{FPS}/1'
                or abs(float(audio['duration']) - frame_count / FPS) > .05
                or audio['sample_rate'] != '48000' or audio['channels'] != 2):
            raise ValueError(f'Unexpected frame rate, frame count or audio in {path}.')
        video_keys = ('codec_name', 'pix_fmt', 'width', 'height', 'avg_frame_rate', 'nb_read_packets',
                      'duration', 'color_space', 'color_transfer', 'color_primaries')
        return {**{key: video[key] for key in video_keys if key in video},
                'audio': {key: audio[key] for key in ('codec_name', 'sample_rate', 'channels', 'duration')},
                'bytes': path.stat().st_size, 'sha256': digest(path)}

    def audio_digest(path):
        with subprocess.Popen([*ffmpeg, '-i', path, '-map', '0:a:0', '-f', 's16le', 'pipe:1'],
                              stdout=subprocess.PIPE) as reader:
            result = sha256()
            for part in iter(lambda: reader.stdout.read(1024 * 1024), b''):
                result.update(part)
            if reader.wait():
                raise ValueError(f'Failed to verify soundtrack of {path}.')
        return result.hexdigest()

    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    layout = f'{stride}x{stride}'
    title = 'Цветной XOR-бинокль · ' + ('4 фазы' if stride == 2 else '16 фаз')
    native = output / f'xor-binokl-{layout}-rgb.mov'
    delivery = output / f'xor-binokl-{layout}-4k.mp4'
    preview = output / f'frame-512-{layout}.png'
    report = output / f'verification-{layout}.json'
    if any(path.exists() for path in (native, delivery, preview, report)):
        raise FileExistsError('Choose an empty output directory for this layout.')

    raw_input = ['-f', 'rawvideo', '-pixel_format', 'rgb24', '-video_size',
                 f'{width}x{height}', '-framerate', str(FPS), '-i', 'pipe:0']
    with TemporaryDirectory(prefix='encoding-', dir=output) as scratch:
        stage = Path(scratch)
        example = command('-ss', str(preview_frame / FPS - .002), '-i', args.source, '-map', '0:v:0',
                          '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1', capture_output=True)
        example_grid = pack(np.frombuffer(example, dtype=np.uint8).reshape(shape), stride)
        command(*raw_input, '-frames:v', '1', '-threads', '1', stage / preview.name, input=example_grid.tobytes())
        card = command('-i', stage / preview.name, '-frames:v', '1', '-vf',
                       f'scale=896:448:flags=neighbor,drawgrid=w={896 // stride}:h={448 // stride}:t=1:c=white@0.22,'
                       'pad=1024:512:64:48:color=0x0b1722,'
                       f"drawtext=fontfile='{args.font}':text='{title} · сетка {stride}×{stride}':"
                       'x=64:y=13:fontsize=23:fontcolor=0xeef7fa',
                       '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1', capture_output=True)
        if len(card) != frame_bytes:
            raise ValueError('Unexpected size of the phase card.')
        (stage / preview.name).replace(preview)

        original_pixels = sha256()
        arranged_pixels = sha256()
        arguments = [*raw_input, '-i', args.source, '-map', '0:v:0', '-map', '1:a:0',
                     '-map_chapters', '1', '-map_metadata', '1', '-metadata', f'title={title}',
                     '-c:v', 'png', '-pix_fmt', 'rgb24', '-compression_level', '2', '-threads', '2',
                     '-c:a', 'copy', '-movflags', '+faststart', stage / native.name]
        with subprocess.Popen([*ffmpeg, *arguments], stdin=subprocess.PIPE) as writer:
            with writer.stdin:
                for index, raw in enumerate(raw_frames(ffmpeg, args.source, frame_bytes, frame_count)):
                    if transform_frame(index):
                        original_pixels.update(raw)
                        raw = pack(np.frombuffer(raw, dtype=np.uint8).reshape(shape), stride).tobytes()
                    elif layout_card_start <= index < intro_end:
                        raw = card
                    else:
                        original_pixels.update(raw)
                    arranged_pixels.update(raw)
                    writer.stdin.write(raw)
                    if (index + 1) % 512 == 0:
                        print(f'{layout} native: {index + 1}/{frame_count}', flush=True)
            if writer.wait():
                raise ValueError('Failed to encode the RGB master.')

        # Decode the finished master, reverse the phase packing and compare all
        # original pixels of all frames except the explicitly replaced title card.
        reconstructed_pixels = sha256()
        decoded_pixels = sha256()
        for index, raw in enumerate(raw_frames(ffmpeg, stage / native.name, frame_bytes, frame_count)):
            decoded_pixels.update(raw)
            if transform_frame(index):
                raw = unpack(np.frombuffer(raw, dtype=np.uint8).reshape(shape), stride).tobytes()
            if not layout_card_start <= index < intro_end:
                reconstructed_pixels.update(raw)
        native_stats = read_stats(stage / native.name)
        soundtrack = audio_digest(stage / native.name)
        if (decoded_pixels.digest() != arranged_pixels.digest()
                or reconstructed_pixels.digest() != original_pixels.digest()
                or soundtrack != audio_digest(args.source)
                or (native_stats['codec_name'], native_stats['pix_fmt']) != ('png', 'rgb24')):
            raise ValueError('RGB or PCM verification failed.')
        (stage / native.name).replace(native)
        print(f'{layout} native verified across {frame_count} frames. Encoding 4K.', flush=True)

        transform = (SRGB_TO_BT709 + ',scale=4096:2048:flags=neighbor:out_color_matrix=bt709,'
                     'format=yuv420p,pad=4096:2160:0:56')
        command('-i', native, '-map', '0:v:0', '-map', '0:a:0', '-map_chapters', '0', '-map_metadata', '0',
                '-vf', transform, '-filter_threads', '2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14',
                '-maxrate', '44M', '-bufsize', '88M', '-threads', '4', '-pix_fmt', 'yuv420p',
                '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
                '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', stage / delivery.name)
        delivery_stats = read_stats(stage / delivery.name)
        if (delivery_stats['width'], delivery_stats['height']) != (4096, 2160):
            raise ValueError('Invalid 4K output resolution.')
        if any(delivery_stats[key] != 'bt709' for key in ('color_space', 'color_transfer', 'color_primaries')):
            raise ValueError('Invalid 4K colour metadata.')
        (stage / delivery.name).replace(delivery)
        result = {
            'phase_stride': stride, 'tile': [width // stride, height // stride],
            'frame_count': frame_count, 'fps': FPS,
            'source_master_sha256': source_report['master']['sha256'],
            'mapped_video_frames': [[intro_end, lower_end], [upper_start, upper_end]],
            'replaced_title_frames': [layout_card_start, intro_end],
            'frame_ranges': 'zero-based, end exclusive',
            'reconstructed_source_rgb_sha256': reconstructed_pixels.hexdigest(),
            'native_rgb_sha256': decoded_pixels.hexdigest(), 'source_pcm_sha256': soundtrack,
            'native': native_stats, 'delivery_4k': delivery_stats
        }
        report.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
        print(f'{layout} delivered {frame_count} frames at {FPS} fps.', flush=True)


if __name__ == '__main__':
    main()
