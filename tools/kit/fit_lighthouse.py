"""Fits the models of the lighthouse rock that fit.py's box can't (the causeway's broken ends and the lighthouse), and repaints
the ones that need it of those that fit.py has fitted (the pier feet and the well).

  blender --background --python tools/kit/fit_lighthouse.py -- <in.glb> <out.glb> setpiece.causeway-end-quay
  blender --background --python tools/kit/fit_lighthouse.py -- <in.glb> <out.glb> setpiece.causeway-end-rock
  blender --background --python tools/kit/fit_lighthouse.py -- <foot.glb>,<tower.glb> <out.glb> setpiece.lighthouse
  blender --background --python tools/kit/fit_lighthouse.py -- <capped.glb>,<split.glb>,<low.glb> <out-dir> pier-feet
  blender --background --python tools/kit/fit_lighthouse.py -- <fitted well.glb> <out.glb> setpiece.lighthouse-well

A broken end is squared to its kerbs, scaled so that the paving between them is as wide as the causeway (INNER), and cut
flat at its back, where the causeway's own paving goes on (the quay side keeps a low lip there, as a threshold). Its origin is the middle of the paved part with the paving
LIFT over the floor, so it stands on the causeway's floor and hides it, and its torn end reaches out past the footprint.
The lighthouse's tower is set on the foot's rim, a ledge narrower. The pier feet are painted dark, wet and weedy up to a
wavering line halfway from the sea to their tops, all three in the one picture they share, and the split one's hollow is filled to over the sea. The well's blue disc is turned
to dark stone, its star kept: blue reads as water from the game's camera, and a well never holds water. Units are u, Blender axes, the front at -y.
"""
import math, os, sys
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector

src, dst, piece = sys.argv[sys.argv.index('--') + 1:][:3]
INNER, LIFT = 6.0, 0.03            # u: the causeway's walked width; how far the model's paving stands over the floor
# per end: the turn that squares it (deg), its paving's height in the model's own units, how much of its depth under the
# paving is kept (the sea is only 1.7 u down, and the quay side's half arch must show over it), and its triangles
ENDS = {
    'setpiece.causeway-end-quay': dict(turn=-2.86, deck=0.272, depth=0.68, budget=22000),
    'setpiece.causeway-end-rock': dict(turn=0, deck=0.231, depth=1, budget=22000),
}
FOOT, LEDGE = 11.0, 0.9            # u: the foot's masonry across at the ground; the tower's width over the foot's rim


def load(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    ms = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    assert len(ms) == 1, path
    ob = ms[0]; w = ob.matrix_world.copy(); ob.parent = None; ob.matrix_world = Matrix(); ob.data.transform(w)
    return ob


def verts(ob):
    a = np.empty(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)


def reduce(ob, budget):
    """Welds and decimates."""
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(ob.data); bm.free()
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if tris > budget:
        bpy.context.view_layer.objects.active = ob
        m = ob.modifiers.new('dec', 'DECIMATE'); m.ratio = budget / tris; bpy.ops.object.modifier_apply(modifier=m.name)
    for m in ob.data.materials: m.use_backface_culling = False
    print(f'{piece}: {tris} -> {len(ob.data.polygons)} triangles')


def end():
    f, ob = ENDS[piece], load(src)
    ob.data.transform(Matrix.Rotation(math.radians(f['turn']), 4, 'Z'))
    v = verts(ob); deck = f['deck']
    over = v[(v[:, 2] > deck + 0.035)]
    mid = over[(over[:, 1] > 0) & (over[:, 1] < 0.6)]
    l, r = mid[mid[:, 0] < 0, 0].max(), mid[mid[:, 0] > 0, 0].min()         # the kerbs' inner faces
    s, cx = INNER / (r - l), (l + r) / 2
    across = over[(abs(over[:, 0] - cx) < 0.3) & (over[:, 1] > 0.5)]          # a kerb across the back, if it has one
    back = (across[:, 1].min() if len(across) else v[:, 1].max()) - 0.02
    top = v[(abs(v[:, 2] - deck) < 0.012) & (abs(v[:, 0] - cx) < (r - l) / 2)]
    front = max(top[(abs(top[:, 0] - x) < 0.05), 1].min() for x in np.linspace(l + 0.06, r - 0.06, 9))   # whole across from here on
    bm = bmesh.new(); bm.from_mesh(ob.data)
    cut = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, back, 0), plane_no=(0, 1, 0), clear_outer=True)
    bmesh.ops.holes_fill(bm, edges=[e for e in cut['geom_cut'] if isinstance(e, bmesh.types.BMEdge) and e.is_boundary], sides=0)
    bm.to_mesh(ob.data); bm.free()
    ob.data.transform(Matrix.Scale(s, 4) @ Matrix.Translation((-cx, -(front + back) / 2, -deck)))
    reduce(ob, f['budget'])
    for p in ob.data.vertices: p.co.z = LIFT + p.co.z * (f['depth'] if p.co.z < 0 else 1)
    v = verts(ob)
    print(f'  scale {s:.3f}, paved {(back - front) * s:.2f} u long, box {v.min(0).round(2)} {v.max(0).round(2)}')


