"""Identify a static upper diamond within the recorded N=512 cycle."""
from pathlib import Path
import json
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[2] / "issledovanie/romb-down-256"
cycle = json.loads((root / "cycle512.json").read_text(encoding="utf-8"))
start, period = cycle["start"], cycle["period"]
side, mid = 511, 255
assert (start, period, cycle["side"]) == (767, 131068, side)
with Image.open(root / "n512/trail.png") as im:
    pixels = np.asarray(im)
    assert im.mode == "P" and pixels.max() <= 3 and pixels.shape == (period, side)
trail = pixels != 0
assert not trail[:, mid].any()
# Restore the first 511 rows of the cyclic upper window.
data = np.vstack((trail[-side:], trail))
offsets = (2, 4, 8, 16, 32, 64)
windows = np.lib.stride_tricks.sliding_window_view
samples = np.concatenate([
    windows(data[d:, mid+d], side-2*d)[:period] for d in offsets
], axis=1)
# Keys are full bit strings. No approximate or hash-only matching.
lookup = {row.tobytes(): start+i for i, row in enumerate(np.packbits(samples, axis=1))}
assert len(lookup) == period

y, x = np.indices((side, side))
inside = abs(y-mid) + abs(x-mid) <= mid


def identify(bits):
    key = np.concatenate([bits[d:side-d, mid+d] for d in offsets])
    candidate = lookup.get(np.packbits(key).tobytes())
    if candidate is None:
        return None
    pos = candidate-start
    original = data[pos:pos+side]
    return candidate if np.array_equal(original[inside], bits[inside]) else None


for i, frame in enumerate(cycle["shots"], 1):
    with Image.open(root / "n512/shots" / f"romb-{i:05d}-f{frame}.png") as im:
        rgba = np.asarray(im.convert("RGBA"))
    assert np.array_equal(rgba[:, :, 3] > 0, inside)
    bits = rgba[:, :, :3].max(axis=2) >= 128
    assert identify(bits) == frame
    if i == 6:
        assert frame == 3833
        bits[mid, mid] ^= True
        assert identify(bits) is None
print(len(lookup), "unique positions,", len(cycle["shots"]), "verified snapshots")
