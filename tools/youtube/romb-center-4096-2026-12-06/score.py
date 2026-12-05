#!/usr/bin/env python3
"""Compose the stereo score from the fixed central triangle's sampled bits."""

import argparse
import hashlib
import importlib.util
import json
import math
import sys
import wave
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path

import numpy as np

SYNTH = Path(__file__).resolve().parents[1] / "hub-rhomb-dark-score.py"
spec = importlib.util.spec_from_file_location("zerkalius_synth", SYNTH)
synth = importlib.util.module_from_spec(spec)
spec.loader.exec_module(synth)

RATE = synth.RATE
BEATS_PER_BAR = 4
BAND_COUNT = 8
FEATURES = ("ones", "zeros", "changed", "x", "leftChanged", "rightChanged")
ONES, ZEROS, CHANGED, POSITION, LEFT, RIGHT = range(len(FEATURES))


@dataclass
class Event:
    start: int
    voice: np.ndarray
    levels: np.ndarray


def sampled_values(frames):
    if not frames or any(len(frame["bands"]) != BAND_COUNT for frame in frames):
        raise ValueError("Each frame must have eight sampled bands.")
    values = np.asarray(
        [[[band[key] for key in FEATURES] for band in frame["bands"]] for frame in frames],
        dtype=np.float64,
    )
    if not np.isfinite(values).all() or (values < 0).any() or not values[:, :, :2].any():
        raise ValueError("The scene has no usable sampled bits.")
    return values


def ratio(numerator, denominator, default=0.5):
    return float(numerator / denominator) if denominator else default


