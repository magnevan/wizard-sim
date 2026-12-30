"""The high priest of "The spare sun" without his crown and mask: his own body with the old soldier's head, and the crown and mask on their own.

python3 tools/sprites-3d/bare_priest.py      (numpy and Pillow, no Blender; reads and writes game/content/assets)

The two are cut out of the shipped sun-priest.glb, so run it again when that one changes. It writes models/sun-priest-bare.glb (only the moves in
KEEP) and sun/sun-mask.glb (about its own middle, facing +z).
"""
import copy, io, json, os, struct
import numpy as np
from PIL import Image

A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../game/content/assets')
KEEP = ('idle', 'walk', 'run', 'raise', 'sit')
# the other head: how large against its own body, and moved (up, forward) in the priest's units, 1.7 of them tall
SIZE, MOVED = 0.46, (-0.02, 0.02)
HEAD = ('Head', 'headfront', 'head_end')
KIND = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


class Glb:
    def __init__(self, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
        self.j = json.loads(b[20:20 + n]); self.b = b[28 + n:]
        self.node = next(x for x in self.j['nodes'] if 'skin' in x); self.prim = self.j['meshes'][self.node['mesh']]['primitives'][0]

    def read(self, i):
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]; d = np.dtype(KIND[a['componentType']]); size = WIDE[a['type']] * d.itemsize
        at = v.get('byteOffset', 0) + a.get('byteOffset', 0); step = v.get('byteStride') or size
        raw = np.frombuffer(self.b, np.uint8, count=step * (a['count'] - 1) + size, offset=at)
        return np.lib.stride_tricks.as_strided(raw, (a['count'], size), (step, 1)).copy().view(d)

    def body(self):
        a, skin, mat = self.prim['attributes'], self.j['skins'][self.node['skin']], self.j['materials'][self.prim['material']]
        names = [self.j['nodes'][k]['name'] for k in skin['joints']]; binds = self.read(skin['inverseBindMatrices']).astype(float).reshape(-1, 4, 4)
        image = self.j['images'][self.j['textures'][(mat.get('pbrMetallicRoughness', {}).get('baseColorTexture') or mat['emissiveTexture'])['index']]['source']]
        v = self.j['bufferViews'][image['bufferView']]; at = v.get('byteOffset', 0)
        read = lambda k: self.read(a[k]).astype(float)
        return dict(P=read('POSITION'), N=read('NORMAL'), U=read('TEXCOORD_0'), J=self.read(a['JOINTS_0']).astype(int), W=read('WEIGHTS_0'), I=self.read(self.prim['indices']).astype(int).reshape(-1, 3),
                    names=names, head=np.linalg.inv(binds[names.index('Head')].T)[:3, 3], img=Image.open(io.BytesIO(self.b[at:at + v['byteLength']])).convert('RGB'))


def part(d, tris):
    """The vertices those triangles use, and the triangles by their new numbers."""
    used = np.unique(d['I'][tris]); new = -np.ones(len(d['P']), int); new[used] = np.arange(len(used))
    return used, new[d['I'][tris]]


