#!/usr/bin/env python3
"""Spread a one-row Codex sheet out before it goes to Meshy, so its objects come back as separate parts.

  respace.py <sheet.png> <out.png> [--gap 0.6] [--expect N]

Meshy fuses objects drawn close together into one mesh (the pipe and triage sheets, 2026-11-26/27).
The rule is a gap of about half an object's width. Codex often draws tighter, so this finds each object
as a connected shape that differs from the plain background, and lays them out again on that background
with `gap` times the widest object's width between them, with every object's bottom on one ground line (half a gap
above the new picture's bottom edge). Shapes smaller than 0.2% of the picture count as specks and are
dropped; it prints each one it drops, and with `--expect` it stops unless it finds exactly that many
objects, so pass it every time.

Needs Pillow, numpy and scipy.
"""
import sys
from PIL import Image
import numpy as np


def main(a):
    src, dst = a[0], a[1]
    gap = float(a[a.index("--gap") + 1]) if "--gap" in a else 0.6
    expect = int(a[a.index("--expect") + 1]) if "--expect" in a else None
    im = Image.open(src).convert("RGB")
    px = np.asarray(im).astype(int)
    h, w, _ = px.shape
    # The background is the median colour of the outer border.
    border = np.concatenate([px[0], px[-1], px[:, 0], px[:, -1]])
    bg = np.median(border, axis=0)
    diff = np.abs(px - bg).sum(axis=2) > 36
    # Each object is a connected shape on the mask (closed a little so a rope or a gap in a rack holds).
    from scipy import ndimage
    mask = ndimage.binary_closing(diff, iterations=3)
    labels, n = ndimage.label(mask)
    sizes = ndimage.sum(mask, labels, range(1, n + 1))
    keep = [i + 1 for i, sz in enumerate(sizes) if sz > h * w * 0.002]
    dropped = [(i + 1, int(sz)) for i, sz in enumerate(sizes) if sz <= h * w * 0.002 and sz > 50]
    for i, sz in dropped:
        ys, xs = np.nonzero(labels == i)
        print(f"dropped a {sz} px speck at x {xs.min()}-{xs.max()}, y {ys.min()}-{ys.max()}", file=sys.stderr)
    boxes = ndimage.find_objects(labels)
    objs = sorted(keep, key=lambda k: boxes[k - 1][1].start)
    if expect is not None and len(objs) != expect:
        sys.exit(f"found {len(objs)} objects, expected {expect}")
    fill = np.array(bg, dtype=np.uint8)
    pieces = []
    for k in objs:
        ys, xs = boxes[k - 1]
        own = ndimage.binary_dilation(labels == k, iterations=4)[ys, xs]
        crop = np.asarray(im)[ys, xs].copy()
        crop[~own] = fill            # blank out any neighbour reaching into this box
        pieces.append(Image.fromarray(crop))
    space = int(gap * max(p.width for p in pieces))
    H = max(p.height for p in pieces) + space
    W = sum(p.width for p in pieces) + space * (len(pieces) + 1)
    out = Image.new("RGB", (W, H), tuple(int(c) for c in bg))
    x = space
    for p in pieces:            # all on one ground line
        out.paste(p, (x, H - space // 2 - p.height)); x += p.width + space
    out.save(dst)
    print(f"{len(pieces)} objects, gap {space}px, {W}x{H} -> {dst}")


if __name__ == "__main__":
    main(sys.argv[1:])
