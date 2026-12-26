"""The dead and the sun cult's moves (2026-12-25): one clips.glb each, from what Meshy's agent page made.

  python3 tools/sprites-3d/carry_moves.py <folder of Meshy downloads> [slug ...]

writes output/<slug>/clips.glb: the rigged body with its texture at 1024 px and the moves walk, run, attack, fall and rise
(roles.py names them; then export.sh <slug>). The downloads are /mnt/project-files/power-sources/models/rigged/ in the
project's shared files. Plain Python with numpy and Pillow, no Blender. What Meshy's library couldn't give is made here:

- The skeleton's pitchfork swung about like a loose stick, so in its walk and run both hands hold it (CARRY), and its
  attack is a two-handed stab made from the bind pose (STAB).
- Heavy Hammer Swing lands 1.5 s in. The bruiser's and the knight's run faster and stand up again after it (RETIME),
  and the weapon goes over and down with its edge first (BLOW).

The hands are placed for a pitchfork held as props.py in_hand holds it: PALM and FORK_TILT here are its numbers.
"""
import io, json, os, struct, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
FPS = 30
PALM = 0.42                                                  # past the wrist, in forearm lengths
FORK_TILT = np.array([0, np.sin(0.5), np.cos(0.5)])          # where the pitchfork points in the bind pose (y up, z ahead)
FORK_GRIP = 0.42                                             # metres between the hands

# slug: what its downloads are called, the body's then the clips', and its attack (the skeleton's is replaced by STAB)
PEOPLE = {
    'skeleton': ('skeleton', 'skeleton', 'thrust_slash'), 'cultist': ('cultist-sickle', 'monk', 'right_hand_sword_slash'),
    'cult-bruiser': ('cultist-club', 'brawny_monk', 'heavy_hammer_swing'), 'cult-priest': ('cult-priest', 'masked_cleric', 'mage_spell_cast'),
    'necromancer': ('necromancer', 'grim_witch_hunter', 'mage_spell_cast'), 'dead-knight': ('dead-knight', 'armored_skeleton_knight', 'heavy_hammer_swi'),
}

# the fork lies past the hip and points ahead: held across the belly it read as a tray from the game's camera
# move: (where the fork points, the right hand from the hips in metres, how far ahead of it the left hand is)
CARRY = {
    'run': ((0.06, -0.06, 1), (-0.3, 0.1, 0.0), 0.42),
    'walk': ((0.05, 0.02, 1), (-0.3, 0.06, 0.0), 0.4),
}

# (new second, the clip's second) pairs, then how long the body takes back to its first pose
RETIME = {
    'cult-bruiser': (((0, 0.5), (0.3, 1.08), (0.38, 1.2), (0.5, 1.56), (0.68, 1.6)), 0.42),
    'dead-knight': (((0, 0.5), (0.38, 1.08), (0.48, 1.2), (0.61, 1.56), (0.85, 1.6)), 0.5),
}

# what a big one's weapon does in the blow: (second, degrees up from straight ahead)
# The clip turns the wrists for a hammer it can't see, so the knight struck with the flat of his sword, its point behind him.
BLOW_TILT = 0.3                                              # radians up the weapon points in the bind pose (props.py)
BLOW = {
    'cult-bruiser': ((0, 60), (0.3, 135), (0.38, 120), (0.44, 60), (0.5, -12), (0.68, -12), (1.1, 60)),
    'dead-knight': ((0, 60), (0.38, 140), (0.48, 125), (0.55, 60), (0.61, -14), (0.85, -14), (1.35, 60)),
}
OFF_ARM = (0.45, -0.7, 0.25)                                 # the other hand from its shoulder, in arm lengths, as the chest is turned

