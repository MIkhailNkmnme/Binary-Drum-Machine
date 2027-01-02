"""Три состояния, радиус 1. Нужны NumPy и Pillow.

python totalistic.py
python totalistic.py --code 1749 --seed 100110010011001 --steps 729 --scale 2
python totalistic.py --audit
"""
import argparse
import csv
from pathlib import Path

import numpy as np
from PIL import Image

PALETTE = ((248, 247, 242), (25, 49, 75), (217, 119, 6))
CODES = (1635, 993, 600, 1599, 2040, 1749, 588)
SEEDS = ("1", "2", "1001100", "1001001", "10011001", "100110010011001")


def table(code):
    if not 0 <= code < 3**7:
        raise ValueError("Код от 0 до 2186")
    return np.array([code // 3**s % 3 for s in range(7)], dtype=np.uint8)


def evolve(code, steps, seed):
    """Нулевой фон в момент t=0. Возвращает строки от 0 до steps−1."""
    rule = table(code)
    seed = str(seed)
    if not seed or set(seed) - set("012") or steps < 1:
        raise ValueError("Нужно непустое троичное зерно и хотя бы одна строка")
    grid = np.zeros((steps, 2 * steps + len(seed)), dtype=np.uint8)
    grid[0, steps:steps+len(seed)] = list(seed)
    for prev, row in zip(grid, grid[1:]):
        row[1:-1] = rule[prev[:-2] + prev[1:-1] + prev[2:]]
        # За steps−1 переходов зерно не достигает краёв.
        # При f(0) != 0 однородный фон сам меняет цвет.
        row[0] = row[-1] = rule[3 * int(prev[0])]
    return grid


def generate_totalistic_ca(code=1635, steps=729, initial_state=1, scale=1,
                           palette=PALETTE, output=None):
    if scale < 1:
        raise ValueError("Масштаб должен быть положительным целым")
    grid = evolve(code, steps, initial_state)
    img = Image.fromarray(np.asarray(palette, dtype=np.uint8)[grid])
    if scale != 1:
        img = img.resize((img.width * scale, img.height * scale), Image.Resampling.NEAREST)
    path = Path(output or f"ca_code_{code}_steps_{steps}.png")
    img.save(path)
    return path


def audit():
    dual = [code for code in range(2187) if np.all(table(code) + table(code)[::-1] == 2)]
    assert len(dual) == 27 and len([c for c in dual if c % 3 == 0]) == 9
    assert set(CODES) & set(dual) == {1749}
    with open("audit.csv", "w", encoding="utf-8", newline="") as file:
        out = csv.writer(file, lineterminator="\n")
        out.writerow(["code", "seed", "rows", "mirror_rows", "axis_0", "axis_1", "axis_2",
                      "color_dual", "zeros", "ones", "twos"])
        for code in CODES:
            for seed in SEEDS:
                grid = evolve(code, 729, seed)
                mirror = int(np.all(grid == grid[:, ::-1], axis=1).sum())
                if seed == seed[::-1]:
                    assert mirror == 729
                # Независимый расчёт с циклическими границами из исходного примера.
                prev = grid[0]
                rule = table(code)
                for row in grid[1:]:
                    prev = rule[np.roll(prev, 1) + prev + np.roll(prev, -1)]
                    assert np.array_equal(prev, row)
                m = grid.shape[1] // 2
                counts = np.bincount(grid[:, m], minlength=3) if len(seed) % 2 else [""] * 3
                if code == 1635 and seed == "1":
                    assert list(counts) == [129, 96, 504]
                if code == 1749 and seed == seed[::-1] and len(seed) % 2 and seed[len(seed)//2] == "1":
                    assert counts[1] == 729
                out.writerow([code, seed, 729, mirror, *counts, int(code in dual),
                              *np.bincount(grid.ravel(), minlength=3)])
    grid = evolve(588, 730, "1")
    for k in range(7):
        d = 3**k
        t = (d-1)//2
        assert np.all(grid[t, 730-t:731+t] == 1) and np.count_nonzero(grid[t]) == d
        assert np.array_equal(np.flatnonzero(grid[d]), [730-d, 730, 730+d])
    print("OK · 2187 таблиц, 42 опыта по 729 строк, степени тройки до 729")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--code", type=int, default=1635)
    parser.add_argument("--steps", type=int, default=729)
    parser.add_argument("--seed", default="1")
    parser.add_argument("--scale", type=int, default=1)
    parser.add_argument("--output")
    parser.add_argument("--audit", action="store_true")
    args = parser.parse_args()
    if args.audit:
        audit()
    else:
        print(generate_totalistic_ca(args.code, args.steps, args.seed, args.scale, output=args.output))
