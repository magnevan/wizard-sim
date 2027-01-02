"""Small animals made by script: a body from a few soft shapes that melt together, painted from a drawing of its side and its front, on bones
that the same shapes carry. Which animals: animals.py; how they move: moves.py; all of it: build.py.

Lengths are pixels of the drawing. A shape's place is (X, Y) in the side view, which faces right, and how far it lies to the side.
In the model: x to its left, y up, z forward; the ground is the drawing's floor line.
"""
import io
import json
import struct

import cv2
import fast_simplification
import numpy as np
import xatlas
from PIL import Image
from scipy import ndimage
from skimage import measure

A = np.array
ATLAS = 256


def turn(pitch=0., yaw=0., roll=0.):
    """Degrees. pitch: nose down; yaw: to its left; roll: over to its right."""
    p, y, r = np.radians([pitch, yaw, roll])
    X = A([[1, 0, 0], [0, np.cos(p), -np.sin(p)], [0, np.sin(p), np.cos(p)]])
    Y = A([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    Z = A([[np.cos(r), -np.sin(r), 0], [np.sin(r), np.cos(r), 0], [0, 0, 1]])
    return Y @ X @ Z


class Shape:
    """An ellipsoid or a round stick that belongs to one bone. `k`: how widely it melts into what is there."""
    def __init__(self, bone, at, size, rot=None, to=None, r1=None, k=9., paint=None, both=False, thin=1.):
        self.bone, self.at, self.size, self.rot, self.to, self.r1, self.k, self.paint, self.both = bone, A(at, float), size, np.eye(3) if rot is None else rot, None if to is None else A(to, float), r1, k, paint, both
        self.thin = thin

    def far(self, P):
        if self.thin != 1:   # (pressed flat from the sides, about its own middle line)
            x = self.at[0]; return (self.to_far((P - [x, 0, 0]) / [self.thin, 1, 1] + [x, 0, 0]) * self.thin)
        return self.to_far(P)

    def to_far(self, P):
        if self.to is not None:
            d, r0, r1 = self.to - self.at, self.size, self.r1 if self.r1 is not None else self.size
            h = np.clip(((P - self.at) @ d) / (d @ d), 0, 1)
            return np.linalg.norm(P - self.at - h[..., None] * d, axis=-1) - (r0 + (r1 - r0) * h)
        q, s = (P - self.at) @ self.rot, A(self.size, float)
        a, b = np.linalg.norm(q / s, axis=-1), np.linalg.norm(q / (s * s), axis=-1)
        return a * (a - 1) / np.maximum(b, 1e-9)

    def other(self):
        M = np.diag([-1., 1, 1])
        return Shape(self.bone.replace('.L', '.R'), M @ self.at, self.size, M @ self.rot @ M, None if self.to is None else M @ self.to, self.r1, self.k, self.paint, thin=self.thin)


def melt(a, b, k):
    h = np.clip(0.5 + 0.5 * (a - b) / k, 0, 1)
    return a * (1 - h) + b * h - k * h * (1 - h)


class Drawing:
    """One view with its ground filled out with the animal's own colours, and its painted eyes taken out."""
    def __init__(self, img, box, eyes=(), cut=()):
        x0, y0, x1, y1 = box
        im = np.asarray(img)[y0:y1, x0:x1].astype(np.uint8)
        back = np.median(im[:6].reshape(-1, 3), axis=0)
        on = np.abs(im.astype(int) - back).max(-1) > 10
        lab, n = ndimage.label(ndimage.binary_closing(on, iterations=2))
        on = ndimage.binary_fill_holes(lab == 1 + np.argmax(ndimage.sum(on, lab, range(1, n + 1))))
        mask = np.zeros(on.shape, np.uint8)
        for (x, y, r) in eyes:
            cv2.circle(mask, (int(x - x0), int(y - y0)), int(r), 1, -1)
        if len(eyes):
            im = cv2.inpaint(im, mask, 5, cv2.INPAINT_TELEA)
        # `cut`: what lies over the part wanted, such as an ear over the head, or spines: filled as the ground is
        hide = np.zeros(on.shape, np.uint8)
        for c in cut: cv2.fillPoly(hide, [A([(x - x0, y - y0) for x, y in c], np.int32)], 1)
        on = on & (hide == 0)
        self.on, self.box = on, box
        core = ndimage.binary_erosion(on, iterations=3)
        near = ndimage.distance_transform_edt(~core, return_distances=False, return_indices=True)
        self.im = ndimage.gaussian_filter(im[near[0], near[1]].astype(float), (0.7, 0.7, 0))

    def at(self, X, Y):
        c = [np.clip(Y - self.box[1], 0, self.im.shape[0] - 1), np.clip(X - self.box[0], 0, self.im.shape[1] - 1)]
        return np.stack([ndimage.map_coordinates(self.im[..., i], c, order=1) for i in range(3)], -1)


class Beast:
    """`x0`, `floor`: where the side view's z = 0 and the ground lie. `front`: its middle, how much wider it is drawn, and pairs (Y in the side view, Y in the front view)."""
    def __init__(self, name, sheet, side, front_box, x0, floor, front, bones, shapes, eyes, tall, grain=2.2, faces=2200, more=None, side_eyes=(), front_eyes=(), front_of=('Head', 'Chest'), tone=1., spare=18, side_cut=(), front_cut=()):
        self.paint = (1., 1.); self.name, self.x0, self.floor, self.tall, self.front, self.tone, self.front_of = name, x0, floor, tall, front, tone, front_of
        self.side, self.face = Drawing(sheet, side, side_eyes, side_cut), Drawing(sheet, front_box, front_eyes, front_cut)
        self.names, self.parent, self.rest = [], [], []
        for b, parent, at in bones:
            for s in ((1, -1) if b.endswith('.L') else (0,)):
                n = b if s >= 0 else b.replace('.L', '.R')
                p = parent if s >= 0 or not parent.endswith('.L') else parent.replace('.L', '.R')
                self.names.append(n); self.parent.append(self.names.index(p) if p else -1)
                w = self.spot(at); self.rest.append(w * [s or 1, 1, 1])
        self.rest = A(self.rest)
        self.shapes = []
        for s in shapes:
            s.at = self.spot(s.at); s.to = None if s.to is None else self.spot(s.to)
            self.shapes.append(s)
            if s.both: self.shapes.append(s.other())
        self.eyes, self.grain, self.faces, self.more = eyes, grain, faces, more
        self.spare = spare

    def spot(self, p):
        return A([p[2] if len(p) > 2 else 0., self.floor - p[1], p[0] - self.x0], float)

    def field(self, P):
        d = None
        for s in self.shapes:
            f = s.far(P); d = f if d is None else melt(d, f, s.k)
        return d

    def body(self):
        ends = A([[s.at - max(np.ravel(s.size)) - 4, s.at + max(np.ravel(s.size)) + 4] for s in self.shapes] + [[s.to - s.size - 4, s.to + s.size + 4] for s in self.shapes if s.to is not None])
        lo, hi = ends[:, 0].min(0), ends[:, 1].max(0); g = self.grain
        ax = [np.arange(a, b + g, g) for a, b in zip(lo, hi)]
        P = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
        D = np.stack([self.field(P[i]) for i in range(len(P))])
        V, F, _, _ = measure.marching_cubes(D, 0, spacing=(g, g, g)); V = V + lo
        V, F = fast_simplification.simplify(V.astype(np.float32), F.astype(np.int32), 1 - self.faces / len(F), agg=7)
        assert len(F) < self.faces * 1.3, len(F)
        V = V.astype(float)
        for _ in range(3): V -= (self.field(V) * 0.8)[:, None] * self.normal(V)
        V[:, 1] = np.maximum(V[:, 1], 0)
        # (marching cubes' winding may face in)
        a, b, c = (V[F[:, i]] for i in range(3))
        if (np.einsum('ij,ij->i', np.cross(b - a, c - a), self.normal((a + b + c) / 3)) < 0).mean() > .5: F = F[:, ::-1]
        return V, F

    def normal(self, V, e=1.2):
        N = np.stack([self.field(V + e * d) - self.field(V - e * d) for d in np.eye(3)], -1)
        return N / np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)

    def weights(self, V, soft=4.):
        D = np.full((len(V), len(self.names)), 1e9)
        for s in self.shapes:
            i = self.names.index(s.bone); D[:, i] = np.minimum(D[:, i], s.far(V))
        W = np.exp(-(D - D.min(1, keepdims=True)) / soft); W[W < .04] = 0
        J = np.argsort(-W, 1)[:, :4]; W = np.take_along_axis(W, J, 1)
        return J, W / W.sum(1, keepdims=True)

    def colour(self, P, N):
        """0 to 255, from the side view, and from the front view where the head and the chest face forward."""
        q = P - 5 * N * [0, 1, 1]
        side = self.side.at(q[:, 2] + self.x0, self.floor - q[:, 1])
        mid, wide, rows = self.front
        q = P - 4 * N * [1, 1, 0]
        Y = np.interp(self.floor - q[:, 1], [r[0] for r in rows], [r[1] for r in rows])
        face = self.face.at(mid + np.abs(q[:, 0]) * wide, Y)
        D = np.stack([s.far(P) for s in self.shapes], 1); own = np.argmin(D, 1)
        faced = A([any(s.bone.startswith(b) for b in self.front_of) for s in self.shapes])[own]
        w = np.clip((N[:, 2] - .42) / .36, 0, 1) * faced; w = (w * w * (3 - 2 * w))[:, None]
        C = side * (1 - w) + face * w
        for i, s in enumerate(self.shapes):
            if s.paint is not None and (own == i).any():
                m = own == i; C[m] = s.paint(self, (P[m] - s.at) @ s.rot / A(s.size), N[m] @ s.rot, C[m], P[m])
        return np.clip(C * self.tone, 0, 255)

    def build(self, clips, file):
        V, F = self.body(); J, W = self.weights(V); N = self.normal(V)
        vm, F2, uv = self.unwrap(V, F)
        parts = [(V[vm], N[vm], uv, F2, J[vm], W[vm])]
        atlas = self.bake(parts[0])
        # what isn't grown from the shapes: eyes, spines. Each has one plain colour or a small picture of its own in the atlas' last rows
        for (v, n, t, f, bone) in (self.more(self, atlas) if self.more else []): parts.append(self.stiff(v, n, t, f, bone))
        for i, e in enumerate(self.eyes): parts += self.eye(atlas, e)
        # the game's golden light lifts pale paint to white: each animal's is deepened by `deep`, and its colours made stronger or calmer by `rich`
        (deep, rich, *tint) = self.paint; c = (atlas.clip(0, 255) / 255.) ** deep; grey = (c @ [.3, .59, .11])[..., None]; atlas = 255 * (grey + (c - grey) * rich) * (tint or [1.])[0]
        write(file, self, parts, atlas, clips)
        return sum(len(p[3]) for p in parts)

    def stiff(self, v, n, t, f, bone):
        J = np.zeros((len(v), 4), int); W = np.zeros((len(v), 4)); W[:, 0] = 1; J[:, 0] = A([self.names.index(bone)] * len(v)) if isinstance(bone, str) else bone
        return v, n, t, f, J, W

    def unwrap(self, V, F):
        at = xatlas.Atlas(); at.add_mesh(V.astype(np.float32), F.astype(np.uint32))
        co, po = xatlas.ChartOptions(), xatlas.PackOptions(); co.max_iterations = 2; po.resolution = ATLAS; po.padding = 2; po.bruteForce = True
        at.generate(co, po); vm, f, uv = at[0]
        uv = uv.copy(); uv[:, 1] *= (ATLAS - self.spare) / ATLAS   # (the last rows are for eyes and plain colours)
        return vm, f.astype(int), uv

    def bake(self, part):
        V, N, uv, F = part[:4]; T = uv * ATLAS; out = np.zeros((ATLAS, ATLAS, 3)); got = np.zeros((ATLAS, ATLAS), bool)
        pts, nrm, where = [], [], []
        for f in F:
            a, b, c = T[f]; lo = np.floor(np.min(T[f], 0) - 1).astype(int); hi = np.ceil(np.max(T[f], 0) + 1).astype(int)
            x, y = np.meshgrid(np.arange(max(lo[0], 0), min(hi[0], ATLAS)), np.arange(max(lo[1], 0), min(hi[1], ATLAS)))
            p = np.stack([x.ravel() + .5, y.ravel() + .5], 1); M = np.stack([b - a, c - a], 1); det = np.linalg.det(M)
            if abs(det) < 1e-9: continue
            k = (p - a) @ np.linalg.inv(M).T; w = np.stack([1 - k.sum(1), k[:, 0], k[:, 1]], 1); ok = w.min(1) > -.12
            pts.append(w[ok] @ V[f]); nrm.append(w[ok] @ N[f]); where.append(p[ok].astype(int))
        P, Nn, at = np.concatenate(pts), np.concatenate(nrm), np.concatenate(where); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True)
        out[at[:, 1], at[:, 0]] = self.colour(P, Nn); got[at[:, 1], at[:, 0]] = True
        near = ndimage.distance_transform_edt(~got, return_distances=False, return_indices=True)
        return out[near[0], near[1]]

    def eye(self, atlas, e):
        """A bead with a small picture: dark, a warm rim and one light."""
        x = ATLAS - 16; y = ATLAS - 16; g = np.stack(np.meshgrid(np.arange(16), np.arange(16)), -1) + .5 - 8
        r = np.linalg.norm(g, axis=-1) / 8; c = np.where((r > .62)[..., None] & (g[..., 1:] > -1), A(e.get('rim', (112, 62, 34))), A((26, 17, 15)))
        c[np.linalg.norm(g - [2.2, -2.8], axis=-1) < 2.1] = 250
        atlas[y:y + 16, x:x + 16] = c
        out = []; C = self.spot(e['at']); R = e['r']; n = 10
        for s in (1, -1):
            look = turn(e.get('up', 0) * -1, e['out'] * s); far = C * [s, 1, 1] + look[:, 2] * np.arange(60, -60, -.5)[:, None]; at = far[np.argmax(self.field(far) < 0)] - look[:, 2] * R * e.get('sunk', .12); rings = [(0, 1.)] + [(np.sin(t), np.cos(t)) for t in (.45, .9, 1.4)]
            v, t, f = [], [], []
            for i, (sr, cz) in enumerate(rings):
                for j in range(1 if i == 0 else n):
                    a = 2 * np.pi * j / n; v.append([sr * np.cos(a), sr * np.sin(a), cz * e.get('flat', .6)]); t.append([x + 8 + 7.4 * s * 0 + 7.4 * sr * np.cos(a), y + 8 - 7.4 * sr * np.sin(a)])
            for j in range(n): f.append([0, 1 + j, 1 + (j + 1) % n])
            for i in range(2):
                for j in range(n):
                    p, q = 1 + i * n + j, 1 + i * n + (j + 1) % n; f += [[p, p + n, q + n], [p, q + n, q]]
            v = A(v); nn = v / np.linalg.norm(v, axis=1, keepdims=True)
            out.append(self.stiff(v * R @ look.T + at, nn @ look.T, A(t) / ATLAS, A(f), 'Head'))
        return out


