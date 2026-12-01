#!/usr/bin/env python3
"""Draws the app icons (icons/icon-180.png, -192.png, -512.png): the red-and-white
checkerboard on navy with the app name underneath. Rebuild with this script; don't edit the PNGs.
Needs Pillow and a bold sans font that has the letter č, for example:
  python3 scripts/make_icons.py /usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf
"""
import os, sys
from PIL import Image, ImageDraw, ImageFont

NAVY, RED, WHITE = (23, 43, 99), (200, 16, 46), (255, 255, 255)
NAME = "Učitelj"
font_path = sys.argv[1] if len(sys.argv) > 1 else "/Library/Fonts/Arial Bold.ttf"
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "icons")

S = 1024  # draw large, then shrink for smooth edges
img = Image.new("RGB", (S, S), NAVY)
d = ImageDraw.Draw(img)
cell = 104
x0, y0 = (S - 5 * cell) // 2, 150
for r in range(5):
    for c in range(5):
        d.rectangle([x0 + c * cell, y0 + r * cell, x0 + (c + 1) * cell - 1, y0 + (r + 1) * cell - 1],
                    fill=RED if (r + c) % 2 == 0 else WHITE)
font = ImageFont.truetype(font_path, 190)
w = d.textlength(NAME, font=font)
d.text(((S - w) / 2, y0 + 5 * cell + 60), NAME, font=font, fill=WHITE)
for size in (180, 192, 512):
    img.resize((size, size), Image.LANCZOS).save(os.path.join(out, "icon-%d.png" % size), optimize=True)
print("icons written to", os.path.normpath(out))
