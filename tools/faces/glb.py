"""What the face scripts need of a .glb: its body's mesh, its paint, and writing both back. numpy and Pillow."""
import io, json, struct
import numpy as np
from PIL import Image

KIND = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


class Glb:
    def __init__(self, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
        self.j = json.loads(b[20:20 + n]); self.b = bytearray(b[28 + n:])
        node = next(x for x in self.j['nodes'] if 'skin' in x and 'mesh' in x)
        # (the body itself, not a small part of it)
        self.prim = max(self.j['meshes'][node['mesh']]['primitives'], key=lambda p: self.j['accessors'][p['indices']]['count'])
        self.P, self.N, self.U = (self.read(self.prim['attributes'][k]).astype(float) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0'))
        self.F = self.read(self.prim['indices']).astype(int).reshape(-1, 3)
        mat = self.j['materials'][self.prim['material']]
        t = self.j['textures'][(mat.get('pbrMetallicRoughness', {}).get('baseColorTexture') or mat['emissiveTexture'])['index']]
        self.image = t.get('source', t.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))

    def _at(self, i):
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]; d = np.dtype(KIND[a['componentType']]); size = d.itemsize * WIDE[a['type']]
        return a, d, size, v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride') or size

    def read(self, i):
        a, d, size, at, step = self._at(i)
        raw = np.frombuffer(self.b, np.uint8, count=step * (a['count'] - 1) + size, offset=at)
        return np.lib.stride_tricks.as_strided(raw, (a['count'], size), (step, 1)).copy().view(d).reshape(a['count'], -1)

    def put(self, name, values):
        i = self.prim['attributes'][name]; a, d, size, at, step = self._at(i); v = np.asarray(values).astype(d)
        for k in range(a['count']): self.b[at + k * step:at + k * step + size] = v[k].tobytes()
        if 'min' in a: a['min'], a['max'] = v.min(0).tolist(), v.max(0).tolist()

    def paint(self):
        v = self.j['bufferViews'][self.j['images'][self.image]['bufferView']]; o = v.get('byteOffset', 0)
        return Image.open(io.BytesIO(bytes(self.b[o:o + v['byteLength']]))).convert('RGB')

    def repaint(self, im):
        z = io.BytesIO(); im.save(z, 'JPEG', quality=88); z = z.getvalue()
        info = self.j['images'][self.image]; info['mimeType'] = 'image/jpeg'; v = self.j['bufferViews'][info['bufferView']]
        o = v.get('byteOffset', 0); e = o + v['byteLength']; e += -e % 4; pad = z + b'\0' * (-len(z) % 4); d = len(pad) - (e - o)
        self.b[o:e] = pad; v['byteLength'] = len(z)
        for w in self.j['bufferViews']:
            if w is not v and w.get('byteOffset', 0) > o: w['byteOffset'] += d

    def save(self, path):
        self.j['buffers'][0]['byteLength'] = len(self.b); t = json.dumps(self.j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4); b = bytes(self.b) + b'\0' * (-len(self.b) % 4)
        open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(b)) + struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(b), 0x004E4942) + b)


def raster(Q, F, w, h):
    """Which triangle each pixel sees, where in it, and how near (z towards the viewer). Q: x, y in pixels, z."""
    fid = np.full((h, w), -1); bar = np.zeros((h, w, 3)); dep = np.full((h, w), -1e9)
    for i, t in enumerate(F):
        a, b, c = Q[t]; lo = np.floor(np.minimum(np.minimum(a, b), c)[:2]).astype(int); hi = np.ceil(np.maximum(np.maximum(a, b), c)[:2]).astype(int) + 1
        x0, y0, x1, y1 = max(lo[0], 0), max(lo[1], 0), min(hi[0], w), min(hi[1], h); d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9 or x1 <= x0 or y1 <= y0: continue
        y, x = np.mgrid[y0:y1, x0:x1] + .5
        u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d; v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d; s = 1 - u - v
        z = u * a[2] + v * b[2] + s * c[2]; m = (u >= -1e-4) & (v >= -1e-4) & (s >= -1e-4) & (z > dep[y0:y1, x0:x1])
        fid[y0:y1, x0:x1][m] = i; dep[y0:y1, x0:x1][m] = z[m]; bar[y0:y1, x0:x1][m] = np.stack([u, v, s], -1)[m]
    return fid, bar, dep


SIDE = 1024
class Front:
    """A head seen flat from the front in its rest pose: `at` is the picture's middle and half its size, in the model's units."""
    def __init__(self, g, at):
        cx, cy, half = at; s = SIDE / 2 / half
        self.px = lambda P: np.stack([(P[:, 0] - cx) * s + SIDE / 2, SIDE / 2 - (P[:, 1] - cy) * s, P[:, 2]], 1)
        self.fid, self.bar, self.dep = raster(self.px(g.P), g.F, SIDE, SIDE)
        self.m = self.fid >= 0; t = g.F[self.fid[self.m]]; self.uv = (g.U[t] * self.bar[self.m][..., None]).sum(1)

    def see(self, paint):
        from scipy import ndimage as nd
        T = np.asarray(paint).astype(float); im = np.zeros((SIDE, SIDE, 3))
        for c in range(3): im[self.m, c] = nd.map_coordinates(T[..., c], [self.uv[:, 1] * T.shape[0] - .5, self.uv[:, 0] * T.shape[1] - .5], order=1, mode='nearest')
        near = nd.distance_transform_edt(~self.m, return_distances=False, return_indices=True)
        return im[near[0], near[1]]