def across(v, z, d=0.02):
    s = v[abs(v[:, 2] - z) < d]; return np.ptp(s[:, 0]), (s[:, 0].min() + s[:, 0].max()) / 2, (s[:, 1].min() + s[:, 1].max()) / 2


def lighthouse():
    foot, tower = (load(p) for p in src.split(','))
    v = verts(foot); lo, hi = v[:, 2].min(), v[:, 2].max()
    # the masonry's taper, measured above the boulders and carried down to the ground
    (a, *_), (b, bx, by) = across(v, lo + 0.55 * (hi - lo)), across(v, hi - 0.03)
    base = a + (a - b) * 0.55 / 0.42
    s = FOOT / base
    foot.data.transform(Matrix.Scale(s, 4) @ Matrix.Translation((-bx, -by, -lo)))
    rim, H = b * s, (hi - lo) * s
    t = verts(tower); tl = t[:, 2].min(); w, tx, ty = across(t, tl + 0.04)
    k = rim * LEDGE / w
    tower.data.transform(Matrix.Translation((0, 0, H - 0.12)) @ Matrix.Scale(k, 4) @ Matrix.Translation((-tx, -ty, -tl)))
    reduce(foot, 26000); reduce(tower, 16000)
    print(f'  foot x{s:.2f}, {H:.2f} u high, rim {rim:.2f} u; tower x{k:.2f}, top at {verts(tower)[:, 2].max():.2f} u')
    foot.name, tower.name = 'foot', 'tower'


SEA = {'pier-stump-capped': 1.5, 'pier-stump-split': 1.6, 'pier-stump-low': 0.6}      # u: how deep each stands in the sea
WET, WEED = (0.40, 0.42, 0.48), (0.085, 0.082, 0.03)          # the wet stone's tint, the weed's colour at middle brightness


def picture(ob):
    """The base colour's image of a one-material model, and its pixels (rows from the bottom)."""
    for n in ob.data.materials[0].node_tree.nodes:
        if n.type == 'TEX_IMAGE' and any(l.to_socket.name == 'Base Color' for l in n.outputs['Color'].links):
            px = np.empty(len(n.image.pixels), 'f'); n.image.pixels.foreach_get(px)
            return n.image, px.reshape(n.image.size[1], n.image.size[0], -1)
    raise SystemExit(f'{piece}: no base colour picture')


def repaint(im, px):
    im.pixels.foreach_set(px.ravel()); im.update(); im.pack()


