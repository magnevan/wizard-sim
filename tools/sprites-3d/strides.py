"""Each walk and run clip's stride: how far the ground passes under the body in one loop, in model units, so the game
plays the clip by the distance walked and the feet stay planted (game/packages/client/src/art/live-pose.ts).

usage: python3 tools/sprites-3d/strides.py [--check] [slug ...]     (needs numpy; the whole roster takes a few seconds)
Reads game/content/assets/models/<slug>.glb and writes the strides into <slug>.json. --check writes nothing, and fails on
a stride more than 2% off. export_game.py calls write() for the body it exports.

A foot on the ground goes back under the hips as fast as the body goes forward. So the stride is that speed times the
loop's length: adding up only what the feet do on the ground leaves out the part of a run with both in the air.
why: code/2026-12-23-guides-keep-your-pace
"""
import json, os, struct, sys
import numpy as np

MODELS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../game/content/assets/models')
SAMPLES = 90
# model units above its lowest that a foot's joint still counts as on the ground
PLANTED = 0.02
TYPES = {5126: '<f4', 5123: '<u2', 5122: '<i2', 5121: 'u1', 5120: 'i1'}
WIDTH = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}


class Glb:
    def __init__(self, path):
        data = open(path, 'rb').read()
        n = struct.unpack('<I', data[12:16])[0]
        self.doc, self.bin = json.loads(data[20:20 + n]), data[28 + n:]
        self.nodes = self.doc['nodes']
        self.parent = {c: i for i, x in enumerate(self.nodes) for c in x.get('children', [])}
        self.named = {x.get('name'): i for i, x in enumerate(self.nodes)}

    def read(self, i):
        a = self.doc['accessors'][i]
        view, dtype, width = self.doc['bufferViews'][a['bufferView']], np.dtype(TYPES[a['componentType']]), WIDTH[a['type']]
        at, step = view.get('byteOffset', 0) + a.get('byteOffset', 0), view.get('byteStride', width * dtype.itemsize)
        out = np.array([np.frombuffer(self.bin, dtype, width, at + k * step) for k in range(a['count'])], float)
        return out / np.iinfo(dtype).max if a.get('normalized') else out

    def tracks(self, name):
        anim = next(a for a in self.doc['animations'] if a['name'] == name)
        keys = {}
        for c in anim['channels']:
            s = anim['samplers'][c['sampler']]
            keys[c['target']['node'], c['target']['path']] = self.read(s['input'])[:, 0], self.read(s['output'])
        return keys


def between(track, t):
    times, values = track
    k = int(np.clip(np.searchsorted(times, t), 1, len(times) - 1)) if len(times) > 1 else 0
    if not k: return values[0]
    a, b = values[k - 1], values[k]
    if len(a) == 4 and a @ b < 0: b = -b   # a turn, the short way round
    return a + (b - a) * np.clip((t - times[k - 1]) / (times[k] - times[k - 1]), 0, 1)


def matrix(move, turn, scale):
    x, y, z, w = turn / np.linalg.norm(turn)
    m = np.eye(4)
    m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                          [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                          [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * scale
    m[:3, 3] = move
    return m


def stride(glb, clip, duration):
    """The stride of a clip whose loop lasts `duration` s. The body faces +z."""
    keys = glb.tracks(clip)
    length = max(t[-1] for t, _ in keys.values())
    # (a rig without toe bones stands on its feet alone)
    joints = [glb.named[b if b in glb.named else b.replace('ToeBase', 'Foot')] for b in ('LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase')]

    def world(i, t, cache):
        if i not in cache:
            x = glb.nodes[i]
            own = matrix(*(between(keys[i, path], t) if (i, path) in keys else np.array(x.get(path, rest), float)
                           for path, rest in (('translation', (0, 0, 0)), ('rotation', (0, 0, 0, 1)), ('scale', (1, 1, 1)))))
            cache[i] = world(glb.parent[i], t, cache) @ own if i in glb.parent else own
        return cache[i]

    up, along = np.zeros((SAMPLES, 4)), np.zeros((SAMPLES, 4))
    for k in range(SAMPLES):
        cache = {}
        hips = world(glb.named['Hips'], length * k / SAMPLES, cache)
        for j, i in enumerate(joints):
            m = world(i, length * k / SAMPLES, cache)
            up[k, j], along[k, j] = m[1, 3], m[2, 3] - hips[2, 3]
    up -= up.min(0)
    back = (np.roll(along, 1, 0) - np.roll(along, -1, 0)) / (2 * length / SAMPLES)
    planted = []
    for k in range(SAMPLES):
        for foot in (0, 1):
            j = min((foot, foot + 2), key=lambda j: up[k, j])   # what it stands on: the heel's end or the toes'
            if up[k, j] < PLANTED: planted.append(back[k, j])
    return round(float(np.median(planted)) * duration, 4)


def write(glb_path, meta):
    """Puts the strides of an exported body's cycles into its meta."""
    glb = Glb(glb_path)
    if 'LeftFoot' not in glb.named: return   # on four legs: it only stands about
    for name in ('walk', 'run'):
        if name in meta['clips']: meta['clips'][name]['stride'] = stride(glb, name, meta['clips'][name]['duration'])


def main(args):
    check = '--check' in args
    slugs = [a for a in args if not a.startswith('--')] or sorted(f[:-5] for f in os.listdir(MODELS) if f.endswith('.json'))
    wrong = 0
    for slug in slugs:
        path = os.path.join(MODELS, slug + '.json')
        text = open(path, encoding='utf-8').read()
        meta = json.loads(text)
        if 'walk' not in meta.get('clips', {}): continue
        old = {n: meta['clips'][n].get('stride') for n in ('walk', 'run') if n in meta['clips']}
        write(path[:-5] + '.glb', meta)
        new = {n: meta['clips'][n]['stride'] for n in old}
        off = any(not old[n] or abs(new[n] / old[n] - 1) > 0.02 for n in old)
        wrong += off
        print(slug, *(f'{n} {old[n]} -> {new[n]}' for n in old), 'OFF' if check and off else '')
        if not check: open(path, 'w', encoding='utf-8', newline='\n').write(json.dumps(meta, indent=1) + ('\n' if text.endswith('\n') else ''))
    if check and wrong: sys.exit(f'{wrong} off: run python3 tools/sprites-3d/strides.py')


if __name__ == '__main__':
    main(sys.argv[1:])
