"""A test of cutting a generated whole building apart: slices a fitted model at two planes across its length and
repeats the slice between them, so the building grows by whole bays.

  blender --background --python tools/kit/stretch_cut.py -- <fitted.glb> <out.glb> <x0> <x1> <extra copies>

Blender axes as fit.py leaves them: x along the building, z up. The slice x0..x1 (u) is one bay, cut at pier centres
so each copy ends on half a pier. The result is centred on x again.
"""
import sys
import bpy, bmesh
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst, x0, x1, extra = argv[0], argv[1], float(argv[2]), float(argv[3]), int(argv[4])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ob = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def part(lo, hi, shift):
    """A copy of the model kept between x = lo and x = hi (None: open), moved along x by shift."""
    o = ob.copy(); o.data = ob.data.copy(); bpy.context.scene.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(o.data)
    for x, n in ((lo, -1), (hi, 1)):
        if x is None: continue
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(x, 0, 0), plane_no=(n, 0, 0), clear_outer=True)
    bm.to_mesh(o.data); bm.free()
    o.data.transform(Matrix.Translation(Vector((shift, 0, 0)))); o.data.update()
    return o


w = x1 - x0
parts = [part(None, x0, 0)] + [part(x0, x1, k * w) for k in range(extra + 1)] + [part(x1, None, extra * w)]
bpy.data.objects.remove(ob)
for o in bpy.context.scene.objects: o.select_set(o in parts)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
o = bpy.context.view_layer.objects.active
o.data.transform(Matrix.Translation(Vector((-extra * w / 2, 0, 0)))); o.data.update()
print(f'stretch: {extra} extra bays of {w:.2f} u, {sum(len(p.vertices) - 2 for p in o.data.polygons)} tris')
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=False)
