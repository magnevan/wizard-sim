"""Thins one Meshy model for the game: fewer triangles, a smaller JPEG texture.

  /tmp/bvenv/bin/python tools/meshy/slim.py <in.glb> <out.glb> [--tris 2000] [--tex 512] [--repack]

--repack gives the model a texture of its own, colours only: for one part of a sheet (tools/kit/split_sheet.py), whose
texture is shared by the whole sheet and would turn to mush when shrunk.

Set up the venv once: the header of tools/sprites-3d/bpy-blender.sh.
"""
import argparse
import bpy
import bmesh    # comes with bpy, so after it

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("dst")
ap.add_argument("--tris", type=int, default=2000)
ap.add_argument("--tex", type=int, default=512)
ap.add_argument("--repack", action="store_true")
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
if a.repack:
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"; sc.cycles.samples = 4
    o = meshes[0]; m = o.data.materials[0]; nt = m.node_tree    # split_sheet.py writes one mesh with one material
    colour = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].links[0].from_socket
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    old = o.data.uv_layers.active.name
    uv = nt.nodes.new("ShaderNodeUVMap"); uv.uv_map = old
    for n in nt.nodes:
        if n.type == "TEX_IMAGE": nt.links.new(uv.outputs[0], n.inputs["Vector"])
    o.data.uv_layers.new(name="own"); o.data.uv_layers.active = o.data.uv_layers["own"]
    for x in bpy.data.objects: x.select_set(x is o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.008)
    bpy.ops.object.mode_set(mode="OBJECT")
    glow = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(colour, glow.inputs[0]); nt.links.new(glow.outputs[0], out.inputs[0])
    img = bpy.data.images.new("own", a.tex, a.tex)
    tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = img; nt.nodes.active = tex
    bpy.ops.object.bake(type="EMIT", margin=8)
    new = bpy.data.materials.new(m.name + " own"); new.use_nodes = True
    b = next(n for n in new.node_tree.nodes if n.type == "BSDF_PRINCIPLED"); b.inputs["Roughness"].default_value = 0.9
    t = new.node_tree.nodes.new("ShaderNodeTexImage"); t.image = img
    new.node_tree.links.new(t.outputs[0], b.inputs["Base Color"])
    img.pack()
    o.data.materials[0] = new
    o.data.uv_layers.remove(o.data.uv_layers[old])
    for i in list(bpy.data.images):
        if i is not img and i.name != "own": bpy.data.images.remove(i)
for i in bpy.data.images:
    if max(i.size) > a.tex:
        k = a.tex / max(i.size)
        i.scale(round(i.size[0] * k), round(i.size[1] * k))
bpy.ops.export_scene.gltf(filepath=a.dst, export_format="GLB", export_image_format="JPEG", export_jpeg_quality=92)
print(f"{total} -> {sum(len(o.data.polygons) for o in meshes)} triangles, {len(bpy.data.images)} textures")
