"""Touches up the highwaymen's pictures, where a game-sized figure needs it: the captain's lanterns glow, the fencer has a pale hat and a
blade that shows. Run on what gang_moves.py wrote, before export-made.mjs:

  python3 tools/sprites-3d/gang_paint.py <folder with gang-captain.glb and gang-fencer.glb>
"""
import io
import json
import struct
import sys

import cv2
import numpy as np

# The sword as it was modelled, upright: where his hand closes (x, y), and where the blade leaves the guard (y).
GRIP, GUARD = (0.382, -0.24), -0.12


class Glb:
    def __init__(self, path):
        raw = open(path, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]
        self.path, self.g, self.b = path, json.loads(raw[20:20 + n]), bytearray(raw[28 + n:])

    def read(self, i):
        a = self.g['accessors'][i]; v = self.g['bufferViews'][a['bufferView']]; w = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)[a['type']]
        return np.frombuffer(bytes(self.b), {5126: 'f4', 5123: 'u2', 5125: 'u4', 5121: 'u1'}[a['componentType']], a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w).copy()

    def image(self, prim):
        tex = self.g['materials'][prim['material']]['pbrMetallicRoughness']['baseColorTexture']['index']; i = self.g['images'][self.g['textures'][tex]['source']]; v = self.g['bufferViews'][i['bufferView']]; o = v.get('byteOffset', 0)
        return i, cv2.imdecode(np.frombuffer(bytes(self.b[o:o + v['byteLength']]), 'u1'), cv2.IMREAD_COLOR)

    def put(self, image, pixels):
        """The new picture goes behind everything else."""
        data = cv2.imencode('.png', pixels)[1].tobytes(); self.b += b'\0' * (-len(self.b) % 4); self.g['bufferViews'].append(dict(buffer=0, byteOffset=len(self.b), byteLength=len(data))); self.b += data
        image.update(bufferView=len(self.g['bufferViews']) - 1, mimeType='image/png')

    def save(self):
        self.b += b'\0' * (-len(self.b) % 4); self.g['buffers'][0]['byteLength'] = len(self.b); j = json.dumps(self.g).encode(); j += b' ' * (-len(j) % 4)
        open(self.path, 'wb').write(struct.pack('<4sIII4s', b'glTF', 2, 28 + len(j) + len(self.b), len(j), b'JSON') + j + struct.pack('<I4s', len(self.b), b'BIN\0') + self.b)


def patch(f, prim, pick):
    """The body's picture, and which of its pixels (0 to 1) belong to the triangles whose three corners `pick` takes."""
    at, uv, tri = f.read(prim['attributes']['POSITION']), f.read(prim['attributes']['TEXCOORD_0']), f.read(prim['indices']).reshape(-1, 3).astype(int)
    image, rgb = f.image(prim); h, w = rgb.shape[:2]; mask = np.zeros((h, w), 'u1'); own = pick(at)
    for t in tri[own[tri].all(1)]: cv2.fillConvexPoly(mask, np.int32(np.round(uv[t] * [w, h])), 255)
    return image, rgb.astype('f4') / 255, (cv2.dilate(mask, np.ones((3, 3))) / 255.)[..., None]


def captain(f):
    prim = f.g['meshes'][0]['primitives'][0]
    image, c, m = patch(f, prim, lambda p: np.minimum(np.hypot(p[:, 0] - 0.268, p[:, 2] - 0.163), np.hypot(p[:, 0] + 0.268, p[:, 2] - 0.163)) + np.where((p[:, 1] > 1.04) & (p[:, 1] < 1.31), 0, 9) < 0.15)
    light = c.mean(2, keepdims=True); glass = np.clip((light - 0.42) / 0.16, 0, 1)
    f.put(image, np.uint8(255 * (c * (1 - m) + m * (glass * np.array([0.25, 0.78, 1.0]) + (1 - glass) * np.array([0.06, 0.13, 0.22]) * (0.5 + light)))))


def fencer(f):
    prims = [(m, p) for m in f.g['meshes'] for p in m['primitives']]; body = max((p for _, p in prims), key=lambda p: f.g['accessors'][p['attributes']['POSITION']]['count'])
    top = f.read(body['attributes']['POSITION'])[:, 1].max()
    image, c, m = patch(f, body, lambda p: p[:, 1] > top - 0.33)
    light = c.mean(2, keepdims=True); f.put(image, np.uint8(255 * (c * (1 - m) + m * np.clip((0.3 + 1.5 * light) * np.array([0.62, 0.76, 0.86]), 0, 1))))

    blade(f, next(p for m, p in prims if m.get('name') == 'sword'))


def blade(f, prim):
    """Longer, twice as thick past the guard, and of bright steel. He holds it at GRIP."""
    a = f.g['accessors'][prim['attributes']['POSITION']]; v = f.g['bufferViews'][a['bufferView']]; p = f.read(prim['attributes']['POSITION']); steel = p[:, 1] > GUARD
    root = (p[:, 1] > GUARD - 0.04) & (np.abs(p[:, 0] - GRIP[0]) < 0.018) & (np.abs(p[:, 2]) < 0.014)  # (where it meets the guard, so that it doesn't start thin)
    for part in (steel, root & ~steel): p[part, 0], p[part, 2] = GRIP[0] + 2.2 * (p[part, 0] - GRIP[0]), 2.2 * p[part, 2]
    p[steel, 1] = GUARD + 1.35 * (p[steel, 1] - GUARD)
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0); f.b[o:o + p.nbytes] = p.astype('<f4').tobytes(); a['min'], a['max'] = p.min(0).tolist(), p.max(0).tolist()
    image, c, m = patch(f, prim, lambda q: q[:, 1] > GUARD)
    f.put(image, np.uint8(255 * (c * (1 - m) + m * np.clip(0.55 + 0.6 * c.mean(2, keepdims=True), 0, 0.97) * np.array([1.0, 0.97, 0.93]))))


if __name__ == '__main__':
    for name, paint in dict(captain=captain, fencer=fencer).items():
        f = Glb(f'{sys.argv[1]}/gang-{name}.glb'); paint(f); f.save(); print(name)
