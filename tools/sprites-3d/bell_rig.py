"""The supper bell's two bodies, made ready to move: what bell_moves.py makes the troll's and the Cook's moves on.

From Meshy's rigged files (tools/meshy/meshy.py rig) and oath_rig.py's Body and Doll. Plain Python with numpy, scipy and Pillow.

- The troll keeps Meshy's mesh and none of its rig: it hung his hump on his head and his fur on his hands. His skeleton has the
  same bone names, set where his joints are (JOINTS), and every corner goes with the bones it is near, measured through his body
  and not across the air, so that an arm that hangs beside the belly doesn't take the belly along.
- His mouth is cut open along his lips. The tusks go with the jaw, and there is a red inside, a tongue and a pair of eyelids.
- <Side>Hand_End bends the fingers. HatTop lets the Cook's hat flop, and sink when he pulls a lid down on it.

Metres, y up, +z ahead, +x to the body's left; both bodies are 1.7 tall here.
"""
import numpy as np
from scipy import ndimage, sparse
from scipy.sparse.csgraph import dijkstra

from carry_moves import about_x, about_y, inverse, times, turned, unit
from oath_rig import FPS, Body, Doll, about_z, frame, smooth, way


class Plain(Body):
    """A rigged body with no cloak. `slides`: bones that move as well as turn."""
    slides = ()

    def __init__(self, folder, paint=lambda a, at, spread: a): super().__init__(folder, lambda rgb, at: np.zeros(len(at)), (), paint)

    def hang(self, *_): self.W = self.W[:, :len(self.names)]; self.mixed = 0

    def bone(self, name, up, at):
        """One more bone, at a place in the body as it stands, turned as the world is."""
        pt, pq, _ = self.world(self.rest, up); i = len(self.j['nodes'])
        self.rest[i] = [turned(inverse(pq), np.array(at, float) - pt), inverse(pq), np.ones(3)]
        self.j['nodes'].append({'name': name, 'translation': self.rest[i][0].tolist(), 'rotation': self.rest[i][1].tolist()}); self.j['nodes'][self.at[up]].setdefault('children', []).append(i)
        self.parent[i] = self.at[up]; self.at[name] = i; self.bind[name] = self.world(self.rest, i); self.names.append(name)
        self.W = np.concatenate([self.W, np.zeros((len(self.W), 1))], 1)

    def swatch(self, colours, n=9):
        """Paints flat colours into parts of the picture that no face uses; the middle of each, as uv."""
        size = self.art.shape[0]; free = ndimage.binary_erosion(np.isnan(self.texels(self.P)[..., 0]), np.ones((3, 3))); out = []
        for c in colours:
            at = np.argwhere(ndimage.binary_erosion(free, np.ones((n, n)))); y, x = at[0]; here = (slice(y - n // 2, y + n // 2 + 1), slice(x - n // 2, x + n // 2 + 1)); self.art[here] = c; free[here] = False; out.append(((x + .5) / size, (y + .5) / size))
        return out

    def patch(self, P, tri, uv, weights):
        """More skin: its corners, faces, one uv for each corner, and {bone: how much} for each corner."""
        P = np.array(P, float); tri = np.array(tri, int); N = np.zeros_like(P); f = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])
        for k in range(3): np.add.at(N, tri[:, k], f)
        W = np.zeros((len(P), self.W.shape[1]))
        for b, w in weights.items(): W[:, self.names.index(b)] = w
        self.tri = np.concatenate([self.tri, tri + len(self.P)]); self.P = np.concatenate([self.P, P]); self.N = np.concatenate([self.N, N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9)])
        self.UV = np.concatenate([self.UV, np.broadcast_to(uv, (len(P), 2))]); self.W = np.concatenate([self.W, W]); self.key = np.append(self.key, self.key.max() + 1 + np.arange(len(P)))


# ---- the troll ----
def pair(name, x, y, z): return {'Left' + name: (x, y, z), 'Right' + name: (-x, y, z)}


