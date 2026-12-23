"""Different people from one body: the infirmary's hurt (export_game.py calls `run` once the mesh is thinned).

LOOKS names each person (a patient's id, sim patients-roster.ts, or `cot-…` for the ward's sleepers, view3d/townsfolk.ts,
or `bench` and `pair-…` for the three on the road up).
`shield`, `archer` and `third` come back at the battery, so nobody shares what tells them apart: a blond braid and a navy
shirt, black hair and moss green, a silver bun. For each, the body, their colours, where their bandages sit, their hair's shape and build.
  - Colours and bandages are painted into a copy of the body's texture, <model>~<look>.jpg beside the model.
  - Shapes are shape keys on the one mesh (glTF morph targets; a braid tucked away, hair cropped or fuller, a bun, a
    beard), so a person is still one draw. The model's .json lists each look's shapes and build (`looks`).
The client puts them together as the model '<model>~<look>' (art/model-pose.ts).
"""
import math, os
import bpy
import bmesh
import numpy as np
from mathutils import Vector

# each body's colours in its own texture (sRGB, 0..255), lit and in the folds: a texel belongs to the nearest one that can
# be where it is (`_classify`). `cream` is the shirt, or a bandage on the head, a forearm or a leg.
REGIONS = {
    'wounded': {'hair': [(70, 48, 38), (48, 32, 28)], 'skin': [(230, 151, 97), (190, 112, 68)], 'cream': [(228, 204, 165), (197, 163, 121)], 'legs': [(102, 68, 43), (70, 45, 26)]},
    'wounded2': {'hair': [(200, 150, 78), (156, 108, 50)], 'skin': [(222, 155, 112), (186, 116, 80)], 'cream': [(224, 200, 160), (190, 160, 124)], 'legs': [(110, 85, 66), (80, 62, 50)], 'tie': [(40, 60, 100)]},
    'young-soldier': {'hair': [(68, 42, 30), (50, 28, 18)], 'skin': [(201, 134, 84), (165, 98, 56)], 'cream': [(225, 200, 152), (190, 160, 110)],
                      'vest': [(150, 94, 40), (120, 72, 25)], 'legs': [(98, 81, 66), (70, 58, 48)], 'boots': [(92, 46, 8), (60, 28, 8)]},
}
LINEN = (238, 230, 216)
FAIR, TAN, BROWN, DARK = (236, 178, 146), (206, 142, 100), (156, 98, 66), (104, 64, 46)

