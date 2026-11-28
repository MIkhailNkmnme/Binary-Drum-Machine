#!/usr/bin/env python3
"""Synthesize a stereo score from the visible zero and one cells of a rhomb GIF."""

import argparse
import math
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageSequence


RATE = 48_000
PULSE_MS = 135
SCALE = (0, 2, 3, 5, 7, 9, 10)  # D Dorian
SEED = 1024


def rgb(value):
    value = value.removeprefix("#")
    if len(value) != 6:
        raise argparse.ArgumentTypeError("expected six hexadecimal digits")
    try:
        return tuple(bytes.fromhex(value))
    except ValueError as error:
        raise argparse.ArgumentTypeError(str(error)) from error


def frequency(root, degree):
    octave, note = divmod(degree, len(SCALE))
    return 440 * 2 ** ((root + 12 * octave + SCALE[note] - 69) / 12)


def time_axis(seconds):
    return np.arange(round(seconds * RATE)) / RATE


LEAD_TIME = time_axis(0.21)
BASS_TIME = time_axis(0.46)
DRUM_TIME = time_axis(0.27)
NOISE_TIME = time_axis(0.15)


def envelope(time, attack, decay):
    shape = np.minimum(time / attack, 1) * np.exp(-time / decay)
    shape[-480:] *= np.linspace(1, 0, 480)
    return shape


def tone(time, pitch, partials, attack, decay):
    angle = 2 * np.pi * pitch * time
    signal = sum(gain * np.sin(harmonic * angle) for harmonic, gain in partials)
    return signal * envelope(time, attack, decay)


def mix(track, start, sound, gain, pan=0):
    end = min(start + len(sound), len(track))
    if end <= start:
        return
    angle = (pan + 1) * math.pi / 4
    track[start:end] += (gain * sound[:end - start, None]) * [math.cos(angle), math.sin(angle)]


def strength(count, reference):
    return min(1.0, math.log1p(count) / math.log1p(reference))


def masks(image, scale, one_color, zero_color):
    pixels = np.asarray(image.convert("RGB"))
    cells = pixels[::scale, ::scale]
    first = cells[:, :, 0]
    ones = first == one_color[0]
    zeros = first == zero_color[0]
    for color, selection in ((one_color, ones), (zero_color, zeros), ((0, 0, 0), first == 0)):
        if np.any(cells[selection] != color):
            raise ValueError("the GIF contains a color outside the bit palette")
    if not np.all(ones | zeros | (first == 0)):
        raise ValueError("the GIF contains a color outside the bit palette")
    for dy in range(scale):
        for dx in range(scale):
            if (dy or dx) and not np.array_equal(pixels[dy::scale, dx::scale], cells):
                raise ValueError("the GIF pixels do not form uniform square cells at this scale")
    return ones, zeros


