"""Trim a generated model's mesh to a source we can keep in git: Meshy 7.1's models come at 0.7 to 4 million
triangles (40 to 175 MB), past GitHub's 100 MB a file, and far past anything fit.py keeps (30k at most). This welds
the texture seams and decimates to a triangle count, keeping UVs and textures as they are; the full original stays in
the project library (landmarks/models/, 2026-12-15) for later uses such as baking.

  blender --background --python tools/kit/trim_src.py -- <in.glb> <out.glb> [tris, default 200000]

Then fit.py fits the trimmed source to its kit piece, and slim.py shrinks its textures for the game.
"""
import sys
import bpy, bmesh

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst = argv[0], argv[1]
want = int(argv[2]) if len(argv) > 2 else 200000

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in bpy.context.scene.objects: o.select_set(o in meshes)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1: bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
before = sum(len(p.vertices) - 2 for p in ob.data.polygons)
# weld first: decimating a mesh split along its texture seams tears it open there (fit.py, 2026-11-24)
bm = bmesh.new(); bm.from_mesh(ob.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bm.to_mesh(ob.data); bm.free(); ob.data.update()
if before > want:
    mod = ob.modifiers.new('dec', 'DECIMATE'); mod.ratio = want / before
    bpy.ops.object.modifier_apply(modifier=mod.name)
after = sum(len(p.vertices) - 2 for p in ob.data.polygons)
print(f'trim {src}: {before} -> {after} tris')
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=False)
