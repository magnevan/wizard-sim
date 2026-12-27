"""One clips.glb from a character's Meshy downloads, where each move came as a whole model of its own: the body once, its colour
as a JPEG, and every move under the name of its folder.

  python tools/sprites-3d/join_moves.py <folder with rig/ and moves/<move>/animation.glb> <out clips.glb> [--size=1024]

`beckon2` and `cower2` lose their number. Needs Pillow. A move whose skeleton isn't the body's stops it.
"""
import io, json, re, struct, sys
from pathlib import Path
from PIL import Image

WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
BYTES = {5121: 1, 5123: 2, 5125: 4, 5126: 4}


def load(path):
    raw = Path(path).read_bytes()
    n = struct.unpack('<I', raw[12:16])[0]
    return json.loads(raw[20:20 + n]), raw[28 + n:]


def view(j, blob, i):
    v = j['bufferViews'][i]
    return blob[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]


def data(j, blob, i):
    """An accessor's own bytes, tightly packed."""
    a = j['accessors'][i]
    v = j['bufferViews'][a['bufferView']]
    size = WIDTH[a['type']] * BYTES[a['componentType']]
    step, at = v.get('byteStride') or size, v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return b''.join(blob[at + k * step:at + k * step + size] for k in range(a['count']))


class Out:
    def __init__(self):
        self.blob, self.views, self.accessors = bytearray(), [], []

    def put(self, raw):
        while len(self.blob) % 4: self.blob.append(0)
        self.views.append({'buffer': 0, 'byteOffset': len(self.blob), 'byteLength': len(raw)})
        self.blob += raw
        return len(self.views) - 1

    def copy(self, j, blob, i):
        a = {k: v for k, v in j['accessors'][i].items() if k != 'byteOffset'}
        self.accessors.append({**a, 'bufferView': self.put(data(j, blob, i))})
        return len(self.accessors) - 1


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    size = next((int(a[7:]) for a in sys.argv if a.startswith('--size=')), 1024)
    src, dst = Path(args[0]), Path(args[1])
    files = {'walk': src / 'rig/walking.glb', 'run': src / 'rig/running.glb'}
    for d in sorted((src / 'moves').iterdir()): files[re.sub(r'\d+$', '', d.name)] = d / 'animation.glb'
    j, blob = load(files['walk'])
    out, prim = Out(), j['meshes'][0]['primitives'][0]
    prim['attributes'] = {k: out.copy(j, blob, v) for k, v in prim['attributes'].items()}
    prim['indices'] = out.copy(j, blob, prim['indices'])
    skin = j['skins'][0]
    skin['inverseBindMatrices'] = out.copy(j, blob, skin['inverseBindMatrices'])
    pbr = j['materials'][0]['pbrMetallicRoughness']
    image = j['images'][j['textures'][pbr['baseColorTexture']['index']]['source']]
    jpg = io.BytesIO()
    Image.open(io.BytesIO(view(j, blob, image['bufferView']))).convert('RGB').resize((size, size), Image.LANCZOS).save(jpg, 'JPEG', quality=88)
    names, animations = {n['name']: i for i, n in enumerate(j['nodes'])}, []
    for move, path in files.items():
        q, raw = load(path)
        if [n['name'] for n in q['nodes']] != [n['name'] for n in j['nodes']]: sys.exit(f'{path}: another skeleton')
        a, made = q['animations'][0], {}
        def once(i):
            if i not in made: made[i] = out.copy(q, raw, i)
            return made[i]
        animations.append({'name': move, 'samplers': [{**s, 'input': once(s['input']), 'output': once(s['output'])} for s in a['samplers']],
                           'channels': [{**c, 'target': {**c['target'], 'node': names[q['nodes'][c['target']['node']]['name']]}} for c in a['channels']]})
    made = {'asset': j['asset'], 'scene': 0, 'scenes': j['scenes'], 'nodes': j['nodes'], 'meshes': j['meshes'], 'skins': j['skins'], 'animations': animations,
            'materials': [{'name': j['materials'][0]['name'], 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0}}],
            'textures': [{'source': 0}], 'images': [{'mimeType': 'image/jpeg', 'bufferView': out.put(jpg.getvalue())}],
            'accessors': out.accessors, 'bufferViews': out.views, 'buffers': [{'byteLength': len(out.blob)}]}
    text = json.dumps(made, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    out.blob += b'\0' * (-len(out.blob) % 4)
    made_len = 12 + 8 + len(text) + 8 + len(out.blob)
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_bytes(struct.pack('<4sII', b'glTF', 2, made_len) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(out.blob), b'BIN\0') + bytes(out.blob))
    print(dst, round(made_len / 1e6, 1), 'MB', [a['name'] for a in animations])


main()
