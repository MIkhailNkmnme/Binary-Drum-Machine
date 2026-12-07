#!/usr/bin/env python3
"""Map the sampled bit fields to the film edit and synthesize the soundtrack."""

import argparse
from hashlib import file_digest, sha256
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "tools/youtube/romb-center-4096-2026-12-06"))
import score


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    folder = args.folder
    features = json.loads((folder / "bit-features.json").read_text(encoding="utf-8"))
    intro = json.loads((folder / "intro.json").read_text(encoding="utf-8"))
    lower = features["lower"]
    upper = features["upper"]
    fps = int(features["fpsRational"])
    beats = 6
    samples_per_frame = score.RATE // fps
    if (score.RATE % fps, len(lower), len(upper)) != (0, 2048, 1025):
        raise ValueError("Unexpected sample rate or picture edit.")

    timeline = []
    for item in intro:
        count = item["count"]
        name = item["name"]
        if name.startswith("intro-field-"):
            frame = int(name.removeprefix("intro-field-").removesuffix(".png"))
            timeline.extend([lower[frame - 1]] * count)
        else:
            first = len(timeline)
            timeline.extend(lower[first:first + count])
    timeline.extend(lower)
    timeline.extend(upper[:36])
    timeline.extend(upper)
    timeline.extend([lower[1568]] * 72)

    events = score.arrange(score.sampled_values(timeline), samples_per_frame, beats)
    path = folder / "xor-binokl-color-score.wav"
    total = len(timeline) * samples_per_frame
    peak, rms = score.write_wave(path, events, total, samples_per_frame)
    with path.open("rb") as stream:
        wave_hash = file_digest(stream, "sha256").hexdigest()
    manifest = {
        "source": "bit-features.json",
        "renderProvenance": features.get("provenance"),
        "featureSha256": sha256((folder / "bit-features.json").read_bytes()).hexdigest(),
        "featureExtractor": "bit-features.cjs",
        "synthSource": "tools/youtube/hub-rhomb-dark-score.py",
        "arrangementSource": "tools/youtube/romb-center-4096-2026-12-06/score.py",
        "audioInputs": [],
        "noiseSeed": score.synth.SEED,
        "pythonVersion": sys.version.split()[0],
        "numpyVersion": score.np.__version__,
        "channels": 2,
        "sampleRate": score.RATE,
        "samples": total,
        "seconds": total / score.RATE,
        "events": len(events),
        "tempoBpm": fps * 60 / beats,
        "scale": "D Phrygian",
        "peak": peak,
        "rms": rms,
        "sha256": wave_hash,
    }
    (folder / "score-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"{len(events)} synthesized events, {total / score.RATE:.3f} seconds.", flush=True)


if __name__ == "__main__":
    main()