# second: hips ahead and down (m), lean and twist (rad), the right hand from the hips, where the fork points, left foot z, right foot z, left foot up
READY = (0, 0.04, 0.08, -0.3, (-0.28, 0.12, 0), (0.08, -0.02, 1), 0.15, -0.15, 0)
STAB = (
    (0, *READY),
    (0.26, -0.12, 0.09, -0.04, -0.6, (-0.3, 0.16, -0.2), (0.1, 0.02, 1), 0.12, -0.15, 0.05),    # drawn back
    (0.36, 0.3, 0.17, 0.36, 0.35, (-0.08, 0.21, 0.33), (0.06, -0.02, 1), 0.46, -0.17, 0),         # struck, a step into it
    (0.52, 0.32, 0.17, 0.38, 0.37, (-0.08, 0.21, 0.34), (0.06, -0.02, 1), 0.46, -0.17, 0),        # held
    (0.7, 0.1, 0.1, 0.16, -0.05, (-0.17, 0.16, 0.1), (0.14, 0, 1), 0.25, -0.15, 0.04),
    (0.92, *READY),
)


# ---- quaternions (x, y, z, w) ----
def unit(v): return v / np.linalg.norm(v)
def inverse(q): return q * np.array([-1, -1, -1, 1])
def about_x(a): return np.array([np.sin(a / 2), 0, 0, np.cos(a / 2)])
def about_y(a): return np.array([0, np.sin(a / 2), 0, np.cos(a / 2)])
def ease(u): return u * u * (3 - 2 * u)


def times(a, b):
    return np.array([a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
                     a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]])


def turned(q, v): return times(times(q, np.append(v, 0)), inverse(q))[:3]


def arc(a, b):
    """The shortest turn that takes direction a to b."""
    a, b = unit(a), unit(b)
    return unit(np.append(np.cross(a, b), 1 + a @ b))


def slerp(a, b, u):
    c = a @ b
    if c < 0: b, c = -b, -c
    if c > 0.9995: return unit(a + (b - a) * u)
    t = np.arccos(c)
    return (np.sin((1 - u) * t) * a + np.sin(u * t) * b) / np.sin(t)


# ---- glb files ----
def read(path):
    data = open(path, 'rb').read()
    n = struct.unpack('<I', data[12:16])[0]
    return json.loads(data[20:20 + n]), data[28 + n:]


def join(body, clips):
    """The skinned body of one file with each clip of the others, as (json, binary). Every texture 1024 px, no scale tracks."""
    j, blob = read(body)
    out, views, accessors = bytearray(), [], []

    def add(raw, **how):
        out.extend(b'\0' * (-len(out) % 4))
        views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(raw), **how})
        out.extend(raw)
        return len(views) - 1

    def raw_view(j, blob, i):
        v = j['bufferViews'][i]; o = v.get('byteOffset', 0)
        return blob[o:o + v['byteLength']]

    moved, renumbered = {}, {}
    prims = [p for m in j['meshes'] for p in m['primitives']]
    for i in sorted({x for p in prims for x in (*p['attributes'].values(), p['indices'])} | {s['inverseBindMatrices'] for s in j['skins']}):
        a = dict(j['accessors'][i]); v = a['bufferView']
        if v not in moved: moved[v] = add(raw_view(j, blob, v), **{k: j['bufferViews'][v][k] for k in ('byteStride', 'target') if k in j['bufferViews'][v]})
        a['bufferView'] = moved[v]; renumbered[i] = len(accessors); accessors.append(a)
    for p in prims:
        p['attributes'] = {k: renumbered[v] for k, v in p['attributes'].items()}
        p['indices'] = renumbered[p['indices']]
    for s in j['skins']: s['inverseBindMatrices'] = renumbered[s['inverseBindMatrices']]
    for im in j['images']:
        jpg = io.BytesIO()
        Image.open(io.BytesIO(raw_view(j, blob, im['bufferView']))).convert('RGB').resize((1024, 1024), Image.LANCZOS).save(jpg, 'JPEG', quality=85)
        im['bufferView'], im['mimeType'] = add(jpg.getvalue()), 'image/jpeg'

    node = {n.get('name'): i for i, n in enumerate(j['nodes'])}
    j['animations'] = []
    for name, path in clips.items():
        k, kb = read(path); clip, taken = k['animations'][0], {}

        def take(i):
            if i not in taken:
                a = dict(k['accessors'][i]); a['bufferView'] = add(raw_view(k, kb, a['bufferView'])[a.pop('byteOffset', 0):])
                taken[i] = len(accessors); accessors.append(a)
            return taken[i]
        j['animations'].append({'name': name, 'samplers': [{**s, 'input': take(s['input']), 'output': take(s['output'])} for s in clip['samplers']],
                                'channels': [{'sampler': c['sampler'], 'target': {'node': node[k['nodes'][c['target']['node']]['name']], 'path': c['target']['path']}}
                                             for c in clip['channels'] if c['target']['path'] != 'scale']})
    j['accessors'], j['bufferViews'] = accessors, views
    return j, out


