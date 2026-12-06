#!/usr/bin/env python3
"""Append the annotated reference frame without re-encoding the existing footage."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import file_digest, sha256
import json
from pathlib import Path
import subprocess
import tempfile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--ffmpeg', default='ffmpeg')
    parser.add_argument('--ffprobe', default='ffprobe')
    args = parser.parse_args()
    folder = args.folder.resolve()
    source = json.loads((folder / 'video-verification.json').read_text())
    fps = source['fps']
    added_frames = fps * 6
    frames = source['total_frames'] + added_frames
    slide = folder / 'together-1024.png'

    def ffmpeg(*parts, capture=False):
        return subprocess.run([args.ffmpeg, '-nostdin', '-hide_banner', '-loglevel', 'error', *parts],
                              cwd=folder, check=True, capture_output=capture).stdout

    def information(movie):
        data = subprocess.check_output([args.ffprobe, '-v', 'error', '-select_streams', 'v:0', '-count_packets',
                                       '-show_entries', 'stream=codec_name,pix_fmt,avg_frame_rate,width,height,duration,nb_read_packets',
                                       '-of', 'json', movie])
        stream = json.loads(data)['streams'][0]
        with movie.open('rb') as file:
            digest = file_digest(file, 'sha256').hexdigest()
        return {**stream, 'sha256': digest, 'bytes': movie.stat().st_size}

    def concat(kind, extension, settings, temporary):
        stem = 'xor-binokl-bw-' + kind
        original = folder / (stem + '.' + extension)
        final = folder / (stem + '-together.' + extension)
        flat = temporary / ('previous.' + extension)
        added = temporary / ('added.' + extension)
        list_file = temporary / (kind + '.ffconcat')
        ffmpeg('-i', original, '-map', '0:v:0', '-map_chapters', '-1', '-c', 'copy', flat)
        ffmpeg('-loop', '1', '-framerate', str(fps), '-i', slide, '-frames:v', str(added_frames), '-an',
               *settings, added)
        list_file.write_text(f"ffconcat version 1.0\nfile '{flat.name}'\nfile '{added.name}'\n")
        ffmpeg('-n', '-f', 'concat', '-safe', '1', '-i', list_file, '-i', temporary / 'chapters.ffmetadata',
               '-map', '0:v:0', '-map_metadata', '1', '-map_chapters', '1', '-c', 'copy',
               '-movflags', '+faststart', final)
        stream = information(final)
        assert int(stream['nb_read_packets']) == frames, (kind, stream)
        assert (stream['width'], stream['height']) == (2048, 1024), (kind, stream)
        assert stream['avg_frame_rate'] == f'{fps}/1', (kind, stream)
        return final, stream

    def exact_frame(movie, timestamp):
        parts = ['-ss', f'{timestamp:.6f}'] if timestamp else []
        raw = ffmpeg(*parts, '-i', movie, '-map', '0:v:0', '-frames:v', '1',
                     '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1', capture=True)
        assert len(raw) == 2048 * 1024 * 3
        return sha256(raw).hexdigest()

    with tempfile.TemporaryDirectory(prefix='append-overview-', dir=folder) as scratch:
        temporary = Path(scratch)
        chapters = source['chapters'] + [[source['total_frames'], 'Верх и низ вместе']]
        ends = [start for start, _ in chapters[1:]] + [frames]
        metadata = ';FFMETADATA1\ntitle=XOR-бинокль ЧБ · Черновой\n' + ''.join(
            f'[CHAPTER]\nTIMEBASE=1/{fps}\nSTART={start}\nEND={end}\ntitle={title}\n'
            for (start, title), end in zip(chapters, ends))
        (temporary / 'chapters.ffmetadata').write_text(metadata)
        with ThreadPoolExecutor(max_workers=2) as pool:
            master = pool.submit(concat, 'rgb', 'mov',
                                 ['-c:v', 'png', '-pix_fmt', 'rgb24', '-compression_level', '2', '-threads', '2'],
                                 temporary)
            watch = pool.submit(concat, 'watch', 'mp4',
                                ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-maxrate', '10M',
                                 '-bufsize', '20M', '-threads', '2', '-pix_fmt', 'yuv420p'], temporary)
            master_path, updated_master = master.result()
            watch_path, updated_watch = watch.result()

    frame_hash = exact_frame(master_path, (frames - 1) / fps - .002)
    assert frame_hash == exact_frame(slide, 0)
    ffmpeg('-ss', f'{source["total_frames"] / fps - .5:.6f}', '-i', watch_path, '-map', '0:v:0',
           '-frames:v', str(added_frames + 6), '-f', 'null', '-')
    report = {**source, 'total_frames': frames, 'overview_frames': added_frames, 'chapters': chapters,
              'master': updated_master, 'watch': updated_watch, 'overview_rgb_sha256': frame_hash}
    (folder / 'video-together-verification.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(f'{frames} frames · {frames / fps:.3f} seconds.')


if __name__ == '__main__':
    main()