def score(gif, args, track):
    width, height = (size // args.cell_scale for size in gif.size)
    axis = args.axis_column
    previous = np.zeros((height, width), dtype=bool)
    random = np.random.default_rng(SEED)
    kick_phase = 2 * np.pi * (49 * DRUM_TIME + 92 * 0.027 * -np.expm1(-DRUM_TIME / 0.027))
    kick = np.sin(kick_phase) * envelope(DRUM_TIME, 0.003, 0.061)
    frame_start = 0
    lead_count = bass_count = zero_count = one_cells = zero_cells = 0

    for frame in ImageSequence.Iterator(gif):
        duration = frame.info["duration"]
        red, light = masks(frame, args.cell_scale, args.one_color, args.zero_color)
        incoming = red & ~previous
        previous = red
        rows = incoming.sum(axis=1)
        arrivals = int(rows.sum())
        one_cells += int(red.sum())
        zero_cells += int(light.sum())
        if arrivals:
            height_fraction = np.dot(np.arange(height), rows) / (arrivals * height)
            degree = min(7, int(8 * height_fraction))
            bass = tone(BASS_TIME, frequency(38, degree), ((1, 1), (2, 0.26), (3, 0.09)), 0.013, 0.145)
            gain = strength(arrivals, 28_000)
            mix(track, frame_start, bass, 0.25 * gain)
            mix(track, frame_start, kick, 0.39 * gain)
            bass_count += 1

        beats = (duration + PULSE_MS - 1) // PULSE_MS
        edges = np.linspace(0, height, beats + 1, dtype=int)
        for beat, (top, bottom) in enumerate(zip(edges, edges[1:])):
            tick = frame_start + beat * PULSE_MS * RATE // 1000
            side = -1 if beat % 4 in (0, 3) else 1
            columns = slice(0, axis) if side < 0 else slice(axis, width)
            profile = incoming[top:bottom, columns].sum(axis=0)
            if not profile.any():
                profile = red[top:bottom, columns].sum(axis=0)
            count = int(profile.sum())
            if count:
                positions = np.arange(axis) if side < 0 else np.arange(axis, width)
                center = np.dot(positions, profile) / count
                distance = abs(center - axis)
                degree = round(3.1 * math.log2(1 + distance / 18)) + 2 * beat - 4
                lead = tone(LEAD_TIME, frequency(62, degree), ((1, 0.75), (2, 0.23), (3, 0.09), (4, 0.03)),
                            0.007, 0.071)
                gain = strength(count, 18_000)
                pan = side * min(0.72, 0.25 + distance / width)
                mix(track, tick, lead, 0.27 * gain, pan)
                mix(track, tick + 3_600, lead, 0.055 * gain, -pan)
                lead_count += 1

            count = int(light[top:bottom].sum())
            if count:
                noise = random.uniform(-1, 1, len(NOISE_TIME))
                bright = np.diff(noise, prepend=noise[0])
                accent = beat == beats // 2
                decay = 0.036 if accent else 0.011
                click = (0.48 * bright + 0.16 * noise) * envelope(NOISE_TIME, 0.002, decay)
                mix(track, tick, click, (0.23 if accent else 0.13) * strength(count, 5_000), -side * 0.25)
                zero_count += 1
        frame_start += duration * RATE // 1000

    print(f"Visible cells across frames: {one_cells:,} ones, {zero_cells:,} zeros.")
    print(f"Events: {lead_count:,} lead notes, {bass_count:,} bass/kick hits, {zero_count:,} zero-cell clicks.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("gif", type=Path)
    parser.add_argument("wav", type=Path)
    parser.add_argument("--cell-scale", type=int, default=2)
    parser.add_argument("--axis-column", type=int, default=513)
    parser.add_argument("--one-color", type=rgb, default="d30d0d")
    parser.add_argument("--zero-color", type=rgb, default="e2dada")
    parser.add_argument("--tail-ms", type=int, default=10)
    args = parser.parse_args()
    if args.cell_scale < 1 or args.tail_ms < 0 or len({0, args.one_color[0], args.zero_color[0]}) != 3:
        parser.error("positive cell scale, nonnegative tail and distinct red-channel palette values are required")

    with Image.open(args.gif) as gif:
        if (gif.format != "GIF" or any(size % args.cell_scale for size in gif.size)
                or not 0 < args.axis_column < gif.width // args.cell_scale):
            parser.error("expected a GIF with whole cells and an axis inside the field")
        duration = sum(frame.info["duration"] for frame in ImageSequence.Iterator(gif))
        track = np.zeros(((duration + args.tail_ms) * RATE // 1000, 2), dtype=np.float32)
        gif.seek(0)
        score(gif, args, track)

    fade = min(len(track), RATE // 20)
    track[-fade:] *= np.linspace(1, 0, fade)[:, None]
    peak = float(np.max(np.abs(track)))
    if peak:
        track *= 0.86 / peak
    pcm = np.rint(track * 32767).astype("<i2")
    with args.wav.open("xb") as output, wave.open(output, "wb") as wav:
        wav.setparams((2, 2, RATE, 0, "NONE", "not compressed"))
        wav.writeframes(pcm.tobytes())
    print(f"Wrote {args.wav}: {len(track) / RATE:.3f} s, {RATE} Hz, stereo.")


if __name__ == "__main__":
    main()
