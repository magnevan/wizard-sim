"""Fits the harbor's own models, which fit.py's one box can't: the icehouse, one leaf of its doors, its Cold crystal, the fishing
boat, and the fishers' things.

  blender --background --python tools/kit/fit_harbor.py -- <in.glb> <out.glb> setpiece.icehouse
  blender --background --python tools/kit/fit_harbor.py -- <in.glb> <out.glb> setpiece.icehouse-door
  blender --background --python tools/kit/fit_harbor.py -- <in.glb> <out.glb> setpiece.cold-crystal
  blender --background --python tools/kit/fit_harbor.py -- <in.glb> <out.glb> dress.fishing-boat
  blender --background --python tools/kit/fit_harbor.py -- <in.glb> <out.glb> dress.catch

(`pip install bpy` does in place of Blender: python tools/kit/fit_harbor.py -- ...) Then slim.py. Units are u, Blender
axes, the front at -y. The icehouse stands on z 0, its buttresses' feet at the footprint's front. The leaf hangs from the z
axis and reaches to -x, its outside to -y: Meshy drew it curved down on the side it doesn't hang from, so it is squared, and the
pair stands in front of the arch, not in it. The crystal stands on z 0 round the z axis. The boat lies along x, its keel on z 0. The catch is
the picture's row of three (a crate of fish, a heap of net, two lobster pots) pushed together, so that one piece and one paint do for them.
"""
import os, sys
import bpy, bmesh
import numpy as np

src, dst, piece = sys.argv[sys.argv.index('--') + 1:][:3]
# across, deep and tall (None: as the model is), triangles, and what its paint's stone is multiplied by
FITS = {
    'setpiece.icehouse': dict(size=(16.4, 7.9, 7.4), budget=26000, tint=(1.9, 1.3, 0.8)),
    'setpiece.icehouse-door': dict(size=(3.0, None, 5.0), budget=2600, tint=(1.15, 0.95, 0.8)),
    'setpiece.cold-crystal': dict(size=(None, None, 2.5), budget=5000, tint=None),
    'dress.fishing-boat': dict(size=(9.0, None, None), budget=9000, tint=(1.25, 1.1, 0.85)),
    # (the net's loose strands thin no further than to 15,600 in all, whatever is asked for)
    'dress.catch': dict(size=(None, None, None), budget=9000, tint=(1.25, 1.1, 0.85)),
}
# the catch: where each of the row starts and ends in x, how wide it gets, its middle, its turn, its share of the triangles
ROW = {
    'crate': (-1.0, -0.45, 1.7, (-1.45, -0.45), 0.35, 0.2),
    'net': (-0.35, 0.35, 2.3, (0.75, -0.6), -0.4, 0.4),
    'pots': (0.5, 1.0, 1.9, (-0.1, 1.0), 0.15, 0.4),
}

KEEP = 0.33     # of the leaf's height: under its ring


def verts(ob):
    a = np.empty(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)


def put(ob, v): ob.data.vertices.foreach_set('co', v.ravel()); ob.data.update()


def square(ob):
    """The leaf without its curved top and its ring: the lowest KEEP of it, and the same upside down above."""
    v = verts(ob); lo = v[:, 2].min(); cut = lo + KEEP * (v[:, 2].max() - lo)
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, cut), plane_no=(0, 0, 1), clear_outer=True)
    top = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])['geom']
    for t in top:
        if isinstance(t, bmesh.types.BMVert): t.co.z = 2 * cut - t.co.z
    bmesh.ops.reverse_faces(bm, faces=[t for t in top if isinstance(t, bmesh.types.BMFace)])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(ob.data); bm.free(); ob.data.update()


def thin(ob, budget):
    n = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if n <= budget: return
    bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new('dec', 'DECIMATE'); m.ratio = budget / n; bpy.ops.object.modifier_apply(modifier=m.name)


def along(ob):
    """Turned so that its hull is narrowest across y (the yard over it is longer than it is wide)."""
    v = verts(ob); hull = v[v[:, 2] < v[:, 2].min() + 0.3 * np.ptp(v[:, 2]), :2]; turned = lambda t, p=hull: p @ np.array([[np.cos(t), np.sin(t)], [-np.sin(t), np.cos(t)]])
    v[:, :2] = turned(min(np.radians(np.arange(-90, 90, 1)), key=lambda t: np.ptp(turned(t)[:, 1])), v[:, :2]); put(ob, v)


def gather(ob, budget):
    """The row of three pushed together: each cut out, thinned, turned and set down."""
    parts = []
    for name, (x0, x1, w, (x, y), turn, share) in ROW.items():
        o = ob.copy(); o.data = ob.data.copy(); bpy.context.collection.objects.link(o); parts.append(o)
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[t for t in bm.verts if not x0 <= t.co.x <= x1], context='VERTS'); bm.to_mesh(o.data); bm.free()
        thin(o, budget * share)
        v = verts(o); lo, hi = v.min(0), v.max(0); v = (v - [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]]) * (w / (hi[0] - lo[0]))
        c, s = np.cos(turn), np.sin(turn)
        v[:, :2] = v[:, :2] @ np.array([[c, s], [-s, c]]) + [x, y]; put(o, v)
        if name != 'crate':
            # (lit as the heap they make: thinned strands each lit on their own look like crumpled foil)
            lo, hi = v.min(0), v.max(0); n = (v - [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2] + 0.2 * (hi[2] - lo[2])]) / (hi - lo) ** 1.5
            o.data.normals_split_custom_set_from_vertices(n / np.linalg.norm(n, axis=1)[:, None])
    bpy.data.objects.remove(ob)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
    return parts[0]


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ob = next(o for o in bpy.data.objects if o.type == 'MESH')
ob.data.transform(ob.matrix_world); ob.parent = None; ob.matrix_world.identity()
f = FITS[piece]
bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(ob.data); bm.free()
if piece == 'setpiece.icehouse-door': square(ob)
tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
if piece == 'dress.fishing-boat': along(ob)
if piece == 'dress.catch': ob = gather(ob, f['budget'])
else: thin(ob, f['budget'])
v = verts(ob)
lo, hi = v.min(0), v.max(0); have = hi - lo
k = [s / h if s else None for s, h in zip(f['size'], have)]; one = next((s for s in reversed(k) if s), 1); k = np.array([s or one for s in k])
if piece == 'setpiece.icehouse-door': k[1] = k[0]
v = (v - np.array([hi[0] if piece == 'setpiece.icehouse-door' else (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]])) * k
put(ob, v)
for m in ob.data.materials: m.use_backface_culling = False
if f['tint']:
    # (the golden light turns neutral grey navy: the stone and wood are warmed, the snow and frost on them left)
    for im in {n.image for m in ob.data.materials for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and any(l.to_socket.name == 'Base Color' for l in n.outputs['Color'].links)}:
        px = np.empty(len(im.pixels), 'f'); im.pixels.foreach_get(px); c = px.reshape(-1, 4)[:, :3]
        print('paint', c.mean(0), np.percentile(c, 90, axis=0))
        bare = np.clip((0.8 - c.max(1)) / 0.3, 0, 1)[:, None]
        c *= 1 + bare * (np.array(f['tint']) - 1); np.clip(px, 0, 1, px)
        im.pixels.foreach_set(px); im.update(); im.pack()
v = verts(ob)
print(f'{piece}: {tris} -> {sum(len(p.vertices) - 2 for p in ob.data.polygons)} triangles, box {v.min(0).round(2)} .. {v.max(0).round(2)}')
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=False)