class Rig:
    """A joined file's skeleton. A pose is {node: [translation, rotation, scale]}, each in its parent's frame; clips can be read as poses and replaced by them."""

    def __init__(self, j, blob):
        self.j, self.blob = j, blob
        self.at = {n.get('name'): i for i, n in enumerate(j['nodes'])}
        self.parent = {c: i for i, n in enumerate(j['nodes']) for c in n.get('children', [])}
        self.rest = {i: [np.array(n.get('translation', [0, 0, 0]), float), np.array(n.get('rotation', [0, 0, 0, 1]), float), np.array(n.get('scale', [1, 1, 1]), float)] for i, n in enumerate(j['nodes'])}
        self.bind = {name: self.world(self.rest, name) for name in self.at}

    def world(self, pose, bone):
        i = self.at[bone] if isinstance(bone, str) else bone
        t, q, s = pose[i]
        if i not in self.parent: return t, q, s
        pt, pq, ps = self.world(pose, self.parent[i])
        return pt + turned(pq, ps * t), times(pq, q), ps * s

    def turn(self, pose, bone, q):
        """Gives a bone the world rotation q."""
        i = self.at[bone]
        pose[i] = [pose[i][0], times(inverse(self.world(pose, self.parent[i])[1]), q), pose[i][2]]

    def lean(self, pose, bone, q): self.turn(pose, bone, times(q, self.bind[bone][1]))

    def palm(self, side): return PALM * (self.bind[side + 'Hand'][0] - self.bind[side + 'ForeArm'][0])

    def reach(self, pose, side, goal, pole, limb=('Arm', 'ForeArm', 'Hand')):
        """Bends a limb so its end is at `goal`, its joint toward `pole`."""
        a, e, h = (side + part for part in limb)
        pa, pe, ph = (self.world(pose, b)[0] for b in (a, e, h))
        upper, lower = np.linalg.norm(pe - pa), np.linalg.norm(ph - pe)
        way = goal - pa
        d = min(np.linalg.norm(way), (upper + lower) * 0.985); way = unit(way)
        c = (upper * upper + d * d - lower * lower) / (2 * upper * d)
        elbow = pa + way * upper * c + unit(pole - way * (pole @ way)) * upper * np.sqrt(max(0, 1 - c * c))
        self.turn(pose, a, times(arc(pe - pa, elbow - pa), self.world(pose, a)[1]))
        pe, ph = self.world(pose, e)[0], self.world(pose, h)[0]
        self.turn(pose, e, times(arc(ph - pe, pa + way * d - pe), self.world(pose, e)[1]))

    def hold_fork(self, pose, right, way, grip):
        """Both hands on the pitchfork: the right palm at `right` from the hips, the fork along `way`, the left palm `grip` ahead."""
        way = unit(np.array(way, float)); q = arc(FORK_TILT, way); palm = turned(q, self.palm('Right'))
        self.reach(pose, 'Right', self.world(pose, 'Hips')[0] + np.array(right, float) - palm, np.array([-1, -0.3, -0.8]))
        self.lean(pose, 'RightHand', q)
        at = self.world(pose, 'RightHand')[0] + palm
        q = arc(self.palm('Left'), np.array([-0.75, 0.1, 0.35]))   # the left hand comes at the shaft from its own side
        self.reach(pose, 'Left', at + way * grip - turned(q, self.palm('Left')), np.array([1, -0.8, -0.1]))
        self.lean(pose, 'LeftHand', q)

    def numbers(self, i):
        a = self.j['accessors'][i]; n = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
        o = self.j['bufferViews'][a['bufferView']].get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(bytes(self.blob[o:o + 4 * n * a['count']]), '<f4').reshape(-1, n).astype(float)

    def clip(self, name): return next(a for a in self.j['animations'] if a['name'] == name)

    def tracks(self, name):
        clip = self.clip(name)
        return {(c['target']['node'], c['target']['path']): tuple(self.numbers(clip['samplers'][c['sampler']][k]) for k in ('input', 'output')) for c in clip['channels']}

    def pose_at(self, tracks, t):
        pose = {i: list(p) for i, p in self.rest.items()}
        for (i, path), (ts, vs) in tracks.items():
            ts = ts[:, 0]; k = np.clip(np.searchsorted(ts, t), 1, len(ts) - 1); u = np.clip((t - ts[k - 1]) / (ts[k] - ts[k - 1]), 0, 1)
            a, b = vs[k - 1], vs[k]
            if path == 'rotation': pose[i][1] = unit(a * (1 - u) + (b if a @ b >= 0 else -b) * u)
            else: pose[i][0] = a * (1 - u) + b * u
        return pose

    def store(self, a, kind):
        a = np.asarray(a, '<f4'); self.blob.extend(b'\0' * (-len(self.blob) % 4))
        self.j['bufferViews'].append({'buffer': 0, 'byteOffset': len(self.blob), 'byteLength': a.nbytes}); self.blob.extend(a.tobytes())
        self.j['accessors'].append({'bufferView': len(self.j['bufferViews']) - 1, 'componentType': 5126, 'count': len(a), 'type': kind, **({'min': [float(a.min())], 'max': [float(a.max())]} if kind == 'SCALAR' else {})})
        return len(self.j['accessors']) - 1

    def replace(self, name, ts, poses):
        """The clip as these whole poses at these seconds."""
        clip = self.clip(name); clip['samplers'], clip['channels'] = [], []; at = self.store(ts, 'SCALAR')

        def track(i, path, values, kind):
            clip['samplers'].append({'input': at, 'output': self.store(values, kind), 'interpolation': 'LINEAR'})
            clip['channels'].append({'sampler': len(clip['samplers']) - 1, 'target': {'node': i, 'path': path}})
        for i in self.j['skins'][0]['joints']:
            q = np.array([p[i][1] for p in poses])
            for k in range(1, len(q)):
                if q[k] @ q[k - 1] < 0: q[k] *= -1
            track(i, 'rotation', q, 'VEC4')
        hips = self.at['Hips']
        track(hips, 'translation', np.array([p[hips][0] for p in poses]), 'VEC3')

    def write(self, path):
        self.blob.extend(b'\0' * (-len(self.blob) % 4)); self.j['buffers'] = [{'byteLength': len(self.blob)}]
        head = json.dumps(self.j, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(head) + len(self.blob)) + struct.pack('<II', len(head), 0x4E4F534A) + head + struct.pack('<II', len(self.blob), 0x004E4942) + self.blob)


