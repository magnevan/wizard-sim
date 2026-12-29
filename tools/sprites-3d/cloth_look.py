"""One more look for a finished body: its model's own colours with the cloth of one hue turned to another, as models/<slug>~<look>.jpg and an entry in its .json.

usage: python tools/sprites-3d/cloth_look.py <slug> <look> <its hue, from> <to> <new hue> [saturation] [brightness]   (hues in degrees; the bucket goblins: raider-hooded bucket 195 255 308 0.62 1.7)
"""
import io, json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image

slug, look, lo, hi, to = sys.argv[1], sys.argv[2], *map(float, sys.argv[3:6])
sat, val = (float(a) for a in (sys.argv[6:8] + ['1', '1'][len(sys.argv[6:8]):]))
at = Path(__file__).resolve().parents[2] / 'game/content/assets/models'
raw = (at / f'{slug}.glb').read_bytes(); n = struct.unpack('<I', raw[12:16])[0]; doc = json.loads(raw[20:20 + n]); body = raw[28 + n:]
tex = doc['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']; view = doc['bufferViews'][doc['images'][doc['textures'][tex]['source']]['bufferView']]; o = view.get('byteOffset', 0)
im = Image.open(io.BytesIO(body[o:o + view['byteLength']])).convert('RGB')
px = np.asarray(im.convert('HSV')).astype(np.float32); h = px[..., 0] * 360 / 255
k = np.clip((h - lo) / 8, 0, 1) * np.clip((hi - h) / 8, 0, 1) * np.clip((px[..., 1] / 255 - 0.12) / 0.1, 0, 1)
new = np.stack([np.full_like(h, to * 255 / 360), np.full_like(h, sat * 255), np.clip(px[..., 2] * val, 0, 255)], -1).astype(np.uint8)
a = np.asarray(im).astype(np.float32); b = np.asarray(Image.fromarray(new, 'HSV').convert('RGB')).astype(np.float32)
Image.fromarray((a + (b - a) * k[..., None]).astype(np.uint8)).save(at / f'{slug}~{look}.jpg', quality=88)
f = at / f'{slug}.json'; meta = json.loads(f.read_text()); meta.setdefault('looks', {})[look] = {'shapes': [], 'build': [1, 1]}; f.write_text(json.dumps(meta, indent=1))
print(f'{slug}~{look}: {k.mean():.0%} of it turned')