JOINTS = {'Hips': (0, 0.62, -0.06), 'Spine02': (0, 0.76, -0.07), 'Spine01': (0, 0.92, -0.08), 'Spine': (0, 1.1, -0.08), 'neck': (0, 1.17, 0.1), 'Head': (0, 1.2, 0.18), 'head_end': (0, 1.45, 0.3), 'headfront': (0, 1.2, 0.5),
          **pair('Shoulder', 0.12, 1.26, -0.09), **pair('Arm', 0.37, 1.22, -0.08), **pair('ForeArm', 0.62, 0.92, -0.09), **pair('Hand', 0.73, 0.55, -0.07), **pair('Hand_End', 0.765, 0.32, -0.08),
          **pair('UpLeg', 0.2, 0.5, -0.06), **pair('Leg', 0.26, 0.31, 0.03), **pair('Foot', 0.28, 0.13, -0.07), **pair('ToeBase', 0.28, 0.04, 0.09), **pair('Toe_end', 0.28, 0.04, 0.17)}
BOWL, MOUTH = 0.45, (0, 1.14, 0.5)                        # from his fist to the middle of the ladle's bowl, and where his mouth is
JAW, LIP, WIDE = (0, 1.19, 0.25), 1.156, 0.135           # the jaw's hinge; how high the lips meet, and how far to each side
STEP = 0.02                                               # of the grid that his body is measured through


def along(P, line):
    """How far down a line of points each corner is, in joints: 1.5 is halfway from the second to the third."""
    line = np.array(line, float); best, out = np.full(len(P), 9.), np.zeros(len(P))
    for k in range(len(line) - 1):
        d = line[k + 1] - line[k]; u = ((P - line[k]) @ d) / (d @ d); u = np.clip(u, 0 if k else -1, 1 if k < len(line) - 2 else 2); n = np.linalg.norm(P - line[k] - u[:, None] * d, axis=1); on = n < best; best[on], out[on] = n[on], k + u[on]
    return out


def through(P, tri, seeds):
    """How far each corner is from each seed (points and their thickness) by the shortest way inside the body."""
    lo = P.min(0) - 3 * STEP; shape = np.ceil((P.max(0) - lo) / STEP).astype(int) + 3; wall = np.zeros(shape, bool); a, b, c = (P[tri[:, k]] for k in range(3))
    for u in np.linspace(0, 1, 9):
        for v in np.linspace(0, 1 - u, 9): wall[tuple(((a * u + b * v + c * (1 - u - v) - lo) / STEP).round().astype(int).T)] = True
    solid = ndimage.binary_fill_holes(wall) | wall; at = np.argwhere(solid); name = np.full(shape, -1); name[tuple(at.T)] = np.arange(len(at)); rows, cols, far = [], [], []
    for d in np.ndindex(3, 3, 3):
        d = np.array(d) - 1
        if tuple(d) <= (0, 0, 0): continue
        to = name[tuple((at + d).T)]; on = to >= 0; rows.append(np.where(on)[0]); cols.append(to[on]); far.append(np.full(on.sum(), STEP * np.linalg.norm(d)))
    graph = sparse.csr_matrix((np.concatenate(far), (np.concatenate(rows), np.concatenate(cols))), (len(at), len(at))); spot = name[tuple(((P - lo) / STEP).round().astype(int).T)]; out = []
    for line, thick in seeds:
        line = np.array(line, float); pts = np.concatenate([np.linspace(p, q, 12) for p, q in zip(line, line[1:])]); mid = at * STEP + lo
        out.append(dijkstra(graph, False, np.where(np.min([np.linalg.norm(mid - p, axis=1) for p in pts], 0) < thick)[0], min_only=True)[spot])
    return np.array(out)


