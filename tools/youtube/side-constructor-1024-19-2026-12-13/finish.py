"""Join four native ranges and verify video timing without recoding."""
import hashlib
import json
from fractions import Fraction
from pathlib import Path
import subprocess
import sys

WORK, FFMPEG, FFPROBE = sys.argv[1:]
root = Path(WORK)
stem = "side-constructor-4096-5fps"
ranges = [(n, n + 1024) for n in range(0, 4096, 1024)]

def sha256(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()

def inspect(file, count, codec):
    data = json.loads(subprocess.check_output([
        FFPROBE, "-v", "error", "-count_packets", "-show_streams",
        "-show_entries", "stream=codec_name,codec_type,width,height,avg_frame_rate,nb_read_packets,duration",
        "-of", "json", str(file)
    ], text=True))
    if len(data["streams"]) != 1:
        raise ValueError(f"{file} should have one video stream")
    stream = data["streams"][0]
    if (stream["codec_type"] != "video" or stream["codec_name"] != codec
        or (stream["width"], stream["height"]) != (1024, 1418)
        or Fraction(stream["avg_frame_rate"]) != 5
        or int(stream["nb_read_packets"]) != count
        or Fraction(stream["duration"]) != Fraction(count, 5)):
        raise ValueError(f"Unexpected media properties: {file}: {stream}")
    return {"name": file.name, "width": 1024, "height": 1418, "codec": codec,
            "frames": count, "fps": 5, "durationSeconds": count / 5,
            "bytes": file.stat().st_size, "sha256": sha256(file)}

segments = []
for first, end in ranges:
    directory = root / f"fast-{first}"
    data = json.loads((directory / "render.json").read_text())
    if data["range"] != [first, end] or data["firstFrame"] != 19 or data["stride"] != 2:
        raise ValueError(f"Wrong segment bounds in {directory}")
    segments.append({"first": 19+2*first, "last": 19+2*(end-1),
        "master": inspect(directory / (stem+".mov"), 1024, "png"),
        "mp4": inspect(directory / (stem+".mp4"), 1024, "h264"),
        "representative": data["representative"]})
    print(f"Verified segment {first}–{end-1}", flush=True)

outputs = {}
for extension, codec in (("mov","png"), ("mp4","h264")):
    listing = root / f"segments-{extension}.txt"
    listing.write_text("".join(f"file 'fast-{first}/{stem}.{extension}'\n" for first,_ in ranges))
    out = root / (stem+"."+extension)
    partial = root / (stem+".merging."+extension)
    if not out.exists():
        subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-n", "-f", "concat",
            "-safe", "1", "-i", listing.name, "-map", "0:v:0", "-c", "copy",
            "-movflags", "+faststart", partial.name], cwd=root, check=True)
        inspect(partial,4096,codec)
        partial.rename(out)
    outputs[extension] = inspect(out,4096,codec)
    print(f"Verified merged {out.name}", flush=True)

source = Path(__file__).with_name("scene.json")
geometry = json.loads((root / "geometry.json").read_text())
proof = {**geometry, "sceneSha256": sha256(source), "segments": segments,
    "outputs": outputs, "audio": False,
    "rgbaEquivalence": json.loads((root / "acceleration.json").read_text())}
report = root / "results.json"
temporary_report = report.with_suffix(".json.tmp")
temporary_report.write_text(json.dumps(proof, indent=2) + "\n")
temporary_report.replace(report)
