"""Moves a GLB's embedded textures out to files beside it, so a big generated source stays under GitHub's 100 MB a file.

  python tools/kit/unpack_textures.py <model.glb>

Each embedded image becomes <model>_textures/<name or index>.<ext>, and the GLB points at it by uri. Nothing is
re-encoded: the bytes are the same, and Blender and three.js load the result as before.
"""
import json, os, struct, sys

path = sys.argv[1]
b = open(path, 'rb').read()
n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bin_ = b[20 + n + 8:]
views = [bin_[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in j['bufferViews']]
folder = os.path.splitext(path)[0] + '_textures'; os.makedirs(folder, exist_ok=True)
drop = set()
for i, im in enumerate(j.get('images', [])):
    if 'bufferView' not in im: continue
    ext = {'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp'}[im['mimeType']]
    name = f"{im.get('name') or i}.{ext}"; data = views[im['bufferView']]
    f = os.path.join(folder, name)
    if not (os.path.exists(f) and open(f, 'rb').read() == data):
        if os.path.exists(f): name = f'{i}-{name}'; f = os.path.join(folder, name)
        open(f, 'wb').write(data)
    drop.add(im.pop('bufferView')); im.pop('mimeType'); im['uri'] = f'{os.path.basename(folder)}/{name}'
# the dropped views keep their index (others refer to views by index) but hold nothing
out = bytearray()
for k, (v, data) in enumerate(zip(j['bufferViews'], views)):
    if k in drop: data = b'\0' * 4
    out += b'\0' * (-len(out) % 4)
    v['byteOffset'] = len(out); v['byteLength'] = len(data); out += data
out += b'\0' * (-len(out) % 4)
j['buffers'][0]['byteLength'] = len(out)
js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(out))
glb += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out)
open(path, 'wb').write(glb)
print(f'{os.path.basename(path)}: {len(b) / 1e6:.1f} -> {len(glb) / 1e6:.1f} MB, {len(drop)} textures in {os.path.basename(folder)}/')
