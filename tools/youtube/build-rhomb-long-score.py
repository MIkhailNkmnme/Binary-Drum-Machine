#!/usr/bin/env python3
"""Set the visible cells of a long Rhomb Pendulum export to color and stereo sound."""

import argparse
import math
import subprocess
import wave
from pathlib import Path

import numpy as np
from PIL import Image


WIDTH, HEIGHT = 1018, 510
RATE = 48_000
PALETTE = np.array([[0, 0, 0], [255, 203, 112], [57, 217, 208]], dtype=np.uint8)
PENTATONIC = [0, 3, 5, 7, 10]


def phrase(degree, resonant):
    octave, note = divmod(degree, len(PENTATONIC))
    midi = (45 if resonant else 57) + 12 * octave + PENTATONIC[note]
    length = 0.79 if resonant else 0.46
    t = np.arange(round(RATE * length)) / RATE
    phase = 2 * np.pi * (440 * 2 ** ((midi - 69) / 12)) * t
    modulation = (1.7 if resonant else 2.2) * np.exp(-t / 0.11)
    sound = (
        0.86 * np.sin(phase + modulation * np.sin(phase * 2.013))
        + 0.14 * np.sin(phase * 3.01)
    )
    sound *= np.minimum(t / 0.008, 1) * np.exp(-t / (0.21 if resonant else 0.12))
    sound[-480:] *= np.linspace(1, 0, 480)
    return sound


def add(track, start, sound, gain, pan):
    available = min(len(sound), len(track) - start)
    if available > 0:
        track[start:start + available] += gain * sound[:available, None] * [
            math.sqrt((1 - pan) / 2), math.sqrt((1 + pan) / 2),
        ]


def make_audio(cells, delays, output):
    track = np.zeros((int(delays.sum()) * RATE // 1000, 2), dtype=np.float32)
    previous = np.zeros((HEIGHT, WIDTH), dtype=np.uint8)
    start = 0
    parts = 0
    bands = np.array_split(np.arange(HEIGHT), 6)
    for index, (frame, duration) in enumerate(zip(cells, delays)):
        changed = frame != previous
        previous = frame
        for voice, band in enumerate((bands[index % 6], bands[5 - index % 6])):
            section = slice(band[0], band[-1] + 1)
            tone_cells = frame[section] == (2 - voice)
            events = (tone_cells & changed[section]).sum(axis=0)
            count = int(events.sum())
            if not count:
                continue
            center = float(np.dot(np.arange(WIDTH), events) / count)
            spread = float(np.dot(np.abs(np.arange(WIDTH) - center), events) / count)
            degree = min(11, int(12 * center / WIDTH) + int(spread / 70)) - (2 if voice else 0)
            sound = phrase(degree, bool(voice))
            gain = min(0.30, 0.045 + 0.027 * math.log1p(count))
            pan = 0.73 * (2 * center / WIDTH - 1)
            tick = start + (int(duration) * RATE // 3000 if voice else 0)
            add(track, tick, sound, gain, pan)
            add(track, tick + 7_680, sound, 0.24 * gain, -pan)
            add(track, tick + 14_400, sound, 0.11 * gain, pan)
            parts += 1
        start += int(duration) * RATE // 1000
    fade = RATE // 10
    track[-fade:] *= np.linspace(1, 0, fade)[:, None]
    peak = float(np.max(np.abs(track)))
    if not peak:
        raise ValueError("the input has no audible bit changes")
    pcm = np.rint(track * (0.68 / peak * 32767)).astype("<i2")
    with output.open("xb") as file, wave.open(file, "wb") as wav:
        wav.setparams((2, 2, RATE, 0, "NONE", "not compressed"))
        wav.writeframes(pcm.tobytes())
    print(f"{parts} bit-driven notes, {len(track) / RATE:.3f} seconds.", flush=True)


def make_video(cells, delays, ffmpeg, audio, output):
    short = int(np.min(delays)) == 270
    end_frame = len(cells)
    offset = f"-27*gte(N,{end_frame - 1})" if short else ""
    # The extra copy gives the final still its full 540 ms in MP4.
    timing = f"tpad=stop=1:stop_mode=clone,settb=1/100,setpts='54*N{offset}-gte(N,{end_frame})'"
    filters = f"{timing},scale={WIDTH * 2}:{HEIGHT * 2}:flags=neighbor,format=yuv420p"
    command = [
        ffmpeg, "-hide_banner", "-loglevel", "error", "-nostdin", "-n",
        "-f", "rawvideo", "-pixel_format", "rgb24", "-video_size", f"{WIDTH}x{HEIGHT}",
        "-framerate", "100/54", "-i", "pipe:0", "-i", str(audio),
        "-map", "0:v:0", "-map", "1:a:0", "-vf", filters, "-filter_threads", "2",
        "-fps_mode", "passthrough", "-enc_time_base", "1/100", "-video_track_timescale", "100",
        "-c:v", "libx264", "-threads", "2", "-preset", "veryfast", "-crf", "16", "-bf", "0",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(output),
    ]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for index, frame in enumerate(cells):
            encoder.stdin.write(PALETTE[frame].tobytes())
            if (index + 1) % 128 == 0:
                print(f"Encoded {index + 1} of {len(cells)} stills.", flush=True)
        encoder.stdin.close()
        if encoder.wait():
            raise subprocess.CalledProcessError(encoder.returncode, command)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cells", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--last-frame", type=int, default=2049)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    args = parser.parse_args()
    count = (args.last_frame + 1) // 2 + 1
    if args.last_frame < 2 or args.cells.stat().st_size != count * WIDTH * HEIGHT:
        parser.error("the number of masks must match the frame range")
    cells = np.memmap(args.cells, dtype=np.uint8, mode="r", shape=(count, HEIGHT, WIDTH))
    delays = np.full(count, 540, dtype=int)
    if args.last_frame % 2:
        delays[-2] = 270
    audio, video, poster = (args.output.with_suffix(suffix) for suffix in (".wav", ".mp4", ".png"))
    if any(path.exists() for path in (audio, video, poster)):
        parser.error("one or more output files already exist")
    make_audio(cells, delays, audio)
    make_video(cells, delays, args.ffmpeg, audio, video)
    Image.fromarray(PALETTE[cells[-1]], "RGB").save(poster, optimize=True)


if __name__ == "__main__":
    main()
