"""Tormod's socks ("The war": the goblins took his boots): the farmhand's boots painted as striped wool, <models>/farmhand~socks.jpg.

usage: python3 tools/sprites-3d/socks.py
Works on the finished farmhand.glb without Blender, so run it again after that model is exported anew, and put the look back in its .json (`looks`).
"""
import io, json, os, struct
import numpy as np
from PIL import Image

MODELS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../game/content/assets/models')
# how high they reach, and how wide a stripe is, as shares of his height
TOP, STRIPE = 0.172, 0.019
WOOL, RED = np.array([192, 172, 140.]), np.array([136, 48, 42.])
KIND = {5126: 'f4', 5121: 'u1', 5123: 'u2', 5125: 'u4'}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

raw = open(os.path.join(MODELS, 'farmhand.glb'), 'rb').read()
n = struct.unpack('<I', raw[12:16])[0]
doc, data = json.loads(raw[20:20 + n]), raw[28 + n:]


def read(i):
    a = doc['accessors'][i]
    v = doc['bufferViews'][a['bufferView']]
    w = WIDE[a['type']]
    return np.frombuffer(data, KIND[a['componentType']], a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)


prim = doc['meshes'][0]['primitives'][0]
high = read(prim['attributes']['POSITION'])[:, 1]
high = (high - high.min()) / np.ptp(high)
view = doc['bufferViews'][doc['images'][0]['bufferView']]
px = np.array(Image.open(io.BytesIO(data[view['byteOffset']:view['byteOffset'] + view['byteLength']])).convert('RGB')).astype(float)
S = px.shape[0]
uv = read(prim['attributes']['TEXCOORD_0']) * S
at = np.full((S, S), 9.0)   # how high on him each texel lies
for t in read(prim['indices']).reshape(-1, 3):
    if high[t].min() > TOP:
        continue
    a, b, c = uv[t]
    lo, hi = np.floor(np.min([a, b, c], 0)).astype(int) - 2, np.ceil(np.max([a, b, c], 0)).astype(int) + 3
    x, y = np.meshgrid(np.arange(max(0, lo[0]), min(S, hi[0])), np.arange(max(0, lo[1]), min(S, hi[1])))
    d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if abs(d) < 1e-9:
        continue
    v = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y + 0.5 - a[1])) / d
    w = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / d
    pad = 2 / max(4, np.sqrt(abs(d)))   # (a little over the seam)
    on = (v > -pad) & (w > -pad) & (v + w < 1 + pad)
    at[y[on], x[on]] = (high[t[0]] * (1 - v - w) + high[t[1]] * v + high[t[2]] * w)[on]
sock = at < TOP
light = px @ [0.3, 0.59, 0.11]
shade = np.clip(0.72 + 0.28 * light / np.median(light[sock]), 0.55, 1.12)[..., None]
band = (at / STRIPE % 2 < 1) & (at > STRIPE)
px[sock] = (np.where(band[..., None], RED, WOOL) * shade)[sock]
Image.fromarray(np.clip(px, 0, 255).astype('u1')).save(os.path.join(MODELS, 'farmhand~socks.jpg'), quality=90, subsampling=0)
