"""Optional smaller delivery copy: libx264rgb CRF 0, every 4K RGB byte verified.

Run with --probe for the first 256 frames; omit for all 4096 after a useful probe.
The PNG/RGB master and its proofs remain unchanged. No upload actions.
"""
import argparse
from fractions import Fraction
import json
from pathlib import Path
import subprocess

from encode import HERE, COUNT, FPS, FPS_TEXT, announce, command_json, sha256


def frame_hashes(path, count):
    output = subprocess.check_output(['ffmpeg', '-v', 'error', '-nostdin', '-threads', '2',
        '-i', str(path), '-frames:v', str(count), '-vf', 'format=rgb24', '-fps_mode', 'passthrough',
        '-f', 'framemd5', '-hash', 'sha256', '-'], text=True)
    rows = [line.split(',') for line in output.splitlines() if line and not line.startswith('#')]
    if len(rows) != count or any(int(row[-2]) != 4096 * 2160 * 3 for row in rows):
        raise RuntimeError('Expected complete 4K RGB24 decoded frames')
    return [row[-1].strip() for row in rows]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--probe', action='store_true')
    args = parser.parse_args()
    folder = args.folder.resolve()
    master_proof_path = HERE / 'results/video-proof.json'
    master_proof = json.loads(master_proof_path.read_text(encoding='utf-8'))
    master_record = master_proof['files'][0]
    master = folder / master_record['name']
    if master_proof['status'] != 'encoded-and-decoded-exact' or master_proof['frameCount'] != COUNT:
        raise RuntimeError('The complete verified PNG master is required')
    if master.stat().st_size != master_record['bytes'] or sha256(master) != master_record['sha256']:
        raise RuntimeError('PNG master differs from its completed proof')
    count = 256 if args.probe else COUNT
    suffix = '-probe256' if args.probe else ''
    filename = 'primary-lower-1-4096-600s-4k-lossless-rgb' + suffix + '.mp4'
    destination = folder / filename
    partial = destination.with_suffix('.partial.mp4')
    if destination.exists() or partial.exists():
        raise RuntimeError('Output already exists; not overwritten')
    command = ['ffmpeg', '-hide_banner', '-nostdin', '-n', '-threads', '2', '-i', str(master),
        '-map', '0:v:0', '-frames:v', str(count), '-an', '-c:v', 'libx264rgb', '-crf', '0',
        '-preset', 'medium', '-pix_fmt', 'rgb24', '-threads', '4', '-bf', '0', '-g', '512',
        '-fps_mode', 'passthrough', '-video_track_timescale', '51200',
        '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1', '-colorspace', 'rgb',
        '-color_range', 'pc', '-movflags', '+faststart', '-progress', 'pipe:1', '-nostats', str(partial)]
    with (folder / (filename + '.encoding.log')).open('wb') as log:
        process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=log, text=True,
            creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        previous = -128
        for line in process.stdout:
            key, _, value = line.strip().partition('=')
            if key == 'frame' and int(value) >= previous + 128:
                previous = int(value)
                announce('lossless RGB: encoded %d/%d' % (previous, count))
        process.stdout.close()
        if process.wait() != 0:
            raise RuntimeError('libx264rgb encoding failed; see its encoding log')
    announce('Comparing every decoded 4K RGB byte against the verified PNG master')
    expected = frame_hashes(master, count)
    actual = frame_hashes(partial, count)
    if actual != expected:
        raise RuntimeError('Lossless RGB copy differs from the 4K PNG master')
    probe = command_json(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(partial)])
    if len(probe['streams']) != 1:
        raise RuntimeError('Unexpected extra stream')
    stream = probe['streams'][0]
    if (stream['codec_type'], stream['codec_name'], stream['pix_fmt'], stream['width'], stream['height'],
            stream['r_frame_rate'], stream['avg_frame_rate'], int(stream['nb_frames'])) != (
            'video', 'h264', 'gbrp', 4096, 2160, FPS_TEXT, FPS_TEXT, count):
        raise RuntimeError('Unexpected H.264 RGB codec, geometry, frame count or timing')
    base = Fraction(stream['time_base'])
    if int(stream['duration_ts']) * base != Fraction(count, FPS):
        raise RuntimeError('Incorrect exact duration')
    packets = command_json(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_packets',
        '-show_entries', 'packet=pts,dts,duration,size', '-of', 'json', str(partial)])['packets']
    if len(packets) != count or any(
            int(packet['pts']) * base != Fraction(i, FPS) or int(packet['dts']) * base != Fraction(i, FPS)
            or int(packet['duration']) * base != Fraction(1, FPS) for i, packet in enumerate(packets)):
        raise RuntimeError('Packet timestamps differ from exact 512/75 fps')
    master_packets = command_json(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_packets',
        '-show_entries', 'packet=size', '-of', 'json', str(master)])['packets'][:count]
    master_bytes = sum(int(packet['size']) for packet in master_packets)
    copied_bytes = sum(int(packet['size']) for packet in packets)
    partial.rename(destination)
    result = {'version': 1, 'status': 'every-4k-rgb-byte-and-packet-exact', 'probeOnly': args.probe,
        'name': filename, 'bytes': destination.stat().st_size, 'sha256': sha256(destination),
        'frameCount': count, 'fps': FPS_TEXT, 'durationExact': str(Fraction(count, FPS)), 'audio': False,
        'codec': 'libx264rgb CRF 0; H.264 High 4:4:4 Predictive RGB; no chroma subsampling',
        'masterProofSha256': sha256(master_proof_path), 'masterSha256': master_record['sha256'],
        'encoderScriptSha256': sha256(Path(__file__)), 'all4kRgbHashes': actual,
        'all4kPixelsExact': True, 'packetTimestampsChecked': count,
        'sourcePacketBytes': master_bytes, 'deliveryPacketBytes': copied_bytes,
        'deliveryToSourcePacketRatio': copied_bytes / master_bytes, 'command': command, 'probe': probe}
    proof_path = HERE / ('results/lossless-rgb-probe.json' if args.probe else 'results/lossless-rgb-proof.json')
    proof_path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    announce(json.dumps({key: result[key] for key in ['name', 'bytes', 'sha256', 'frameCount', 'deliveryToSourcePacketRatio']}))


if __name__ == '__main__':
    main()
