"""Test recovery within the known N=512 upper-window cycle. Run with Python, NumPy and Pillow."""
import json
from pathlib import Path
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[2] / "issledovanie/romb-down-256"
meta = json.loads((root / "cycle512.json").read_text(encoding="utf8"))
start, period = meta["start"], meta["period"]
assert (start, period, meta["side"]) == (767, 131068, 511)
with Image.open(root / "n512/trail.png") as image:
    pixels = np.asarray(image)
    assert image.mode == "P" and pixels.shape == (period, 511) and pixels.max() <= 3
bits = pixels > 0
# The first row of trail.png belongs to upper window 1278. Restore window 767.
data = np.vstack((bits[-511:], bits))
y, x = np.indices((511, 511))
inside = abs(y-255) + abs(x-255) <= 255
phase = x % 2 + 2*(y % 2)
masks = [inside & (phase == k) for k in range(4)]
assert [int(m.sum()) for m in masks] == [32512, 32768, 32768, 32513]
# Vertical pairs are identical in the trail for every x and the indicated
# parity of the first row. This compares the entire columns, including wrap.
for parity in [0, 1]:
    assert np.array_equal(bits[parity::2, 1-parity::2],
                          np.roll(bits, -1, axis=0)[parity::2, 1-parity::2])


def window(frame):
    pos = (frame-start) % period
    return data[pos:pos+511]


def make_decoder(k):
    # Phase I or IV belongs to B (odd first frame), II or III to A (even first).
    xp, yp = k % 2, k // 2
    offset = xp ^ yp
    first = start + offset
    # A subset suffices to distinguish pairs. Full supplied phase checked below.
    samples = []
    strips = []
    for dx in ([1, 3, 5, 9, 17, 33, 65] if xp == 0 else [2, 4, 6, 8, 16, 32, 64]):
        low = dx + (dx+yp) % 2
        col = 255 + dx
        assert masks[k][low:511-low:2, col].all()
        strips.append((slice(low, 511-low, 2), col))
        seq = data[offset+low::2, col]
        samples.append(np.lib.stride_tricks.sliding_window_view(seq, 256-low)[:period//2])
    # Equal parity on x+y fixes the frame offset. Each representative and
    # its successor therefore agree on ALL mask positions by the identity above.
    keys = np.packbits(np.concatenate(samples, axis=1), axis=1)
    lookup = {row.tobytes(): first+2*i for i, row in enumerate(keys)}
    assert len(lookup) == period//2
    print(k+1, len(lookup), 'different pairs')

    def identify(only):
        key = np.packbits(np.concatenate([only[s] for s in strips])).tobytes()
        a = lookup.get(key)
        if a is None or not np.array_equal(only[masks[k]], window(a)[masks[k]]):
            return ()
        return (a, start + (a+1-start) % period)
    return identify


for k, mask in enumerate(masks):
    find = make_decoder(k)
    for shot, frame in enumerate(meta["shots"], 1):
        with Image.open(root/"n512/shots"/f"romb-{shot:05d}-f{frame}.png") as image:
            rgba = np.asarray(image.convert("RGBA"))
        assert np.array_equal(rgba[:, :, 3] > 0, inside)
        original = (rgba[:, :, :3].max(axis=2) >= 128)
        only = np.full((511, 511), 2, dtype=np.uint8)
        only[mask] = original[mask]
        candidates = find(only)
        assert len(candidates) == 2
        chosen, = [f for f in candidates if f % 2 == frame % 2]
        assert chosen == frame
        restored = np.full_like(only, 2)
        restored[inside] = window(chosen)[inside]
        assert np.array_equal(restored, np.where(inside, original, 2))
        if shot == 6:
            print('shot 6', candidates, 'differences by phase',
                  [int(np.count_nonzero(window(candidates[0])[m] != window(candidates[1])[m])) for m in masks])
    # The turn of the cycle is also a valid pair for A.
    assert start in find(np.where(mask, window(start), 2))
print('OK. Checked all phase pairs, 4 x 256 full restorations and the cycle boundary.')