# ---- the made moves ----
def carry(rig, name):
    way, right, grip = CARRY[name]
    tracks = rig.tracks(name); ts = tracks[rig.at['RightArm'], 'rotation'][0][:, 0]
    poses = [rig.pose_at(tracks, t) for t in ts]
    for pose in poses: rig.hold_fork(pose, right, way, grip)
    rig.replace(name, ts, poses)


def retime(rig, keys, back):
    tracks = rig.tracks('attack'); new, old = zip(*keys); ts = np.arange(0, new[-1] + back + 1e-6, 1 / FPS)
    first, poses = rig.pose_at(tracks, old[0]), []
    for t in ts:
        pose = rig.pose_at(tracks, np.interp(t, new, old))
        if t > new[-1]:
            u = ease((t - new[-1]) / back)
            pose = {i: [p + (first[i][0] - p) * u, slerp(q, first[i][1], u), s] for i, (p, q, s) in pose.items()}
        poses.append(pose)
    rig.replace('attack', ts, poses)


def blow(rig, keys):
    """Swings the weapon over and down in one upright plane, edge first. The other arm hangs bent out to its side for balance."""
    tracks = rig.tracks('attack'); ts = tracks[rig.at['RightArm'], 'rotation'][0][:, 0]; poses = []
    since = lambda pose, bone: times(rig.world(pose, bone)[1], inverse(rig.bind[bone][1]))    # its turn since the bind pose
    arm = np.linalg.norm(rig.bind['LeftHand'][0] - rig.bind['LeftArm'][0])
    for t in ts:
        pose = rig.pose_at(tracks, t)
        rig.lean(pose, 'RightHand', about_x(BLOW_TILT - np.radians(np.interp(t, *zip(*keys)))))
        chest = since(pose, 'Spine02')
        rig.reach(pose, 'Left', rig.world(pose, 'LeftArm')[0] + turned(chest, np.array(OFF_ARM)) * arm, turned(chest, np.array([1, 0, -0.6])))
        rig.lean(pose, 'LeftHand', since(pose, 'LeftForeArm'))
        poses.append(pose)
    rig.replace('attack', ts, poses)


