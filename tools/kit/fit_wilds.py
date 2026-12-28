"""Fits the wilds' camp, grave and village models into the kit: python tools/kit/fit_wilds.py <folder of source .glb>

The sources are small models cut from Meshy sheets (2026-12-26; those that aren't in the folder are left as they are), each a unit or two large and off its sheet's
middle. Each is turned, scaled to its size in the game (u; 1 u is 0.6 m), centred, and set with its foot on the ground;
its front looks toward +z. Plain numpy, no Blender: positions and normals change, the textures only where LIGHTER says so.
"""
import io
import json
import math
import os
import struct
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import big_models  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'game', 'content', 'generated', 'meshy', 'kit')
# name in the kit: (source, turn about the upright in degrees, the measure that is given ('y' height, 'x' width), u)
FIT = {
    'goblin-tent': ('goblin-tent', 0, 'y', 5.4), 'cult-tent': ('cult-tent', 0, 'y', 5.0),
    'headstone-round': ('headstone-round', 0, 'y', 1.9), 'headstone-broken': ('headstone-broken', 0, 'y', 1.5), 'headstone-cross': ('headstone-cross', 0, 'y', 2.1),
    'open-grave': ('open-grave', 0, 'z', 4.0), 'sun-banner': ('sun-banner', 0, 'y', 5.0), 'tripod': ('tripod', 0, 'y', 4.6),
    'woodland-hut': ('woodland-hut', 0, 'x', 11.0), 'loot-cart': ('loot-cart', 0, 'x', 5.4),
    'farmhouse': ('farmhouse', 0, 'x', 13.0), 'barn': ('barn', 0, 'z', 15.0), 'inn': ('inn', 0, 'x', 14.0), 'townhouse': ('townhouse', 0, 'y', 14.0),
    'lamp-post': ('lamp-post', -34, 'y', 4.6), 'draw-well': ('draw-well', 0, 'y', 4.8), 'rail-fence': ('rail-fence', None, 'x', 4.2), 'cabbage-bed': ('cabbage-bed', None, 'x', 4.8),
    'earth-heap-big': ('earth-heap-big', 0, 'x', 4.0), 'earth-heap-small': ('earth-heap-small', 0, 'x', 3.6), 'leaning-stakes': ('leaning-stakes', None, 'x', 3.6),
    'iron-street-lamp': ('iron-street-lamp', 0, 'y', 5.6), 'great-lantern': ('great-lantern', 0, 'y', 3.2), 'dead-lanterns': ('dead-lanterns', 0, 'x', 3.0), 'lamplighter-ladder': ('lamplighter-ladder', 0, 'y', 4.6),
    'feast-table': ('feast-table', 0, 'x', 4.6), 'planks': ('planks', 0, 'x', 4.0), 'sawmill': ('sawmill', None, 'x', 8.6), 'signpost': ('signpost', 0, 'y', 4.2),
    'lookout': ('lookout', 0, 'y', 9.0), 'door-palisade': ('door-palisade', 0, 'x', 6.8), 'camp-gate': ('camp-gate', 0, 'x', 6.2), 'cage-cart': ('cage-cart', 0, 'y', 6.0), 'sledge': ('sledge', 0, 'x', 4.8),
    'loot-cart-small': ('loot-cart-small', 0, 'x', 5.0), 'cauldron': ('cauldron', 0, 'y', 4.6), 'goblin-kitchen': ('goblin-kitchen', 0, 'x', 3.6), 'barricade-heap': ('barricade-heap', 0, 'x', 4.4),
    'standing-torch': ('standing-torch', 0, 'y', 3.6), 'lean-to': ('lean-to', None, 'x', 5.0), 'barge-hall': ('barge-hall', None, 'x', 8.0), 'chair-throne': ('chair-throne', 0, 'x', 3.4), 'stump-forge': ('stump-forge', 0, 'x', 4.6),
    'stone-doorway': ('stone-doorway', None, 'y', 5.4), 'slab-coffin': ('slab-coffin', 0, 'z', 4.6), 'green-lamp': ('green-lamp', 0, 'y', 5.0), 'skull-pole': ('skull-pole', 0, 'y', 3.8),
    'gate-post': ('gate-post', 0, 'y', 4.4), 'toll-bar': ('toll-bar', None, 'y', 1.7),
    'stone-tomb': ('stone-tomb', None, 'x', 4.4), 'stew-table': ('stew-table', 0, 'x', 4.2), 'lantern-cart': ('lantern-cart', None, 'x', 4.8),
    'cover-wagon': ('cover-wagon', 0, 'y', 5.4),
    'tree-old': ('graspa', 0, 'x', 17.0), 'tree-old-split': ('graspb', 0, 'x', 16.0), 'root-heave': ('rootheave', 0, 'x', 13.0), 'root-rock': ('rootrock', 0, 'x', 6.5),
    'tree-tall': ('talltree', 0, 'x', 6.4), 'root-arch': ('rootarch', 0, 'x', 15.0), 'hollow-log': ('oldlog', None, 'x', 9.0),
}
ON_FOOT = {'lamp-post', 'iron-street-lamp', 'green-lamp'}   # set with the foot of its post on the middle, not its whole width
THIN = {'lamp-post': 0.8}   # drawn slimmer than it came, by this much across
LIGHTER = {'townhouse': 0.68, 'woodland-hut': 0.72, 'stew-table': 0.85, 'stone-tomb': lambda im: greyer(im)}   # its painted darks lifted (a gamma): the shaded side of a dark roof is black at dusk
# grown into the ground: how far the model's foot is sunk under the floor (u), and how much lower its roots lie, from [u, u] out from the
# trunk, than they came, so that a wizard stands over them. Where they go in is written to ROOTS for the ground (kit-ground.ts, tess_layout.py)
SUNK = {'tree-old': (1.15, 0.6, 2.6, 5.0), 'tree-old-split': (0.42, 0.75, 3.0, 5.0), 'tree-tall': (0.6, 0.4, 0.9, 2.2), 'root-heave': (0.14, 0.72, 0, 0.1), 'root-rock': (0.3, 1, 0, 1)}
ROOTS = os.path.join(os.path.dirname(OUT), '..', '..', '..', 'packages', 'client', 'src', 'world', 'root-feet.json')
TALL = 26.0   # u: an old tree's trunk is drawn out to this, past the top of the picture
FLOOR = {'open-grave': 0.14}   # its dark floor, level at 0.02 u, is raised to this and drawn out under the earth round it: the drawn ground may miss its own height by half as much, and showed
BAR = 9.0   # u: the toll bar's length, its plain wood drawn out, the stone at its end left as it is


