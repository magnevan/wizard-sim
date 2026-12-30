"""The oath's two bodies, made ready to move: what oath_moves.py makes the king's and Yrsa's moves on.

From Meshy's rigged files (tools/meshy/meshy.py rig: walking.glb, running.glb) and the props of oath_props.py. Plain Python with
numpy, scipy and Pillow. What Meshy's rig couldn't give is made here:

- The cloak hung on the legs and split with every step. It gets six bones of its own, two strings of three down the back, and
  Cloth moves them: cloth that hangs, swings and lies on the legs, from the pose of everything else.
- What they hold is a node of its own on a bone, `<name> carrier`, at the grip.
- A Doll is posed by where its hips, back, feet, fists and blade are, and not by its joints' turns.

Metres, y up, +z ahead, +x to the body's left. A turn about y is to its left.
"""
import io

import numpy as np
from PIL import Image
from scipy import ndimage

from carry_moves import Rig, about_x, about_y, arc, inverse, join, read, slerp, times, turned, unit

FPS = 30
TYPES = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def about_z(a): return np.array([0, 0, np.sin(a / 2), np.cos(a / 2)])
def smooth(a, b, x): u = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)


def frame(y, x):
    """The turn that takes +y to `y` and +x as near to `x` as that leaves it."""
    y = unit(np.array(y, float)); x = np.array(x, float); x = unit(x - y * (x @ y)); z = np.cross(x, y)
    m = np.array([x, y, z]).T; w = np.sqrt(max(0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2
    if w > 1e-3: return unit(np.array([(m[2, 1] - m[1, 2]) / (4 * w), (m[0, 2] - m[2, 0]) / (4 * w), (m[1, 0] - m[0, 1]) / (4 * w), w]))
    v = np.sqrt(np.maximum(0, 1 + np.array([m[0, 0] - m[1, 1] - m[2, 2], m[1, 1] - m[0, 0] - m[2, 2], m[2, 2] - m[0, 0] - m[1, 1]]))) / 2
    k = int(np.argmax(v)); i, j = (k + 1) % 3, (k + 2) % 3; q = np.zeros(4); q[k] = v[k]
    q[i], q[j], q[3] = (m[i, k] + m[k, i]) / (4 * v[k]), (m[j, k] + m[k, j]) / (4 * v[k]), (m[j, i] - m[i, j]) / (4 * v[k])
    return unit(q)


def get(j, blob, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = np.dtype(TYPES[a['componentType']]); w = WIDTH[a['type']]
    o, step = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride') or w * t.itemsize
    raw = np.frombuffer(bytes(blob[o:o + step * (a['count'] - 1) + w * t.itemsize]), 'u1')
    return np.stack([np.frombuffer(raw[k * step:k * step + w * t.itemsize].tobytes(), t) for k in range(a['count'])]) if step != w * t.itemsize else np.frombuffer(raw.tobytes(), t).reshape(-1, w)


class Body(Rig):
    """A rigged body with its cloak on bones of its own and its things on theirs. `cloth(rgb, at)` says which corners are cloak."""

    def __init__(self, folder, cloth, hang, paint):
        j, blob = join(f'{folder}/walking.glb', {'walk': f'{folder}/walking.glb', 'run': f'{folder}/running.glb'})
        for n in j['nodes']: n.pop('scale', None) if np.allclose(n.get('scale', 1), 1) else None
        super().__init__(j, blob)
        self.meshy = {k: self.tracks(k) for k in ('walk', 'run')}
        prim = j['meshes'][0]['primitives'][0]; at = prim['attributes']
        self.P, self.N, self.UV = (get(j, self.blob, at[k]).astype(float) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0'))
        self.tri = get(j, self.blob, prim['indices']).reshape(-1, 3).astype(int)
        self.names = [j['nodes'][i]['name'] for i in j['skins'][0]['joints']]
        J, W = get(j, self.blob, at['JOINTS_0']).astype(int), get(j, self.blob, at['WEIGHTS_0']).astype(float)
        if W.max() > 1.5: W /= W.max()
        self.W = np.zeros((len(self.P), len(self.names) + 6)); np.add.at(self.W, (np.arange(len(J))[:, None], J), W); self.W /= self.W.sum(1, keepdims=True)
        v = j['bufferViews'][j['images'][0]['bufferView']]; art = Image.open(io.BytesIO(bytes(self.blob[v['byteOffset']:v['byteOffset'] + v['byteLength']]))).convert('RGB')
        self.art = np.asarray(art).astype(float) / 255; self.gear = []; self.empty = []; self.anims = []
        self.key = np.unique(self.P.round(4), axis=0, return_inverse=True)[1].ravel()
        rgb = self.seen()
        self.art = paint(self.art, self.texels(self.P), lambda pick, rounds: self.texels(self.spread(pick(rgb), rounds)[:, None])[..., 0])
        self.hang(cloth(rgb, self.P), *hang)

    def seen(self): n = self.art.shape[0]; px = np.clip((self.UV * n).astype(int), 0, n - 1); return self.art[px[:, 1], px[:, 0]]

    def spread(self, on, rounds):
        """For each corner how much of what lies round it is `on`, going `rounds` corners out (corners at one place are one)."""
        key = self.key; m = key.max() + 1; e = key[self.tri]; near = np.concatenate([e[:, [0, 1]], e[:, [1, 2]], e[:, [2, 0]]]); c = np.bincount(key, on, m) / np.bincount(key, minlength=m)
        for _ in range(rounds):
            s, k = c.copy() * 2, np.full(m, 2.)
            for a, b in ((0, 1), (1, 0)): np.add.at(s, near[:, a], c[near[:, b]]); np.add.at(k, near[:, a], 1)
            c = s / k
        return c[key]

    def texels(self, of):
        """What each point of its picture has of a thing that every corner has (nan where no face is)."""
        n = self.art.shape[0]; out = np.full((n, n, of.shape[1]), np.nan)
        for t in self.tri:
            uv = self.UV[t] * n; lo, hi = np.floor(uv.min(0)).astype(int), np.ceil(uv.max(0)).astype(int) + 1
            if (hi - lo).max() > n / 2: continue
            y, x = np.mgrid[max(lo[1], 0):min(hi[1], n), max(lo[0], 0):min(hi[0], n)]
            (ax, ay), (bx, by), (cx, cy) = uv; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(d) < 1e-9 or not x.size: continue
            u = ((by - cy) * (x + .5 - cx) + (cx - bx) * (y + .5 - cy)) / d; v = ((cy - ay) * (x + .5 - cx) + (ax - cx) * (y + .5 - cy)) / d
            on = (u > -.05) & (v > -.05) & (u + v < 1.05); w = np.stack([u, v, 1 - u - v], -1)[on]
            out[y[on], x[on]] = w @ of[t]
        return out

    def hang(self, cloth, top, foot, apart):
        """The cloak's six bones, from `top` to `foot` (metres up), `apart` from the middle, and its corners on them."""
        on = self.spread(cloth, 4) > 0.5; self.cloth = on
        spine = self.at['Spine']; self.chain = {}
        levels = np.linspace(top, foot, 4)
        for side, s in (('Left', 1), ('Right', -1)):
            pts = []
            for y in levels:
                q = self.P[on & (np.abs(self.P[:, 1] - y) < 0.06) & (np.abs(self.P[:, 0] - s * apart) < 0.1)]
                pts.append(np.array([s * apart, y, np.median(q[:, 2])]))
            self.chain[side] = np.array(pts); up = spine
            for k in range(3):
                pt, pq, _ = self.world(self.rest, up); i = len(self.j['nodes']); name = f'{side}Cloak{k + 1}'
                self.j['nodes'].append({'name': name, 'translation': list(map(float, turned(inverse(pq), pts[k] - pt))), 'rotation': list(map(float, inverse(pq))), 'children': []})
                self.j['nodes'][up].setdefault('children', []).append(i); self.parent[i] = up; self.at[name] = i
                self.rest[i] = [np.array(self.j['nodes'][i]['translation']), np.array(self.j['nodes'][i]['rotation']), np.ones(3)]
                self.bind[name] = self.world(self.rest, i); self.names.append(name); up = i
        for i in range(len(self.j['nodes'])):
            if self.j['nodes'][i].get('children') == []: self.j['nodes'][i].pop('children')
        # cloth and body are one skin in Meshy's model, and a face across both would be drawn out into a web: it becomes two, one that
        # goes with the cloth and one that stays with the body, so that neither has a hole along the seam
        mixed = on[self.tri].any(1) & ~on[self.tri].all(1) & (self.P[self.tri][:, :, 1].min(1) < top - 0.05); self.mixed = int(mixed.sum()); both = self.tri[mixed]; twins = []
        for cloth_side in (True, False):
            t = both.copy(); odd = np.unique(t[on[t] != cloth_side]); to = np.arange(len(self.P)); to[odd] = len(self.P) + np.arange(len(odd)); twins.append(to[t])
            self.P, self.N, self.UV, self.W, self.key = (np.concatenate([a, a[odd]]) for a in (self.P, self.N, self.UV, self.W, self.key)); on = np.append(on, np.full(len(odd), cloth_side))
        self.tri = np.concatenate([self.tri[~mixed], *twins]); self.cloth = on
        # down the string: from the back's bones to the first of its own over a hand's breadth, then from one to the next
        y, x = self.P[:, 1], self.P[:, 0]; own = np.where(on, smooth(top + 0.09, top - 0.07, y), 0)
        gap = (top - foot) / 3; third = np.clip((top - y) / gap - 0.5, 0, 2); left = smooth(-apart, apart, x)
        self.W *= (1 - own)[:, None]; base = len(self.names) - 6
        # what is left of the legs' hold on cloth near its top goes to the back
        legs = [k for k, b in enumerate(self.names[:base]) if 'Leg' in b or 'Foot' in b or 'Toe' in b]
        self.W[on, self.names.index('Spine02')] += self.W[np.ix_(on, legs)].sum(1); self.W[np.ix_(np.where(on)[0], legs)] = 0
        for k in range(3):
            part = own * np.clip(1 - np.abs(third - k), 0, 1); self.W[:, base + k] += part * left; self.W[:, base + 3 + k] += part * (1 - left)

    def hold(self, name, bone, file, at, turn):
        """A thing on a bone: its own origin at `at` with its axes turned by `turn`, both as the body stands in its first pose."""
        j, blob = read(file); p = j['meshes'][0]['primitives'][0]; im = j['bufferViews'][j['images'][0]['bufferView']]
        bt, bq, _ = self.bind[bone]; i = len(self.j['nodes'])
        self.j['nodes'] += [{'name': f'{name} carrier', 'translation': turned(inverse(bq), np.array(at, float) - bt).tolist(), 'rotation': times(inverse(bq), turn).tolist(), 'children': [i + 1]}, {'name': name, 'mesh': len(self.gear) + 1}]
        self.j['nodes'][self.at[bone]].setdefault('children', []).append(i); self.parent[i], self.parent[i + 1] = self.at[bone], i
        for k in (i, i + 1): self.rest[k] = [np.array(self.j['nodes'][k].get('translation', [0, 0, 0]), float), np.array(self.j['nodes'][k].get('rotation', [0, 0, 0, 1]), float), np.ones(3)]
        self.at[f'{name} carrier'], self.at[name] = i, i + 1
        self.gear.append((name, *(get(j, blob, p['attributes'][k]) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0')), get(j, blob, p['indices']).ravel(), blob[im.get('byteOffset', 0):im.get('byteOffset', 0) + im['byteLength']]))

    def carry(self, name, bone):
        """A place on a bone with nothing at it: the game draws there what he carries in both hands."""
        i = len(self.j['nodes']); self.j['nodes'].append({'name': name, 'translation': [0, 0, 0], 'rotation': [0, 0, 0, 1]}); self.j['nodes'][self.at[bone]].setdefault('children', []).append(i)
        self.parent[i], self.at[name], self.rest[i] = self.at[bone], i, [np.zeros(3), np.array([0, 0, 0, 1.]), np.ones(3)]; self.empty.append(name)

    def add(self, name, poses, fps=FPS): self.anims.append((name, poses, fps))

    def save(self, path, tex=1024):
        out, views, acc = bytearray(), [], []

        def view(raw, **how):
            out.extend(b'\0' * (-len(out) % 4)); views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(raw), **how}); out.extend(raw); return len(views) - 1

        def put(a, kind, dtype='<f4', **how):
            a = np.asarray(a, dtype); a = a.reshape(-1, WIDTH[kind]); d = {'bufferView': view(a.tobytes(), **how), 'componentType': {'<f4': 5126, '<u4': 5125, '<u2': 5123, 'u1': 5121}[dtype], 'count': len(a), 'type': kind}
            if kind in ('SCALAR', 'VEC3') and dtype == '<f4': d['min'], d['max'] = a.min(0).astype(float).tolist(), a.max(0).astype(float).tolist()
            acc.append(d); return len(acc) - 1
        used = np.unique(self.tri); to = np.full(len(self.P), -1); to[used] = np.arange(len(used))
        W = self.W[used]; best = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, best, 1); w /= w.sum(1, keepdims=True)
        skin = {'POSITION': put(self.P[used], 'VEC3', target=34962), 'NORMAL': put(self.N[used], 'VEC3', target=34962), 'TEXCOORD_0': put(self.UV[used], 'VEC2', target=34962), 'JOINTS_0': put(best, 'VEC4', 'u1', target=34962), 'WEIGHTS_0': put(w, 'VEC4', target=34962)}
        jpg = io.BytesIO(); Image.fromarray((np.clip(self.art, 0, 1) * 255).round().astype('uint8')).resize((tex, tex), Image.LANCZOS).save(jpg, 'JPEG', quality=92, subsampling=0)
        images = [jpg.getvalue(), *(g[5] for g in self.gear)]
        meshes = [{'name': 'body', 'primitives': [{'attributes': skin, 'indices': put(to[self.tri], 'SCALAR', '<u4', target=34963), 'material': 0}]}]
        for k, (name, P, N, UV, I, _) in enumerate(self.gear): meshes.append({'name': name, 'primitives': [{'attributes': {'POSITION': put(P, 'VEC3', target=34962), 'NORMAL': put(N, 'VEC3', target=34962), 'TEXCOORD_0': put(UV, 'VEC2', target=34962)}, 'indices': put(I, 'SCALAR', '<u4', target=34963), 'material': k + 1}]})
        joints = [self.at[b] for b in self.names]; ibm = []
        for i in joints:
            t, q, _ = self.world(self.rest, i); m = np.eye(4); m[:3, :3] = np.array([turned(inverse(q), v) for v in np.eye(3)]).T; m[:3, 3] = -turned(inverse(q), t); ibm.append(m.T.ravel())
        anims, slides = [], [self.at[b] for b in getattr(self, 'slides', ())]
        for name, poses, fps in self.anims:
            ts = put(np.arange(len(poses)) / fps, 'SCALAR'); a = {'name': name, 'samplers': [], 'channels': []}
            for i in [*joints, *(self.at[f'{g[0]} carrier'] for g in self.gear), *(self.at[n] for n in self.empty)]:
                q = np.array([p[i][1] for p in poses])
                for k in range(1, len(q)):
                    if q[k] @ q[k - 1] < 0: q[k] *= -1
                parts = [('rotation', q, 'VEC4')]
                if i == self.at['Hips'] or i not in joints or i in slides: parts.append(('translation', np.array([p[i][0] for p in poses]), 'VEC3'))
                if slides and (i not in joints or i in slides): parts.append(('scale', np.array([p[i][2] for p in poses]), 'VEC3'))      # (a thing out of sight is a thing of no size)
                for part, v, kind in parts: a['samplers'].append({'input': ts, 'output': put(v, kind), 'interpolation': 'LINEAR'}); a['channels'].append({'sampler': len(a['samplers']) - 1, 'target': {'node': i, 'path': part}})
            anims.append(a)
        mats = [{'name': n, 'doubleSided': k == 0, 'pbrMetallicRoughness': {'baseColorTexture': {'index': k}, 'metallicFactor': 0, 'roughnessFactor': 0.85}} for k, n in enumerate(['body', *(g[0] for g in self.gear)])]
        nodes = [dict(n) for n in self.j['nodes']]; body = next(n for n in nodes if 'skin' in n or n.get('name') == 'Mesh_0'); body.update(mesh=0, skin=0, name='body')
        doc = {'asset': {'version': '2.0', 'generator': 'wizard-sim oath_moves.py'}, 'scene': 0, 'scenes': self.j['scenes'], 'nodes': nodes, 'meshes': meshes, 'materials': mats, 'skins': [{'joints': joints, 'inverseBindMatrices': put(ibm, 'MAT4'), 'skeleton': self.at['Hips']}],
               'textures': [{'source': k, 'sampler': 0} for k in range(len(images))], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], 'images': [{'bufferView': view(b), 'mimeType': 'image/jpeg'} for b in images], 'animations': anims}
        doc['accessors'], doc['bufferViews'] = acc, views; self_j, self_b = self.j, self.blob; self.j, self.blob = doc, out
        try: self.write(path)
        finally: self.j, self.blob = self_j, self_b
        print(path.split('/')[-1], len(self.tri), 'triangles and', sum(len(g[4]) // 3 for g in self.gear), 'in hand;', self.mixed, 'faces of cloth and body parted;', len(out) // 1024, 'KB')


# ---- cloth ----
class Cloth:
    """The cloak's two strings: they hang from the back, swing, and lie on hips, thighs, shins and ground."""
    STEP, PULL, HOLD = 1 / 120, 7.5, 0.975
    LIMBS = [(a + b, a + c) for a in ('Left', 'Right') for b, c in (('UpLeg', 'Leg'), ('Leg', 'Foot'))] + [('Hips', 'Spine01')]

    def __init__(self, rig, thick=(0.15, 0.14, 0.2)):
        self.rig = rig; self.long = {s: np.linalg.norm(np.diff(c, axis=0), axis=1) for s, c in rig.chain.items()}
        at = {b: rig.bind[b][0] for l in self.LIMBS for b in l}; self.r = {}
        for a, b in self.LIMBS:
            want = thick[2] if a == 'Hips' else thick[0] if 'Up' in a else thick[1]
            for s, c in rig.chain.items():
                for k in range(1, 4): self.r[a, s, k] = min(want, 0.97 * self.off(c[k], at[a], at[b])[0])   # it doesn't touch them as they stand

    @staticmethod
    def off(p, a, b):
        d = b - a; q = a + d * np.clip((p - a) @ d / (d @ d), 0, 1); v = p - q; n = np.linalg.norm(v); return n, v / max(n, 1e-6)

    def run(self, poses, loop, wind=0, floor=0.03, lies=None):
        """Puts the cloak's turns into the poses. `wind`: m/s it is blown back, as he walks. `lies` (s, s, m): from the one to the other it comes to lie that much further off the legs."""
        rig = self.rig; n = len(poses) - 1 if loop else len(poses); at = []
        for p in poses:
            back, turn, _ = rig.world(p, 'Spine'); since = times(turn, inverse(rig.bind['Spine'][1]))
            at.append((back, since, {b: rig.world(p, b)[0] for l in self.LIMBS for b in l}))
        hung = lambda k: {s: at[k][0] + np.array([turned(at[k][1], v - rig.bind['Spine'][0]) for v in c]) for s, c in rig.chain.items()}
        now = hung(0); was = {s: v.copy() for s, v in now.items()}; out = [None] * len(poses); sub = round(1 / FPS / self.STEP)
        rounds = range(-4 * n if loop else -45, n + (1 if loop else 0))
        for f in rounds:
            f0, f1 = ((f % n, f % n + 1) if loop else (max(f - 1, 0), max(f, 0)))
            if loop: f0, f1 = (f - 1) % n, (f - 1) % n + 1
            off = lies[2] * smooth(lies[0], lies[1], max(f, 0) / FPS) if lies else 0
            for u in np.arange(1, sub + 1) / sub:
                back = at[f0][0] * (1 - u) + at[f1][0] * u; since = slerp(at[f0][1], at[f1][1], u); limb = {b: at[f0][2][b] * (1 - u) + at[f1][2][b] * u for b in at[f0][2]}
                rest = {s: back + np.array([turned(since, v - rig.bind['Spine'][0]) for v in c]) for s, c in rig.chain.items()}
                for s, c in now.items():
                    v = (c - was[s]) * self.HOLD; v[:, 2] -= (v[:, 2] + wind * self.STEP) * 0.03; was[s] = c.copy(); c += v; c[:, 1] -= self.PULL * self.STEP ** 2
                    c += (rest[s] - c) * np.array([1, 0.005, 0.0015, 0.0007])[:, None]                    # stiff cloth: it would lie as it lay
                for _ in range(8):
                    for s, c in now.items():
                        c[0] = rest[s][0]
                        for k in range(3):
                            d = c[k + 1] - c[k]; l = np.linalg.norm(d); e = d * (1 - self.long[s][k] / l)
                            if k: c[k] += e / 2; c[k + 1] -= e / 2
                            else: c[1] -= e
                        for k in range(1, 4):
                            for a, b in self.LIMBS:
                                away, way = self.off(c[k], limb[a], limb[b]); r = self.r[a, s, k] + (off if a != 'Hips' else 0)
                                if away < r: c[k] += way * (r - away)
                            c[k, 1] = max(c[k, 1], floor if k < 3 else max(floor, 0.01 + rig.chain[s][3][1] * (c[2, 1] - c[3, 1]) / self.long[s][2], 0.02 + 0.17 * (c[2, 2] - c[3, 2]) / self.long[s][2]))      # (its hem hangs below its last point, and its sides below its back where it lies)
                    d = now['Left'] - now['Right']; l = np.linalg.norm(d, axis=1, keepdims=True); wide = np.linalg.norm(rig.chain['Left'] - rig.chain['Right'], axis=1, keepdims=True)
                    e = d * (1 - np.clip(l, wide * 0.85, wide * 1.15) / l) / 2; e[0] = 0; now['Left'] -= e; now['Right'] += e
            if f >= 0: out[f if loop else f] = {s: c.copy() for s, c in now.items()}
        if loop: out[n] = out[0]
        for p, (back, since, _), strings in zip(poses, at, out):
            for s, c in strings.items():
                for k in range(3):
                    was_way = turned(since, rig.chain[s][k + 1] - rig.chain[s][k]); rig.turn(p, f'{s}Cloak{k + 1}', times(arc(was_way, c[k + 1] - c[k]), since))
        return poses


# ---- posing ----
def way(az, el): az, el = np.radians(az), np.radians(el); return np.array([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)])


def glide(ts, vs, t):
    """Through the values at their times, without going past any of them (a monotone cubic, at rest at both ends)."""
    ts, vs = np.array(ts, float), np.array(vs, float); h = np.diff(ts)[:, None]; d = np.diff(vs, axis=0) / h; m = np.zeros_like(vs)
    if len(ts) > 2:
        w1, w2 = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]; a, b = d[:-1], d[1:]
        with np.errstate(divide='ignore', invalid='ignore'): m[1:-1] = np.where(a * b > 0, (w1 + w2) / (w1 / a + w2 / b), 0)
    k = int(np.clip(np.searchsorted(ts, t, 'right') - 1, 0, len(ts) - 2)); u = np.clip((t - ts[k]) / h[k, 0], 0, 1); H = h[k, 0]
    return (1 + 2 * u) * (1 - u) ** 2 * vs[k] + u * (1 - u) ** 2 * H * m[k] + u * u * (3 - 2 * u) * vs[k + 1] + u * u * (u - 1) * H * m[k + 1]


class Doll:
    """
    Poses a Body. A pose is a dict; every length is metres, every angle degrees:
    hips (x, y, z) from where they stand; hturn (left, forward, to the left side) of the hips; back (left, forward, to the left side) of the chest;
    head (left, down, to the left side), as the world has it; lf, rf (x, y, z, left, toes down) of each foot from where it stands;
    r, l: where each fist is; rp, lp: which way each elbow points; blade (az, el) where what the right fist holds points, and cut (az, el) the way its edge looks;
    horn: 0 at the belt, 1 at the mouth; grab: how far the left fist is from where `l` has it to round the horn;
    face (az, el), top (az, el): where the shield looks and its top points (Yrsa); lhand (az, el), lthumb (az, el): the left fist's knuckles and thumb, where it holds nothing;
    flung: how far the horn is in the left fist and goes with it;
    slab (x, y, z), sturn (left, forward, to the left side): the middle of what he carries in both hands and how it is turned, its face ahead; swide, slow: how far from its middle he holds it, out to its edges and down; both: how far his fists are on it from where `r` and `l` have them.
    """

    def __init__(self, rig, grips, lifts=None):
        self.slab = 'slab' if 'slab' in rig.at else None
        self.lifts = lifts      # what the left hand takes from the belt to the mouth: node, its place on the hips and at the head (as the body stands: a point and a turn), the point and the way along it that the fist takes hold of
        self.twist = {}; self.rig = rig; self.grips = grips      # side: (the middle of the fist, the way out of its thumb's side, the way its knuckles look), as the body stands

    def pose(self, k, over=None):
        """`over`: a pose of Meshy's to keep the hips and legs of."""
        rig = self.rig; p = {i: list(v) for i, v in (over or rig.rest).items()}; g = {n: np.array(v, float) for n, v in k.items()}
        bend = lambda v: times(about_y(np.radians(v[0])), times(about_x(np.radians(v[1])), about_z(np.radians(-v[2]))))
        chest = bend(g['back'])
        if over is None:
            p[rig.at['Hips']][0] = rig.rest[rig.at['Hips']][0] + turned(inverse(rig.world(rig.rest, rig.parent[rig.at['Hips']])[1]) if rig.at['Hips'] in rig.parent else np.array([0, 0, 0, 1.]), g['hips'])
            low = bend(g['hturn']); rig.lean(p, 'Hips', low)
        else: low = times(rig.world(p, 'Hips')[1], inverse(rig.bind['Hips'][1])); chest = times(slerp(np.array([0, 0, 0, 1.]), low, 0.5), chest)
        for b, u in (('Spine02', 0.35), ('Spine01', 0.7), ('Spine', 1)): rig.lean(p, b, slerp(low, chest, u))
        look = bend(g['head']); rig.lean(p, 'neck', slerp(chest, look, 0.5)); rig.lean(p, 'Head', look)
        if over is None:
            for side, f in (('Left', g['lf']), ('Right', g['rf'])):
                s = 1 if side == 'Left' else -1; turn = about_y(np.radians(f[3])); knee = turned(turn, np.array([0.25 * s, 0, 1]))
                heel = rig.bind[side + 'Foot'][0] + f[:3]; toe = rig.bind[side + 'ToeBase'][0] - rig.bind[side + 'Foot'][0]
                tip = times(turn, about_x(np.radians(f[4]))); heel = heel + turned(turn, toe) - turned(tip, toe)       # (it rolls over its toes)
                rig.reach(p, side, heel, knee + g['knees'][0 if s > 0 else 1] * np.array([s, 0, 0]), ('UpLeg', 'Leg', 'Foot'))
                rig.lean(p, side + 'Foot', tip); rig.lean(p, side + 'ToeBase', slerp(turn, tip, smooth(62, 95, f[4])) if f[4] > 0 else tip)
        if self.lifts and 'horn' in g:
            node, belt, mouth, hold, along = self.lifts; u = g['horn'].item(); ends = []
            for bone, (at, turn) in (('Hips', belt), ('Head', mouth)):
                t, q, _ = rig.world(p, bone); since = times(q, inverse(rig.bind[bone][1])); ends.append((t + turned(since, at - rig.bind[bone][0]), times(since, turn)))
            at = ends[0][0] * (1 - u) + ends[1][0] * u + np.sin(np.pi * u) * np.array([0.1, 0, 0.14]); turn = slerp(ends[0][1], ends[1][1], u)
            f = g['flung'].item() if 'flung' in g else 0
            if f: own = slerp(turn, times(frame(way(*g['lthumb']), way(*g['lhand'])), inverse(frame(along, (1, 0, 0)))), f); at = at * (1 - f) + (g['l'] - turned(own, hold)) * f; turn = own
            t, q, _ = rig.world(p, 'Hips'); i = rig.at[node]; p[i] = [turned(inverse(q), at - t), times(inverse(q), turn), p[i][2]]
            w = g['grab'].item(); g['l'] = g['l'] * (1 - w) + (at + turned(turn, hold)) * w; own = (way(*g['lthumb']), way(*g['lhand'])); round_it = turned(turn, along)
            g['left'] = slerp(frame(*own), frame(round_it, own[1]), w)
        both = 0
        if self.slab and 'slab' in g:
            turn = bend(g['sturn']); t, q, _ = rig.world(p, 'Spine'); i = rig.at[self.slab]; p[i] = [turned(inverse(q), g['slab'] - t), times(inverse(q), turn), p[i][2]]; both = g['both'].item()
            on = frame(turned(turn, np.array([0, 1, 0.])), turned(turn, np.array([0, 0.15, 1.]))); edges = {s: g['slab'] + turned(turn, np.array([k * g['swide'].item(), -g['slow'].item(), 0])) for s, k in (('Left', 1), ('Right', -1))}
        for side, fist, pole in (('Right', g['r'], g['rp']), ('Left', g['l'], g['lp'])):
            at, thumb, knuckles = self.grips[side]; bind = frame(thumb, knuckles)
            if side == 'Right': want = frame(way(*g['blade']), way(*g['cut']))
            elif 'left' in g: want = g['left']
            elif 'face' in g: want = frame(way(*g['top']), way(*g['face']))
            else: want = frame(way(*g['lthumb']), way(*g['lhand']))
            if both: want = slerp(want, on, both); fist = fist * (1 - both) + edges[side] * both
            q = times(want, inverse(bind)); wrist = fist - turned(q, np.array(at) - rig.bind[side + 'Hand'][0])
            # the shoulder goes some of the way with an arm that goes up or across
            sh = rig.world(p, side + 'Arm')[0]; to = unit(wrist - sh); s = 1 if side == 'Left' else -1; own = turned(inverse(chest), to)
            rig.lean(p, side + 'Shoulder', times(chest, times(about_y(np.radians(-s * 14 * max(0, own[2] - 0.3))), about_z(np.radians(s * 26 * max(0, own[1] + 0.1))))))
            rig.reach(p, side, wrist, unit(turned(chest, pole)))
            self.untwist(p, side, q); rig.lean(p, side + 'Hand', q)
        return p

    def untwist(self, p, side, q):
        """Shares the hand's turn about the arm with the forearm and the upper arm, so that the wrist isn't wrung."""
        rig = self.rig; fore, up = side + 'ForeArm', side + 'Arm'
        elbow, wrist = rig.world(p, fore)[0], rig.world(p, side + 'Hand')[0]; axis = unit(wrist - elbow)
        since = times(times(q, rig.bind[side + 'Hand'][1]), inverse(rig.world(p, side + 'Hand')[1])); a = 2 * np.arctan2(since[:3] @ axis, since[3]); was = self.twist.get(side, 0); a = was + (a - was + np.pi) % (2 * np.pi) - np.pi; self.twist[side] = a      # (on from the pose before: past half a turn it goes on, and doesn't flip)
        about = lambda axis, a: np.append(axis * np.sin(a / 2), np.cos(a / 2))
        top = unit(elbow - rig.world(p, up)[0]); bent = rig.world(p, fore)[1]
        rig.turn(p, up, times(about(top, a * 0.2), rig.world(p, up)[1])); rig.turn(p, fore, times(about(axis, a * 0.65), bent))

    def move(self, keys, length=None, base=None):
        if callable(keys): return [keys(f / FPS) for f in range(round(length * FPS) + 1)]
        return self.keyed(keys, length, base)

    def keyed(self, keys, length=None, base=None):
        """A move from its keys, [(second, {what changes})]: each holds what the one before it had."""
        full, k = [], dict(base or {})
        for t, new in keys: k = {**k, **new}; full.append((t, k))
        ts = [t for t, _ in full]; length = length or ts[-1]; out = []
        for f in range(round(length * FPS) + 1):
            t = f / FPS; now = {}
            for n in full[0][1]:
                vs = np.array([np.atleast_1d(np.array(k[n], float)) for _, k in full]); now[n] = glide(ts, vs, t)
            out.append(now)
        return out
