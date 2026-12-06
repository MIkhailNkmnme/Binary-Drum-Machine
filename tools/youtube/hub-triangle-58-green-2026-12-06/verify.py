"""Verify the native Hub palette and exact frame order of the lossless MOV."""
import hashlib
import json
from fractions import Fraction
from pathlib import Path
import subprocess
import sys


def require(condition, message):
    if not condition:
        raise ValueError(message)


def frame_hashes(ffmpeg, path):
    output = subprocess.check_output([
        ffmpeg, "-v", "error", "-xerror", "-threads", "4", "-i", str(path),
        "-map", "0:v:0", "-pix_fmt", "rgb24", "-f", "framehash", "-hash", "sha256", "-",
    ], text=True)
    return [line.rsplit(",", 1)[-1].strip()
            for line in output.splitlines() if line and not line.startswith("#")]


def verify(folder, ffmpeg, ffprobe):
    details = json.loads((folder / "render.json").read_text())
    video = folder / details["file"]
    frames, fps = details["frames"], details["fps"]
    metadata = json.loads(subprocess.check_output([
        ffprobe, "-v", "error", "-show_streams", "-show_packets",
        "-show_entries", ("stream=codec_type,codec_name,pix_fmt,width,height,"
                          "avg_frame_rate,nb_frames,time_base,duration_ts:packet=pts,duration"),
        "-of", "json", str(video),
    ]))
    streams = metadata["streams"]
    require(len(streams) == 1 and streams[0]["codec_type"] == "video", "Expected one silent video stream.")
    stream = streams[0]
    require((stream["codec_name"], stream["pix_fmt"], stream["width"], stream["height"])
            == ("png", "rgb24", details["width"], details["height"]), "Unexpected master format.")
    tick = Fraction(stream["time_base"])
    seconds = Fraction(frames, fps)
    require((Fraction(stream["avg_frame_rate"]), int(stream["nb_frames"]), int(stream["duration_ts"]) * tick)
            == (fps, frames, seconds), "Unexpected size of the video timeline.")
    timestamps = [(int(packet["pts"]) * tick, int(packet["duration"]) * tick)
                  for packet in metadata["packets"]]
    require(timestamps == [(Fraction(i, fps), Fraction(1, fps)) for i in range(frames)], "Unexpected frame timing.")

    expected = (folder / "rgb-frame-sha256.txt").read_text().splitlines()
    require(len(expected) == frames, "Missing source hashes.")
    preview = 416
    require(frame_hashes(ffmpeg, folder / "frame-0416.png") == [expected[preview - 1]],
            "Preview differs from its source frame.")
    require(frame_hashes(ffmpeg, video) == expected, "The RGB frames differ from the source.")
    with video.open("rb") as data:
        digest = hashlib.file_digest(data, "sha256").hexdigest()
    proof = dict(details, codec="png", pixelFormat="rgb24", seconds=float(seconds),
                 bytes=video.stat().st_size, sha256=digest, rgbFramesVerified=frames,
                 previewFrame=preview, previewRgbSha256=expected[preview - 1])
    (folder / "verified-master.json").write_text(json.dumps(proof, indent=2) + "\n")
    print(f"{frames} exact RGB frames verified at {fps} fps.", flush=True)


if __name__ == "__main__":
    directory, ffmpeg_path, ffprobe_path = sys.argv[1:]
    verify(Path(directory), ffmpeg_path, ffprobe_path)