def arrange(values, samples_per_frame, beat_frames):
    beat_samples = beat_frames * samples_per_frame
    deltas = values[:, :, CHANGED].sum(axis=1)
    active_deltas = deltas[1:][deltas[1:] > 0]
    if not active_deltas.size:
        active_deltas = deltas[deltas > 0]
    reference = float(np.median(active_deltas)) if active_deltas.size else 1.0
    kick, snare, hat = synth.percussion()
    events = []

    def add(start, voice, gain, pan=0.0):
        levels = np.array([math.sqrt((1 - pan) / 2), math.sqrt((1 + pan) / 2)], dtype=np.float32)
        events.append(Event(start, voice, gain * levels))

    for index in range(0, len(values), beat_frames):
        beat = index // beat_frames
        bar, pulse = divmod(beat, BEATS_PER_BAR)
        start = index * samples_per_frame
        group = values[index:index + beat_frames].sum(axis=0)
        totals = group.sum(axis=0)
        occupied = totals[ONES] + totals[ZEROS]
        if not occupied:
            continue

        activity = min(1.38, math.sqrt(totals[CHANGED] / (beat_frames * reference)))
        movement = totals[LEFT] + totals[RIGHT]
        imbalance = ratio(totals[RIGHT] - totals[LEFT], movement, 0)
        density = ratio(totals[ONES], occupied)
        section_start = index - (pulse + bar % 2 * BEATS_PER_BAR) * beat_frames
        section = values[section_start:section_start + 2 * BEATS_PER_BAR * beat_frames].sum(axis=0)
        section_totals = section.sum(axis=0)
        section_occupied = section_totals[ONES] + section_totals[ZEROS]
        light = ratio(section_totals[ONES], section_occupied)
        upper = ratio(section[:4, CHANGED].sum(), section_totals[CHANGED])
        root = (0, 3, 4, 5)[min(3, int(4 * (0.57 * light + 0.43 * upper)))]

        drive = 0.42 + 0.58 * activity
        if pulse in (0, 2):
            add(start, kick, (0.37 if pulse == 0 else 0.29) * drive)
        else:
            add(start, snare, (0.16 + 0.09 * abs(imbalance)) * drive, 0.24 * imbalance)
        if movement:
            add(start + beat_samples // 2, hat, 0.075 * drive, 0.62 * imbalance)
        if pulse == 3 and abs(imbalance) > 0.18:
            add(start + 3 * beat_samples // 4, hat, 0.042 * drive, -0.46 * imbalance)

        bass = root + (0, -1, 0, -2 if density < light else 2)[pulse]
        add(start, synth.tone(bass, "bass"), 0.266 * drive, 0.12 * imbalance)
        if pulse == 0:
            chord = 9 if light < 0.47 else 11
            add(start, synth.tone(root + 7, "sustain"), 0.078 * drive, -0.39)
            add(start + beat_samples // 3, synth.tone(root + chord, "sustain"), 0.068 * drive, 0.39)

        # Two mirrored responses read the left and right activity separately.
        # Successive beats trace the bands from tip to base, then reverse.
        first_side = beat % 2
        for response in range(2):
            side = (first_side + response) % 2
            side_column = (LEFT, RIGHT)[side]
            offset = response * beat_samples // 2
            band_index = 2 * pulse + response
            if bar % 2:
                band_index = BAND_COUNT - 1 - band_index
            half_frames = max(1, beat_frames // 2)
            local_start = index + (response * half_frames if beat_frames > 1 else 0)
            bands = values[local_start:local_start + half_frames].sum(axis=0)
            band = bands[band_index]
            if not band[ONES] + band[ZEROS] or not band[side_column]:
                continue
            band_occupied = band[ONES] + band[ZEROS]
            balance = ratio(band[ONES], band_occupied)
            centroid = ratio(band[POSITION], band_occupied)
            exchange = ratio(band[side_column], band[LEFT] + band[RIGHT])
            degree = root + 11 + min(9, int(6 * balance + 2 * centroid + 2 * exchange))
            note = synth.tone(degree, "pluck")
            gain = (0.093 + 0.080 * exchange) * drive
            pan = (-0.67 if side == 0 else 0.67) + 0.14 * (2 * centroid - 1)
            add(start + offset, note, gain, pan)
            add(start + offset + 3 * beat_samples // 8, note, gain * 0.16, -pan)

    return sorted(events, key=lambda event: event.start)


def write_wave(path, events, total, samples_per_frame):
    block = 32 * samples_per_frame
    peak = squares = 0.0
    cursor = 0
    active = []
    fade_in = min(RATE, max(1, total // 5))
    fade_out = min(3 * RATE, max(1, total // 5))
    with path.open("xb") as file, wave.open(file, "wb") as output:
        output.setparams((2, 2, RATE, total, "NONE", "not compressed"))
        for start in range(0, total, block):
            end = min(total, start + block)
            active = [event for event in active if event.start + len(event.voice) > start]
            while cursor < len(events) and events[cursor].start < end:
                active.append(events[cursor])
                cursor += 1

            track = np.zeros((end - start, 2), dtype=np.float32)
            for event in active:
                left = max(start, event.start)
                right = min(end, event.start + len(event.voice))
                source = event.voice[left - event.start:right - event.start]
                track[left - start:right - start] += source[:, None] * event.levels

            np.tanh(track * 1.28, out=track)
            positions = np.arange(start, end)
            fade = np.minimum(positions / fade_in, (total - 1 - positions) / fade_out).clip(0, 1)
            track *= (0.9 * fade[:, None]).astype(np.float32)
            peak = max(peak, float(np.max(np.abs(track))))
            squares += float(np.sum(track.astype(np.float64) ** 2))
            output.writeframesraw(np.rint(track * 32767).astype("<i2").tobytes())
    return peak, math.sqrt(squares / total / 2)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("features", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()

    source = json.loads(args.features.read_text(encoding="utf-8"))
    rate = Fraction(source["fpsRational"])
    samples_per_frame = RATE / rate
    if samples_per_frame.denominator != 1 or samples_per_frame <= 0:
        raise ValueError("Each video frame must correspond to a positive integral sample count.")
    samples_per_frame = samples_per_frame.numerator
    values = sampled_values(source["frames"])
    beat_frames = 4 if rate >= 3 else 1
    events = arrange(values, samples_per_frame, beat_frames)
    total = len(values) * samples_per_frame
    peak, rms = write_wave(args.output, events, total, samples_per_frame)
    with args.output.open("rb") as wav:
        sha256 = hashlib.file_digest(wav, "sha256").hexdigest()
    manifest = {
        "source": args.features.name,
        "synthSource": "../" + SYNTH.name,
        "audioInputs": [],
        "noiseSeed": synth.SEED,
        "pythonVersion": sys.version.split()[0],
        "numpyVersion": np.__version__,
        "file": args.output.name,
        "sampleRate": RATE,
        "channels": 2,
        "samples": total,
        "samplesPerFrame": samples_per_frame,
        "seconds": total / RATE,
        "events": len(events),
        "beatFrames": beat_frames,
        "tempoBpm": float(rate * 60 / beat_frames),
        "scale": "D Phrygian",
        "peak": peak,
        "rms": rms,
        "sha256": sha256,
    }
    args.output.with_name("score-manifest.json").write_text(
        json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(manifest))


if __name__ == "__main__":
    main()
