#!/usr/bin/env python3
"""Turn changes in the rhomb field into a dark stereo score."""

import argparse
import json
import math
import wave
from functools import lru_cache
from pathlib import Path

import numpy as np

RATE = 48_000
STATE = RATE // 6
BEAT = 3 * STATE
SEED = 10243968
PHRYGIAN = (0, 1, 3, 5, 7, 8, 10)


def mix(track, start, voice, gain, pan=0):
    size = min(len(voice), len(track) - start)
    if size > 0:
        levels = (math.sqrt((1 - pan) / 2), math.sqrt((1 + pan) / 2))
        track[start:start + size] += voice[:size, None] * gain * levels


def timebase(seconds):
    return np.arange(round(RATE * seconds)) / RATE


def percussion():
    noise = np.random.default_rng(SEED)
    t = timebase(0.23)
    phase = 2 * np.pi * (48 * t + 2.3 * -np.expm1(-t / 0.021))
    kick = np.tanh(1.8 * np.sin(phase) * np.exp(-t / 0.069))
    kick *= np.minimum(1, t / 0.002) * np.minimum(1, (0.23 - t) / 0.043)

    t = timebase(0.16)
    grain = noise.standard_normal(len(t) + 2)
    body = (np.sin(2 * np.pi * 181 * t) + 0.42 * np.sin(2 * np.pi * 267 * t)) * np.exp(-t / 0.037)
    snare = (0.42 * body + 0.26 * np.tanh(grain[2:] - grain[:-2]) * np.exp(-t / 0.030))
    snare *= np.minimum(1, t / 0.0015) * np.minimum(1, (0.16 - t) / 0.016)

    t = timebase(0.075)
    grain = noise.standard_normal(len(t) + 1)
    hat = (0.58 * np.tanh(np.diff(grain)) + 0.22 * np.sin(2 * np.pi * 6841 * t))
    hat *= np.exp(-t / 0.015) * np.minimum(1, t / 0.001) * np.minimum(1, (0.075 - t) / 0.01)
    return kick, snare, hat


@lru_cache(maxsize=96)
def tone(degree, voice):
    octave, note = divmod(int(degree), len(PHRYGIAN))
    frequency = 440 * 2 ** ((38 + 12 * octave + PHRYGIAN[note] - 69) / 12)
    length, attack, decay = {
        "bass": (0.28, 0.012, 0.15),
        "pluck": (0.35, 0.003, 0.10),
        "sustain": (1.85, 0.21, 0.89),
    }[voice]
    t = timebase(length)
    phase = 2 * np.pi * frequency * t
    if voice == "bass":
        sound = 0.73 * np.sin(phase) + 0.34 * np.sin(2 * phase) + 0.19 * np.sin(3 * phase) * np.exp(-t / 0.10)
    elif voice == "pluck":
        sound = 0.64 * np.sin(phase + 1.8 * np.sin(2 * phase) * np.exp(-t / 0.043))
        sound += 0.23 * np.sin(2 * phase) + 0.14 * np.sin(3.013 * phase) * np.exp(-t / 0.054)
    else:
        sound = 0.51 * np.sin(phase) + 0.24 * np.sin(1.003 * phase) + 0.17 * np.sin(2 * phase)
    tail = 0.055 if voice != "sustain" else 0.36
    envelope = np.minimum(1, t / attack) * np.exp(-t / decay) * np.minimum(1, (length - t) / tail)
    return sound * envelope


def characterize(group, width):
    zero, one, position = group.reshape(-1, 3).sum(axis=0)
    count = int(zero + one)
    if count == 0:
        return 0, 0.5, 0.5
    return count, float(one / count), float(position / count / (width - 1))


def typical_activity(events):
    density = events[1:, :, :, :2].sum(axis=(1, 2, 3))
    active = density[density > 0]
    return max(1, np.median(active)) if len(active) else 1


