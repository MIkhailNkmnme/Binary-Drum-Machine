#!/usr/bin/env python3
"""Reconstruct the shared XOR scene and measure returns of its independent bands."""

import base64
from concurrent.futures import ProcessPoolExecutor
import hashlib
import json
import math
from pathlib import Path
import struct
import zlib


HERE = Path(__file__).resolve().parent


def load_scene():
    code = (HERE / 'scene-url.txt').read_text().strip().split('#romb=', 1)[1]
    return json.loads(base64.urlsafe_b64decode(code + '=' * (-len(code) % 4)))


def vertices(depth, level):
    """Preserve the live renderer's order, including when tiles overlap."""
    tiles = [(depth - 1, 0, depth)]
    for _ in range(level):
        children = []
        for center, top, height in tiles:
            half = height // 2
            children.extend(((center, top, half), (center - half, top + half, half),
                             (center + half, top + half, half)))
        tiles = children
    height = depth >> level
    bands = [[] for _ in range(1 << level)]
    for center, top, _ in tiles:
        bands[top // height].append(center)
    return height, bands


def initial_row(row, anchor):
    bits = occupied = 0
    for k in range(row + 1):
        cell = 1 << (anchor - row + 2 * k)
        occupied |= cell
        if k & row == k:
            bits |= cell
    return bits, occupied


def reflected_column(start, anchor, top, elapsed):
    if not top:
        return start
    left = anchor - top
    direction = 1 if start < anchor else -1
    position = (start - left + elapsed * direction) % (4 * top)
    return left + min(position, 4 * top - position)


def visible_period(starts, anchor, top):
    """The left boundary counts one unfolded phase at a time over its orbit."""
    if not top:
        return 1
    period = 4 * top
    phases = sorted(((start - anchor + top) * (1 if start < anchor else -1)) % period for start in starts)
    gaps = [second - first for first, second in zip(phases, phases[1:])] + [period + phases[0] - phases[-1]]
    prefix = [0] * len(gaps)
    for i in range(1, len(gaps)):
        j = prefix[i - 1]
        while j and gaps[i] != gaps[j]:
            j = prefix[j - 1]
        prefix[i] = j + int(gaps[i] == gaps[j])
    length = len(gaps) - prefix[-1]
    return sum(gaps[:length]) if len(gaps) % length == 0 else period


class Band:
    def __init__(self, depth, height, k, starts):
        self.anchor = depth - 1
        self.height = height
        self.top = k * height
        self.starts = starts
        self.period = 4 * self.top if self.top else 1
        initial = [initial_row(self.top + r, self.anchor) for r in range(height)]
        self.bits, self.occupied = map(list, zip(*initial))
        self.masks = {}
        self.row_masks = [(4 ** (r + 1) - 1) // 3 for r in range(height)]

    def masks_at(self, center):
        if center not in self.masks:
            self.masks[center] = tuple(mask << (center - r) for r, mask in enumerate(self.row_masks))
        return self.masks[center]

    def centers_at(self, elapsed):
        return tuple(reflected_column(start, self.anchor, self.top, elapsed) for start in self.starts)

    def step(self, centers, track_occupancy=False):
        if not self.top:
            return
        bits, occupied, height = self.bits, self.occupied, self.height
        for center in centers:
            masks = self.masks_at(center)
            if track_occupancy:
                bits[0] |= masks[0] & ~occupied[0]
                occupied[0] |= masks[0]
            # The core substitutes one at this tile's apex while forming row 1.
            parents = masks[0]
            for r in range(1, height):
                bits[r] ^= (parents << 1) ^ (parents >> 1)
                parents = bits[r] & masks[r]
                if track_occupancy:
                    occupied[r] |= masks[r]


def orbit_difference(values, apexes, masks, apex_neighbors=None):
    """Apply the full orbit minus identity to a window of rows over GF(2)."""
    after = values.copy()
    rows = tuple(enumerate(masks, start=1))
    if apex_neighbors is None:
        for apex in apexes:
            for row, mask in rows:
                parents = after[row - 1] & mask[apex]
                after[row] ^= (parents << 1) ^ (parents >> 1)
    else:
        for apex in apexes:
            after[0] ^= apex_neighbors[apex]
            for row, mask in rows:
                parents = after[row - 1] & mask[apex]
                after[row] ^= (parents << 1) ^ (parents >> 1)
    return [new ^ old for new, old in zip(after, values, strict=True)]


def return_multiplier(args):
    depth, height, k, starts = args
    if k == 0 or height <= 2:
        return 1, None

    band = Band(depth, height, k, starts)
    left = band.anchor - band.top
    right = band.anchor + band.top
    apexes = [apex - left for step in range(1, band.period + 1) for apex in band.centers_at(step)]
    apex_neighbors = [(1 << (apex - 1)) | (1 << (apex + 1)) for apex in range(left, right + 1)]
    masks = [[mask << (apex - row) for apex in range(left, right + 1)]
             for row, mask in enumerate(band.row_masks[:-1])]

    # Each apex is visited an even number of times in one orbit. The orbit
    # difference D advances by at least two rows, so D**(height // 2) vanishes.
    # For a power-of-two orbit count q, the change in state is D**q applied
    # to the initial state. The first nonzero row certifies that q is too small.
    power = height // 4
    while power:
        full_width = height - 2 * power
        width = 1 if k.bit_count() == 1 else min(4, full_width)
        while True:
            change = orbit_difference(band.bits[1:width + 2], apexes, masks[1:width + 1], apex_neighbors)
            assert not change[0]
            difference = change[1:]
            for row in range(2, 2 * power, 2):
                if not any(difference):
                    break
                change = orbit_difference(difference + [0, 0], apexes, masks[row:row + width + 1])
                assert not any(change[:2])
                difference = change[2:]
            witness = next((index for index, value in enumerate(difference, 2 * power) if value), None)
            if witness is not None:
                return 2 * power, witness
            if width == full_width:
                break
            width = min(2 * width, full_width)
        power //= 2
    return 1, None


def scene_frame(depth, level, frame):
    height, starts = vertices(depth, level)
    for k, group in enumerate(starts):
        band = Band(depth, height, k, group)
        for elapsed in range(1, frame):
            band.step(band.centers_at(elapsed), track_occupancy=True)
        yield band


def rgb(color):
    return bytes.fromhex(color.removeprefix('#'))


def png_chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data))