def write(path, src, d, skinned):
    j, out, views, accs = copy.deepcopy(src.j), bytearray(), [], []

    def add(b, **k):
        while len(out) % 4: out.append(0)
        views.append(dict(buffer=0, byteOffset=len(out), byteLength=len(b), **k)); out.extend(b); return len(views) - 1

    def acc(a, kind, ty, **k):
        a = np.asarray(a, KIND[kind]); r = dict(bufferView=add(a.tobytes(), **k), componentType=kind, count=len(a), type=ty)
        if ty in ('VEC3', 'SCALAR'): r['min'], r['max'] = np.atleast_1d(a.min(0)).tolist(), np.atleast_1d(a.max(0)).tolist()
        accs.append(r); return len(accs) - 1

    def keep(i):
        a = src.j['accessors'][i]; n = acc(src.read(i), a['componentType'], a['type'])
        if a.get('normalized'): accs[n]['normalized'] = True
        return n

    at = dict(POSITION=acc(d['P'], 5126, 'VEC3', target=34962), NORMAL=acc(d['N'], 5126, 'VEC3', target=34962), TEXCOORD_0=acc(d['U'], 5126, 'VEC2', target=34962))
    if skinned: at.update(JOINTS_0=acc(d['J'], 5121, 'VEC4', target=34962), WEIGHTS_0=acc(d['W'], 5126, 'VEC4', target=34962))
    mesh = j['meshes'][src.node['mesh']]
    mesh['primitives'] = [dict(attributes=at, indices=acc(d['I'].reshape(-1), 5123, 'SCALAR', target=34963), material=src.prim['material'])]
    if skinned:
        for s in j['skins']: s['inverseBindMatrices'] = keep(s['inverseBindMatrices'])
        j['animations'] = [a for a in j['animations'] if a['name'] in KEEP]
        for a in j['animations']:
            for s in a['samplers']: s['input'], s['output'] = keep(s['input']), keep(s['output'])
    else:
        j.pop('skins'); j.pop('animations'); j.update(meshes=[mesh], nodes=[dict(name='mask', mesh=0)], scenes=[dict(nodes=[0])], scene=0)
    b = io.BytesIO(); d['img'].save(b, 'JPEG', quality=88); j['images'] = [dict(bufferView=add(b.getvalue()), mimeType='image/jpeg', name='body')]
    for t in j['textures']: t['source'] = 0
    while len(out) % 4: out.append(0)
    j.update(accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(out))])
    t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(out)) + struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(out), 0x4E4942) + out)


if __name__ == '__main__':
    src = Glb(f'{A}/models/sun-priest.glb'); p, q = src.body(), Glb(f'{A}/models/old-soldier.glb').body()
    # above his collar, and the crown's lowest points, which hang down behind it
    c = p['P'][p['I']].mean(1); x, y, z = np.abs(c[:, 0]), c[:, 1], c[:, 2]
    off = (y > .94) | ((x > .24) & (y > .895)) | ((x > .2) & (y > .925) & (z < -.05))
    # the other head, without the shreds of his shirt
    to = p['head'] + [0, *MOVED]; bone = np.array([q['names'][k] for k in q['J'][np.arange(len(q['J'])), q['W'].argmax(1)]])
    r = (q['P'][q['I']].mean(1) - q['head']) * SIZE + to; shreds = (r[:, 1] < .93) & (np.hypot(r[:, 0], r[:, 2] - to[2]) > .125)
    kept, mine = part(p, ~off); used, his = part(q, (np.isin(bone[q['I']], HEAD).sum(1) >= 2) & ~shreds)
    # (what is left of him stays with his chest when the head turns)
    chest = p['names'].index('Spine')
    for n in HEAD + ('neck',): p['J'][p['J'] == p['names'].index(n)] = chest
    img = Image.new('RGB', (2048, 1024)); img.paste(p['img'].resize((1024, 1024)), (0, 0)); img.paste(q['img'].resize((1024, 1024)), (1024, 0))
    write(f'{A}/models/sun-priest-bare.glb', src, dict(
        P=np.r_[p['P'][kept], (q['P'][used] - q['head']) * SIZE + to], N=np.r_[p['N'][kept], q['N'][used]], U=np.r_[p['U'][kept] * [.5, 1], q['U'][used] * [.5, 1] + [.5, 0]],
        J=np.r_[p['J'][kept], np.tile([p['names'].index('Head'), 0, 0, 0], (len(used), 1))], W=np.r_[p['W'][kept], np.tile([1, 0, 0, 0], (len(used), 1))], I=np.r_[mine, his + len(kept)], img=img), True)
    m, tris = part(p, off); at = p['P'][m]
    write(f'{A}/sun/sun-mask.glb', src, dict(P=at - (at.min(0) + at.max(0)) / 2, N=p['N'][m], U=p['U'][m], I=tris, img=p['img'].resize((512, 512))), False)
