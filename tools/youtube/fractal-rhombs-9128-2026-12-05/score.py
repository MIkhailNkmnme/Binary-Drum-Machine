"""Original procedural score from 1024 sampled field bits; no audio inputs."""
import argparse
import hashlib
import importlib.util
import json
import math
import sys
from pathlib import Path
import wave

import numpy as np

RATE = 48000
SYNTH = Path(__file__).resolve().parents[1] / "hub-rhomb-dark-score.py"
spec = importlib.util.spec_from_file_location("zerkalius_synth", SYNTH)
synth = importlib.util.module_from_spec(spec)
spec.loader.exec_module(synth)


def compose(source, output):
    frames = source["frames"]
    fps_n, fps_d = map(int, source["fpsRational"].split("/"))
    samples_per_frame = RATE * fps_d // fps_n
    if samples_per_frame * fps_n != RATE * fps_d:
        raise ValueError("This score expects an integral number of audio samples per video state.")
    total = len(frames) * samples_per_frame
    values = np.asarray([[[b[k] for k in ("ones", "zeros", "changed", "x")]
                          for b in f["bands"]] for f in frames], dtype=np.float64)
    changes = values[:, :, 2].sum(axis=1)
    reference = max(1.0, float(np.median(changes[changes > 0])))
    kick, snare, hat = synth.percussion()
    events = []

    def add(frame, sound, gain, pan=0):
        events.append((round(frame * samples_per_frame), sound, float(gain), float(pan)))

    # A beat spans four consecutive states; all note choices come from this scene.
    # Periodic structure is composed here, not copied from any existing melody.
    for index in range(0, len(frames), 2):
        group = values[index:min(len(frames), index + 4)].sum(axis=0)
        count = max(1.0, float(group[:, :2].sum()))
        ones = float(group[:, 0].sum() / count)
        activity = min(1.5, max(0.25, float(group[:, 2].sum()) / (4 * reference)))
        beat = index // 4
        bar, pulse = divmod(beat, 4)
        phrase = bar // 8
        # D Phrygian; dark/bright changes follow the measured 1/0 balance.
        root = int(ones * 13 + phrase) % 7
        section = 0.72 + 0.18 * math.sin(2 * math.pi * index / (4 * 4 * 32))
        if index % 4 == 0:
            bass = root + (0 if pulse in (0, 2) else 4)
            add(index, synth.tone(bass, "bass"), 0.29 * section)
            if pulse in (0, 2):
                add(index, kick, 0.37 * section)
            else:
                add(index, snare, 0.19 * section, 0.08)
            if pulse == 0 and bar % 2 == 0:
                add(index, synth.tone(root + 7, "sustain"), 0.11, -0.55)
                add(index, synth.tone(root + 11, "sustain"), 0.085, 0.55)
        add(index, hat, (0.046 if index % 4 else 0.065) * section, -0.22 if index % 4 else 0.22)
        band = (index // 2) % 8
        row = group[band]
        hits = row[0] + row[1]
        if hits and (row[2] or index % 4 == 0):
            balance = float(row[0] / hits)
            pan = max(-0.8, min(0.8, float(row[3] / hits * 2 - 1)))
            degree = root + 7 + (int(balance * 17 + row[2]) % 14)
            gain = 0.12 * min(1.25, activity) * section
            add(index, synth.tone(degree, "pluck"), gain, pan)
            add(index + 0.75, synth.tone(degree, "pluck"), gain * 0.24, -pan)
    events.sort(key=lambda event: event[0])
    longest = max(len(event[1]) for event in events)
    cursor, active, peak, squares = 0, [], 0.0, 0.0
    block = 32 * samples_per_frame
    with wave.open(str(output), "wb") as wav:
        wav.setparams((2, 2, RATE, 0, "NONE", "not compressed"))
        for start in range(0, total, block):
            end = min(total, start + block)
            while cursor < len(events) and events[cursor][0] < end:
                active.append(events[cursor])
                cursor += 1
            active = [event for event in active if event[0] + len(event[1]) > start]
            track = np.zeros((end - start, 2), dtype=np.float32)
            for at, voice, gain, pan in active:
                left, right = max(start, at), min(end, at + len(voice))
                if right <= left:
                    continue
                source_voice = voice[left - at:right - at]
                levels = np.asarray([math.sqrt((1 - pan) / 2), math.sqrt((1 + pan) / 2)], dtype=np.float32)
                track[left - start:right - start] += source_voice[:, None] * (gain * levels)
            positions = np.arange(start, end)
            fade = np.minimum(np.clip(positions / (3 * RATE), 0, 1),
                              np.clip((total - 1 - positions) / (4 * RATE), 0, 1))
            np.tanh(track * 1.35, out=track)
            track *= (0.88 * fade[:, None]).astype(np.float32)
            peak = max(peak, float(np.max(np.abs(track))))
            squares += float(np.sum(track.astype(np.float64) ** 2))
            wav.writeframes(np.rint(track * 32767).astype("<i2").tobytes())
    manifest = {"source": "score-features.json", "synthSource": str(SYNTH.name),
                "audioInputs": [], "noiseSeed": synth.SEED, "sampleRate": RATE,
                "channels": 2, "numpyVersion": np.__version__, "pythonVersion": sys.version.split()[0], "samples": total, "seconds": total / RATE,
                "samplesPerFrame": samples_per_frame, "events": len(events),
                "beatFrames": 4, "tempoBpm": 60 * fps_n / fps_d / 4,
                "scale": "D Phrygian; procedural original arrangement",
                "peak": peak, "rms": math.sqrt(squares / total / 2),
                "longestVoiceSamples": longest,
                "sha256": hashlib.file_digest(output.open("rb"), "sha256").hexdigest()}
    output.with_name("score-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(manifest), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("features", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.output.exists():
        raise FileExistsError(args.output)
    compose(json.loads(args.features.read_text(encoding="utf-8")), args.output)
