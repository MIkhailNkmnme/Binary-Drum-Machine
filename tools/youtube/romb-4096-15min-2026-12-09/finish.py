"""Join consecutive exact-rate render segments and describe the two video files."""
import argparse
import hashlib
import json
import subprocess
from fractions import Fraction
from pathlib import Path


def inspect_file(file, codec, dimensions, frames, ffprobe):
    data = json.loads(subprocess.check_output([
        ffprobe, "-v", "error", "-show_streams", "-show_format", "-of", "json", str(file)
    ]))
    streams = data["streams"]
    video = streams[0]
    if (len(streams) != 1 or video["codec_name"] != codec or
            (video["width"], video["height"]) != dimensions or int(video["nb_frames"]) != frames or
            Fraction(video["avg_frame_rate"]) != Fraction(1024, 225) or
            Fraction(video["duration_ts"]) * Fraction(video["time_base"]) != Fraction(frames * 225, 1024)):
        raise RuntimeError(f"Unexpected stream metadata in {file.name}")
    return video


def join(work, name, segment, codec, dimensions, ffmpeg, ffprobe):
    target = work / name
    if not target.exists():
        paths = []
        for first in range(1, 4097, 512):
            part = work / f"part-{first:04d}"
            manifest = json.loads((part / "complete.json").read_text(encoding="utf-8"))
            if (manifest["first"], manifest["count"], manifest["fps"]) != (first, 512, "1024/225"):
                raise RuntimeError(f"Wrong range in {part.name}")
            source = part / segment
            inspect_file(source, codec, dimensions, 512, ffprobe)
            paths.append(source)
        index = work / (target.stem + ".ffconcat")
        entries = ["file '" + str(source).replace("'", "'\\''") + "'" for source in paths]
        index.write_text("ffconcat version 1.0\n" + "\n".join(entries) + "\n", encoding="utf-8")
        temporary = target.with_name(target.stem + ".joining" + target.suffix)
        subprocess.run([
            ffmpeg, "-hide_banner", "-loglevel", "error", "-n", "-f", "concat", "-safe", "0",
            "-i", str(index), "-map", "0:v:0", "-c", "copy", "-video_track_timescale", "1024",
            "-movflags", "+faststart", "-metadata", "title=Ромбовый Маятник · 1–4096", str(temporary)
        ], check=True)
        inspect_file(temporary, codec, dimensions, 4096, ffprobe)
        temporary.rename(target)
    video = inspect_file(target, codec, dimensions, 4096, ffprobe)
    timestamps = json.loads(subprocess.check_output([
        ffprobe, "-v", "error", "-select_streams", "v:0", "-show_packets",
        "-show_entries", "packet=pts,duration", "-of", "json", str(target)
    ]))["packets"]
    timing = sorted((int(packet["pts"]), int(packet["duration"])) for packet in timestamps)
    if video["time_base"] != "1/1024" or timing != [(i * 225, 225) for i in range(4096)]:
        raise RuntimeError(f"Frame timestamps differ from the exact sequence in {target.name}")
    with target.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    return {"file": target.name, "bytes": target.stat().st_size, "sha256": digest,
            "codec": codec, "pixelFormat": video["pix_fmt"], "dimensions": dimensions}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("work", type=Path)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--ffprobe", default="ffprobe")
    parser.add_argument("--stream", choices=["youtube", "master"], required=True)
    args = parser.parse_args()
    streams = {
        "youtube": ("romb-4096-15min-4k.mp4", "youtube.mp4", "h264", (4096, 2160)),
        "master": ("romb-4096-15min-rgb-master.mov", "native.mov", "png", (2048, 1080)),
    }
    file = join(args.work.resolve(), *streams[args.stream], args.ffmpeg, args.ffprobe)
    proof = {"firstFrame": 1, "lastFrame": 4096, "frames": 4096, "fps": "1024/225",
             "durationSeconds": 900, "audio": "none", **file}
    (args.work / f"{args.stream}-proof.json").write_text(json.dumps(proof, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(proof, indent=2))


if __name__ == "__main__":
    main()