def read(path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), bytearray(b[20 + n + 8:])


def write(path, j, bn):
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    bn = bytes(bn) + b'\0' * (-len(bn) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(bn)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(bn), b'BIN\0') + bn)


def turn(node):
    x, y, z, w = node.get('rotation', [0, 0, 0, 1])
    r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    return r, np.array(node.get('scale', [1, 1, 1]), float), np.array(node.get('translation', [0, 0, 0]), float)


def column(j, bn, a):
    acc, v = j['accessors'][a], j['bufferViews'][j['accessors'][a]['bufferView']]
    o, st = v.get('byteOffset', 0) + acc.get('byteOffset', 0), v.get('byteStride', 12)
    return np.ndarray((acc['count'], 3), '<f4', bn, o, (st, 4))


def earthy(im):
    """The picture with its red toadstools turned to rust and tan, and its blue stones to the road's warm grey."""
    a = np.asarray(im, float) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    lum = a @ [0.3, 0.59, 0.11]
    red = np.clip((r - 1.75 * g) / 0.12, 0, 1) * np.clip((r - 0.4) / 0.15, 0, 1)
    blue = np.clip((b - 0.97 * r) / 0.05, 0, 1) * np.clip((lum - 0.12) / 0.1, 0, 1)
    out = a * (1 - red[..., None]) + (lum[..., None] * [1.42, 0.92, 0.5] + [0.06, 0.03, 0.0]) * red[..., None]
    out = out * (1 - blue[..., None]) + lum[..., None] * [1.08, 1.0, 0.88] * blue[..., None]
    return Image.fromarray((np.clip(out, 0, 1) * 255).round().astype('uint8'))


def greyer(im):
    """The tomb's brown stone brought to the headstones' lighter, cooler grey; its moss keeps its green."""
    a = np.asarray(im, float) / 255
    lum = a @ [0.3, 0.59, 0.11]
    moss = np.clip((a[..., 1] - 1.35 * a[..., 2]) / 0.1, 0, 1)[..., None]
    grey = lum[..., None] ** 0.72 * [0.98, 1.0, 1.0]
    return Image.fromarray((np.clip(grey * (1 - moss) + a ** 0.8 * moss, 0, 1) * 255).round().astype('uint8'))


def lighter(j, bn, gamma):
    """The model's bytes with its colour picture's darks lifted, or changed by a function."""
    tex = j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']
    v = j['bufferViews'][j['images'][j['textures'][tex]['source']]['bufferView']]
    at, old = v.get('byteOffset', 0), v['byteLength']
    im = Image.open(io.BytesIO(bytes(bn[at:at + old]))).convert('RGB')
    im = gamma(im) if callable(gamma) else im.point([round(255 * (c / 255) ** gamma) for c in range(256)] * 3)
    out = io.BytesIO()
    im.save(out, 'JPEG', quality=90)
    new = out.getvalue()
    room = len(new) + -len(new) % 4 - (old + -old % 4)
    for w in j['bufferViews']:
        if w.get('byteOffset', 0) > at: w['byteOffset'] += room
    end = at + old + -old % 4
    v['byteLength'] = len(new)
    j['buffers'][0]['byteLength'] = len(bn) + room
    return bn[:at] + new + b'\0' * (-len(new) % 4) + bn[end:]


