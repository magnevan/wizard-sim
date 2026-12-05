"""Parts cut from the fitted building bays, where Meshy's own model of the part was no good (2026-12-05).

  blender --background --python tools/kit/bay_parts.py

- bay-strip: the plain stone left of the window in bay-window, 1 u wide and one storey high with the bay's top band.
  It is the kit's plain wall (Meshy made the plain slab a hollow frame): corner piers, narrow bays, a wide bay's sides,
  an arcade's piers.
- bay-arcade-top: the arcade bay from its imposts up (Meshy broke the piers through their middle); the renderer stands
  it on two strips. Its bottom is at 0, to be placed at CUT u above the storey's floor.
Both are written to meshy/kit-full/; run slim.py after.
"""
import os
import bpy, bmesh

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'game', 'content', 'generated', 'meshy', 'kit-full')
STRIP = 1.0     # u: the strip's width
CUT = 3.7       # u: where the arcade is cut, just under its imposts


def cut(src, dst, co, no, shift):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, src))
    ob = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
    for o in bpy.context.scene.objects: o.select_set(o is ob)
    bpy.context.view_layer.objects.active = ob; ob.parent = None
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True)
    bmesh.ops.translate(bm, verts=bm.verts, vec=shift)
    bm.to_mesh(ob.data); bm.free(); ob.data.update()
    for o in list(bpy.context.scene.objects):
        if o is not ob: bpy.data.objects.remove(o)
    bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, dst), export_format='GLB')
    print('cut', dst, len(ob.data.polygons), 'faces')


# Blender axes after import: x along the wall, z up, -y the front
cut('bay-window.glb', 'bay-strip.glb', (STRIP, 0, 0), (1, 0, 0), (0, 0, 0))
cut('bay-arcade.glb', 'bay-arcade-top.glb', (0, 0, CUT), (0, 0, -1), (0, 0, -CUT))