def stab(rig):
    keys = np.array([np.hstack(k) for k in STAB], float); ts = np.arange(0, keys[-1][0] + 1e-6, 1 / FPS); poses = []
    for t in ts:
        k = min(np.searchsorted(keys[:, 0], t, 'right'), len(keys) - 1)
        u = ease(np.clip((t - keys[k - 1, 0]) / (keys[k, 0] - keys[k - 1, 0]), 0, 1))
        _, ahead, down, lean, twist, *rest = keys[k - 1] * (1 - u) + keys[k] * u
        right, way, (left_z, right_z, lift) = rest[:3], rest[3:6], rest[6:]
        pose = {i: list(p) for i, p in rig.rest.items()}
        pose[rig.at['Hips']][0] = rig.rest[rig.at['Hips']][0] + np.array([0, -down, ahead])
        rig.lean(pose, 'Hips', about_y(twist * 0.35))
        for bone, share in (('Spine', 0.3), ('Spine01', 0.65), ('Spine02', 1)):
            if bone in rig.at: rig.lean(pose, bone, times(about_y(twist * (0.35 + 0.65 * share)), about_x(lean * share)))
        rig.lean(pose, 'neck', about_x(lean * 0.4)); rig.lean(pose, 'Head', about_x(lean * 0.15))   # he keeps looking ahead
        for side, z, up, out in (('Left', left_z, lift, 0.12), ('Right', right_z, 0, -0.35)):
            rig.reach(pose, side, rig.bind[side + 'Foot'][0] + np.array([0, up, z]), np.array([0.15 if side == 'Left' else -0.15, 0, 1]), ('UpLeg', 'Leg', 'Foot'))
            rig.lean(pose, side + 'Foot', about_y(out))
        rig.hold_fork(pose, right, way, FORK_GRIP)
        poses.append(pose)
    rig.replace('attack', ts, poses)


def make(folder, slug):
    body, person, attack = PEOPLE[slug]; files = sorted(os.listdir(folder))
    clip = lambda move: os.path.join(folder, next(f for f in files if f.startswith(f'{person}_{move}__')))
    clips = {'walk': os.path.join(folder, body + '-walk.glb'), 'run': os.path.join(folder, body + '-run.glb'),
             'attack': clip(attack), 'fall': clip('knock_down'), 'rise': clip('arise')}
    rig = Rig(*join(os.path.join(folder, body + '-char.glb'), clips))
    if slug == 'skeleton':
        stab(rig)
        for move in CARRY: carry(rig, move)
    if slug in RETIME: retime(rig, *RETIME[slug]); blow(rig, BLOW[slug])
    out = os.path.join(HERE, 'output', slug, 'clips.glb'); os.makedirs(os.path.dirname(out), exist_ok=True)
    rig.write(out); print(slug, os.path.getsize(out) // 1024, 'KB')


if __name__ == '__main__':
    if len(sys.argv) < 2: raise SystemExit(__doc__)
    for slug in sys.argv[2:] or PEOPLE: make(sys.argv[1], slug)