def weathered(a, at, spread):
    """His fur and his skin a shade darker than the picture (not the snow or the moss on him): the low sun of the pass turns them to pale sand."""
    r, g, b = np.moveaxis(a[..., :3], -1, 0); fur = smooth(0.02, 0.08, r - b) * smooth(-0.005, 0.02, r - g); a = a.copy(); a[..., :3] *= 1 - fur[..., None] * (0.11, 0.11, 0.08); return a


class Troll(Plain):
    slides = ('Tongue', 'Lids')

    def __init__(self, folder):
        super().__init__(folder, weathered); self.skeleton(); self.weigh(); self.mouth()

    def skeleton(self):
        for name, at in JOINTS.items():
            i = self.at[name]; up = self.parent[i]; pt, pq, _ = self.world(self.rest, up); n = self.j['nodes'][i]; self.rest[i] = [turned(inverse(pq), np.array(at) - pt), inverse(pq), np.ones(3)]
            n['translation'], n['rotation'] = self.rest[i][0].tolist(), self.rest[i][1].tolist()
        self.bind = {name: self.world(self.rest, name) for name in self.at}

    def weigh(self):
        P = self.P; J = {k: np.array(v) for k, v in JOINTS.items()}; first = np.unique(self.key, return_index=True)[1]
        arm = lambda s: [J[s + b] for b in ('Arm', 'ForeArm', 'Hand', 'Hand_End')]; leg = lambda s: [J[s + 'UpLeg'] + (0, -0.04, 0), J[s + 'Leg'], J[s + 'Foot'], J[s + 'ToeBase']]
        far = through(P, self.tri, [([(0, 0.62, -0.08), (0, 1.35, -0.1)], 0.3), ([(0, 1.12, 0.4), (0, 1.3, 0.32)], 0.13), *((arm(s), 0.1) for s in ('Left', 'Right')), *((leg(s), 0.09) for s in ('Left', 'Right'))])
        # (his finger tips all but touch his feet)
        low, out = P[:, 1] < 0.17, np.abs(P[:, 0]); far[2:4, low & (out < 0.56)] += 1; far[4:, low & (out > 0.565)] += 1
        share = np.exp(-(far - far.min(0)) / np.array([0.045, 0.035, 0.045, 0.045, 0.045, 0.045])[:, None]); share /= share.sum(0)
        # each corner takes after those round it, so that a tuft of fur goes one way
        e = self.key[self.tri]; m = self.key.max() + 1; near = sparse.csr_matrix((np.ones(e.size * 2), (np.concatenate([e[:, [0, 1, 2]].ravel(), e[:, [1, 2, 0]].ravel()]), np.concatenate([e[:, [1, 2, 0]].ravel(), e[:, [0, 1, 2]].ravel()]))), (m, m)); near = sparse.diags(1 / np.maximum(np.asarray(near.sum(1)).ravel(), 1)) @ near; s = share[:, first].T
        for _ in range(8): s = 0.4 * s + 0.6 * (near @ s)
        torso, head, *limbs = (s[self.key] / s[self.key].sum(1, keepdims=True)).T; W = np.zeros((len(P), len(self.names))); put = lambda bone, w: W.__setitem__((slice(None), self.names.index(bone)), W[:, self.names.index(bone)] + w)
        def chain(share, u, bones, soft):
            """A share handed out down a string of bones: each turns into the next over `soft` joints' length."""
            rest = share
            for k, b in enumerate(bones[1:], 1): on = smooth(k - soft, k + soft, u); put(bones[k - 1], rest * (1 - on)); rest = rest * on
            put(bones[-1], rest)
        neck = 2 * torso * head / np.maximum(torso + head, 1e-6); put('neck', neck); put('Head', head - neck / 2); torso = torso - neck / 2
        for side, a, l in (('Left', limbs[0], limbs[2]), ('Right', limbs[1], limbs[3])):
            between = 1.2 * torso * a / np.maximum(torso + a, 1e-6); put(side + 'Shoulder', between); torso, a = torso - between / 2, a - between / 2
            u = along(P, arm(side)); hand = u > 1.75; s = 1 if side == 'Left' else -1; thumb = (P[:, 2] > -0.03) & (P[:, 0] * s < 0.64) & (P[:, 1] > 0.285) | (P[:, 0] * s < 0.68) & (P[:, 1] > 0.38)
            u = np.where(hand & (u > 2), np.where(thumb, 2, 2 + smooth(0.38, 0.27, P[:, 1])), np.minimum(u, 2)); chain(a, u, [side + b for b in ('Arm', 'ForeArm', 'Hand', 'Hand_End')], 0.3 if side else 0)
            chain(l, along(P, leg(side)), [side + b for b in ('UpLeg', 'Leg', 'Foot', 'ToeBase')], 0.28)
        chain(torso, np.interp(P[:, 1], [0.6, 0.76, 0.92, 1.1], [0, 1, 2, 3]), ['Hips', 'Spine02', 'Spine01', 'Spine'], 0.5); self.W = W

    def mouth(self):
        self.bone('Jaw', 'Head', JAW); self.bone('Tongue', 'Jaw', (0, 1.125, 0.3)); self.bone('Lids', 'Head', (0, 1.33, 0.4))
        head, jaw = self.names.index('Head'), self.names.index('Jaw'); rgb = self.seen(); x, y, z = self.P.T; ax = np.abs(x)
        tusk = (ax > 0.08) & (ax < 0.122) & (y > 1.14) & (y < 1.215) & (z > 0.4) & (rgb.min(1) > 0.36) & (rgb.max(1) > 0.6); self.tusk = tusk
        # the faces that the lips' line crosses are cut in two there
        front = (self.P[self.tri][:, :, 2].min(1) > 0.33) & (np.abs(self.P[self.tri][:, :, 0]).max(1) < WIDE + 0.03) & ~tusk[self.tri].any(1); up = y > LIP; crossed = front & up[self.tri].any(1) & ~up[self.tri].all(1); new, cut = [], {}
        def middle(a, b):
            k = (min(a, b), max(a, b))
            if k not in cut:
                u = (LIP - self.P[k[0], 1]) / (self.P[k[1], 1] - self.P[k[0], 1]); cut[k] = len(self.P)
                for n in ('P', 'N', 'UV', 'W'): v = getattr(self, n); setattr(self, n, np.concatenate([v, (v[k[0]] * (1 - u) + v[k[1]] * u)[None]]))
            return cut[k]
        side = list(np.where(up, 1, -1))
        for t in self.tri[crossed]:
            k = next(k for k in range(3) if (up[t[k]] != up[t[(k + 1) % 3]]) and (up[t[k]] != up[t[(k + 2) % 3]])); a, b, c = np.roll(t, -k); ab, ac = middle(a, b), middle(a, c); new += [(a, ab, ac, up[a]), (ab, b, c, up[b]), (ab, c, ac, up[b])]
        self.tri = self.tri[~crossed]; n0 = len(tusk); low = np.append(~up | tusk, np.zeros(len(self.P) - n0, bool)); rim = np.array(sorted(cut.values()))
        # the corners on the cut are there twice: the first for the upper lip, the second for the lower
        twin = {v: len(self.P) + k for k, v in enumerate(rim)}
        for n in ('P', 'N', 'UV', 'W'): v = getattr(self, n); setattr(self, n, np.concatenate([v, v[rim]]))
        low = np.append(low, np.ones(len(rim), bool)); self.tri = np.concatenate([self.tri, [[v if u else twin.get(v, v) for v in t] for *t, u in new]]).astype(int)
        # a face that joins a tusk to the upper lip stays with the lip, and gets corners of its own for it
        t = self.tri.copy(); tk = np.append(tusk, np.zeros(len(self.P) - n0, bool)); joins = tk[t].any(1) & (~low[t]).any(1); odd = np.unique(t[joins][low[t[joins]]]); to = np.arange(len(self.P)); to[odd] = len(self.P) + np.arange(len(odd)); t[joins] = to[t[joins]]; self.tri = t
        for n in ('P', 'N', 'UV', 'W'): v = getattr(self, n); setattr(self, n, np.concatenate([v, v[odd]]))
        low = np.append(low, np.zeros(len(odd), bool))
        x, y, z = self.P.T; ax = np.abs(x); span = smooth(WIDE + 0.03, WIDE - 0.005, ax); cheek = smooth(1.2, 1.1, y) * smooth(0.2, 0.34, z); down = cheek * (1 - span) + np.where(low, smooth(0.2, 0.32, z) * smooth(1.26, 1.2, y), 0) * span
        self.W = np.concatenate([self.W[:, :], np.zeros((len(self.P) - len(self.W), self.W.shape[1]))]) if len(self.W) < len(self.P) else self.W; self.W[:, jaw] = self.W[:, head] * down; self.W[:, head] *= 1 - down
        self.key = np.unique(np.column_stack([self.P.round(4), low * (span > 0.5)]), axis=0, return_inverse=True)[1].ravel()
        # the inside: a red sheet from each lip back to the throat, a tongue in the jaw, and lids that wait under the brow
        red, deep, pink, lid, lash = self.swatch([(0.42, 0.13, 0.13), (0.16, 0.05, 0.06), (0.86, 0.42, 0.42), (0.68, 0.57, 0.47), (0.2, 0.14, 0.11)]); order = rim[np.argsort(self.P[rim, 0])]; edge = self.P[order[::max(1, len(order) // 24)]]
        for bone, dy in (('Head', 0.012), ('Jaw', -0.012)):
            n = len(edge); mid = edge * (0.86, 1, 0.55) + (0, dy, 0.13); back = np.column_stack([edge[:, 0] * 0.6, np.full(n, LIP), np.full(n, 0.27)]); tri = [q for i in range(n - 1) for q in ((i, i + 1, n + i), (i + 1, n + i + 1, n + i))]
            for a, b, u, v, uv in ((edge, mid, 1, 0.85, red), (mid, back, 0.85, 0.3, deep)):
                w = np.repeat([u, v], n) if bone == 'Jaw' else np.zeros(2 * n); self.patch(np.concatenate([a, b]), tri, uv, {'Jaw': w, 'Head': 1 - w})
        def ball(mid, size, uv, weights, n=10, m=7):
            a, b = np.meshgrid(np.linspace(0, 2 * np.pi, n, endpoint=False), np.linspace(0, np.pi, m)); P = np.column_stack([(np.sin(b) * np.cos(a)).ravel(), np.cos(b).ravel(), (np.sin(b) * np.sin(a)).ravel()]); tri = [q for r in range(m - 1) for i in range(n) for j in [(i + 1) % n] for q in ((r * n + i, r * n + j, r * n + n + i), (r * n + j, r * n + n + j, r * n + n + i))]
            self.patch(P * size + mid, tri, uv(P) if callable(uv) else uv, weights)
        ball((0, 1.118, 0.37), (0.062, 0.02, 0.1), pink, {'Tongue': 1})
        for s in (1, -1): ball((s * 0.075, 1.365, 0.405), (0.036, 0.027, 0.034), lambda P: np.where(P[:, 1:2] < -0.86, lash, lid), {'Lids': 1}, 12, 9)


class Mover(Doll):
    """A Doll whose hands both hang the same way about: rk, lk (az, el) is where each fist's knuckles look and rt, lt (az, el) the way out of its thumb's side.
    grab (right, left): degrees its fingers bend. jaw: degrees open. tongue: 0 in, 1 out. lids: 1 shut. hat (forward, to the left side, sunk 0 to 1)."""

    def pose(self, k, over=None):
        k = dict(k)
        if 'sip' in k: k = self.sips(k)
        more = {n: np.atleast_1d(np.array(k.pop(n), float)) for n in ('grab', 'jaw', 'tongue', 'lids', 'hat', 'away') if n in k}
        k['blade'], k['cut'], k['lthumb'], k['lhand'] = (k.pop(n) for n in ('rt', 'rk', 'lt', 'lk')); p = super().pose(k, over); rig = self.rig
        def own(bone, q): i = rig.at[bone]; p[i] = [p[i][0], times(rig.rest[i][1], q), p[i][2]]
        if 'grab' in more and rig.fingers:
            for side, a in zip(('Right', 'Left'), more['grab']): own(side + 'Hand_End', about_z(np.radians(a) * (1 if side == 'Right' else -1)))
        if 'jaw' in more:
            own('Jaw', about_x(np.radians(more['jaw'][0]))); u = more['tongue'][0]; i = rig.at['Tongue']; own('Tongue', about_x(np.radians(16 * u))); p[i][0] = rig.rest[i][0] + u * np.array([0, 0.062, 0.12])
            i = rig.at['Lids']; p[i] = [rig.rest[i][0] + more['lids'][0] * np.array([0, -0.036, 0.013]), p[i][1], p[i][2]]
        if 'hat' in more: a = more['hat']; own('HatTop', times(about_x(np.radians(a[0])), about_z(np.radians(-a[1])))); i = rig.at['HatTop']; p[i][0] = rig.rest[i][0] + turned(inverse(rig.bind['Head'][1]), np.array([0, -0.15 * a[2], 0])); p[i][2] = np.full(3, 1 - 0.88 * a[2])
        if 'away' in more and 'lid' in rig.held:
            x, y, z, tilt, side = more['away']; t, q, _ = rig.world(p, 'Hips'); i = rig.at['lid carrier']; p[i] = [turned(inverse(q), np.array([x, y, z]) - t), times(inverse(q), times(about_x(np.radians(tilt)), about_z(np.radians(-side)))), p[i][2]]
        for name in rig.held:       # what isn't held in this move is so small that nobody sees it
            i = rig.at[f'{name} carrier']; p[i] = [p[i][0], p[i][1], np.full(3, 1.) if name in self.shown else np.full(3, 1e-3)]
        return p

    shown = ()

    def sips(self, k):
        """sip (x, y, z, az, el, how much): the bowl of what the right fist holds is that far from his mouth, with its handle pointing (az, el) into it and its inside to his face."""
        x, y, z, az, el, much = np.array(k.pop('sip'), float)
        if not much: return k
        t, q, _ = self.rig.world(Doll.pose(self, {**k, 'blade': k['rt'], 'cut': k['rk'], 'lthumb': k['lt'], 'lhand': k['lk']}), 'Head'); mouth = t + turned(times(q, inverse(self.rig.bind['Head'][1])), np.array(MOUTH) - self.rig.bind['Head'][0])
        s = way(az, el); see = unit(np.array([0, -0.35, 1]) - s * (s @ np.array([0, -0.35, 1]))); deg = lambda v: np.degrees([np.arctan2(v[0], v[2]), np.arcsin(v[1])])
        for n, v in (('r', mouth + (x, y, z) - s * BOWL), ('rt', (az, el)), ('rk', deg(see))): k[n] = np.array(k[n], float) * (1 - much) + np.array(v) * much
        return k


def lowest(rig, p):
    """How high the lowest corner of the body is, in a pose."""
    W = rig.W[:, :len(rig.names)]; out = np.zeros(len(rig.P))
    for k, b in enumerate(rig.names):
        on = W[:, k] > 0.01
        if on.any(): t, q, s = rig.world(p, b); T, Q, _ = rig.bind[b]; row = turned(inverse(times(q, inverse(Q))), np.array([0, 1., 0])); out[on] += W[on, k] * (((rig.P[on] - T) * s) @ row + t[1])
    return out.min()


def settles(rig, poses, under=0.012):
    """Lifts him where something of him would go into the ground."""
    up = np.array([max(0, -under - lowest(rig, p)) for p in poses])
    if up.max() < 0.002: return poses
    up = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(up, 3, mode='nearest'), 1.2, mode='nearest'); i = rig.at['Hips']; q = rig.world(rig.rest, rig.parent[i])[1] if i in rig.parent else np.array([0, 0, 0, 1.])
    for p, u in zip(poses, up): p[i] = [p[i][0] + turned(inverse(q), np.array([0, u, 0])), *p[i][1:]]
    return poses


def clean_hat(a, at, spread):
    """The folds in his hat are painted almost black, and from above the deepest looks like a hole in it."""
    y = at[..., 1]; light = a[..., :3].mean(-1); on = np.nan_to_num(smooth(1.25, 1.27, y)) * smooth(0.56, 0.36, light); a = a.copy()
    a[..., :3] += (np.array([0.62, 0.55, 0.46]) - a[..., :3]) * on[..., None] * 0.9; return a


class Cook(Plain):
    slides = ('HatTop',)

    def __init__(self, folder):
        super().__init__(folder, clean_hat); P = self.P; x, y, z = P.T
        for side, s in (('Left', 1), ('Right', -1)):      # his fingers: Meshy's last bone, set at his knuckles
            b = side + 'Hand_End'; i = self.at[b]; pt, pq, _ = self.world(self.rest, self.parent[i]); self.rest[i] = [turned(inverse(pq), np.array([s * 0.625, 0.57, 0.07]) - pt), inverse(pq), np.ones(3)]
            n = self.j['nodes'][i]; n['translation'], n['rotation'] = self.rest[i][0].tolist(), self.rest[i][1].tolist()
            on = np.where((x * s > 0.44) & ~((x * s < 0.515) & (z > 0.06) & (y > 0.5)), smooth(0.6, 0.53, y), 0); k, h = self.names.index(b), self.names.index(side + 'Hand'); all_ = self.W[:, k] + self.W[:, h]; self.W[:, k], self.W[:, h] = all_ * on, all_ * (1 - on)
        self.bind = {name: self.world(self.rest, name) for name in self.at}
        self.bone('HatTop', 'Head', (0, 1.3, -0.03)); hat = np.maximum(smooth(1.28, 1.42, y), ((x > 0.2) & (y > 1.21)).astype(float)); self.W[:, -1] = hat; self.W[:, :-1] *= (1 - hat)[:, None]
        out = P - (0, 1.36, 0); out /= np.linalg.norm(out, axis=1, keepdims=True) + 1e-9; deep = (y > 1.24)[:, None] * smooth(0.5, -0.2, (self.N * out).sum(1))[:, None]      # (the folds of his hat take light as its outside does)
        self.N = self.N * (1 - deep) + out * deep; self.N /= np.linalg.norm(self.N, axis=1, keepdims=True) + 1e-9


def flops(poses, rig, loop, sway=0.9):
    """The hat's top lags behind his head: a weight on a spring, worked out from the finished poses."""
    head = [rig.world(p, 'Head') for p in poses]; top = np.array([t + turned(times(q, inverse(rig.bind['Head'][1])), np.array([0, 0.45, 0])) for t, q, _ in head]); n = len(poses) - 1 if loop else len(poses); at, v, out = top[0].copy(), np.zeros(3), [np.zeros(3)] * len(poses)
    for f in range(-2 * n if loop else 0, n):
        for s in range(4): goal = top[f % n] + (top[min(f % n + 1, len(poses) - 1)] - top[f % n]) * s / 4; v += ((goal - at) * 170 - v * 13) / FPS / 4; at = at + v / FPS / 4
        out[f % n] = at - top[f % n]
    if loop: out[-1] = out[0]
    for p, off, (_, q, _) in zip(poses, out, head):
        off = turned(inverse(times(q, inverse(rig.bind['Head'][1]))), off) * sway / 0.4; off = off / max(1, np.linalg.norm(off) / 0.6); i = rig.at['HatTop']; p[i] = [p[i][0], times(p[i][1], times(about_x(off[2]), about_z(-off[0]))), p[i][2]]
    return poses
