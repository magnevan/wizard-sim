"""python tools/sprites-3d/pack-arms.py (numpy, Pillow). Pack the fixed arms-r5 exports for wizard-arms.ts."""
import io
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image

root = Path(__file__).resolve().parent
doc = dict(asset=dict(version='2.0'), scenes=[dict(nodes=[])], scene=0,
           nodes=[], meshes=[], materials=[], images=[], textures=[], accessors=[], bufferViews=[])
data = bytearray()


def append(key, item):
    doc[key].append(item)
    return len(doc[key]) - 1


def view(blob):
    i = append('bufferViews', dict(buffer=0, byteOffset=len(data), byteLength=len(blob)))
    data.extend(blob)
    data.extend(bytes(-len(data) % 4))
    return i


def accessor(a, kind, component=5126):
    return append('accessors', dict(bufferView=view(a.tobytes()), type=kind, componentType=component,
                                    count=len(a), min=a.min(0).tolist(), max=a.max(0).tolist()))


def pack(name):
    src = (root / 'output/arms-r5' / name / 'model.glb').read_bytes()
    size, = struct.unpack_from('<I', src, 12)
    model = json.loads(src[20:20+size])
    binary = src[28+size:]

    def block(i):
        v = model['bufferViews'][i]
        return binary[v['byteOffset']:][:v['byteLength']]

    prim = model['meshes'][0]['primitives'][0]

    def array(i, width):
        a = model['accessors'][i]
        assert not a.get('byteOffset') and a['componentType'] == (5125 if width == 1 else 5126)
        return np.frombuffer(block(a['bufferView']), '<I' if width == 1 else '<f').reshape(-1, width)

    image = Image.open(io.BytesIO(block(model['images'][0]['bufferView']))).convert('RGB')
    image.thumbnail((768, 768), Image.Resampling.LANCZOS)
    jpg = io.BytesIO()
    image.save(jpg, 'JPEG', quality=92, subsampling=0)
    texture = append('textures', dict(source=append('images', dict(bufferView=view(jpg.getvalue()), mimeType='image/jpeg'))))
    mat = append('materials', dict(name=name, pbrMetallicRoughness=dict(
        baseColorTexture=dict(index=texture), metallicFactor=0, roughnessFactor=0.72)))
    attrs = {k: array(i, 2 if k == 'TEXCOORD_0' else 3) for k, i in prim['attributes'].items()}
    faces = array(prim['indices'], 1).reshape(-1, 3)
    x, y, _ = attrs['POSITION'][faces].mean(1).T
    parts = {name: faces}
    if name == 'bow':
        parts = {'upper': faces[y > .14], 'lower': faces[y < -.14], 'grip': faces[abs(y) <= .14]}
    if name == 'maul':
        parts = {'maul': faces[y <= .06], 'maul_boulder': faces[y > .06]}
    if name == 'trident':
        parts = {'trident': faces[x >= -.08], 'trident_prongs': faces[x < -.08]}
    for part, triangles in parts.items():
        used, indices = np.unique(triangles.flatten(), return_inverse=True)
        attributes = {k: accessor(a[used], 'VEC%d' % a.shape[1]) for k, a in attrs.items()}
        mesh = append('meshes', dict(primitives=[dict(attributes=attributes, material=mat,
            indices=accessor(indices.astype('<H').reshape(-1, 1), 'SCALAR', 5123))]))
        doc['scenes'][0]['nodes'].append(append('nodes', dict(name=part, mesh=mesh)))


for asset in ['bow', 'ember', 'maul', 'spear', 'sword', 'trident', 'wand-claw', 'whip-handle']:
    pack(asset)
doc['buffers'] = [dict(byteLength=len(data))]
header = json.dumps(doc, separators=(',', ':')).encode()
header += b' ' * (-len(header) % 4)
out = root.parent.parent / 'game/content/assets/wizard-arms.glb'
out.write_bytes(struct.pack('<4sIII4s', b'glTF', 2, 28+len(header)+len(data), len(header), b'JSON')
                + header + struct.pack('<I4s', len(data), b'BIN\0') + data)
