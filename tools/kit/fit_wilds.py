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
    'cover-wagon': ('cover-wagon', 0, 'y', 5.4),
}
ON_FOOT = {'lamp-post', 'iron-street-lamp', 'green-lamp'}   # set with the foot of its post on the middle, not its whole width
THIN = {'lamp-post': 0.8}   # drawn slimmer than it came, by this much across
LIGHTER = {'townhouse': 0.68, 'woodland-hut': 0.72}   # its painted darks lifted (a gamma): the shaded side of a dark roof is black at dusk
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


def lighter(j, bn, gamma):
    """The model's bytes with its colour picture's darks lifted."""
    tex = j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']
    v = j['bufferViews'][j['images'][j['textures'][tex]['source']]['bufferView']]
    at, old = v.get('byteOffset', 0), v['byteLength']
    im = Image.open(io.BytesIO(bytes(bn[at:at + old]))).convert('RGB').point([round(255 * (c / 255) ** gamma) for c in range(256)] * 3)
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
    p[:, [0, 2]] *= THIN.get(name, 1)
    lo, hi = p.min(0), p.max(0)
    if name in ON_FOOT: foot = p[p[:, 1] < lo[1] + 0.4]; lo, hi = np.array([*foot.min(0)[:1], lo[1], foot.min(0)[2]]), np.array([foot.max(0)[0], hi[1], foot.max(0)[2]])
    p -= [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
    pos[:] = p
    nor[:] = n / np.linalg.norm(n, axis=1, keepdims=True)
    acc = j['accessors'][prim['POSITION']]
    acc['min'], acc['max'] = [float(v) for v in pos.min(0)], [float(v) for v in pos.max(0)]
    for k in ('rotation', 'scale', 'translation', 'matrix'): node.pop(k, None)
    node['name'] = name
    if name in LIGHTER: bn = lighter(j, bn, LIGHTER[name])
    write(os.path.join(OUT, name + '.glb'), j, bn)
    print(f'{name}: {np.ptp(pos, axis=0).round(2).tolist()} u')


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    for name in FIT:
        if os.path.exists(os.path.join(sys.argv[1], FIT[name][0] + '.glb')): fit(name, sys.argv[1])
    big_models.tell(FIT)