def rooted(name):
    """Writes where the piece meets the floor: the outlines, in its own frame (u), of whatever of it lies from just under the floor to a hand over it."""
    from shapely.geometry import Polygon
    from shapely.ops import unary_union
    import model_base
    t = model_base._triangles(os.path.join(OUT, name + '.glb'))
    t = t[(t[..., 1].min(1) < 0.3) & (t[..., 1].max(1) > -0.1)][..., [0, 2]]
    g = unary_union([q.buffer(0.05) for q in map(Polygon, t) if q.area > 1e-5]).buffer(0.12).buffer(-0.1).simplify(0.07)
    all_ = json.load(open(ROOTS)) if os.path.exists(ROOTS) else {}
    all_[name] = [[[round(x, 2), round(z, 2)] for x, z in q.exterior.coords[:-1]] for q in getattr(g, 'geoms', [g]) if q.area > 0.05]
    with open(ROOTS, 'w', newline='\n') as f: f.write(json.dumps(all_, separators=(',', ':'), sort_keys=True) + '\n')
    print(f'  in the ground: {len(all_[name])} outlines, {sum(map(len, all_[name]))} points')


def fit(name, src):
    source, deg, measure, size = FIT[name]
    j, bn = read(os.path.join(src, source + '.glb'))
    node = next(n for n in j['nodes'] if 'mesh' in n)
    if len(j['nodes']) != 1 or len(j['meshes'][node['mesh']]['primitives']) != 1: sys.exit(f'{source}: one node with one primitive expected')
    prim = j['meshes'][node['mesh']]['primitives'][0]['attributes']
    pos, nor = column(j, bn, prim['POSITION']), column(j, bn, prim['NORMAL'])
    r, s, t = turn(node)
    p, n = (pos * s) @ r.T + t, (nor / s) @ r.T
    if deg is None:   # along x, by its own long axis
        q = p[:, [0, 2]] - p[:, [0, 2]].mean(0)
        ax = np.linalg.svd(q, full_matrices=False)[2][0]
        deg = math.degrees(math.atan2(ax[1], ax[0]))
    c, d = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    y = np.array([[c, 0, d], [0, 1, 0], [-d, 0, c]])
    p, n = p @ y.T, n @ y.T
    p = p * size / np.ptp(p[:, 'xyz'.index(measure)])
    if name == 'toll-bar':
        x = p[:, 0] - p[:, 0].min()
        long = np.ptp(x)
        thick = lambda k: np.ptp(p[(x > k * long) & (x < (k + 0.25) * long)][:, 1])
        if thick(0) < thick(0.75): p[:, [0, 2]] *= -1; n[:, [0, 2]] *= -1; x = p[:, 0] - p[:, 0].min()   # its stone at the low end
        keep = 0.5 * long
        x = np.where(x > keep, keep + (x - keep) * (BAR - keep) / (long - keep), x)
        p[:, 0] = x
    if name in ('tree-old', 'tree-old-split', 'tree-tall'):   # its foot stays as it came
        y = p[:, 1] - p[:, 1].min()
        knee = 0.4 * y.max()
        p[:, 1] = np.where(y > knee, knee + (y - knee) * (TALL - knee) / (y.max() - knee), y)
    p[:, [0, 2]] *= THIN.get(name, 1)
    lo, hi = p.min(0), p.max(0)
    if name in ON_FOOT: foot = p[p[:, 1] < lo[1] + 0.4]; lo, hi = np.array([*foot.min(0)[:1], lo[1], foot.min(0)[2]]), np.array([foot.max(0)[0], hi[1], foot.max(0)[2]])
    if name in SUNK and TALL - 1 < np.ptp(p[:, 1]): stem = p[(p[:, 1] > lo[1] + 3.4) & (p[:, 1] < lo[1] + 5.4)]; lo, hi = np.array([*stem.min(0)[:1], lo[1], stem.min(0)[2]]), stem.max(0)   # a tree by its trunk
    p -= [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
    if name in SUNK:
        deep, low, near, far = SUNK[name]
        k = np.clip((np.hypot(p[:, 0], p[:, 2]) - near) / (far - near), 0, 1)
        p[:, 1] = np.maximum(p[:, 1] - deep, -deep) * (1 + (low - 1) * k * k * (3 - 2 * k))
    if name in FLOOR:
        q = np.abs(p[:, 1] - 0.02) < 0.003
        mid = (p[q].min(0) + p[q].max(0)) / 2
        d = p[q] - mid
        p[q] = d * np.stack([np.full(len(d), 1.15), np.zeros(len(d)), np.where(d[:, 2] > 0, 1.4, 1)], 1) + [mid[0], FLOOR[name], mid[2]]   # (furthest toward the heap at its head)
    pos[:] = p
    nor[:] = n / np.linalg.norm(n, axis=1, keepdims=True)
    acc = j['accessors'][prim['POSITION']]
    acc['min'], acc['max'] = [float(v) for v in pos.min(0)], [float(v) for v in pos.max(0)]
    for k in ('rotation', 'scale', 'translation', 'matrix'): node.pop(k, None)
    node['name'] = name
    if name in SUNK: bn = lighter(j, bn, earthy)
    if name in LIGHTER: bn = lighter(j, bn, LIGHTER[name])
    write(os.path.join(OUT, name + '.glb'), j, bn)
    if name in SUNK: rooted(name)
    print(f'{name}: {np.ptp(pos, axis=0).round(2).tolist()} u')


def fern(path):
    """A fern, built here: ELEVEN fronds arching out of one root, each a spine with leaflets in pairs, darker at its foot (u)."""
    rnd = np.random.default_rng(7)
    P, N, U, I = [], [], [], []
    for k in range(11):
        a = k * 2.399 + rnd.uniform(-0.2, 0.2); inner = k < 4
        long, rise = (0.75, 0.95) if inner else (1.35 + rnd.uniform(-0.2, 0.2), 0.62)
        out, side = np.array([math.cos(a), 0, math.sin(a)]), np.array([-math.sin(a), 0, math.cos(a)])
        at = lambda t: out * long * t + np.array([0, rise * math.sin(min(1, t * 1.15) * 2.3) - 0.06, 0])
        n = 9
        for q in range(n):
            t0, t1 = 0.12 + 0.88 * q / n, 0.12 + 0.88 * (q + 1) / n
            w = 0.36 * long * math.sin(math.pi * min(1, 0.18 + 0.82 * t0)) + 0.03
            p0, p1 = at(t0), at(t1)
            for s in (-1, 1):
                tip = (p0 + p1) / 2 + side * s * w + out * 0.1 * long - np.array([0, 0.22 * w, 0])
                nor = np.cross(p1 - p0, tip - p0); nor = nor / (np.linalg.norm(nor) + 1e-9); nor = nor * (1 if nor[1] > 0 else -1)
                b = len(P); shade = 0.25 + 0.6 * t0
                P += [p0, p0 * 0.25 + p1 * 0.75, tip]; N += [nor] * 3; U += [[shade, 0.5], [shade, 0.5], [min(0.98, shade + 0.13), 0.5]]
                I += [b, b + 1, b + 2, b, b + 2, b + 1]
    grad = Image.new('RGB', (64, 4))
    dark, mid, light = np.array([22, 44, 24]), np.array([58, 98, 40]), np.array([140, 168, 74])
    for x in range(64):
        t = x / 63
        c = dark + (mid - dark) * min(1, t * 2) if t < 0.5 else mid + (light - mid) * (t * 2 - 1)
        for y in range(4): grad.putpixel((x, y), tuple(int(v) for v in c))
    pic = io.BytesIO(); grad.save(pic, 'PNG')
    parts = [np.asarray(P, '<f4').tobytes(), np.asarray(N, '<f4').tobytes(), np.asarray(U, '<f4').tobytes(), np.asarray(I, '<u2').tobytes(), pic.getvalue()]
    views, bn = [], b''
    for d in parts: views.append({'buffer': 0, 'byteOffset': len(bn), 'byteLength': len(d)}); bn += d + b'\0' * (-len(d) % 4)
    lo, hi = np.asarray(P, '<f4').min(0).tolist(), np.asarray(P, '<f4').max(0).tolist()
    write(path, {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': 'fern', 'mesh': 0}], 'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
                 'materials': [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.9}}], 'textures': [{'source': 0}], 'images': [{'bufferView': 4, 'mimeType': 'image/png'}],
                 'accessors': [{'bufferView': 0, 'componentType': 5126, 'count': len(P), 'type': 'VEC3', 'min': lo, 'max': hi}, {'bufferView': 1, 'componentType': 5126, 'count': len(P), 'type': 'VEC3'}, {'bufferView': 2, 'componentType': 5126, 'count': len(P), 'type': 'VEC2'}, {'bufferView': 3, 'componentType': 5123, 'count': len(I), 'type': 'SCALAR'}],
                 'bufferViews': views, 'buffers': [{'byteLength': len(bn)}]}, bn)
    print(f'fern: {len(I) // 3} triangles')


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    for name in FIT:
        if os.path.exists(os.path.join(sys.argv[1], FIT[name][0] + '.glb')): fit(name, sys.argv[1])
    fern(os.path.join(OUT, 'fern.glb'))
    big_models.tell(FIT)