def write_frame(scene):
    settings = scene['settings']
    depth, level, frame = settings['rows'] // 2, settings['fractalLevel'], scene['frame']
    width = 2 * depth - 1
    palette = [rgb(color) for color in settings['bitPalette']]
    inverted = [bytes(255 ^ channel for channel in color) for color in palette]
    raster, counts = bytearray(), []
    state_hash = hashlib.sha256()
    fingerprint = 2166136261
    for k, band in enumerate(scene_frame(depth, level, frame)):
        inks = inverted if settings['alternateFractalTiers'] and k & 1 else palette
        zeros = ones = 0
        for bits, occupied in zip(band.bits, band.occupied):
            zeros += occupied.bit_count() - bits.bit_count()
            ones += bits.bit_count()
            line = bytearray(width * 3)
            raw = bytearray(b'\xff' * width)
            remaining = occupied
            while remaining:
                cell = remaining & -remaining
                column = cell.bit_length() - 1
                bit = int(bool(bits & cell))
                line[3 * column:3 * column + 3] = inks[bit]
                raw[column] = bit
                remaining ^= cell
            state_hash.update(raw)
            for byte in raw:
                fingerprint = ((fingerprint ^ byte) * 16777619) & 0xffffffff
            raster.extend(b'\0' + line)
        counts.append({'band': k, 'zeros': zeros, 'ones': ones,
                       'centers': band.centers_at(frame - 1)})
    png = b'\x89PNG\r\n\x1a\n' + png_chunk(b'IHDR', struct.pack('>IIBBBBB', width, depth, 8, 2, 0, 0, 0))
    png += png_chunk(b'IDAT', zlib.compress(raster, 9)) + png_chunk(b'IEND', b'')
    (HERE / f'frame-{frame:04}.png').write_bytes(png)
    return {'width': width, 'height': depth, 'frame': frame, 'level': level, 'counts': counts,
            'fieldFnv1a32': f'{fingerprint:08x}',
            'fieldSha256': state_hash.hexdigest(), 'pngSha256': hashlib.sha256(png).hexdigest()}


def periods(depth, scene_level):
    levels = []
    with ProcessPoolExecutor(max_workers=4) as workers:
        for level in range(1, min(10, depth.bit_length() - 1) + 1):
            height, rows = vertices(depth, level)
            motion = 4 * height * math.lcm(*range(1, 1 << level))
            witness_band = 1 << (level - 1)
            measured = range(1, len(rows)) if level == scene_level else (witness_band,)
            measured = tuple(measured) if height > 2 else ()
            work = ((depth, height, k, rows[k]) for k in measured)
            bit_returns = dict(zip(measured, workers.map(return_multiplier, work), strict=True))
            band_results = []
            maximum = max(1, height // 2)
            for k, starts in enumerate(rows):
                multiplier, witness = bit_returns.get(k, (1 if not k or height <= 2 else None, None))
                band_results.append({'band': k, 'top': k * height, 'tiles': len(starts),
                                     'motionPeriod': 4 * k * height if k else 1,
                                     'visiblePeriod': visible_period(starts, depth - 1, k * height),
                                     'bitReturnMultiplier': multiplier, 'witnessRow': witness,
                                     'bitReturnUpperBound': maximum if k else 1})
            # Every joint period is a multiple of the motion period and a divisor
            # of that period times maximum. The witness band has the largest
            # power of two in its motion period, so its bit return closes the gap.
            joint = math.lcm(motion, *(row['motionPeriod'] * row['bitReturnMultiplier']
                                      for row in band_results if row['bitReturnMultiplier'] is not None))
            assert joint == motion * maximum
            levels.append({'level': level, 'tileHeight': height, 'tiles': 3 ** level, 'motionPeriod': str(motion),
                           'visibleMotionPeriod': str(math.lcm(*(row['visiblePeriod'] for row in band_results))),
                           'jointPeriod': str(joint), 'witnessBand': witness_band, 'bands': band_results})
            print(f"Уровень {level}: точный совместный период; измерено {len(measured)} отдельных ярусов", flush=True)
    return levels


def main():
    scene = load_scene()
    frame = write_frame(scene)
    result = {'sceneFrame': frame, 'levels': periods(scene['settings']['rows'] // 2, frame['level'])}
    (HERE / 'data.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    main()
