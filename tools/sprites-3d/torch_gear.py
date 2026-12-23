"""The torch goblin's straw bundle and torch, from Meshy's model of the two side by side, as the game draws them
(game/packages/client/src/view3d/torchbearers.ts): one mesh each, `straw` and `torch`, sharing one small texture.

  $BPY_VENV/bin/python tools/sprites-3d/torch_gear.py <meshy model.glb> <out.glb>

Straw: 0.88 u across, its middle at the origin, the side that lies on the goblin's back toward +x, up +y (in the game's axes).
Torch: standing along +y, gripped at the origin, 1.15 u long.
"""
import os, sys
import bpy, bmesh
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_game import pad_islands

SRC, OUT = sys.argv[-2:]
TRIS = {'straw': 1500, 'torch': 260}
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
ob = next(o for o in bpy.data.objects if o.type == 'MESH')
mw = ob.matrix_world.copy(); ob.parent = None; ob.data.transform(mw); ob.matrix_world = Matrix()
for o in [o for o in bpy.data.objects if o is not ob]: bpy.data.objects.remove(o)
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(ob.data); bm.free()
# in two where the widest gap across it is, along whichever level axis has one
def gap(axis):
    c = sorted(v.co[axis] for v in ob.data.vertices)
    k = max(range(len(c) - 1), key=lambda i: c[i + 1] - c[i])
    return c[k + 1] - c[k], (c[k] + c[k + 1]) / 2, axis
wide, at, axis = max(gap(0), gap(1))
print('gap', round(wide, 3), 'at', round(at, 3), 'along', 'xy'[axis])
halves = []
for side in (-1, 1):
    h = ob.copy(); h.data = ob.data.copy(); bpy.context.collection.objects.link(h)
    bm = bmesh.new(); bm.from_mesh(h.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if (v.co[axis] - at) * side < 0], context='VERTS')
    bm.to_mesh(h.data); bm.free(); halves.append(h)
bpy.data.objects.remove(ob)
size = lambda h: [max(v.co[a] for v in h.data.vertices) - min(v.co[a] for v in h.data.vertices) for a in range(3)]
halves.sort(key=lambda h: min(size(h)[:2]))
for h, name in zip(halves, ('torch', 'straw')):
    h.name = h.data.name = name
    s = size(h); print(name, [round(x, 3) for x in s])
    lo = Vector([min(v.co[a] for v in h.data.vertices) for a in range(3)])
    mid = lo + Vector(s) / 2
    if name == 'torch':
        k = 1.15 / s[2]; mid.z = lo.z + 0.33 * s[2]
        turn = Matrix()
    else:
        k = 0.88 / max(s)
        turn = Matrix.Rotation(-1.5707963, 4, 'Z')   # (Meshy stood its flat side to +Y)
    h.data.transform(turn @ Matrix.Scale(k, 4) @ Matrix.Translation(-mid))
    n = sum(len(p.vertices) - 2 for p in h.data.polygons)
    md = h.modifiers.new('thin', 'DECIMATE'); md.ratio = min(1, TRIS[name] / n)
    with bpy.context.temp_override(object=h, active_object=h, selected_objects=[h]): bpy.ops.object.modifier_apply(modifier='thin')
    print(name, n, '->', sum(len(p.vertices) - 2 for p in h.data.polygons), 'triangles')
for img in bpy.data.images:
    if img.type == 'IMAGE' and img.size[0]: pad_islands(img, 12); img.scale(512, 512)
for m in bpy.data.materials:   # colour only
    bs = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for l in [l for l in m.node_tree.links if l.to_socket.node is bs and l.to_socket.name != 'Base Color']: m.node_tree.links.remove(l)
    bs.inputs['Metallic'].default_value = 0; bs.inputs['Roughness'].default_value = 1
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88, export_yup=True)
print('exported', OUT, os.path.getsize(OUT) // 1024, 'KB')