# paint: region -> colour. wraps: where a bandage goes round (a limb's bone and the stretch of it, or 'brow'); `bare`
# takes off the bandages the body came with. shapes: shape keys. build: wider, taller.
# rime: a second look, `<look>-rime`, with snow caught on them (the number: its noise).
LOOKS = {
    'wounded': {
        'pair-1': {'paint': {'hair': (112, 70, 44), 'skin': TAN, 'cream': (112, 66, 62), 'legs': (72, 70, 74)}, 'bare': True, 'wraps': [('LeftLeg', 0.1, 0.9), ('brow', 0.62, 0.8)], 'shapes': ['crop'], 'build': (1, 1)},
        'cot-a': {'paint': {'hair': (150, 104, 62), 'skin': FAIR, 'cream': (150, 158, 150)}, 'bare': True, 'wraps': [('RightForeArm', 0.0, 0.9)], 'shapes': ['full', 'beard'], 'build': (1.03, 0.98)},
        'cot-b': {'paint': {'hair': (40, 34, 36), 'skin': BROWN, 'cream': (200, 176, 134)}, 'shapes': ['crop'], 'build': (0.97, 1.0)},
        'archer': {'paint': {'hair': (38, 32, 34), 'skin': DARK, 'cream': (100, 112, 74)}, 'shapes': ['beard'], 'build': (1, 1.03)},
        'wick': {'paint': {'hair': (176, 92, 48), 'skin': FAIR, 'cream': (134, 142, 148)}, 'bare': True, 'wraps': [('LeftForeArm', 0.1, 0.9)], 'shapes': ['full'], 'build': (0.96, 0.98)},
        'rolf': {'paint': {'hair': (150, 146, 142), 'skin': TAN, 'cream': (128, 96, 70)}, 'bare': True, 'wraps': [('RightForeArm', 0.0, 0.8), ('brow', 0.62, 0.8)], 'shapes': ['beard', 'crop'], 'build': (1.05, 1.0)},
        # the harbor's people (sim harbor-folk.ts), in dockers' navy, oilskin and cook's white
        'dock-cook': {'paint': {'hair': (58, 44, 38), 'skin': TAN, 'cream': (232, 228, 216), 'legs': (66, 78, 98)}, 'bare': True, 'shapes': ['beard'], 'build': (1.12, 0.96), 'rime': 1},
        'dock-porter': {'paint': {'hair': (132, 76, 42), 'skin': FAIR, 'cream': (44, 64, 98), 'legs': (84, 72, 60)}, 'bare': True, 'shapes': ['full', 'beard'], 'build': (1.1, 1.05), 'rime': 2},
        'perrin': {'paint': {'hair': (204, 172, 112), 'skin': FAIR, 'cream': (226, 212, 186), 'legs': (92, 90, 100)}, 'bare': True, 'wraps': [('RightLeg', 0.1, 0.9)], 'shapes': ['full'], 'build': (0.97, 1.03)},
    },
    'wounded2': {
        'pair-0': {'paint': {'hair': (158, 70, 44), 'skin': FAIR, 'cream': (120, 138, 136)}, 'shapes': ['no-braid', 'bun'], 'build': (1, 1)},
        'cot-c': {'paint': {'hair': (96, 58, 42), 'skin': BROWN, 'cream': (206, 196, 176)}, 'shapes': ['no-braid', 'bun'], 'build': (1.02, 0.98)},
        'cot-d': {'paint': {'hair': (150, 140, 130), 'skin': FAIR, 'cream': (156, 148, 128)}, 'bare': True, 'wraps': [('brow', 0.5, 0.72)], 'shapes': ['no-braid'], 'build': (0.97, 1.0)},
        'shield': {'paint': {'hair': (220, 182, 112), 'cream': (50, 60, 94)}, 'shapes': [], 'build': (1.02, 1.04)},
        'third': {'paint': {'hair': (172, 172, 180), 'skin': BROWN, 'cream': (142, 70, 58)}, 'bare': True, 'wraps': [('LeftForeArm', 0.0, 0.9), ('RightLeg', 0.1, 0.8)], 'shapes': ['no-braid', 'bun'], 'build': (1, 1)},
        'hanne': {'paint': {'hair': (52, 38, 38), 'skin': TAN, 'cream': (186, 142, 78)}, 'bare': True, 'wraps': [('RightForeArm', 0.0, 0.9)], 'shapes': ['no-braid', 'bun'], 'build': (0.98, 0.97)},
        'corin': {'paint': {'hair': (122, 74, 42), 'skin': FAIR, 'cream': (204, 196, 186), 'legs': (72, 52, 40)}, 'shapes': ['no-braid', 'crop'], 'build': (1.03, 1.0)},
        'dock-net': {'paint': {'hair': (196, 150, 84), 'cream': (196, 150, 52), 'legs': (58, 66, 84)}, 'bare': True, 'shapes': [], 'build': (1.0, 1.0), 'rime': 3},
        'dock-sister': {'paint': {'hair': (150, 64, 40), 'skin': FAIR, 'cream': (62, 98, 104), 'legs': (66, 58, 60)}, 'bare': True, 'shapes': ['no-braid', 'bun'], 'build': (0.97, 0.98), 'rime': 4},
        'anselm': {'paint': {'hair': (62, 52, 50), 'skin': DARK, 'cream': (160, 104, 82)}, 'bare': True, 'wraps': [('brow', 0.5, 0.72)], 'shapes': ['no-braid', 'crop'], 'build': (1.0, 1.05)},
    },
    'young-soldier': {
        'bench': {'paint': {'hair': (34, 28, 30), 'skin': DARK, 'vest': (74, 84, 112)}, 'wraps': [('RightLeg', 0.0, 0.7), ('brow', 0.38, 0.52)], 'shapes': ['crop'], 'build': (1, 1)},
        # the guard the goblin has down at the main gate (sim gate-fight.ts): one of the yard's, his head well wrapped
        'gate': {'paint': {'hair': (46, 34, 28), 'skin': TAN, 'vest': (134, 74, 42)}, 'wraps': [('brow', 0.33, 0.56)], 'shapes': [], 'build': (1.08, 1.02)},
        'joss': {'paint': {}, 'wraps': [('RightForeArm', 0.1, 0.95), ('brow', 0.38, 0.52)], 'shapes': [], 'build': (0.97, 0.97)},
        # the young guard who leads the way (sim guide.ts): the academy's blue tabard with its gold star, to be found at a glance
        'guard': {'paint': {'vest': (38, 82, 190), 'cream': (244, 238, 220)}, 'star': (240, 190, 60), 'shapes': [], 'build': (1.1, 1.1)},
        'dock-boy': {'paint': {'hair': (150, 64, 40), 'skin': FAIR, 'vest': (150, 118, 66), 'cream': (206, 200, 186)}, 'shapes': ['crop'], 'build': (0.88, 0.88), 'rime': 5},
        'dock-worker': {'paint': {'hair': (40, 34, 34), 'skin': BROWN, 'vest': (196, 150, 52), 'cream': (54, 70, 100), 'legs': (56, 60, 74)}, 'shapes': [], 'build': (1.04, 1.03), 'rime': 6},
        'bette': {'paint': {'hair': (140, 112, 82), 'skin': FAIR, 'vest': (96, 100, 78)}, 'wraps': [('LeftForeArm', 0.1, 0.95), ('LeftLeg', 0.0, 0.5)], 'shapes': ['crop'], 'build': (0.95, 0.96)},
    },
}
EYES = {'wounded': 0.29, 'wounded2': 0.17, 'young-soldier': 0.24}   # the brows' height over the head's bone
NAMES = ['hair', 'skin', 'cream', 'legs', 'tie', 'vest', 'boots', 'bandage']
SIZE = 512   # texels a side: these people are drawn at about 80 px


