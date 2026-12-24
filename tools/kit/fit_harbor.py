"""Fits the harbor's icehouse, one leaf of its doors and its Cold crystal, which fit.py's one box can't.

  blender --background --python tools/kit/fit_harbor.py -- <in.glb> <out.glb> setpiece.icehouse
  blender --background --python tools/kit/fit_harbor.py -- <in.glb> <out.glb> setpiece.icehouse-door
  blender --background --python tools/kit/fit_harbor.py -- <in.glb> <out.glb> setpiece.cold-crystal

(`pip install bpy` does in place of Blender: python tools/kit/fit_harbor.py -- ...) Then slim.py. Units are u, Blender
axes, the front at -y. The icehouse stands on z 0, its buttresses' feet at the footprint's front. The leaf hangs from the z
axis and reaches to -x, its outside to -y: Meshy drew it curved down on the side it doesn't hang from, so it is squared, and the
pair stands in front of the arch, not in it. The crystal stands on z 0 round the z axis.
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


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ob = next(o for o in bpy.data.objects if o.type == 'MESH')
ob.data.transform(ob.matrix_world); ob.parent = None; ob.matrix_world.identity()
f = FITS[piece]
bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(ob.data); bm.free()
if piece == 'setpiece.icehouse-door': square(ob)
tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
if tris > f['budget']:
    bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new('dec', 'DECIMATE'); m.ratio = f['budget'] / tris; bpy.ops.object.modifier_apply(modifier=m.name)
v = verts(ob)
lo, hi = v.min(0), v.max(0); have = hi - lo
k = [s / h if s else None for s, h in zip(f['size'], have)]; one = next(s for s in reversed(k) if s); k = np.array([s or one for s in k])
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
