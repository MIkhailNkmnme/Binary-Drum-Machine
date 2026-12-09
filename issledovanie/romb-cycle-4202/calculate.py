#!/usr/bin/env python3
"""First repeat of the saved horizontal XOR scene and the general formula."""

import argparse
import json
from pathlib import Path


def cycle_formula(n, width=None):
    if n < 2 or n % 2:
        raise ValueError("N must be a positive even integer.")
    if width is None:
        width = 2 * n - 1
    if width < 2 * n - 1 or width % 2 == 0:
        raise ValueError("The formula requires odd W >= 2N - 1.")

    travel = width - n + 1
    route_period = 4 * travel
    laps = 1 << (n // 2 - 1).bit_length()
    start = travel + 1
    period = route_period * laps
    return {
        "n": n, "width": width, "height": n - 1,
        "routePeriod": route_period, "routeLaps": laps,
        "cycleStart": start, "cycleReturn": start + period, "period": period,
    }


def calculate(scene):
    settings = scene["settings"]
    disabled = (
        "wrap", "reverseAtContact", "bounceAtContact", "bounceInsideAtContact",
        "triangleOnly", "alternateXor", "fractalUpper", "fractalLower", "apexPaint",
        "vertexAntistep", "vertexBothSides",
    )
    if (
        scene["version"] != 2
        or scene["routes"] != [[[0, False]]] * 5
        or settings["horizontalMotion"] != "pendulum"
        or settings["verticalMotion"] != "off"
        or settings["halves"]["x"] != "together"
        or settings["buildMode"] != "xor"
        or not settings["singleMiddleRow"]
        or not settings["lowerPairXor"]
        or settings["vertexRoute"] != "ordinary"
        or settings["fractalDownMode"] != "off"
        or settings["selectedAssembly"]
        or any(settings[name] for name in disabled)
    ):
        raise ValueError("This calculation requires the fixed XOR scene with one middle row.")

    n = settings["rows"]
    height = n - 1
    width = settings["factor"] * n - int(settings["widthSubtractOne"])
    depth = n // 2
    left_limit, right_limit = depth - 1, width - depth
    center = (width - 1) // 2
    if n % 2 or depth < 2 or right_limit <= left_limit:
        raise ValueError("The two branches need a nonempty interval of full rhombs.")

    occupied, ones = [0] * height, [0] * height
    columns, directions = [center, center], [1, -1]
    frame, last_column = 0, center
    states, seen, seen_routes = [], {}, {}
    repeat = route_repeat = None
    last_frame = scene["frame"]

    while repeat is None or frame <= max(last_frame + repeat[1] - repeat[0], 2 * repeat[1]):
        route = (frame == 0, frame % 2, last_column, tuple(columns), tuple(directions))
        state = (route, tuple(occupied), tuple(ones))
        if route_repeat is None and route in seen_routes:
            route_repeat = (seen_routes[route], frame)
        if repeat is None and state in seen:
            repeat = (seen[state], frame)
        seen_routes.setdefault(route, frame)
        seen.setdefault(state, frame)
        states.append(state)

        branch = frame % 2
        if frame:
            next_column = columns[branch] + directions[branch]
            if not left_limit <= next_column <= right_limit:
                directions[branch] *= -1
            columns[branch] += directions[branch]
        last_column = columns[branch]
        apex = 1 << last_column
        occupied[0] |= apex
        ones[0] |= apex
        for row in range(1, height):
            radius = min(row, height - 1 - row)
            written = sum(1 << col for col in range(last_column - radius, last_column + radius + 1, 2))
            parent = ones[row - 1]
            ones[row] ^= ((parent << 1) ^ (parent >> 1)) & written
            occupied[row] |= written
        frame += 1

    start, returned = repeat
    period = returned - start
    if width >= 2 * n - 1 and width % 2:
        formula = cycle_formula(n, width)
        if (start, period) != (formula["cycleStart"], formula["period"]):
            raise RuntimeError("The scan disagrees with the cycle formula.")
    laps, remainder = divmod(last_frame - start, period)
    equivalent = start + remainder
    if states[equivalent] != states[last_frame] or any(a != b for a, b in zip(states[start:], states[returned:])):
        raise RuntimeError("Repeated states did not match on replay.")

    def snapshot(at):
        route, written, bits = states[at]
        rows = [
            "".join(str((row >> col) & 1) if (mask >> col) & 1 else "." for col in range(width))
            for mask, row in zip(written, bits)
        ]
        return {
            "frame": at, "nextBranch": route[1], "lastColumn": route[2],
            "columns": route[3], "directions": route[4], "rows": rows,
        }

    return {
        "width": width, "height": height, "centerLimits": [left_limit, right_limit],
        "routeStart": route_repeat[0], "routeReturn": route_repeat[1],
        "routePeriod": route_repeat[1] - route_repeat[0],
        "cycleStart": start, "cycleReturn": returned, "period": period,
        "uniqueStatesBeforeFirstRepeat": returned, "lastVerifiedFrame": len(states) - 1,
        "sourceFrame": last_frame, "equivalentFrame": equivalent, "completePeriods": laps,
        "snapshots": [snapshot(at) for at in (start, returned, equivalent, last_frame, last_frame + period)],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--size", type=int, help="even N for the formula")
    parser.add_argument("--width", type=int, help="odd W; defaults to 2N - 1")
    args = parser.parse_args()
    if args.size is None:
        if args.width is not None:
            parser.error("--width requires --size")
        scene_path = Path(__file__).with_name("scene.json")
        result = calculate(json.loads(scene_path.read_text(encoding="utf-8")))
    else:
        try:
            result = cycle_formula(args.size, args.width)
        except ValueError as error:
            parser.error(str(error))
    print(json.dumps(result, indent=2))
