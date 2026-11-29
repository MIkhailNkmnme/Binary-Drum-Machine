#!/usr/bin/env python3
"""Build the closing title from the last native RGBA state."""

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

NATIVE = (1023, 516)
OUTPUT = (4096, 2160)
TITLE = "1001100.online"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("rgba", type=Path)
    parser.add_argument("png", type=Path)
    parser.add_argument("--font", default="/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf")
    args = parser.parse_args()

    width, height = NATIVE
    size = width * height * 4
    with args.rgba.open("rb") as raw:
        raw.seek(-size, 2)
        last = Image.frombytes("RGBA", NATIVE, raw.read(size))
    artwork = last.resize((4 * width, 4 * height), Image.Resampling.NEAREST)
    video = Image.new("RGB", OUTPUT, "#0b1620")
    video.paste(artwork, (2, 48), artwork.getchannel("A"))
    draw = ImageDraw.Draw(video)
    font = ImageFont.truetype(args.font, 340)
    left, top, right, bottom = draw.textbbox((0, 0), TITLE, font=font, stroke_width=12)
    x = (OUTPUT[0] - right - left) // 2
    y = (OUTPUT[1] - bottom - top) // 2
    draw.text((x, y), TITLE, fill="#f3f9fd", font=font, stroke_width=12, stroke_fill="#081018")
    video.save(args.png)


if __name__ == "__main__":
    main()
