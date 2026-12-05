"""Mux the bit score and verify a full central triangle film."""
import argparse
import hashlib
import json
import subprocess
from fractions import Fraction
from pathlib import Path
import wave


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def finish(folder, ffmpeg, ffprobe):
    render = read_json(folder / "render-manifest.json")
    score = read_json(folder / "score-manifest.json")
    source_frames = read_json(folder / "score-features.json")["frames"]
    mode = render["mode"]
    rate = Fraction(render["fpsRational"])
    count = render["frames"]
    step = render["step"]
    first, last = render["firstFrame"], render["lastFrame"]
    seconds = Fraction(count, rate)
    assert render["output"] == [2048, 1080]
    assert len(source_frames) == count and step > 0
    assert [item["frame"] for item in source_frames] == list(range(first, last + 1, step))

    wave_path = folder / score["file"]
    with wave.open(str(wave_path), "rb") as audio:
        assert audio.getframerate() == 48000 and audio.getnchannels() == 2
        assert Fraction(audio.getnframes(), audio.getframerate()) == seconds
    assert 0 < score["rms"] < score["peak"] < 1
    print(f"{mode}: источник, чётные кадры и музыкальная дорожка готовы", flush=True)

    stride = "-even" if step == 2 else ""
    movie = folder / f"romb-center-{mode}{stride}-{first:04d}-{last:04d}.mp4"
    subprocess.run([
        ffmpeg, "-hide_banner", "-loglevel", "error", "-n",
        "-i", str(folder / f"center-{mode}-video.mp4"), "-i", str(wave_path),
        "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k",
        "-movflags", "+faststart", str(movie)
    ], check=True)

    probe = json.loads(subprocess.check_output([
        ffprobe, "-v", "error", "-show_streams", "-show_format", "-of", "json", str(movie)
    ]))
    video, audio = probe["streams"]
    assert video["codec_name"] == "h264" and audio["codec_name"] == "aac"
    assert [video["width"], video["height"]] == render["output"]
    assert int(video["nb_frames"]) == count and Fraction(video["avg_frame_rate"]) == rate
    assert Fraction(video["time_base"]) * video["duration_ts"] == seconds
    assert audio["channels"] == 2 and int(audio["sample_rate"]) == 48000
    assert abs(Fraction(audio["time_base"]) * audio["duration_ts"] - seconds) <= Fraction(1, 48000)
    assert abs(Fraction(probe["format"]["duration"]) - seconds) <= Fraction(1, 1000)
    packet_data = json.loads(subprocess.check_output([
        ffprobe, "-v", "error", "-select_streams", "v:0", "-show_entries",
        "packet=pts,duration", "-of", "json", str(movie)
    ]))
    timestamps = sorted((packet["pts"], packet["duration"]) for packet in packet_data["packets"])
    frame_ticks = 1 / (rate * Fraction(video["time_base"]))
    assert timestamps == [(index * frame_ticks, frame_ticks) for index in range(count)]
    subprocess.run([
        ffmpeg, "-hide_banner", "-loglevel", "error", "-xerror", "-i", str(movie),
        "-map", "0:v:0", "-map", "0:a:0", "-f", "null", "-"
    ], check=True)

    with movie.open("rb") as handle:
        digest = hashlib.file_digest(handle, "sha256").hexdigest()
    verified = {
        "mode": mode, "file": movie.name, "frames": count, "sourceFrameRange": [first, last, step],
        "seconds": float(seconds), "fpsRational": str(rate), "dimensions": render["output"],
        "audio": {"codec": audio["codec_name"], "channels": 2, "sampleRate": 48000,
                  "sourceSamples": score["samples"]},
        "bytes": movie.stat().st_size, "sha256": digest,
        "presentationTimeline": f"contiguous {int(1000 / rate)} ms frames", "fullDecode": "success"
    }
    (folder / "verified-manifest.json").write_text(
        json.dumps(verified, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(verified), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--ffprobe", default="ffprobe")
    args = parser.parse_args()
    finish(args.folder, args.ffmpeg, args.ffprobe)