def compose(source):
    frames = source["frames"]
    width = source["width"]
    field_width = frames[0]["fieldWidth"]
    track = np.zeros((len(frames) * STATE + 2 * RATE, 2), dtype=np.float32)
    events = np.asarray([frame["bands"] for frame in frames], dtype=np.int64).reshape(-1, 8, 2, 3)
    other = np.asarray([frame["outside"] for frame in frames], dtype=np.int64).reshape(events.shape)
    if min(width, field_width) < 2 or (not events.any() and not other.any()):
        raise ValueError("The field has no usable bit changes.")
    kick, snare, hat = percussion()
    # Compare density against the recorded clip, ignoring the full initial state.
    visible_reference = typical_activity(events)
    outside_reference = typical_activity(other)
    root = 0
    notes = 0
    for index in range(0, len(events), 3):
        beat = index // 3
        start = index * STATE
        bar, pulse = divmod(beat, 4)
        group = events[index:index + 3].sum(axis=0)
        band_width, reference = width, visible_reference
        count, ones, center = characterize(group, band_width)
        outside_crop = count == 0
        if outside_crop:
            group = other[index:index + 3].sum(axis=0)
            band_width, reference = field_width, outside_reference
            count, ones, center = characterize(group, band_width)
        if not count:
            continue
        activity = min(1.35, max(0.4, math.sqrt(count / (3 * reference))))
        top = int(group[:4, :, :2].sum()) / count
        if pulse == 0 and bar % 2 == 0:
            roots = (0, 0, 1, 3, 5)
            selector = 0.58 * top + 0.27 * ones + 0.15 * center
            root = roots[min(len(roots) - 1, int(5 * selector))]

        if pulse in (0, 2) or (pulse == 3 and bar % 2 and activity > 0.8):
            mix(track, start, kick, 0.48 if pulse == 0 else 0.40)
        if pulse in (1, 3):
            mix(track, start, snare, 0.44 + 0.06 * activity, 0.08 * (-1) ** bar)
        mix(track, start + BEAT // 2, hat, 0.16 + 0.045 * activity, -0.39 if pulse % 2 else 0.39)
        if pulse == 3 and (ones > 0.51 or bar % 4 == 3):
            mix(track, start + (BEAT * 3) // 4, hat, 0.14, -0.28)

        bass_degree = root if pulse in (0, 2) else root - (2 if top > 0.54 else 0)
        mix(track, start + 1000, tone(bass_degree, "bass"), (0.31 if pulse in (0, 2) else 0.23) * activity)
        notes += 1
        if pulse == 3 and activity > 0.75:
            mix(track, start + BEAT // 2, tone(root + 1, "bass"), 0.21)
            notes += 1

        for side, pan in enumerate((-0.57, 0.57)):
            band = (pulse * 2 + bar + side * 3) % 8
            hits, balance, location = characterize(group[band:band + 2, side], band_width)
            if hits == 0 or (side != (beat % 2) and bar % 4 == 0):
                continue
            shape = min(4, int(3 * balance + 2 * location + 1.5 * min(1, hits / reference)))
            degree = root + 12 + (0, 1, 3, 4, 6)[shape]
            offset = 0 if side == beat % 2 else BEAT // 2
            gain = (0.25 if offset == 0 else 0.18) * min(1.2, activity)
            if outside_crop:
                gain *= 0.72
            pluck = tone(degree, "pluck")
            mix(track, start + offset, pluck, gain, pan)
            mix(track, start + offset + 9_000, pluck, 0.13 * gain, -pan)
            notes += 1

        if pulse == 0 and bar % 4 in (1, 3):
            mix(track, start, tone(root + 7, "sustain"), 0.105, -0.48)
            mix(track, start, tone(root + (8 if ones > 0.5 else 11), "sustain"), 0.090, 0.48)
            notes += 2

    start = len(frames) * STATE
    final = events[-3:].sum(axis=0)
    final_width = width
    if not final.any():
        final = other[-3:].sum(axis=0)
        final_width = field_width
    for side, pan in enumerate((-0.50, 0.50)):
        hits, balance, position = characterize(final[:, side], final_width)
        if hits:
            mix(track, start, tone(root + (8 if balance + position > 1 else 7), "sustain"), 0.18, pan)
            notes += 1
    mix(track, start, kick, 0.32)
    mix(track, start, tone(root, "bass"), 0.25)
    np.tanh(1.3 * track, out=track)
    peak = float(np.max(np.abs(track)))
    return np.rint(track * (32767 * 0.86 / peak)).astype("<i2"), notes


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    parser.add_argument("wav", type=Path)
    args = parser.parse_args()
    pcm, notes = compose(json.loads(args.data.read_text()))
    with args.wav.open("xb") as file, wave.open(file, "wb") as output:
        output.setparams((2, 2, RATE, 0, "NONE", "not compressed"))
        output.writeframes(pcm.tobytes())
    print(f"{notes} synthesized notes, {len(pcm) / RATE:.3f} s, {RATE} Hz stereo.")


if __name__ == "__main__":
    main()