def _bone(arm, name):
    return arm.matrix_world @ arm.data.bones[name].head_local


def _raster(mesh, size):
    """For each texel, the triangle it is painted for (-1: none), and where on the body it is (world, bind pose)."""
    me = mesh.data; me.calc_loop_triangles()
    uv = me.uv_layers.active.data; M = mesh.matrix_world
    co = [M @ v.co for v in me.vertices]
    tri = np.full((size, size), -1, np.int32); at = np.zeros((size, size, 3), np.float32); how = np.full((size, size), 9.0, np.float32)
    for n, t in enumerate(me.loop_triangles):
        p = np.array([(uv[l].uv[0] * size, uv[l].uv[1] * size) for l in t.loops])
        area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0])
        if abs(area) < 1e-6: continue
        x0, y0 = np.maximum(np.floor(p.min(0)).astype(int) - 2, 0); x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int) + 2, size)
        if x1 <= x0 or y1 <= y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
        w = [((p[(i + 1) % 3][0] - X) * (p[(i + 2) % 3][1] - Y) - (p[(i + 1) % 3][1] - Y) * (p[(i + 2) % 3][0] - X)) / area for i in range(3)]
        # how far outside the triangle, in texels: up to 2 are painted too, so no seam shows
        out = np.max([-w[i] * abs(area) / (math.dist(p[(i + 1) % 3], p[(i + 2) % 3]) + 1e-6) for i in range(3)], axis=0)
        best = (out < 2) & (np.maximum(out, 0) < how[y0:y1, x0:x1])
        how[y0:y1, x0:x1][best] = np.maximum(out, 0)[best]; tri[y0:y1, x0:x1][best] = n
        pos = sum(w[i][..., None] * np.array(co[t.vertices[i]]) for i in range(3))
        at[y0:y1, x0:x1][best] = pos[best]
    return tri, at


