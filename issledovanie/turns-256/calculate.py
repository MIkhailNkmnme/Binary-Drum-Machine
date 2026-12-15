"""Reproduce the N=256 calculation with Python 3.10+. No browser or dependencies."""
from pathlib import Path
from base64 import b64encode
import json

N = 256
D = N // 2
H = N - 1
SHIFT = 99
START = 385
PERIOD = 2 * N * N
C = N - 1  # zero-based centre of the 511-column source field
R = [min(y, H - 1 - y) for y in range(H)]
MASK = [(4 ** (r + 1) - 1) // 3 for r in R]


def axes(f):
    t = (f - 1) % (2 * N)
    x = -t if t <= D else t - N if t <= 3 * D else 2 * N - t
    return C + x, C - x


def advance(bits, f):
    u, l = axes(f)
    bits[0] |= 1 << u
    for r in range(1, H):
        # Parents belong to the updated previous row; row 128 changes axes.
        p = bits[r - 1]
        if r == D:
            p = p << (l - u) if l >= u else p >> (u - l)
        bits[r] ^= ((p << 1) ^ (p >> 1)) & (MASK[r] << ((u if r < D else l) - R[r]))


def picture(bits, f):
    u, l = axes(f)
    # Mirror about x=127. Store the right half only, including the centre.
    a, b = [0] * (H + SHIFT), [0] * (H + SHIFT)
    for r, radius in enumerate(R):
        axis = u if r < D else l
        for d in range(radius + 1):
            a[H - 1 - r] |= ((bits[r] >> (axis - d)) & 1) << d
            b[SHIFT + r] |= ((bits[r] >> (axis + d)) & 1) << d

    def count(rows):
        return sum(2 * row.bit_count() - (row & 1) for row in rows)

    def pack(rows):
        return b64encode(b''.join(row.to_bytes(16, 'little') for row in rows)).decode()

    both = count([x & y for x, y in zip(a, b)])
    return dict(frame=f, axes=[u + 1, l + 1], a=pack(a), b=pack(b),
                counts=[count(a), count(b), both, count(a) + count(b) - 2 * both])


def run():
    samples = {n + k for n in [23169, 23297, 23425] for k in (-2, -1, 0, 1, 2)}
    bits = [0] * H
    turns, pics = [], []
    for f in range(1, START + PERIOD + 1):
        advance(bits, f)
        if (f - START) % 512 == 0:
            turns.append(bits.copy())
        if f in samples:
            pics.append(picture(bits, f))

    # Delta^(2^i) = T^(2^i) + I. Compare at a fixed point of the movement.
    layers = []
    for k in (1 << i for i in range(9)):
        diff = [x ^ y for x, y in zip(turns[0], turns[k])]
        first = next((i for i, row in enumerate(diff) if row), None)
        layers.append([k, 512*k, first, sum(row.bit_count() for row in diff)])

    # XOR forward differences at the first right turn. Pascal's rule modulo 2.
    v, terms = turns[:46], []
    for j in range(46):
        if (j & 45) == j:
            first = next((i for i, row in enumerate(v[0]) if row), None)
            terms.append([j, first])
        v = [[x ^ y for x, y in zip(a, b)] for a, b in zip(v, v[1:])]
    data = dict(layers=layers, terms=terms, pics=pics)
    Path(__file__).with_name("data.js").write_text(
        "const turns=" + json.dumps(data, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(layers, terms)
    for pic in pics:
        print(pic["frame"], pic["axes"], pic["counts"])


if __name__ == "__main__":
    run()
