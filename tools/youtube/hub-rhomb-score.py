#!/usr/bin/env python3
"""Synthesize a stereo score from the cell changes measured in the Hub render."""

import argparse
import json
import math
import runpy
import wave
from functools import lru_cache
from pathlib import Path

import numpy as np

SYNTH = runpy.run_path(str(Path(__file__).with_name("build-rhomb-long-score.py")))
add = SYNTH["add"]
phrase = lru_cache(maxsize=None)(SYNTH["phrase"])
RATE = 48_000
STATES_PER_SECOND = 6
FINAL_HOLD = 2
SEED = 3968
FIELD_WIDTH = 2047


def drums():
    kick_time = np.arange(RATE // 4) / RATE
    pitch_phase = 2 * np.pi * (46 * kick_time + 2.7 * (1 - np.exp(-kick_time / 0.026)))
    kick = np.sin(pitch_phase) * np.exp(-kick_time / 0.069)
    kick *= np.minimum(1, kick_time / 0.005)

    noise_time = np.arange(RATE // 9) / RATE
    noise = np.random.default_rng(SEED).standard_normal(len(noise_time) + 1)
    cymbal = np.diff(noise) / 3.2 * np.exp(-noise_time / 0.023)
    cymbal *= np.minimum(1, noise_time / 0.003)
    return kick, cymbal


def summarize(band):
    zero, one, position = band.sum(axis=0)
    count = zero + one
    if count == 0:
        return 0, 0.5, 0.5
    return int(count), float(one / count), float(position / count / (FIELD_WIDTH - 1))


def compose(frames):
    per_state = RATE // STATES_PER_SECOND
    track = np.zeros((len(frames) * per_state + RATE * FINAL_HOLD, 2), dtype=np.float32)
    events = np.asarray([item["bands"] for item in frames], dtype=np.int64).reshape(-1, 8, 2, 3)
    kick, cymbal = drums()
    bass_degree = -3
    notes = 0

    for index in range(0, len(events), 3):
        beat = index // 3
        start = index * per_state
        measure = events[index:index + 3].sum(axis=0)
        count, one_share, center = summarize(measure.reshape(-1, 3))
        if not count:
            continue
        if beat % 4 == 0:
            roots = (-4, -3, -2, -1, 0)
            bass_degree = roots[min(4, int((one_share * 0.63 + center * 0.37) * 5))]
        density = min(1.0, math.log1p(count) / 8)
        add(track, start, kick, (0.31 if beat % 2 == 0 else 0.14) * density, 0)
        if beat % 2 == 0 or one_share >= 0.51:
            add(track, start, phrase(bass_degree, True), (0.20 + 0.10 * density), 0)
            notes += 1

        for side in range(2):
            band = (beat + side * 3) % 8
            section = measure[band:band + 2, side]
            hits, balance, x = summarize(section)
            if not hits:
                continue
            step = min(8, int(5 * balance + 4 * x))
            degree = bass_degree + step + 4
            pan = (-0.52, 0.52)[side]
            offset = 0 if side == beat % 2 else RATE // 4
            gain = (0.083 + 0.077 * min(1, math.log1p(hits) / 6)) * (0.82 if offset else 1)
            melody = phrase(degree, False)
            add(track, start + offset, melody, gain, pan)
            add(track, start + offset + 6_000, melody, gain * 0.23, -pan)
            notes += 1
        add(track, start + RATE // 4, cymbal, (0.048 + 0.042 * one_share) * density, 0.22)
        if one_share >= 0.49:
            add(track, start + (3 * RATE) // 8, cymbal, 0.035 * density, -0.24)

    final = events[-3:].sum(axis=0)
    for side, pan in enumerate((-0.62, 0.62)):
        count, balance, x = summarize(final[:, side])
        if count:
            degree = bass_degree + 4 + min(6, int(5 * balance + 2 * x))
            add(track, (len(frames) - 1) * per_state, phrase(degree, True), 0.20, pan)
            notes += 1

    track[-RATE // 3:] *= np.linspace(1, 0, RATE // 3)[:, None]
    peak = float(np.max(np.abs(track)))
    if not peak:
        raise ValueError("The sampled field produced no audio events.")
    return np.rint(track * (0.83 * 32767 / peak)).astype("<i2"), notes


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    parser.add_argument("wave", type=Path)
    args = parser.parse_args()
    source = json.loads(args.data.read_text())
    pcm, notes = compose(source["frames"])
    with args.wave.open("xb") as file, wave.open(file, "wb") as output:
        output.setparams((2, 2, RATE, 0, "NONE", "not compressed"))
        output.writeframes(pcm.tobytes())
    print(f"{notes} notes, {len(pcm) / RATE:.3f} s stereo audio at {RATE} Hz.", flush=True)


if __name__ == "__main__":
    main()
