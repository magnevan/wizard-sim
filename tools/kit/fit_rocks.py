"""Makes the loose rocks of the generated lands: python tools/kit/fit_rocks.py <folder of source .glb> [rocks-chalk | rocks-river | rocks-wood]

The sources are single rocks cut from Meshy sheets that Astra painted (2026-12-27): ledge-a..d, tilted beds that break out of a hillside (160 to 360
triangles), and broken-a, b, c and f, blocks fallen from them (80 to 220), and crag-a..d, what stands alone on open ground (about 450). All their pictures go on one sheet, textures/rocks.png, and their shapes into content/generated/rocks.json, which the
client reads at once (world/kit-rocks.ts): thousands of them lie on a land, so they are laid into a few big meshes and not drawn as pieces of the kit.
`rocks-chalk` makes the chalk hills' own (textures/rocks-chalk.png, rocks-chalk.json): crag-a..d and the blocks broken-a..f, no ledges.
`rocks-river` makes the green country's (textures/rocks-river.png, rocks-river.json): only broken-a..f, rounded stones for its shores, and pebble-a..f, the same at 44 triangles, for the thousands at the feet of its earth steps.
`rocks-wood` makes the green country's cliffs (textures/rocks-wood.png, rocks-wood.json): only crag-a..d, mossy on top.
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
CELL = {'ledge': 512, 'crag': 512, 'broken': 256, 'pebble': 256}      # the picture's side on the sheet, by kind, the larger first
TONES = {'rocks': (158, 141, 124), 'rocks-chalk': (226, 212, 184), 'rocks-river': (136, 126, 108), 'rocks-wood': (94, 95, 87)}   # each land's stone, its middle colour, for all: sheets painted apart are one mountain
DIM = {'rocks': {'crag': 0.88}, 'rocks-chalk': {'broken': 0.84}, 'rocks-river': {}, 'rocks-wood': {}}   # and how much darker a kind is: the pass's crags came out pale as chalk, and chalk's blocks whiter than its cliffs
SOFT = {'rocks-river': 0.35, 'rocks-wood': 0.6}              # how much is kept of what is lighter than a stone's middle tone: the round pale spots of lichen looked stamped on
MOSS = {'rocks-wood': (94, 100, 44)}     # what the moss's middle colour is brought to: Meshy's comes out acid
CREASE = 38                               # a crag's faces further apart than this (degrees) meet in an edge; smoothed over, its beds looked like dough


def unpitted(p, uv, idx, im):
    """The same rock without its few big flints, each at the bottom of a pit: on a cliff, drawn several times as large, they looked like windows."""
    _, spot = np.unique(np.round(p, 4), axis=0, return_inverse=True)
    spot, t, px = spot.ravel(), idx.reshape(-1, 3), np.asarray(im).astype(float).sum(2)
    look = lambda u: px[np.clip((u[..., 1] * px.shape[0]).astype(int), 0, px.shape[0] - 1), np.clip((u[..., 0] * px.shape[1]).astype(int), 0, px.shape[1] - 1)]
    mix = np.random.default_rng(1).dirichlet((1, 1, 1), 40)
    dark = (look(np.einsum('kc,tcx->tkx', mix, uv[t])) < 0.55 * np.median(px)).mean(1) > 0.25
    pit = np.isin(spot, spot[t[dark]])
    p, uv = p.copy(), uv.copy()
    beside = {}
    for tri in t:
        for a in tri:
            for b in tri: beside.setdefault(spot[a], set()).add(spot[b])
    first = {k: i for i, k in reversed(list(enumerate(spot)))}
    for _ in range(12):   # (a pit's floor is drawn out until it lies level with the rock round it)
        at = {k: np.mean([p[first[b]] for b in beside[k] if b != k], 0) for k in set(spot[pit])}
        for i in np.flatnonzero(pit): p[i] = at[spot[i]]
    plain = t[(~dark) & (np.abs(look(uv[t].mean(1)) - np.median(px)) < 25)][0]
    P, U = [p], [uv]
    I, n = [], len(p)
    for tri, d in zip(t, dark):
        if d:
            P.append(p[tri]); U.append(uv[plain]); I += [n, n + 1, n + 2]; n += 3
        else: I += list(tri)
    return np.concatenate(P), np.concatenate(U), np.array(I)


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


def picture(j, bn):
    tex = j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']
    v = j['bufferViews'][j['images'][j['textures'][tex]['source']]['bufferView']]
    return Image.open(io.BytesIO(bytes(bn[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]))).convert('RGB')


def main(src, name='rocks'):
    TONE = np.array(TONES[name], float)
    files, places, y = [], [], 0
    for kind, cell in CELL.items():
        own, pics, seen = sorted(glob.glob(os.path.join(src, f'{kind}-*.glb'))), [], []
        if kind == 'pebble':   # (the lighter shape of a block, with that block's picture)
            places += [places[files.index(f.replace('pebble-', 'broken-'))] for f in own]
            files += own
            continue
        for f in own:   # (rocks cut from one Meshy sheet share its picture: it is laid once, twice as wide)
            small = np.asarray(picture(*fw.read(f)).resize((64, 64), Image.BOX)).astype(int)
            k = next((i for i, p in enumerate(pics) if np.abs(p - small).mean() < 2), len(pics))
            if k == len(pics): pics.append(small)
            seen.append(k)
        if len(pics) * 4 <= len(own) and cell * 2 <= WIDE: cell *= 2
        places += [(k % (WIDE // cell) * cell, y + k // (WIDE // cell) * cell, cell) for k in seen]
        files += own
        y += -(-len(pics) // (WIDE // cell)) * cell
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
        if name == 'rocks-chalk' and f.endswith('crag-c.glb'): p, uv, idx = unpitted(p, uv, idx, picture(j, bn))
        if kind == 'crag': p, n, uv, idx = edged(p, uv, idx)
        im = picture(j, bn)
        px = np.asarray(im.resize((cell, cell), Image.LANCZOS)).astype(float)
        moss = np.clip(((px[..., :2].min(2) - px[..., 2]) / np.maximum(px.max(2), 1) - 0.3) / 0.2, 0, 1)[..., None] if name in MOSS else np.zeros((cell, cell, 1))
        px *= TONE * DIM[name].get(kind, 1) / np.median(px.reshape(-1, 3)[(px.sum(2).ravel() > 90) & (moss.ravel() < 0.1)], axis=0)
        if name in SOFT:
            lum, mid = px.sum(2, keepdims=True), TONE.sum() * DIM[name].get(kind, 1) * 1.08
            px *= np.where(lum > mid, (mid + (lum - mid) * SOFT[name]) / np.maximum(lum, 1), 1)
        if (moss > 0.9).any(): px += moss * (px * np.array(MOSS[name]) / np.median(px[moss[..., 0] > 0.9], axis=0) - px)
        sheet.paste(Image.fromarray(np.clip(px, 0, 255).astype(np.uint8)), (left, top))
        uv = np.clip(uv, 1 / cell, 1 - 1 / cell) * cell
        uv = np.stack([(left + uv[:, 0]) / WIDE, 1 - (top + uv[:, 1]) / y], 1)   # (read like any painted texture, from the bottom up)
        sets.setdefault(kind, []).append({
            'pos': np.round(p, 3).ravel().tolist(), 'nor': np.round(n, 2).ravel().tolist(), 'uv': np.round(uv, 4).ravel().tolist(), 'idx': idx.tolist()})
        print(os.path.basename(f), len(idx) // 3, 'triangles', len(p), 'points')
    sheet.save(os.path.join(OUT, 'textures', f'{name}.png'))
    with open(os.path.join(OUT, f'{name}.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(sets, f, separators=(',', ':'))
        f.write('\n')
    print('sheet', sheet.size)


if __name__ == '__main__':
    if len(sys.argv) not in (2, 3): sys.exit(__doc__)
    main(*sys.argv[1:])
