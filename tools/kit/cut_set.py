"""Cuts a fitted whole building into kit pieces, all in one GLB so they share its texture.

  blender --background --python tools/kit/cut_set.py -- <fitted.glb> <out-set.glb>

The pieces and the scale are in wk_pieces.py. Each piece becomes one object named after it, its pivot on the ground
at the middle of its length and on the building's centre line, so pieces laid end to end along a line join as they
did in the model. The renderer loads a file named *-set.glb as its pieces (loadKitArt).
"""
import os, sys
import bpy, bmesh
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wk_pieces import PIECES, S, ENDS

src, dst = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ob = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for name, x0, x1 in PIECES:
    o = ob.copy(); o.data = ob.data.copy(); o.name = o.data.name = name; bpy.context.scene.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(o.data)
    for x, n in ((x0, -1), (x1, 1)):
        if x is None: continue
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(x, 0, 0), plane_no=(n, 0, 0), clear_outer=True)
    bm.to_mesh(o.data); bm.free()
    mid = ((ENDS[0] if x0 is None else x0) + (ENDS[1] if x1 is None else x1)) / 2
    o.data.transform(Matrix.Diagonal((S, S, S, 1)) @ Matrix.Translation(Vector((-mid, 0, 0)))); o.data.update()
    print(f'cut {name}: {sum(len(p.vertices) - 2 for p in o.data.polygons)} tris')
bpy.data.objects.remove(ob)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=False)
