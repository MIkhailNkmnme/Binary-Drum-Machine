"""Check every adjacent pair of diamond windows in the N=512 upper trail."""
import json
from pathlib import Path

import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[2] / 'issledovanie/romb-down-256'
cycle = json.loads((root / 'cycle512.json').read_text(encoding='utf8'))
# trail.png starts after the first 511 rows, i.e. at frame 1278.
origin = cycle['start'] + cycle['side']
period = cycle['period']
with Image.open(root / 'n512/trail.png') as image:
    assert image.mode == 'P'
    pixels = np.asarray(image)
assert pixels.max() <= 3 and pixels.shape == (period, 511)
assert origin == 1278 and period == 131068
bits = np.ascontiguousarray((pixels != 0).T)
different = bits ^ np.roll(bits, -1, axis=1)
changes = np.zeros((2, period), np.int32)
starts = np.arange(period // 2)
for x, column in enumerate(different):
    # A contains both ends of this column. B starts one cell inside.
    for group in (0, 1):
        first = abs(x - 255) + group
        if first > 255:
            continue
        # first, first + 2, ..., 510 - first
        length = 256 - first
        for parity in (0, 1):
            offset = parity + first
            idx = (starts + offset // 2) % (period // 2)
            seq = column[offset % 2::2]
            sums = np.cumsum(np.r_[0, seq, seq[:length]], dtype=np.int32)
            changes[group, parity::2] += sums[idx + length] - sums[idx]

# Direct pixel-by-pixel check for every published snapshot plus wraparound.
y, x = np.indices((511, 511))
inside = abs(x - 255) + abs(y - 255) <= 255
for frame in cycle['shots'] + [origin - 1]:
    index = (frame - origin) % period
    delta = different[x, (index + y) % period]
    for group in (0, 1):
        mask = inside & ((x + y) % 2 == 1 - group)
        assert delta[mask].sum() == changes[group, index]
for group, name in enumerate(('A', 'B')):
    for parity in (0, 1):
        a = changes[group, parity::2]
        assert np.all((a == 0) == (group == parity))
        print(name, 'first frame parity', parity, 'pairs', a.size, 'differences', a.min(), a.max())
for frame in (3832, 3833):
    print(frame, frame + 1, changes[:, frame - origin])