def quat(R):
    """x, y, z, w of a turn."""
    w = np.sqrt(max(0, 1 + R[0, 0] + R[1, 1] + R[2, 2])) / 2
    if w > 1e-4: return A([(R[2, 1] - R[1, 2]) / (4 * w), (R[0, 2] - R[2, 0]) / (4 * w), (R[1, 0] - R[0, 1]) / (4 * w), w])
    i = int(np.argmax(np.diag(R))); v = np.zeros(4); v[i] = 1
    return v


def write(file, b, parts, atlas, clips):
    """The .glb: in u, its tallest point at `tall`; asset.extras tells the client its scale and the ground each gait covers."""
    k = b.tall; views, acc, blob = [], [], bytearray()

    def put(a, typ, ct, target=None, ends=False):
        a = np.ascontiguousarray(a); blob.extend(b'\0' * (-len(blob) % 4))
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': a.nbytes, **({'target': target} if target else {})}); blob.extend(a.tobytes())
        acc.append({'bufferView': len(views) - 1, 'componentType': ct, 'count': len(a), 'type': typ, **({'min': np.atleast_1d(a.min(0)).tolist(), 'max': np.atleast_1d(a.max(0)).tolist()} if ends else {})})
        return len(acc) - 1
    off = np.cumsum([0] + [len(p[0]) for p in parts])
    V, N, uv, J, W = (np.concatenate([p[i] for p in parts]) for i in (0, 1, 2, 4, 5)); F = np.concatenate([p[3] + o for p, o in zip(parts, off)])
    J = np.where(W > 0, J, 0)
    prim = {'attributes': {'POSITION': put((V * k).astype('<f4'), 'VEC3', 5126, 34962, True), 'NORMAL': put(N.astype('<f4'), 'VEC3', 5126, 34962), 'TEXCOORD_0': put(uv.astype('<f4'), 'VEC2', 5126, 34962), 'JOINTS_0': put(J.astype('u1'), 'VEC4', 5121, 34962), 'WEIGHTS_0': put(W.astype('<f4'), 'VEC4', 5126, 34962)},
            'indices': put(F.astype('<u2').ravel(), 'SCALAR', 5123, 34963), 'material': 0}
    inv = np.tile(np.eye(4), (len(b.names), 1, 1)); inv[:, :3, 3] = -b.rest * k
    ibm = put(inv.transpose(0, 2, 1).astype('<f4'), 'MAT4', 5126)
    local = [b.rest[i] - (b.rest[p] if p >= 0 else 0) for i, p in enumerate(b.parent)]
    nodes = [{'name': n, 'translation': (local[i] * k).tolist(), **({'children': [c for c, p in enumerate(b.parent) if p == i]} if i in b.parent else {})} for i, n in enumerate(b.names)]
    nodes.append({'name': b.name, 'mesh': 0, 'skin': 0})
    anims, step = [], {}
    for name, c in clips.items():
        T = np.linspace(0, c['s'], len(c['R'])); ti = put(T.astype('<f4'), 'SCALAR', 5126, None, True); sam, ch = [], []
        for i in range(len(b.names)):
            q = A([quat(R[i]) for R in c['R']]); q /= np.linalg.norm(q, axis=1, keepdims=True)
            for n in range(1, len(q)):
                if q[n] @ q[n - 1] < 0: q[n] *= -1
            for path, a, rest in (('rotation', q, A([0, 0, 0, 1.])), ('translation', A([t[i] for t in c['t']]) * k, local[i] * k), ('scale', A([s[i] for s in c['z']]), A([1., 1, 1]))):
                if np.abs(a - rest).max() < 1e-4: continue
                if np.ptp(a, axis=0).max() < 1e-4: a, tt = a[:1], put(T[:1].astype('<f4'), 'SCALAR', 5126, None, True)
                else: tt = ti
                sam.append({'input': tt, 'output': put(a.astype('<f4'), 'VEC4' if path == 'rotation' else 'VEC3', 5126), 'interpolation': 'LINEAR'}); ch.append({'sampler': len(sam) - 1, 'target': {'node': i, 'path': path}})
        if not ch:
            sam.append({'input': ti, 'output': put(np.tile(A([[0, 0, 0, 1.]]), (len(T), 1)).astype('<f4'), 'VEC4', 5126), 'interpolation': 'LINEAR'}); ch.append({'sampler': 0, 'target': {'node': 0, 'path': 'rotation'}})
        anims.append({'name': name, 'samplers': sam, 'channels': ch})
        if c.get('step'): step[name] = round(c['step'] * k, 4)
    pic = io.BytesIO(); Image.fromarray(atlas.clip(0, 255).astype(np.uint8)).save(pic, 'JPEG', quality=92, subsampling=0)
    blob.extend(b'\0' * (-len(blob) % 4)); views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(pic.getvalue())}); blob.extend(pic.getvalue()); blob.extend(b'\0' * (-len(blob) % 4))
    j = {'asset': {'version': '2.0', 'generator': 'tools/wildlife', 'extras': {'scale': 1, 'step': step}}, 'scene': 0, 'scenes': [{'nodes': [0, len(nodes) - 1]}], 'nodes': nodes,
         'meshes': [{'primitives': [prim]}], 'skins': [{'joints': list(range(len(b.names))), 'inverseBindMatrices': ibm, 'skeleton': 0}], 'animations': anims,
         'materials': [{'name': b.name, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': .9}}], 'textures': [{'source': 0}], 'images': [{'bufferView': len(views) - 1, 'mimeType': 'image/jpeg'}],
         'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    open(file, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))