def _classify(px, regions, zone, tri):
    """Each texel's region (an index into NAMES, -1 for none): the nearest colour that can be in its zone, hue counting for more than shade."""
    def key(c):
        c = np.asarray(c, np.float32); s = c.sum(-1, keepdims=True) + 40
        return np.concatenate([c / s * 700, s / 5], -1)
    k = key(px * 255); d = np.full((*px.shape[:2], len(NAMES)), 1e6, np.float32)
    may = {'head': ('hair', 'skin', 'cream', 'tie'), 'chest': ('hair', 'skin', 'cream', 'vest', 'legs', 'tie'), 'arm': ('skin', 'cream'), 'hand': ('skin',), 'leg': ('skin', 'cream', 'legs', 'boots', 'vest')}
    for n, tones in regions.items():
        near = np.min([np.linalg.norm(k - key(t), axis=-1) for t in tones], axis=0)
        for z, ok in may.items():
            if n in ok: d[..., NAMES.index(n)] = np.where(zone == z, near, d[..., NAMES.index(n)])
    if 'vest' in regions: d[..., NAMES.index('hair')][zone == 'chest'] = 1e6   # only her braid hangs that low
    got = d.argmin(-1)
    # a speck takes the colour round it
    votes = np.stack([sum(np.roll(np.roll(got == n, y, 0), x, 1).astype(np.int16) for y in range(-2, 3) for x in range(-2, 3)) for n in range(len(NAMES))], -1)
    got = votes.argmax(-1)
    got[(got == NAMES.index('cream')) & np.isin(zone, ('head', 'leg'))] = NAMES.index('bandage')
    got[tri < 0] = -1
    return got


def _shade(px, where, base, colour):
    """Repaints where `where`, keeping the painted light and dark: each texel's brightness against its region's own."""
    lum = px @ np.array([0.3, 0.55, 0.15], np.float32); mid = float(np.array(base) @ np.array([0.3, 0.55, 0.15])) / 255
    k = np.clip(lum[where] / mid, 0.12, 1.5)[:, None]
    px[where] = np.clip(np.array(colour, np.float32) / 255 * k, 0, 1)


def _wrap(px, on, along, a, b, turns):
    """Linen strips round whatever `on` marks, between a and b of `along` (0..1), with a dark line where they overlap."""
    s = (along - a) / (b - a); it = on & (s > 0) & (s < 1)
    f = (s * turns) % 1
    k = 0.93 + 0.09 * f - 0.26 * (f < 0.12) - 0.2 * ((s < 0.03) | (s > 0.97))
    px[it] = np.clip(np.array(LINEN, np.float32) / 255 * k[it][:, None], 0, 1)


def _star(px, on, at, x, z, colour):
    """An eight-rayed star round (x, z), long and short rays in turn, seen from the front and from behind."""
    dx, dz = at[..., 0] - x, at[..., 2] - z; r = np.hypot(dx, dz); t = np.arctan2(dz, dx)
    ray = np.abs(((t / (math.pi / 4) + 0.5) % 1) - 0.5) * 2   # 0 along a ray, 1 between two
    long = np.where((np.round(t / (math.pi / 4)) % 2) == 0, 0.2, 0.11)
    px[on & (r < 0.045 + (long - 0.045) * (1 - ray) ** 2)] = np.array(colour, np.float32) / 255


