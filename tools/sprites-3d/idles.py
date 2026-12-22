"""The lobby wizards' idles: strip Meshy's clips to what the lobby page plays, small enough to load beside the models.

usage: python tools/sprites-3d/idles.py [source.glb]      (numpy)
Reads tools/sprites-3d/output/wizard/idles.glb, or a fresh Meshy download (whose bones and moves are kept there, without
its mesh and pictures), and writes game/content/assets/lobby/idles.glb: the bones, and each clip's turns at 15 a second
(as normalized shorts) with the hips' travel. The wizard's own model has the same bones, so lobby-scene.ts plays the
clips on it.
"""
import json, struct, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
KEEP = ROOT / 'tools/sprites-3d/output/wizard/idles.glb'
OUT = ROOT / 'game/content/assets/lobby/idles.glb'
# Meshy's name -> the lobby's (lobby-scene.ts IDLES)
NAMES = {'Idle': 'stand', 'Big_Wave_Hello': 'wave', 'Confused_Scratch': 'scratch', 'Dozing_Elderly': 'doze',
         'Gentlemans_Bow': 'bow', 'Motivational_Cheer': 'cheer', 'happy_jump_m': 'jump', 'Mirror_Viewing': 'preen'}
FPS = 15


def read(path):
    b = Path(path).read_bytes()
    n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]


def values(doc, blob, i):
    a = doc['accessors'][i]
    v = doc['bufferViews'][a['bufferView']]
    n = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
    if a['componentType'] != 5126 or v.get('byteStride', 4 * n) != 4 * n:
        raise SystemExit('expected tightly packed floats')
    return np.frombuffer(blob, '<f4', a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)


class Glb:
    def __init__(self, nodes, scenes):
        self.doc = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': scenes, 'nodes': nodes, 'accessors': [], 'bufferViews': [], 'animations': []}
        self.blob = b''

    def add(self, arr, kind, comp, norm=False, limits=False):
        raw = arr.tobytes()
        self.doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(self.blob), 'byteLength': len(raw)})
        a = {'bufferView': len(self.doc['bufferViews']) - 1, 'componentType': comp, 'count': len(arr), 'type': kind}
        if norm: a['normalized'] = True
        if limits: a.update(min=[float(arr.min())], max=[float(arr.max())])
        self.doc['accessors'].append(a)
        self.blob += raw + b'\0' * (-len(raw) % 4)
        return len(self.doc['accessors']) - 1

    def write(self, path):
        self.doc['buffers'] = [{'byteLength': len(self.blob)}]
        j = json.dumps(self.doc, separators=(',', ':')).encode()
        j += b' ' * (-len(j) % 4)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(self.blob)) + struct.pack('<I4s', len(j), b'JSON') + j
                         + struct.pack('<I4s', len(self.blob), b'BIN\0') + self.blob)
        print(path.relative_to(ROOT), path.stat().st_size // 1024, 'KB')


def pack(doc, blob, small):
    nodes = [{k: v for k, v in n.items() if k not in ('mesh', 'skin')} for n in doc['nodes']]
    g = Glb(nodes, doc['scenes'])
    for an in doc['animations']:
        name = NAMES.get(an['name'], an['name'])
        chans, samps, times = [], [], {}
        for c in an['channels']:
            node, path = c['target']['node'], c['target']['path']
            if path != 'rotation' and not (path == 'translation' and nodes[node].get('name') == 'Hips'): continue
            s = an['samplers'][c['sampler']]
            t, v = values(doc, blob, s['input'])[:, 0], values(doc, blob, s['output'])
            if small:
                at = np.append(np.arange(0, t[-1], 1 / FPS), t[-1]).astype('<f4')
                if path == 'rotation':   # neighbours on the same side, so a mix between them is the short way round
                    flip = np.cumprod(np.where((v[1:] * v[:-1]).sum(1) < 0, -1, 1))
                    v = v * np.concatenate([[1], flip])[:, None]
                v = np.stack([np.interp(at, t, v[:, k]) for k in range(v.shape[1])], 1)
                if path == 'rotation': v /= np.linalg.norm(v, axis=1, keepdims=True)
                t = at
            key = t.tobytes()
            if key not in times: times[key] = g.add(t.astype('<f4'), 'SCALAR', 5126, limits=True)
            if path == 'rotation' and small: out = g.add(np.round(v * 32767).astype('<i2'), 'VEC4', 5122, norm=True)
            else: out = g.add(v.astype('<f4'), 'VEC4' if path == 'rotation' else 'VEC3', 5126)
            samps.append({'input': times[key], 'output': out, 'interpolation': 'LINEAR'})
            chans.append({'sampler': len(samps) - 1, 'target': c['target']})
        g.doc['animations'].append({'name': name if small else an['name'], 'channels': chans, 'samplers': samps})
    return g


if len(sys.argv) > 1: pack(*read(sys.argv[1]), False).write(KEEP)
pack(*read(KEEP), True).write(OUT)
