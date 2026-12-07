#!/usr/bin/env python3
"""Crop the native bit field, assemble the illustrated master and encode a web copy."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import file_digest, sha256
import json
from pathlib import Path
import subprocess


FPS = 12
SRGB_TO_BT709 = ('format=gbrp,zscale=transferin=iec61966-2-1:transfer=709'
                 ':primariesin=709:primaries=709,format=gbrp')
CROP = 'crop=2047:1024:1024:0:exact=1,format=rgb24,pad=2048:1024:0:0'
MOV = ['-an', '-c:v', 'png', '-pix_fmt', 'rgb24', '-compression_level', '2',
       '-threads', '2', '-movflags', '+faststart']


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--ffmpeg', default='ffmpeg')
    parser.add_argument('--ffprobe', default='ffprobe')
    parser.add_argument('--node', default='node')
    parser.add_argument('--runtime', required=True)
    parser.add_argument('--score-python', default='python3')
    parser.add_argument('--stem', help='Override output basenames for a separate release.')
    parser.add_argument('--title', help='Override the release title without changing the edit.')
    variants = parser.add_mutually_exclusive_group()
    variants.add_argument('--single', action='store_true', help='Use a single seam at width 2N−1.')
    variants.add_argument('--wide', action='store_true', help='Use a single seam at width 2N.')
    variants.add_argument('--color', action='store_true', help='Use the color scene at N = 1024 with music and 4K.')
    args = parser.parse_args()
    single_seam = args.single or args.wide or args.color
    depth = 512 if args.color else 1024
    native_width, native_height = depth * 2, depth
    final_frame = 1569 if args.color else 1024
    overview_name = f'together-{final_frame}.png'
    folder = args.folder.resolve()

    def command(*items, capture=False):
        return subprocess.run(items, cwd=folder, check=True, capture_output=capture).stdout

    def ffmpeg(*items, capture=False):
        return command(args.ffmpeg, '-nostdin', '-hide_banner', '-loglevel', 'error',
                       *items, capture=capture)

    def get_video(name):
        fields = command(args.ffprobe, '-v', 'error', '-count_packets', '-select_streams', 'v:0',
                         '-show_entries', 'stream=codec_name,pix_fmt,width,height,avg_frame_rate,nb_read_packets,duration,color_space,color_transfer,color_primaries',
                         '-of', 'json', name, capture=True)
        stream = json.loads(fields)['streams'][0]
        with (folder / name).open('rb') as movie:
            digest = file_digest(movie, 'sha256').hexdigest()
        return {**stream, 'sha256': digest, 'bytes': (folder / name).stat().st_size}

    def packet_count(name, frames):
        result = get_video(name)
        assert int(result['nb_read_packets']) == frames, (name, result)
        assert (result['width'], result['height']) == (native_width, native_height), (name, result)
        assert result['avg_frame_rate'] == '12/1', (name, result)
        return result

    def crop(source, destination, title):
        ffmpeg('-n', '-threads', '2', '-i', source, '-vf', CROP, *MOV,
               '-metadata', 'title=' + title, destination)

    lower_source = 'lower-0001-2048.mov'
    upper_source = 'upper-1024-2048.mov'
    lower = lower_source if single_seam else 'xor-binokl-bw-lower-work.mov'
    upper = upper_source if single_seam else 'vrata-bitprostranstva-1024-2048.mov'
    stem = 'xor-binokl-bw'
    if args.color:
        stem = 'xor-binokl-color'
    elif args.wide:
        stem += '-2n'
    elif single_seam:
        stem += '-single'
    if args.stem:
        if Path(args.stem).name != args.stem or not args.stem or any(c in args.stem for c in '/\\:'):
            raise ValueError('The output stem must be a plain filename.')
        stem = args.stem
    master = stem + '-rgb.mov'
    watch = stem + '-watch.mp4'

    if not single_seam:
        ffmpeg('-y', '-i', 'study/lower-1024.png', '-vf', CROP, '-frames:v', '1', 'lower-center-1024.png')
        ffmpeg('-y', '-i', upper_source, '-vf', CROP, '-frames:v', '1', 'upper-center-1024.png')
    variant = 'color' if args.color else 'wide' if args.wide else 'single' if single_seam else None
    command(args.node, str(Path(__file__).with_name('intro.cjs').resolve()), args.runtime, str(folder),
            *([variant or '', args.title] if args.title else [variant] if variant else []))
    intro_items = json.loads((folder / 'intro.json').read_text(encoding='utf-8'))
    intro_frames = sum(item['count'] for item in intro_items)
    (folder / 'intro.ffconcat').write_text('ffconcat version 1.0\n' + ''.join(
        f"file '{item['name']}'\n" * item['count'] for item in intro_items))

    if not single_seam:
        with ThreadPoolExecutor(max_workers=2) as pool:
            cropped_lower = pool.submit(crop, lower_source, lower, 'XOR-бинокль ЧБ')
            cropped_upper = pool.submit(crop, upper_source, upper, 'Врата битпространства')
            cropped_lower.result()
            cropped_upper.result()
    print('Both native crops encoded.', flush=True)
    audio_inputs, audio_map = [], []
    if args.color:
        soundtrack = Path(__file__).with_name('color') / 'soundtrack.py'
        command(args.score_python, str(soundtrack.resolve()), str(folder))
        audio_inputs = ['-i', 'xor-binokl-color-score.wav']
        audio_map = ['-map', '2:a:0']

    ffmpeg('-n', '-r', str(FPS), '-f', 'concat', '-safe', '1', '-i', 'intro.ffconcat',
           *MOV, 'intro.mov')
    title_frames = 36
    ffmpeg('-n', '-loop', '1', '-framerate', str(FPS), '-i', 'part-two.png',
           '-frames:v', str(title_frames), *MOV, 'part-two-title.mov')
    packet_count('intro.mov', intro_frames)
    packet_count(lower, 2048)
    upper_result = packet_count(upper, 1025)
    if upper_result['codec_name'] != 'png' or upper_result['pix_fmt'] != 'rgb24':
        raise ValueError(upper_result)

    total = intro_frames + 2048 + title_frames + 1025
    breaks = [(0, 'Всё поле и правило XOR'), (intro_frames, 'Низ · кадры 1–1024'),
              (intro_frames + 1024, 'Низ · кадры 1025–2048'),
              (intro_frames + 2048, 'Врата битпространства · кадры 1024–2048')]
    if single_seam:
        breaks.append((total, 'Верх и низ вместе'))
        total += 72
        ffmpeg('-n', '-loop', '1', '-framerate', str(FPS), '-i', overview_name,
               '-frames:v', '72', *MOV, 'together.mov')
        packet_count('together.mov', 72)
    ends = [start for start, _ in breaks[1:]] + [total]
    title = 'Цветной XOR-бинокль' if args.color else 'XOR-бинокль ЧБ'
    if single_seam:
        title += ' · Стык в один ряд'
    if args.wide:
        title += ' · 2N'
    if args.title:
        title = args.title
    meta = f';FFMETADATA1\ntitle={title}\n' + ''.join(
        f'[CHAPTER]\nTIMEBASE=1/{FPS}\nSTART={start}\nEND={end}\ntitle={title}\n'
        for (start, title), end in zip(breaks, ends))
    (folder / 'chapters.ffmetadata').write_text(meta, encoding='utf-8')
    (folder / 'master.ffconcat').write_text("ffconcat version 1.0\nfile 'intro.mov'\n"
                                            f"file '{lower}'\nfile 'part-two-title.mov'\nfile '{upper}'\n"
                                            + ("file 'together.mov'\n" if single_seam else ''))
    ffmpeg('-n', '-f', 'concat', '-safe', '1', '-i', 'master.ffconcat', '-i', 'chapters.ffmetadata',
           *audio_inputs, '-map_metadata', '1', '-map_chapters', '1', '-map', '0:v', *audio_map, '-c', 'copy',
           '-movflags', '+faststart', master)
    master_result = packet_count(master, total)
    if master_result['codec_name'] != 'png' or master_result['pix_fmt'] != 'rgb24':
        raise ValueError(master_result)
    print('Lossless master assembled.', flush=True)

    def pixel_hash(name, frame, crop_video=False):
        seek = f'{max(0, frame / FPS - .002):.6f}'
        filters = ['-vf', CROP] if crop_video else []
        payload = ffmpeg('-ss', seek, '-i', name, *filters, '-map', '0:v:0',
                         '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
                         'pipe:1', capture=True)
        assert len(payload) == native_width * native_height * 3, (name, frame, len(payload))
        return sha256(payload).hexdigest()

    comparisons = {}
    expected = json.loads((folder / 'native-frame-hashes.json').read_text()) if single_seam else {}
    upper_start = intro_frames + 2048 + title_frames
    for name, index, source, source_index in [
        ('lower-200', intro_frames + 199, lower_source, 199),
        ('lower-1024', intro_frames + 1023, lower_source, 1023),
        ('lower-2048', intro_frames + 2047, lower_source, 2047),
        ('upper-1024', intro_frames + 2048 + title_frames, upper_source, 0),
        ('upper-2048', upper_start + 1024, upper_source, 1024),
    ]:
        digest = pixel_hash(master, index)
        source_digest = expected[name] if single_seam else pixel_hash(source, source_index, crop_video=True)
        assert digest == source_digest, name
        comparisons[name] = digest
    if single_seam:
        overview_hash = pixel_hash(master, total - 1)
        assert overview_hash == pixel_hash(overview_name, 0)
        comparisons[f'together-{final_frame}'] = overview_hash

    web_audio = ['-map', '0:a:0', '-c:a', 'aac', '-b:a', '256k'] if args.color else []
    color_tags = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709']
    to_709 = SRGB_TO_BT709
    native_color = ['-vf', to_709 + ',scale=out_color_matrix=bt709', *color_tags] if args.color else []
    ffmpeg('-n', '-i', master, '-map', '0:v:0', '-map_chapters', '0', '-map_metadata', '0',
           *web_audio, *native_color, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-maxrate', '10M',
           '-bufsize', '20M', '-threads', '4', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', watch)
    watch_result = packet_count(watch, total)
    report = {'intro_frames': intro_frames, 'part_two_title_frames': title_frames,
              'total_frames': total, 'fps': FPS, 'chapters': breaks,
              'crop': {'x': [depth, 3 * depth - int(not args.wide)],
                       'lower_y': [depth, 2 * depth - int(single_seam)], 'upper_y': [0, depth],
                       'right_padding': int(not args.wide), 'lower_bottom_padding': int(single_seam), 'endpoints': 'exclusive'},
              'exact_rgb_checks': comparisons, 'master': master_result,
              'upper': upper_result, 'watch': watch_result, 'audio': 'none'}
    provenance = folder / 'render-provenance.json'
    if provenance.exists():
        report['render_provenance'] = json.loads(provenance.read_text(encoding='utf-8'))
    if args.color:
        expected_audio = json.loads((folder / 'score-manifest.json').read_text())
        assert expected_audio['samples'] * FPS == total * expected_audio['sampleRate']
        def audio_info(name, codec):
            result = json.loads(command(args.ffprobe, '-v', 'error', '-select_streams', 'a:0', '-show_entries',
                                'stream=codec_name,sample_rate,channels,duration',
                                '-of', 'json', name, capture=True))['streams'][0]
            assert result['codec_name'] == codec and result['channels'] == 2, result
            assert int(result['sample_rate']) == expected_audio['sampleRate'], result
            assert abs(float(result['duration']) - total / FPS) < .05, result
            return result

        master_result['audio'] = audio_info(master, 'pcm_s16le')
        watch_result['audio'] = audio_info(watch, 'aac')
        report['audio'] = expected_audio
        (folder / 'video-verification.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        print('Native master and MP4 with music verified.', flush=True)
        upload = stem + '-4k.mp4'
        transform = to_709 + ',scale=4096:2048:flags=neighbor:out_color_matrix=bt709,format=yuv420p,pad=4096:2160:0:56'
        ffmpeg('-n', '-i', master, '-map', '0:v:0', '-map_chapters', '0', '-map_metadata', '0',
               *web_audio, '-vf', transform, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14',
               '-maxrate', '44M', '-bufsize', '88M', '-threads', '4', *color_tags, '-movflags', '+faststart', upload)
        delivery = get_video(upload)
        assert (delivery['width'], delivery['height']) == (4096, 2160), delivery
        assert int(delivery['nb_read_packets']) == total and delivery['avg_frame_rate'] == '12/1', delivery
        for info in (watch_result, delivery):
            assert all(info[key] == 'bt709' for key in ('color_space', 'color_transfer', 'color_primaries')), info
        delivery['audio'] = audio_info(upload, 'aac')
        report['delivery_4k'] = {**delivery, 'integer_scale': 4, 'pad_top_bottom': 56, 'color_matrix': 'BT.709'}
    (folder / 'video-verification.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{total} frames, {total / FPS:.3f} seconds.', flush=True)


if __name__ == '__main__':
    main()