def _rime(px, up, tri, at, seed):
    """Snow and rime caught on what looks up, hair and shoulders most, broken up by a noise of its own (`seed`). `up`: how much each texel looks up, -1 to 1."""
    n = sum(np.roll(np.roll(up, y, 0), x, 1) for y in (-3, 0, 3) for x in (-3, 0, 3)) / 9
    a = at * 9 + seed * 7.3; lump = np.sin(a[..., 0] + 1.7 * np.sin(a[..., 1] * 1.3)) * np.sin(a[..., 2] * 1.1 + 1.3 * np.sin(a[..., 0] * 0.9))
    fine = np.random.default_rng(seed).random(n.shape, np.float32); fine = sum(np.roll(np.roll(fine, y, 0), x, 1) for y in (0, 1) for x in (0, 1)) / 4
    k = np.clip((n + 0.32 * lump + 0.9 * (fine - 0.5) - 0.18) / 0.4, 0, 1)[..., None] * (tri >= 0)[..., None] * 0.92
    px[:] = px * (1 - k) + np.array((226, 238, 252), np.float32) / 255 * k


def run(mesh, arm, slug, out):
    """Adds the shapes to `mesh`, writes the looks' textures beside `out`, and returns the model's `looks` meta."""
    me = mesh.data; regions = REGIONS[slug]; hair_i = NAMES.index('hair')
    src = next(n for n in me.materials[0].node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].links[0].from_node.image
    # from its pixels as they stand: a copy of the image goes back to the packed file, before export_game.py pad_islands
    w, h = src.size; px = np.array(src.pixels[:], np.float32).reshape(h, w, 4)[..., :3]
    base = px.reshape(SIZE, h // SIZE, SIZE, w // SIZE, 3).mean((1, 3))
    tri, at = _raster(mesh, SIZE)
    looks_up = np.array([(mesh.matrix_world.to_3x3() @ t.normal).normalized().z for t in me.loop_triangles] + [0.0], np.float32)[tri]
    gname = {g.index: g.name for g in mesh.vertex_groups}
    dom = [gname[max(v.groups, key=lambda g: g.weight).group] if v.groups else '' for v in me.vertices]
    heads = ('Head', 'headfront', 'head_end', 'neck') + (('RightShoulder', 'LeftShoulder', 'Spine01', 'Spine02') if slug == 'wounded2' else ())   # (her braid hangs over the shoulder)
    tris = me.loop_triangles
    tdom = np.array([max({dom[i] for i in t.vertices}, key=[dom[i] for i in t.vertices].count) for t in tris] + [''])
    where = tdom[tri]; head = np.isin(where, heads); skull = np.isin(where, ('Head', 'headfront', 'head_end'))
    zone = np.full(where.shape, 'chest', dtype='U5')
    for z, bones in (('head', ('Head', 'headfront', 'head_end', 'neck')), ('arm', ('Arm',)), ('hand', ('Hand',)), ('leg', ('Leg', 'Foot', 'ToeBase'))):
        for side in ('',) if z == 'head' else ('Left', 'Right', 'LeftFore', 'RightFore', 'LeftUp', 'RightUp'): zone[np.isin(where, [side + b for b in bones])] = z
    region = _classify(base, regions, zone, tri)
    bandage, cream = NAMES.index('bandage'), NAMES.index('cream'); mid_x = _bone(arm, 'Head').x
    region[(region == bandage) & (zone == 'leg') & (at[..., 2] > _bone(arm, 'LeftUpLeg').z - 0.08)] = cream   # the shirt's hem
    if slug != 'young-soldier':   # past the sleeve's end it is a bandage (his own sleeves are rolled down there)
        for side in ('Left', 'Right'):
            p, q = _bone(arm, side + 'ForeArm').x, _bone(arm, side + 'Hand').x
            region[(region == cream) & (where == side + 'ForeArm') & ((at[..., 0] - p) / (q - p) > 0.3)] = bandage
    else:   # his vest ends at the hip, and covers his back
        region[(region == NAMES.index('vest')) & (zone == 'leg') & (at[..., 2] < _bone(arm, 'LeftUpLeg').z - 0.1)] = NAMES.index('boots')
        region[(region == NAMES.index('skin')) & (zone == 'chest') & (at[..., 1] > 0.2)] = NAMES.index('vest')
    if slug == 'wounded2': region[(region == hair_i) & (at[..., 1] > 0.2) & (at[..., 2] < 1.8)] = cream
    # hair on the chest is her braid, in front on her left; dark on the face is eyes and their shadow, which stay
    face_y = _bone(arm, 'headfront').y if 'headfront' in arm.data.bones else -0.1
    region[(region == hair_i) & (zone == 'chest') & ((at[..., 0] < mid_x) | (at[..., 1] > 0.18))] = cream
    eyes = (region == hair_i) & (zone == 'head') & (at[..., 1] < face_y + 0.12) & (at[..., 2] < _bone(arm, 'Head').z + EYES[slug])
    region[eyes] = -1
    if slug == 'wounded': region[eyes & (base @ np.array([0.3, 0.55, 0.15], np.float32) > 0.13)] = NAMES.index('skin')
    braid = _cut_braid(mesh, arm, region, tri, at, hair_i) if slug == 'wounded2' else set()
    dom = [gname[max(v.groups, key=lambda g: g.weight).group] if v.groups else '' for v in me.vertices]
    # each vertex's region, by most of its corners
    uv = me.uv_layers.active.data; votes = np.zeros((len(me.vertices), len(NAMES)))
    for l in me.loops:
        u = uv[l.index].uv; r = region[min(SIZE - 1, int(u[1] * SIZE)), min(SIZE - 1, int(u[0] * SIZE))]
        if r >= 0: votes[l.vertex_index, r] += 1
    vreg = votes.argmax(1); W = mesh.matrix_world; inv = W.inverted()
    P = np.array([W @ v.co for v in me.vertices]); is_head = np.isin(np.array(dom), ('Head', 'head_end'))
    hair = (vreg == hair_i) & np.isin(np.array(dom), heads)

    # ---- shapes
    hq = P[hair & is_head]; top, back = hq[:, 2].max(), hq[:, 1].max(); mid = np.array([np.median(hq[:, 0]), (hq[:, 1].min() + back) / 2, _bone(arm, 'Head').z + 0.24])
    n0 = len(me.vertices)
    extras = {}   # shape -> (vertex indexes, where they go), added collapsed at the middle of the head
    hair_uv = _spot(region, tri, hair_i)
    want = {s for look in LOOKS[slug].values() for s in look['shapes']}
    parts = []
    if 'bun' in want: parts.append(('bun', [((mid[0], back + 0.02, top - 0.16), (0.16, 0.15, 0.15))]))
    if 'beard' in want:
        chin = _bone(arm, 'headfront') if 'headfront' in arm.data.bones else _bone(arm, 'Head')
        face = P[is_head & (np.abs(P[:, 0] - mid[0]) < 0.08)]; y = face[:, 1].min(); z = _bone(arm, 'Head').z
        parts.append(('beard', [((mid[0], y + 0.075, z - 0.005), (0.125, 0.07, 0.1)), ((mid[0] - 0.09, y + 0.12, z + 0.04), (0.055, 0.07, 0.085)), ((mid[0] + 0.09, y + 0.12, z + 0.04), (0.055, 0.07, 0.085))]))
    bm = bmesh.new(); bm.from_mesh(me); layer = bm.loops.layers.uv.active; deform = bm.verts.layers.deform.active
    hg = next(g.index for g in mesh.vertex_groups if g.name == 'Head'); hide = inv @ Vector(mid)
    goal = {}
    for name, blobs in parts:
        for c, r in blobs:
            tmp = bmesh.new(); bmesh.ops.create_icosphere(tmp, subdivisions=2, radius=1)
            vs = [bm.verts.new(hide) for _ in tmp.verts]
            bm.verts.index_update()
            for v, t in zip(vs, tmp.verts):
                v[deform][hg] = 1.0
                lump = 1 + 0.16 * math.sin(t.co.x * 7 + t.co.z * 5) * math.cos(t.co.y * 6)   # locks, not a ball
                goal.setdefault(name, []).append((v.index, inv @ Vector([c[i] + t.co[i] * r[i] * lump for i in range(3)])))
            for f in tmp.faces:
                nf = bm.faces.new([vs[v.index] for v in f.verts]); nf.smooth = True
                for l in nf.loops: l[layer].uv = hair_uv
            tmp.free()
    bm.to_mesh(me); bm.free(); me.update()
    if want: mesh.shape_key_add(name='Basis')
    def key(name, moves):
        k = mesh.shape_key_add(name=name, from_mix=False); k.value = 0
        for i, to in moves: k.data[i].co = to
    for name in sorted(want):
        if name in goal: key(name, goal[name]); continue
        moves = []
        if name == 'no-braid':   # what hangs below the jaw goes up inside the head
            moves = [(i, hide) for i in braid]
        else:
            k = {'crop': 0.8 if slug == 'young-soldier' else 0.93, 'full': 1.22}[name]
            for i in np.nonzero(hair & is_head)[0]:
                if P[i][2] < mid[2] - 0.12: continue
                moves.append((i, inv @ Vector(mid + (P[i] - mid) * k)))
        key(name, moves)

    # ---- textures
    meta = {}
    hz = P[is_head][:, 2]; z0, z1 = _bone(arm, 'Head').z, hz.max()
    for look, d in LOOKS[slug].items():
        px = base.copy()
        reg = region.copy()
        if d.get('bare'):   # the body's own bandages: hair on the head, skin on a limb
            b = NAMES.index('bandage'); old = region == b
            up = old & skull; _shade(px, up, regions['cream'][0], regions['hair'][0]); reg[up] = hair_i
            limb = old & ~skull; _shade(px, limb, regions['cream'][0], regions['skin'][0]); reg[limb] = NAMES.index('skin')
        for name, colour in d['paint'].items(): _shade(px, reg == NAMES.index(name), regions[name][0], colour)
        if 'star' in d:   # eight rays on the chest and again on the back, over whatever is there
            _star(px, np.isin(zone, ('chest',)) & (tri >= 0), at, mid_x, _bone(arm, 'Spine01').z, d['star'])
        for bone, a, b in d.get('wraps', []):
            if bone == 'brow':   # tilted, lower at the back
                along = (at[..., 2] - z0 + 0.12 * (at[..., 0] - mid[0])) / (z1 - z0)
                _wrap(px, skull, along, a, b, 2)
            else:
                nxt = {'ForeArm': 'Hand', 'Leg': 'Foot'}[bone.replace('Left', '').replace('Right', '')]
                p, q = np.array(_bone(arm, bone)), np.array(_bone(arm, bone[:4 if bone[0] == 'L' else 5] + nxt)); ax = q - p
                along = ((at - p) @ ax) / (ax @ ax) + 0.05 * np.sin(np.arctan2(at[..., 1] - p[1], at[..., 2 if nxt == 'Hand' else 0] - p[2 if nxt == 'Hand' else 0]))
                _wrap(px, np.isin(where, (bone, bone[:4 if bone[0] == 'L' else 5] + nxt)), along, a, b, 6)
        for name in (look, f'{look}-rime') if 'rime' in d else (look,):
            if name != look: _rime(px, looks_up, tri, at, d['rime'])
            save = bpy.data.images.new(f'{slug}~{name}', SIZE, SIZE); full = np.ones((SIZE, SIZE, 4), np.float32); full[..., :3] = px
            save.pixels[:] = full.ravel(); save.filepath_raw = os.path.splitext(out)[0] + f'~{name}.jpg'; save.file_format = 'JPEG'; save.save(quality=80)
            bpy.data.images.remove(save)
            meta[name] = {'shapes': d['shapes'], 'build': list(d['build'])}
    print('looks', slug, {n: int((region == i).sum()) for i, n in enumerate(NAMES)}, 'hair verts', int(hair.sum()), 'added', len(me.vertices) - n0)
    return meta


def _cut_braid(mesh, arm, region, tri, at, hair_i):
    """Parts her braid from the body it is one surface with, and closes the body under it: tucked away, it leaves no hole.
    Returns its vertices."""
    me = mesh.data; W = mesh.matrix_world; size = region.shape[0]; jaw = _bone(arm, 'Head').z + 0.03; mid = _bone(arm, 'Head').x
    shirt, hair = _spot(region, tri, NAMES.index('cream')), _spot(region, tri, hair_i)
    of_braid = {hair_i, NAMES.index('tie'), NAMES.index('legs')}
    bm = bmesh.new(); bm.from_mesh(me); uv = bm.loops.layers.uv.active
    bmesh.ops.triangulate(bm, faces=bm.faces)
    def near(f):
        c = W @ f.calc_center_median()
        return 1.32 < c.z < jaw and c.x > mid + 0.03 and c.y < 0.2
    def painted(f):
        c = sum((l[uv].uv for l in f.loops), Vector((0, 0))) / 3
        return region[min(size - 1, int(c.y * size)), min(size - 1, int(c.x * size))] in of_braid
    zone = {f for f in bm.faces if near(f)}; braid = {f for f in zone if painted(f)}
    for _ in range(6):   # with the odd face among its own
        braid |= {f for f in zone - braid if sum(g in braid for e in f.edges for g in e.link_faces if g is not f) >= 2}
    left = set(braid); pieces = []   # the largest piece: not a lace or a shadow
    while left:
        todo = [left.pop()]; got = set(todo)
        while todo:
            for e in todo.pop().edges:
                for g in e.link_faces:
                    if g in left: left.discard(g); got.add(g); todo.append(g)
        pieces.append(got)
    braid = max(pieces, key=len)
    rim = [e for e in bm.edges if len({f in braid for f in e.link_faces}) == 2]
    bmesh.ops.split_edges(bm, edges=rim)
    own = {v for f in braid for v in f.verts}
    edges = [e for e in bm.edges if e.is_boundary and e.link_faces[0] not in braid and near(e.link_faces[0])]
    edges += [e for e in bm.edges if e.is_boundary and e.link_faces[0] not in braid and e not in edges and (W @ e.verts[0].co).z > 1.3 and (W @ e.verts[0].co).y < 0.25]
    caps = bmesh.ops.holes_fill(bm, edges=edges, sides=0)['faces']
    caps = bmesh.ops.triangulate(bm, faces=caps)['faces']
    for f in caps:
        f.smooth = True
        for l in f.loops: l[uv].uv = hair if (W @ f.calc_center_median()).z > jaw - 0.08 else shirt
    bm.verts.index_update(); got = {v.index for v in own}
    print('braid', len(braid), 'faces of', [len(p) for p in pieces], len(caps), 'to close under it')
    bm.to_mesh(me); bm.free(); me.validate(); me.update()
    return got


def _spot(region, tri, i):
    """A UV in the middle of the largest patch of region i."""
    m = (region == i) & (tri >= 0); d = m.astype(np.float32)
    for _ in range(40):
        n = np.minimum.reduce([np.roll(d, 1, 0), np.roll(d, -1, 0), np.roll(d, 1, 1), np.roll(d, -1, 1)])
        nd = np.where(m, np.minimum(n + 1, d + 1), 0)
        if (nd == d).all(): break
        d = nd
    y, x = np.unravel_index(d.argmax(), d.shape)
    return ((x + 0.5) / region.shape[1], (y + 0.5) / region.shape[0])
