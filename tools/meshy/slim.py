"""Thins one Meshy model for the game: fewer triangles, a smaller JPEG texture.

  /tmp/bvenv/bin/python tools/meshy/slim.py <in.glb> <out.glb> [--tris 2000] [--tex 512]

Set up the venv once: the header of tools/sprites-3d/bpy-blender.sh.
"""
import argparse
import bpy
import bmesh    # comes with bpy, so after it

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("dst")
ap.add_argument("--tris", type=int, default=2000)
ap.add_argument("--tex", type=int, default=512)
a = ap.parse_args()

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a.src)
meshes = [o for o in bpy.data.objects if o.type == "MESH"]
for o in meshes:    # glTF splits vertices at texture seams; thinning tears the mesh there unless they're joined first
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()
total = sum(len(o.data.polygons) for o in meshes)
if total > a.tris:
    for o in meshes:
        o.modifiers.new("thin", "DECIMATE").ratio = a.tris / total
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier="thin")
for i in bpy.data.images:
    if max(i.size) > a.tex:
        k = a.tex / max(i.size)
        i.scale(round(i.size[0] * k), round(i.size[1] * k))
bpy.ops.export_scene.gltf(filepath=a.dst, export_format="GLB", export_image_format="JPEG", export_jpeg_quality=92)
print(f"{total} -> {sum(len(o.data.polygons) for o in meshes)} triangles, {len(bpy.data.images)} textures")
