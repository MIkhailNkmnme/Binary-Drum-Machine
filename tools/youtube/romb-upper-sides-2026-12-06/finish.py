"""Verify the 34 fps PNG/RGB master, encode a 2× H.264 copy, and verify the copy."""
import argparse
import hashlib
import json
import subprocess
from fractions import Fraction
from pathlib import Path

MASTER = "romb-upper-sides-0001-0512-rgb-lossless.mov"
DELIVERY = "romb-upper-sides-0001-0512-2x.mp4"
FPS = 34
SECONDS = 512
FRAMES = FPS * SECONDS
WIDTH, HEIGHT = 1080, 576


def require(predicate, message):
    if not predicate:
        raise ValueError(message)


def digest(file):
    with file.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def write_atomic(file, body):
    temporary = file.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(body, indent=2) + "\n", encoding="utf-8")
    temporary.replace(file)


def inspect(ffprobe, movie, codec, pixel_format, width, height):
    result = json.loads(subprocess.check_output([ffprobe, "-v", "error", "-show_format", "-show_streams",
                                                "-of", "json", str(movie)]))
    streams = result["streams"]
    require(len(streams) == 1 and streams[0]["codec_type"] == "video", "Expected a single video stream without audio.")
    video = streams[0]
    require((video["width"], video["height"], video["codec_name"], video["pix_fmt"]) ==
            (width, height, codec, pixel_format), "Unexpected video geometry, codec or pixel format.")
    require(Fraction(video["avg_frame_rate"]) == FPS and Fraction(video["r_frame_rate"]) == FPS,
            "The video frame rate is not 34 fps.")
    require(int(video["nb_frames"]) == FRAMES, "The video frame count is incorrect.")
    ticks = Fraction(video["time_base"])
    require(Fraction(result["format"]["duration"]) == SECONDS and int(video["duration_ts"]) * ticks == SECONDS,
            "The video duration is not exactly 512 seconds.")
    records = json.loads(subprocess.check_output([ffprobe, "-v", "error", "-select_streams", "v:0", "-show_packets",
                                                "-show_entries", "packet=pts,duration", "-of", "json", str(movie)]))["packets"]
    timeline = [(Fraction(int(packet["pts"])) * ticks, Fraction(int(packet["duration"])) * ticks)
                for packet in sorted(records, key=lambda packet: int(packet["pts"]))]
    require(timeline == [(Fraction(frame, FPS), Fraction(1, FPS)) for frame in range(FRAMES)],
            "Video timestamps do not form a complete constant-rate stream.")
    return {"file": movie.name, "dimensions": [width, height], "codec": codec, "pixelFormat": pixel_format,
            "frames": FRAMES, "fps": FPS, "seconds": SECONDS, "audio": False,
            "bytes": movie.stat().st_size, "sha256": digest(movie)}


def frame_hash_lines(output):
    return [line.rsplit(",", 1)[-1].strip() for line in output.splitlines() if line and not line.startswith("#")]


