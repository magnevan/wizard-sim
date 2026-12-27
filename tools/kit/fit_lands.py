"""Fits the models of the chalk hills and the mountain pass into the kit: python tools/kit/fit_lands.py <folder of source .glb>

The sources are Meshy's, from Astra's pictures (2026-12-27), at the size its remesh gave: chalk-small.glb holds five things in a row, told
apart here by where they lie along x, statue-small.glb the figure at the mountain's gate. Each is scaled to its size in the game (u; 1 u is
0.6 m), centred, and sunk a little under the floor, its front toward +z. The normal map goes and the colour picture is made smaller.
"""
import io
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import big_models  # noqa: E402
from fit_wilds import OUT, column, read, write  # noqa: E402

# name in the kit: (source, from and to along its x or None for all of it, height in u, how far of that it is sunk, colour picture px)
FIT = {
    'chalk-boulder': ('chalk-small', (0.5, 1.0), 3.4, 0.22, 1024), 'chalk-boulder-low': ('chalk-small', (0.1, 0.45), 1.9, 0.14, 1024),
    'down-flowers': ('chalk-small', (-1.0, -0.7), 0.95, 0.12, 512), 'down-flowers-blue': ('chalk-small', (-0.6, -0.35), 0.95, 0.12, 512),
    'stone-sitter': ('statue-small', None, 7.6, 0.3, 1024),
}


def fit(name, src):
    source, span, tall, sunk, px = FIT[name]
    j, bn = read(os.path.join(src, source + '.glb'))
    prim, mat = j['meshes'][0]['primitives'][0], j['materials'][0]
    at = prim['attributes']
    pos, nor = np.array(column(j, bn, at['POSITION'])), np.array(column(j, bn, at['NORMAL']))
    def raw(a, kind, w):
        v = j['bufferViews'][j['accessors'][a]['bufferView']]
        size = np.dtype(kind).itemsize
        return np.ndarray((j['accessors'][a]['count'] // (3 if w == 3 else 1), w), kind, bn, v.get('byteOffset', 0) + j['accessors'][a].get('byteOffset', 0), (v.get('byteStride') or size * w, size))
    uv, tri = raw(at['TEXCOORD_0'], '<f4', 2), raw(prim['indices'], '<u4', 3)
    if span: tri = tri[(pos[tri][:, :, 0] > span[0]).all(1) & (pos[tri][:, :, 0] < span[1]).all(1)]
    used, tri = np.unique(tri, return_inverse=True)
    p, n, uv, tri = pos[used], nor[used], uv[used], tri.reshape(-1, 3).astype('<u2')
    p = p * tall / np.ptp(p[:, 1])
    lo, hi = p.min(0), p.max(0)
    p -= [(lo[0] + hi[0]) / 2, lo[1] + sunk, (lo[2] + hi[2]) / 2]
    view = j['bufferViews'][j['images'][j['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]['bufferView']]
    pic = io.BytesIO()
    Image.open(io.BytesIO(bytes(bn[view['byteOffset']:view['byteOffset'] + view['byteLength']]))).convert('RGB').resize((px, px), Image.LANCZOS).save(pic, 'JPEG', quality=88)
    views, out = [], b''
    for d in (p.astype('<f4').tobytes(), n.astype('<f4').tobytes(), uv.astype('<f4').tobytes(), tri.tobytes(), pic.getvalue()):
        views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(d)})
        out += d + b'\0' * (-len(d) % 4)
    acc = lambda v, kind, count, **more: {'bufferView': v, 'componentType': 5123 if v == 3 else 5126, 'count': count, 'type': kind, **more}
    write(os.path.join(OUT, name + '.glb'), {
        'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': name, 'mesh': 0}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
        'materials': [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.9}}],
        'textures': [{'source': 0}], 'images': [{'bufferView': 4, 'mimeType': 'image/jpeg'}],
        'accessors': [acc(0, 'VEC3', len(p), min=[float(v) for v in p.min(0)], max=[float(v) for v in p.max(0)]), acc(1, 'VEC3', len(p)), acc(2, 'VEC2', len(p)), acc(3, 'SCALAR', tri.size)],
        'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}, out)
    print(f'{name}: {np.ptp(p, axis=0).round(2).tolist()} u, {len(tri)} triangles, {len(out) // 1024} KB')


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    for name in FIT:
        if os.path.exists(os.path.join(sys.argv[1], FIT[name][0] + '.glb')): fit(name, sys.argv[1])
    big_models.tell(FIT)
