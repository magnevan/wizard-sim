"""Fits what belongs to the story of the lake (the empty crate on the bank) into the kit: python tools/kit/fit_lake.py <folder of source .glb>

Astra made the model, from its own drawing, in metres, as a crate and a lid that share one picture (sources in the project's files,
land-stories/lake/models). They are joined and go in as the war's soldier does (fit_war.py), on a sheet of their own, textures/lake.png.
why: docs/decisions/design/2026-12-30-a-den-afloat-on-its-beds.md
"""
import os
import sys
import tempfile

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fit_finds as ff  # noqa: E402
import fit_wilds as fw  # noqa: E402

BY = '2026-12-30 Astra, fit_lake.py'
LAKE = {'arm-crate': ('arm-crate', 0, 'm', 1, 2, 'solid', 'the empty crate, numbered 1, that the first of the lake\'s arms came in')}


def joined(src, name, to):
    """The model's parts as one, with the picture they share."""
    j, bn = fw.read(os.path.join(src, name + '.glb'))
    cols, idx, n = [[], [], []], [], 0
    for node in (q for q in j['nodes'] if 'mesh' in q):
        r, s, t = fw.turn(node)
        for prim in j['meshes'][node['mesh']]['primitives']:
            def read(i, kind, wide):
                a, v = j['accessors'][i], j['bufferViews'][j['accessors'][i]['bufferView']]
                size = np.dtype(kind).itemsize
                return np.ndarray((a['count'], wide), kind, bn, v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', size * wide), size))
            a = prim['attributes']
            p = (read(a['POSITION'], '<f4', 3) * s) @ r.T + t
            cols[0].append(p); cols[1].append((read(a['NORMAL'], '<f4', 3) / s) @ r.T); cols[2].append(read(a['TEXCOORD_0'], '<f4', 2))
            ia = j['accessors'][prim['indices']]
            idx.append(read(prim['indices'], {5123: '<u2', 5125: '<u4'}[ia['componentType']], 1).ravel().astype('<u4') + n); n += len(p)
    im = j['bufferViews'][j['images'][0]['bufferView']]
    parts = [np.concatenate(c).astype('<f4').tobytes() for c in cols] + [np.concatenate(idx).astype('<u4').tobytes(), bytes(bn[im.get('byteOffset', 0):im.get('byteOffset', 0) + im['byteLength']])]
    views, out = [], b''
    for q in parts: views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(q)}); out += q + b'\0' * (-len(q) % 4)
    fw.write(os.path.join(to, name + '.glb'), {
        'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': name, 'mesh': 0}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
        'materials': [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}}}], 'textures': [{'source': 0}], 'images': [{'bufferView': 4, 'mimeType': j['images'][0]['mimeType']}],
        'accessors': [{'bufferView': 0, 'componentType': 5126, 'count': n, 'type': 'VEC3'}, {'bufferView': 1, 'componentType': 5126, 'count': n, 'type': 'VEC3'},
                      {'bufferView': 2, 'componentType': 5126, 'count': n, 'type': 'VEC2'}, {'bufferView': 3, 'componentType': 5125, 'count': sum(map(len, idx)), 'type': 'SCALAR'}],
        'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}, out)


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    with tempfile.TemporaryDirectory() as to:
        for name in LAKE: joined(sys.argv[1], name, to)
        ff.tell(ff.main(to, LAKE, 'lake', BY), LAKE, 'fit_lake.py')
