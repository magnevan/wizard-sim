"""Fits the wilds' camp and grave models into the kit: python tools/kit/fit_wilds.py <folder of source .glb>

The sources are small models cut from Meshy sheets (2026-12-26; those that aren't in the folder are left as they are), each about a unit large and off its sheet's
middle. Each is turned, scaled to its size in the game (u; 1 u is 0.6 m), centred, and set with its foot on the ground;
its front looks toward +z. Plain numpy, no Blender: only positions and normals change, the textures are left as they come.
"""
import json
import math
import os
import struct
import sys

import numpy as np

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'game', 'content', 'generated', 'meshy', 'kit')
# name in the kit: (source, turn about the upright in degrees, the measure that is given ('y' height, 'x' width), u)
FIT = {
    'goblin-tent': ('goblin-tent', 0, 'y', 5.4), 'cult-tent': ('cult-tent', 0, 'y', 5.0),
    'headstone-round': ('headstone-round', 0, 'y', 1.9), 'headstone-broken': ('headstone-broken', 0, 'y', 1.5), 'headstone-cross': ('headstone-cross', 0, 'y', 2.1),
    'open-grave': ('open-grave', 0, 'z', 4.0), 'sun-banner': ('sun-banner', 0, 'y', 5.0), 'tripod': ('tripod', 0, 'y', 4.6),
    'woodland-hut': ('woodland-hut', 0, 'x', 11.0), 'loot-cart': ('loot-cart', 0, 'x', 5.4),
    'gate-post': ('gate-post', 0, 'y', 4.4), 'toll-bar': ('toll-bar', None, 'y', 1.7),
}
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
    lo, hi = p.min(0), p.max(0)
    p -= [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
    pos[:] = p
    nor[:] = n / np.linalg.norm(n, axis=1, keepdims=True)
    acc = j['accessors'][prim['POSITION']]
    acc['min'], acc['max'] = [float(v) for v in pos.min(0)], [float(v) for v in pos.max(0)]
    for k in ('rotation', 'scale', 'translation', 'matrix'): node.pop(k, None)
    node['name'] = name
    write(os.path.join(OUT, name + '.glb'), j, bn)
    print(f'{name}: {np.ptp(pos, axis=0).round(2).tolist()} u')


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    for name in FIT:
        if os.path.exists(os.path.join(sys.argv[1], FIT[name][0] + '.glb')): fit(name, sys.argv[1])
