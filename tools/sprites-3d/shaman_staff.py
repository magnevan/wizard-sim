"""The goblin shaman's staff, from Meshy's model, as the game draws it (game/packages/client/src/view3d/enemy-magic.ts).

  $BPY_VENV/bin/python tools/sprites-3d/shaman_staff.py <meshy model.glb> <out.glb>

It stands along +y, gripped at the origin, its foot GRIP below and the middle of its crook TIP above (u); one small texture.
"""
import os, sys
import bpy, bmesh
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_game import pad_islands

SRC, OUT = sys.argv[-2:]
LONG, GRIP, TRIS = 2.5, 1.05, 1400
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
ob = next(o for o in bpy.data.objects if o.type == 'MESH')
w = ob.matrix_world.copy(); ob.parent = None; ob.matrix_world = Matrix(); ob.data.transform(w)
for o in [o for o in bpy.data.objects if o is not ob]: bpy.data.objects.remove(o)
bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(ob.data); bm.free()
co = [v.co for v in ob.data.vertices]; lo, hi = (min(c.z for c in co), max(c.z for c in co)); k = LONG / (hi - lo)
hold = [c for c in co if abs((c.z - lo) * k - GRIP) < 0.12]; mid = sum(hold, Vector()) / len(hold)
ob.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-mid.x, -mid.y, -lo - GRIP / k)))
n = sum(len(p.vertices) - 2 for p in ob.data.polygons)
md = ob.modifiers.new('thin', 'DECIMATE'); md.ratio = min(1, TRIS / n)
with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob]): bpy.ops.object.modifier_apply(modifier='thin')
ob.name = ob.data.name = 'staff'
head = [v.co for v in ob.data.vertices if v.co.z > LONG - GRIP - 0.55]
print('crook', [round(sum((min(c[a] for c in head), max(c[a] for c in head))) / 2, 2) for a in range(3)], 'triangles', sum(len(p.vertices) - 2 for p in ob.data.polygons))
for img in bpy.data.images:
    if img.type == 'IMAGE' and img.size[0]: pad_islands(img, 12); img.scale(256, 256)
for m in bpy.data.materials:   # colour only
    bs = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for l in [l for l in m.node_tree.links if l.to_socket.node is bs and l.to_socket.name != 'Base Color']: m.node_tree.links.remove(l)
    bs.inputs['Metallic'].default_value = 0; bs.inputs['Roughness'].default_value = 0.9
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88, export_yup=True)
print('exported', OUT, os.path.getsize(OUT) // 1024, 'KB')