def sample_strobe(ffmpeg, master, sample, states):
    raw = subprocess.check_output([ffmpeg, "-hide_banner", "-loglevel", "error", "-xerror",
                                   "-ss", str(sample - 1), "-i", str(master), "-vf", "select=eq(n\\,0)+eq(n\\,2)",
                                   "-frames:v", "2", "-fps_mode", "passthrough", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"])
    frame_size = WIDTH * HEIGHT * 3
    require(len(raw) == 2 * frame_size, "The strobe sample did not contain exactly two frames.")
    first, second = raw[:frame_size], raw[frame_size:]
    digest_pair = [hashlib.sha256(first).hexdigest(), hashlib.sha256(second).hexdigest()]
    state = states[sample - 1]
    expected = state["rgbHashes"] if sample % 2 else state["rgbHashes"][::-1]
    require(digest_pair == expected, "Unexpected strobe polarity in a randomly accessed second.")
    inverted = 0
    for offset in range(0, frame_size, 3):
        a, b = first[offset:offset + 3], second[offset:offset + 3]
        if a in (b"\0\0\0", b"\xff\xff\xff"):
            require(b == bytes(channel ^ 255 for channel in a), "A bit pixel failed to invert.")
            inverted += 1
        else:
            require(b == a, "A background pixel was changed by the strobe.")
    require(inverted == state["bitPixels"], "The strobe pixel count is incorrect.")
    return {"sourceFrame": sample, "invertedBitPixels": inverted, "unchangedBackgroundPixels": WIDTH * HEIGHT - inverted}


def verify_master(folder, ffmpeg, ffprobe, preview):
    master = folder / MASTER
    states = json.loads((folder / "state-manifest.json").read_text())["states"]
    require([state["sourceIndex"] for state in states] == list(range(1, SECONDS + 1)),
            "The source frame sequence is incomplete.")
    proof = inspect(ffprobe, master, "png", "rgb24", WIDTH, HEIGHT)
    hash_command = [ffmpeg, "-hide_banner", "-loglevel", "error", "-xerror", "-threads", "3"]
    hash_options = ["-map", "0:v:0", "-pix_fmt", "rgb24", "-f", "framehash", "-hash", "sha256", "-"]
    approved = frame_hash_lines(subprocess.check_output([*hash_command, "-i", str(preview), *hash_options], text=True))
    require(approved == [states[415]["rgbHashes"][0]], "The movie's normal state 416 differs from the approved PNG.")
    with (folder / "master-framehash.txt").open("w", encoding="utf-8") as hashes:
        subprocess.run([*hash_command, "-i", str(master), *hash_options], stdout=hashes, check=True)
    actual = frame_hash_lines((folder / "master-framehash.txt").read_text())
    expected = [state["rgbHashes"][((state["sourceIndex"] - 1) * 17 + subframe // 2) % 2]
                for state in states for subframe in range(FPS)]
    require(actual == expected, "Decoded master pixels or strobe frame order differ from the generated render.")
    samples = [sample_strobe(ffmpeg, master, sample, states) for sample in (1, 2, 416, 512)]
    proof.update(pixelVerification="all 17408 decoded RGB SHA-256 values match the exact source and strobe schedule",
                 previewFrame416Sha256=approved[0], strobeSamples=samples)
    write_atomic(folder / "verified-master.json", proof)
    print("RGB master verified pixel for pixel across all 17408 frames.", flush=True)


def encode_delivery(folder, ffmpeg):
    movie = folder / DELIVERY
    partial = folder / ".2x.in-progress.mp4"
    require(not movie.exists() and not partial.exists(), "The delivery MP4 or an interrupted encode already exists.")
    # Keep the 2× stage in RGB so chroma conversion only follows the exact pixel replication.
    filters = ("scale=2*iw:2*ih:flags=neighbor,format=rgb24,"
               "scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p")
    subprocess.run([ffmpeg, "-hide_banner", "-loglevel", "error", "-xerror", "-nostats", "-progress",
                    str(folder / "encode-progress.txt"), "-threads", "2", "-i", str(folder / MASTER), "-map", "0:v:0",
                    "-an", "-vf", filters, "-filter_threads", "2", "-c:v", "libx264", "-threads", "3", "-preset", "superfast",
                    "-crf", "15", "-colorspace", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-color_primaries", "bt709",
                    "-video_track_timescale", "34000", "-movflags", "+faststart", "-f", "mp4", str(partial)], check=True)
    partial.replace(movie)


def verify_delivery(folder, ffmpeg, ffprobe):
    movie = folder / DELIVERY
    proof = inspect(ffprobe, movie, "h264", "yuv420p", 2 * WIDTH, 2 * HEIGHT)
    progress = folder / "decode-progress.txt"
    subprocess.run([ffmpeg, "-hide_banner", "-loglevel", "error", "-xerror", "-nostats", "-progress", str(progress),
                    "-threads", "4", "-i", str(movie), "-map", "0:v:0", "-f", "null", "-"], check=True)
    decoded = dict(line.split("=", 1) for line in progress.read_text().splitlines() if "=" in line)
    require(int(decoded["frame"]) == FRAMES and decoded["progress"] == "end", "The MP4 did not fully decode.")
    proof["fullDecode"] = "success"
    master = json.loads((folder / "verified-master.json").read_text())
    write_atomic(folder / "verified-manifest.json", {"frames": FRAMES, "fps": FPS, "seconds": SECONDS,
        "sourceFrameRange": [1, SECONDS, 1], "strobeFlipsPerSecond": 17, "framesPerPhase": 2,
        "master": master, "youtube": proof})
    print("YouTube-sized MP4 decoded successfully through frame 17408.", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", choices=("master", "encode", "delivery"))
    parser.add_argument("folder", type=Path)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--ffprobe", default="ffprobe")
    parser.add_argument("--preview", type=Path, default=Path(__file__).with_name("frame-0416.png"))
    args = parser.parse_args()
    if args.stage == "master":
        verify_master(args.folder, args.ffmpeg, args.ffprobe, args.preview)
    elif args.stage == "encode":
        encode_delivery(args.folder, args.ffmpeg)
    else:
        verify_delivery(args.folder, args.ffmpeg, args.ffprobe)


if __name__ == "__main__":
    main()
