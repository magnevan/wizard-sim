"""Fits the two models of the lighthouse rock that fit.py's box can't: the causeway's broken ends and the lighthouse.

  blender --background --python tools/kit/fit_lighthouse.py -- <in.glb> <out.glb> setpiece.causeway-end-quay
  blender --background --python tools/kit/fit_lighthouse.py -- <in.glb> <out.glb> setpiece.causeway-end-rock
  blender --background --python tools/kit/fit_lighthouse.py -- <foot.glb>,<tower.glb> <out.glb> setpiece.lighthouse

A broken end is squared to its kerbs, scaled so that the paving between them is as wide as the causeway (INNER), and cut
flat at its back, where the causeway's own paving goes on. Its origin is the middle of the paved part with the paving
LIFT over the floor, so it stands on the causeway's floor and hides it, and its torn end reaches out past the footprint.
The lighthouse's tower is set on the foot's rim, a ledge narrower. Units are u, Blender axes, the front at -y.
"""
import math, sys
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


bpy.ops.wm.read_factory_settings(use_empty=True)
lighthouse() if piece == 'setpiece.lighthouse' else end()
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=False)
