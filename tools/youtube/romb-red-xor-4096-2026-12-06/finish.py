"""Build and verify the RGB master and doubled YouTube copy of the red XOR film."""
import argparse
import hashlib
import json
import subprocess
import wave
from fractions import Fraction
from pathlib import Path

COUNT = 2048
RATE = 6
SECONDS = Fraction(COUNT, RATE)
SAMPLE_RATE = 48000


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def file_sha256(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def probe(ffprobe, path, dimensions, codec, audio_codec):
    result = json.loads(subprocess.check_output([
        ffprobe, "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)
    ]))
    video, audio = result["streams"]
    if ([video["width"], video["height"]] != dimensions or video["codec_name"] != codec
        or audio["codec_name"] != audio_codec or int(video["nb_frames"]) != COUNT
        or Fraction(video["avg_frame_rate"]) != RATE or int(audio["sample_rate"]) != SAMPLE_RATE
        or audio["channels"] != 2):
        raise ValueError(f"Unexpected streams in {path.name}")
    if Fraction(video["time_base"]) * video["duration_ts"] != SECONDS:
        raise ValueError(f"Unexpected video duration in {path.name}")
    audio_seconds = Fraction(audio["time_base"]) * audio["duration_ts"]
    if abs(audio_seconds - SECONDS) > Fraction(1, 1000):
        raise ValueError(f"Unexpected audio duration in {path.name}")
    packet_data = json.loads(subprocess.check_output([
        ffprobe, "-v", "error", "-select_streams", "v:0", "-show_entries",
        "packet=pts,duration", "-of", "json", str(path)
    ]))
    frame_ticks = 1 / (RATE * Fraction(video["time_base"]))
    timestamps = sorted((line["pts"], line["duration"]) for line in packet_data["packets"])
    if timestamps != [(index * frame_ticks, frame_ticks) for index in range(COUNT)]:
        raise ValueError(f"Unexpected presentation timeline in {path.name}")
    return {"file": path.name, "dimensions": dimensions, "codec": codec, "pixelFormat": video["pix_fmt"],
            "audio": {"codec": audio_codec, "sampleRate": SAMPLE_RATE, "channels": 2},
            "bytes": path.stat().st_size, "sha256": file_sha256(path)}


def finish(folder, ffmpeg, ffprobe):
    render = read_json(folder / "render-manifest.json")
    score = read_json(folder / "score-manifest.json")
    frames = read_json(folder / "score-features.json")["frames"]
    if render["output"] != [2048, 1080] or Fraction(render["fpsRational"]) != RATE:
        raise ValueError("The source export must be 2048×1080 at 6 fps.")
    if [frame["frame"] for frame in frames] != list(range(2, 4097, 2)):
        raise ValueError("The source must contain all 2048 even frames.")
    score_path = folder / score["file"]
    with wave.open(str(score_path), "rb") as wav:
        if (wav.getframerate(), wav.getnchannels(), wav.getsampwidth(), wav.getnframes()) != (
            SAMPLE_RATE, 2, 2, SECONDS * SAMPLE_RATE
        ):
            raise ValueError("The score must be 48 kHz PCM stereo and match the video duration.")

    master = folder / "romb-red-xor-even-0002-4096-rgb-lossless.mov"
    upload = folder / "romb-red-xor-even-0002-4096-4k.mp4"
    common = [ffmpeg, "-hide_banner", "-loglevel", "error", "-xerror"]
    title = "Ромбовый Маятник Зеркалиуса · Красный XOR"
    subprocess.run([
        *common, "-n", "-i", str(folder / "rgb-video.mov"), "-i", str(score_path),
        "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "pcm_s16le",
        "-movflags", "+faststart", "-metadata", "title=" + title, str(master)
    ], check=True)
    master_proof = probe(ffprobe, master, [2048, 1080], "png", "pcm_s16le")
    if master_proof["pixelFormat"] != "rgb24":
        raise ValueError("The lossless master must use RGB24 PNG.")
    hashes = subprocess.check_output([
        *common, "-i", str(master), "-map", "0:v:0", "-pix_fmt", "rgba",
        "-f", "framehash", "-hash", "sha256", "-"
    ], text=True)
    decoded = [line.rsplit(",", 1)[-1].strip() for line in hashes.splitlines() if not line.startswith("#")]
    expected = (folder / "raster-sha256.txt").read_text().splitlines()
    if len(expected) != COUNT or decoded != expected:
        raise ValueError("The decoded master does not match the original RGBA frames.")
    print(f"RGB master verified pixel for pixel across {COUNT} frames.", flush=True)
    master_proof["pixelVerification"] = "all decoded RGBA frame SHA-256 values match the source raster"

    # Expand the RGB pixels first, then convert the doubled picture to BT.709.
    filters = ("scale=2*iw:2*ih:flags=neighbor,format=rgb24,"
               "scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p")
    subprocess.run([
        *common, "-n", "-i", str(master), "-map", "0:v:0", "-map", "0:a:0",
        "-vf", filters, "-filter_threads", "2",
        "-c:v", "libx264", "-threads", "3", "-preset", "veryfast", "-crf", "15",
        "-colorspace", "bt709", "-color_trc", "bt709", "-color_primaries", "bt709", "-color_range", "tv",
        "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", "-metadata", "title=" + title, str(upload)
    ], check=True)
    upload_proof = probe(ffprobe, upload, [4096, 2160], "h264", "aac")
    subprocess.run([
        *common, "-i", str(upload), "-map", "0:v:0", "-map", "0:a:0", "-f", "null", "-"
    ], check=True)
    upload_proof["fullDecode"] = "success"
    output = {"frames": COUNT, "sourceFrameRange": [2, 4096, 2], "fps": RATE, "seconds": float(SECONDS),
              "master": master_proof, "youtube": upload_proof}
    (folder / "verified-manifest.json").write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(output), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--ffprobe", default="ffprobe")
    args = parser.parse_args()
    finish(args.folder, args.ffmpeg, args.ffprobe)
