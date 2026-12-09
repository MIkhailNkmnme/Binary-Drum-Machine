"""Measure the two single-seam PNG windows and render exact sampling phases."""

import argparse
from collections import Counter
import csv
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import tempfile
import zlib


DIRECTORY = Path(__file__).resolve().parent
FRAMES = (1024, 1025)
HASHES = (
    "98708928aa64ad66115e403cb98681da1517272b866b562e972bdc364ed38e55",
    "0b905376f1073024111be418fcf785407b71f3f0c4e3db63b70295a6428bb04c",
)
WIDTH, HEIGHT = 2047, 1023
BIT_COLORS = ("ffffff", "000000", "11253b")
CHANGE_COLORS = ("132632", "0a141d", "172c3c", "48d8ef", "ffad68", "d4a3ff")
SCALES = (1, 2, 3, 4)
CANVAS_WIDTH = max(k * ((WIDTH + k - 1) // k) for k in SCALES)
CANVAS_HEIGHT = max(k * ((HEIGHT + k - 1) // k) for k in SCALES)
PADDING_INK = "45596b"
TRANSITIONS = ("00", "01", "0e", "10", "11", "1e", "e0", "e1", "ee")
OUTPUT_STATES = bytes((0, 3, 5, 4, 1, 5, 5, 5, 2))


def read_window(frame, expected_hash, ffmpeg):
    file = DIRECTORY.parent / "figures" / f"lower-{frame}.png"
    original = file.read_bytes()
    assert hashlib.sha256(original).hexdigest() == expected_hash
    assert struct.unpack_from(">II", original, 16) == (WIDTH + 1, HEIGHT + 1)
    rgba = subprocess.check_output([
        ffmpeg, "-v", "error", "-i", str(file), "-frames:v", "1",
        "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1",
    ])
    palette = {bytes.fromhex(color + "ff"): i for i, color in enumerate(BIT_COLORS)}
    stride = 4 * (WIDTH + 1)
    assert len(rgba) == stride * (HEIGHT + 1)
    black = bytes.fromhex("000000ff")
    assert rgba[-stride:] == black * (WIDTH + 1)
    rows = []
    for y in range(HEIGHT):
        row = rgba[y * stride:(y + 1) * stride]
        assert row[-4:] == black
        rows.append(bytes(palette[row[x:x + 4]] for x in range(0, stride - 4, 4)))
    return rows


def png(file, rows, colors):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    width, height = len(rows[0]), len(rows)
    image = b"\x89PNG\r\n\x1a\n"
    image += chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 3, 0, 0, 0))
    image += chunk(b"PLTE", bytes.fromhex("".join(colors)))
    image += chunk(b"IDAT", zlib.compress(b"".join(b"\0" + row for row in rows), level=9))
    file.write_bytes(image + chunk(b"IEND", b""))


def summarize(first, second):
    counts = Counter()
    for a, b in zip(first, second, strict=True):
        counts.update(zip(a, b, strict=True))

    def bits(axis):
        return {name: sum(n for pair, n in counts.items() if pair[axis] == i)
                for i, name in enumerate(("zero", "one", "empty"))}

    transitions = {key: counts[divmod(i, 3)] for i, key in enumerate(TRANSITIONS)}
    changed = sum(n for (a, b), n in counts.items() if a != b)
    return {"first": bits(0), "second": bits(1), "changed": changed, "transitions": transitions}


def enlarge(rows, factor, padding):
    samples = [bytes((ink,)) * factor for ink in range(padding)]
    edge = bytes((padding,))
    right = edge * (CANVAS_WIDTH - factor * len(rows[0]))
    output = []
    for row in rows:
        line = b"".join(samples[value] for value in row) + right
        output.extend([line] * factor)
    output.extend([edge * CANVAS_WIDTH] * (CANVAS_HEIGHT - len(output)))
    return output


def make_gif(files, destination, ffmpeg):
    destination = destination.resolve()
    listing = "ffconcat version 1.0\n" + "".join(
        "file '" + str(file).replace("'", "'\\''") + "'\nduration 1\n" for file in files
    )
    with tempfile.TemporaryDirectory() as temporary:
        manifest = Path(temporary) / "frames.ffconcat"
        manifest.write_text(listing, encoding="utf-8")
        subprocess.run([
            ffmpeg, "-hide_banner", "-loglevel", "error", "-n",
            "-f", "concat", "-safe", "0", "-i", str(manifest), "-filter_complex_threads", "1",
            "-filter_complex", "split[a][b];[a]palettegen=reserve_transparent=0[p];[b][p]paletteuse=dither=none",
            "-fps_mode", "vfr", "-loop", "0", "-final_delay", "100", str(destination),
        ], check=True)


def write_profiles(destination, first, second):
    for axis, a, b in [
        ("row", first, second), ("column", zip(*first), zip(*second)),
    ]:
        with (destination / f"{axis}s.tsv").open("w", newline="", encoding="utf-8") as file:
            table = csv.writer(file, delimiter="\t", lineterminator="\n")
            table.writerow([axis, "field_coordinate", "zero_1024", "one_1024", "empty_1024", "balance_1024",
                            "zero_1025", "one_1025", "empty_1025", "balance_1025", "changed", *TRANSITIONS])
            for index, (left, right) in enumerate(zip(a, b, strict=True)):
                r = summarize([left], [right])
                values = [index, index + 1024]
                for key in ("first", "second"):
                    t = r[key]
                    values.extend([t["zero"], t["one"], t["empty"], t["one"] - t["zero"]])
                table.writerow([*values, r["changed"], *r["transitions"].values()])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--gif", type=Path)
    args = parser.parse_args()
    tiles = DIRECTORY / "phases"
    tiles.mkdir(exist_ok=True)
    enlarged = DIRECTORY / "enlarged"
    enlarged.mkdir(exist_ok=True)
    gif_order = []
    first, second = [read_window(frame, digest, args.ffmpeg) for frame, digest in zip(FRAMES, HASHES, strict=True)]
    summary = summarize(first, second)
    mirror = [sum(sum(a != b for a, b in zip(row[:1023], row[2046:1023:-1])) for row in frame)
              for frame in (first, second)]
    assert mirror == [0, 0]
    transitions = []
    for y, (a, b) in enumerate(zip(first, second)):
        for x, (left, right) in enumerate(zip(a, b)):
            if left != right:
                assert abs(x - 1023) <= 1022 - y and (x + y) % 2 == 1
                transitions.append((x, y))
    assert len(transitions) == summary["changed"]
    assert first[-1][1023] == 2 and second[-1][1023] == 0
    bbox = [min(x for x, y in transitions), min(y for x, y in transitions),
            max(x for x, y in transitions), max(y for x, y in transitions)]
    del transitions

    phases = []
    for k in SCALES:
        partition = Counter()
        for dy in range(k):
            for dx in range(k):
                a, b = [[row[dx::k] for row in frame[dy::k]] for frame in (first, second)]
                name = f"{k}-{dx}-{dy}"
                record = summarize(a, b)
                partition.update(record["transitions"])
                png(tiles / f"{name}-1024.png", a, BIT_COLORS)
                png(tiles / f"{name}-1025.png", b, BIT_COLORS)
                mask = [bytes(OUTPUT_STATES[left * 3 + right] for left, right in zip(ar, br)) for ar, br in zip(a, b)]
                png(tiles / f"{name}-difference.png", mask, CHANGE_COLORS)
                for suffix, raster, colors in (("1024", a, BIT_COLORS), ("1025", b, BIT_COLORS), ("difference", mask, CHANGE_COLORS)):
                    target = enlarged / f"{name}-{suffix}.png"
                    png(target, enlarge(raster, k, len(colors)), (*colors, PADDING_INK))
                    if suffix != "difference":
                        gif_order.append(target)
                phases.append(dict(record, divisor=k, dx=dx, dy=dy, width=len(a[0]), height=len(a)))
        assert partition == summary["transitions"]

    metadata = json.loads((DIRECTORY.parent / "results" / "field-data.json").read_text(encoding="utf-8"))
    full = [row for row in metadata["timeline"] if row["frame"] in FRAMES]
    classical = json.loads((DIRECTORY.parent / "results" / "period-study.json").read_text(encoding="utf-8"))
    for record, field in zip((summary["first"], summary["second"]), full, strict=True):
        reference = next(item for item in classical["lower"] if item["frame"] == field["frame"])
        assert record["one"] == reference["insideOnes"] and record["empty"] == reference["insideEmpty"]
    groups = [
        dict(summarize(first[y:y+128], second[y:y+128]), start=y, end=min(y+127, HEIGHT-1))
        for y in range(0, HEIGHT, 128)
    ]
    columns = [
        dict(summarize([row[start:end] for row in first], [row[start:end] for row in second]),
             start=start, end=end-1)
        for start, end in ((0, 1023), (1023, 1024), (1024, WIDTH))
    ]
    data = dict(summary, width=WIDTH, height=HEIGHT, sourceSha256=HASHES,
                origin={"x":1024, "y":1024}, removedPadding=WIDTH+HEIGHT+1,
                enlargedCanvas={"width":CANVAS_WIDTH, "height":CANVAS_HEIGHT, "paddingColor":"#" + PADDING_INK},
                mirroredPairMismatches=mirror, differenceBounds=bbox,
                wholeField={"width":4095, "height":2047, "source":metadata["engineCommit"], "frames":full},
                bands=groups, columnGroups=columns, phases=phases)
    (DIRECTORY / "analysis.json").write_text(json.dumps(data, indent=2) + "\n")
    write_profiles(DIRECTORY, first, second)
    if args.gif:
        make_gif(gif_order, args.gif, args.ffmpeg)
    print(json.dumps({"changes":summary["transitions"], "count":summary["changed"],
                      "bounds":bbox, "phaseCount":len(phases), "mirror":mirror}))


if __name__ == "__main__":
    main()
