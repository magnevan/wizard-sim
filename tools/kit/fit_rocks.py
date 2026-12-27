"""Makes the loose rocks of the generated lands: python tools/kit/fit_rocks.py <folder of source .glb>

The sources are single rocks cut from Meshy sheets that Astra painted (2026-12-27): ledge-a..d, tilted beds that break out of a hillside (160 to 360
triangles), and broken-a, b, c and f, blocks fallen from them (80 to 220), and crag-a..d, what stands alone on open ground (about 450). All their pictures go on one sheet, textures/rocks.png, and their shapes into content/generated/rocks.json, which the
client reads at once (world/kit-rocks.ts): thousands of them lie on a land, so they are laid into a few big meshes and not drawn as pieces of the kit.
A rock is one across its longer side, stands on 0 and is turned as it was painted. why: docs/decisions/code/2026-12-27-painted-rocks.md
"""
import glob
import io
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fit_wilds as fw  # noqa: E402

OUT = os.path.join(fw.OUT, '..', '..')
WIDE = 1024
CELL = {'ledge': 512, 'crag': 512, 'broken': 256}      # the picture's side on the sheet, by kind, the larger first
TONE = np.array([158, 141, 124.0])        # the stone's middle colour, for all: sheets painted apart are one mountain
DIM = {'crag': 0.88}                      # and how much darker a kind is: a crag stands up in the light, and came out pale as chalk
CREASE = 38                               # a crag's faces further apart than this (degrees) meet in an edge; smoothed over, its beds looked like dough


def edged(p, uv, idx):
    """The same faces with each corner's direction taken only from the faces that lie about as its own does."""
    t = idx.reshape(-1, 3)
    face = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    way = face / np.maximum(np.linalg.norm(face, axis=1, keepdims=True), 1e-9)
    _, spot = np.unique(np.round(p, 4), axis=0, return_inverse=True)
    spot, at = spot.ravel(), {}
    for f, tri in enumerate(t):
        for c in tri: at.setdefault(spot[c], []).append(f)
    seen, P, N, U, I = {}, [], [], [], []
    for f, tri in enumerate(t):
        for c in tri:
            near = [g for g in at[spot[c]] if way[g] @ way[f] > np.cos(np.radians(CREASE))]
            n = face[near].sum(0)
            n = np.round(n / max(np.linalg.norm(n), 1e-9), 2)
            key = (c, *n)
            if key not in seen:
                seen[key] = len(P)
                P.append(p[c]); N.append(n); U.append(uv[c])
            I.append(seen[key])
    return np.array(P), np.array(N), np.array(U), np.array(I)


def column(j, bn, i, size):
    a = j['accessors'][i]
    v = j['bufferViews'][a['bufferView']]
    return np.ndarray((a['count'], size), '<f4', bn, v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', 4 * size), 4)).astype(float)


def main(src):
    files, places, y = [], [], 0
    for kind, cell in CELL.items():
        own = sorted(glob.glob(os.path.join(src, f'{kind}-*.glb')))
        places += [(i % (WIDE // cell) * cell, y + i // (WIDE // cell) * cell, cell) for i in range(len(own))]
        files += own
        y += -(-len(own) // (WIDE // cell)) * cell
    sheet, sets = Image.new('RGB', (WIDE, y), tuple(int(c) for c in TONE)), {}
    for f, (left, top, cell) in zip(files, places):
        j, bn = fw.read(f)
        node = next(n for n in j['nodes'] if 'mesh' in n)
        prim = j['meshes'][node['mesh']]['primitives'][0]
        a = prim['attributes']
        pos, nor, uv = column(j, bn, a['POSITION'], 3), column(j, bn, a['NORMAL'], 3), column(j, bn, a['TEXCOORD_0'], 2)
        ia = j['accessors'][prim['indices']]
        iv = j['bufferViews'][ia['bufferView']]
        idx = np.frombuffer(bn, {5123: '<u2', 5125: '<u4'}[ia['componentType']], ia['count'], iv.get('byteOffset', 0) + ia.get('byteOffset', 0))
        r, s, _ = fw.turn(node)
        p, n = (pos * s) @ r.T, (nor / s) @ r.T
        lo, hi = p.min(0), p.max(0)
        p = (p - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]) / max(hi[0] - lo[0], hi[2] - lo[2])
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        if os.path.basename(f).startswith('ledge'):   # a bed's lifted end stands on what lies under it: its underside goes down into the ground, or it hovers
            under = n[:, 1] < -0.2
            p[under, 1] = -0.12
            n[under, 1] = 0
            n[under] /= np.maximum(np.linalg.norm(n[under], axis=1, keepdims=True), 1e-6)
        kind = os.path.basename(f).split('-')[0]
        if kind == 'crag': p, n, uv, idx = edged(p, uv, idx)
        tex = j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']
        v = j['bufferViews'][j['images'][j['textures'][tex]['source']]['bufferView']]
        im = Image.open(io.BytesIO(bytes(bn[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]))).convert('RGB')
        px = np.asarray(im.resize((cell, cell), Image.LANCZOS)).astype(float)
        px *= TONE * DIM.get(kind, 1) / np.median(px.reshape(-1, 3)[px.sum(2).ravel() > 90], axis=0)
        sheet.paste(Image.fromarray(np.clip(px, 0, 255).astype(np.uint8)), (left, top))
        uv = np.clip(uv, 1 / cell, 1 - 1 / cell) * cell
        uv = np.stack([(left + uv[:, 0]) / WIDE, 1 - (top + uv[:, 1]) / y], 1)   # (read like any painted texture, from the bottom up)
        sets.setdefault(kind, []).append({
            'pos': np.round(p, 3).ravel().tolist(), 'nor': np.round(n, 2).ravel().tolist(), 'uv': np.round(uv, 4).ravel().tolist(), 'idx': idx.tolist()})
        print(os.path.basename(f), len(idx) // 3, 'triangles', len(p), 'points')
    sheet.save(os.path.join(OUT, 'textures', 'rocks.png'))
    with open(os.path.join(OUT, 'rocks.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(sets, f, separators=(',', ':'))
        f.write('\n')
    print('sheet', sheet.size)


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    main(sys.argv[1])