def places(ob, shape):
    """Per pixel of the picture: where on the model it lies (u), nan where no triangle uses it."""
    h, w = shape[:2]; at = np.full((h, w, 3), np.nan, 'f'); me = ob.data; me.calc_loop_triangles()
    uv = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2) * (w, h)
    v = verts(ob); loop_v = np.empty(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', loop_v)
    for t in me.loop_triangles:
        l = list(t.loops); a, b, c = uv[l]; P = v[loop_v[l]]
        x0, y0 = np.maximum(np.floor(np.min((a, b, c), 0)).astype(int) - 2, 0); x1, y1 = np.minimum(np.ceil(np.max((a, b, c), 0)).astype(int) + 3, (w, h))
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9 or x1 <= x0 or y1 <= y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
        j = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; k = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
        inside = (j >= 0) & (k >= 0) & (j + k <= 1)
        near = (j > -0.6) & (k > -0.6) & (j + k < 1.6)            # a little past the edge, so no pale line shows at a seam
        q = P[0] + j[..., None] * (P[1] - P[0]) + k[..., None] * (P[2] - P[0]); q = np.clip(q, P.min(0), P.max(0))
        cell = at[y0:y1, x0:x1]; put = inside | (near & np.isnan(cell[..., 0])); cell[put] = q[put]
    return at


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def fill_hollow(ob, middle=(0.2, 0.2), reach=0.8, floor=1.9):
    """Lifts the split foot's hollow (whatever lies open to the sky round its middle) over the sea, so that it holds no pool."""
    from mathutils.bvhtree import BVHTree
    me = ob.data; tree = BVHTree.FromPolygons([v.co for v in me.vertices], [p.vertices[:] for p in me.polygons]); up = Vector((0, 0, 1))
    low = [v for v in me.vertices if v.co.z < floor and math.dist(v.co[:2], middle) < reach and tree.ray_cast(v.co + up * 0.01, up)[0] is None]
    for v in low: v.co.z = floor + 0.35 * (v.co.z - 1)


def pier_feet():
    obs = []; px = None
    for f in src.split(','):
        ob = load(f); name = os.path.splitext(os.path.basename(f))[0]; im, own = picture(ob); obs.append((name, ob, im))
        if px is None: px = own.copy()
        at = places(ob, px.shape); used = ~np.isnan(at[..., 0]); x, y, z = (np.nan_to_num(at[..., i]) for i in range(3))
        top = verts(ob)[:, 2].max(); sea = SEA[name]
        wave = 0.16 * np.sin(x * 2.1 + 1.3 * np.sin(y * 1.7)) + 0.1 * np.sin(y * 4.3 + x * 3.1)
        wet = (1 - step(-0.12, 0.12, z - (sea + (top - sea) * 0.55 + wave))) * used
        patch = 0.5 + 0.25 * np.sin(x * 5.3 + 2 * np.sin(z * 3.7)) + 0.25 * np.sin(y * 6.1 + 2 * np.sin(z * 4.9 + x))
        weed = wet * step(0.45, 0.7, patch) * (1 - step(0.1, 0.7, z - sea - 0.2)) * 0.85
        lum = own[..., :3].mean(-1, keepdims=True)
        dark = own[..., :3] * (1 - wet[..., None] * (1 - np.array(WET)))
        px[used, :3] = (dark * (1 - weed[..., None]) + weed[..., None] * np.array(WEED) * (0.6 + 3.2 * lum))[used]
    for name, ob, im in obs:
        repaint(im, px)
        if name == 'pier-stump-split': fill_hollow(ob)
        for o in list(bpy.data.objects): o.select_set(o == ob)
        bpy.ops.export_scene.gltf(filepath=os.path.join(dst, name + '.glb'), export_format='GLB', use_selection=True)


def well():
    ob = load(src); im, px = picture(ob); r, g, b = (px[..., i] for i in range(3))
    blue = step(0.02, 0.10, b - np.maximum(r, g))[..., None]; lum = px[..., :3].mean(-1, keepdims=True)
    px[..., :3] = px[..., :3] * (1 - blue) + blue * np.array((0.50, 0.44, 0.40)) * (0.25 + 0.9 * lum)
    repaint(im, px)


bpy.ops.wm.read_factory_settings(use_empty=True)
if piece == 'pier-feet': pier_feet(); sys.exit()
well() if piece == 'setpiece.lighthouse-well' else lighthouse() if piece == 'setpiece.lighthouse' else end()
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=False)
