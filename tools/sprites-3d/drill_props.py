"""The guards' yard drill's things (the brass drum, a straw goblin), from Meshy's models to the one file the game loads.

  $BLENDER --background --python tools/sprites-3d/drill_props.py -- <drum.glb> <straw-goblin.glb> <out.glb>

Sizes are the game's u; each stands on the ground with its middle at the origin, its front toward +X (glTF).
The drum's windows get an emissive map (their violet texels), which view3d/drum.ts brightens as the brass cracks.
The sources are outside git (tools/meshy/ledger.jsonl names the tasks).
"""
import sys
import bpy, bmesh
import numpy as np
from mathutils import Matrix

DRUM_H, DRUM_TRIS, DRUM_TEX = 2.5, 6000, 1024
STRAW_H, STRAW_TRIS, STRAW_TEX = 1.6, 2800, 512


def load(path, name, height, tris):
    had = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in had]
    o = next(o for o in new if o.type == 'MESH')
    o.parent = None
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for x in new:
        if x is not o: bpy.data.objects.remove(x)
    # welded first, or decimating pulls the UV islands apart (why: code/2026-12-05-weld-before-decimate)
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free()
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris:
        md = o.modifiers.new('thin', 'DECIMATE'); md.ratio = tris / n
        bpy.ops.object.modifier_apply(modifier='thin')
    if n > 3 * tris:   # a dense scan's own normals no longer fit the thinned faces
        if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
        bpy.ops.object.shade_smooth()
    co = np.array([v.co[:] for v in o.data.vertices]); lo, hi = co.min(0), co.max(0); s = height / (hi[2] - lo[2])
    # Blender's -Y is glTF's +Z, the model's front: a quarter turn puts it at +X
    o.data.transform(Matrix.Rotation(np.pi / 2, 4, 'Z') @ Matrix.Scale(s, 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])))
    o.name = o.data.name = name; o.data.materials[0].name = name
    print(name, n, '->', sum(len(p.vertices) - 2 for p in o.data.polygons), 'triangles, size', ((hi - lo) * s).round(2))
    return o


def base(o):
    nt = o.data.materials[0].node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    return nt, b, b.inputs['Base Color'].links[0].from_node.image


def pixels(img):
    w, h = img.size; a = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(h, w, 4)


def plain(o, tex):
    """Only the colour is kept: the game's light does the rest."""
    nt, b, img = base(o)
    for k in ('Metallic', 'Roughness', 'Normal'):
        for l in list(b.inputs[k].links): nt.links.remove(l)
    b.inputs['Metallic'].default_value = 0; b.inputs['Roughness'].default_value = 0.7
    if img.size[0] > tex: img.scale(tex, tex)
    return nt, b, img


def clean_back(o, img):
    """Meshy carried scraps of the belly's spiral round to the back: painted over with the sacking round them."""
    px = pixels(img); h, w = px.shape[:2]
    mask = np.zeros((h, w), bool); uv = o.data.uv_layers.active.data
    yy, xx = np.mgrid[0:h, 0:w]
    for p in o.data.polygons:
        if p.center.x > -0.02 or not 0.52 < p.center.z < 0.92: continue
        t = np.array([uv[i].uv[:] for i in p.loop_indices][:3]) * (w, h)
        x0, y0 = np.floor(t.min(0) - 1).astype(int).clip(0); x1, y1 = np.ceil(t.max(0) + 2).astype(int)
        X, Y = xx[y0:y1, x0:x1] + 0.5, yy[y0:y1, x0:x1] + 0.5
        d = lambda a, b: (X - a[0]) * (b[1] - a[1]) - (Y - a[1]) * (b[0] - a[0])
        e = np.stack([d(t[0], t[1]), d(t[1], t[2]), d(t[2], t[0])]); s = 2 * np.abs(np.linalg.norm(np.ptp(t, 0)))
        mask[y0:y1, x0:x1] |= (e >= -s).all(0) | (e <= s).all(0)
    rgb = px[:, :, :3]; lum = rgb.mean(2)
    mid = np.median(rgb[mask], axis=0); dark = mask & (lum < mid.mean() * 0.8)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)): dark |= np.roll(np.roll(dark, dy, 0), dx, 1) & mask
    px[dark, :3] = mid
    img.pixels.foreach_set(px.ravel()); img.update()
    print('back: painted over', int(dark.sum()), 'of', int(mask.sum()), 'texels')


def dry(img):
    """Meshy's straw is pumpkin orange, lost on the yard's evening floor: turned to pale dry straw and flour-sack cloth, the red spiral kept."""
    px = pixels(img); rgb = px[:, :, :3]; v = rgb.max(2); sat = (v - rgb.min(2)) / np.maximum(v, 1e-3)
    light = np.clip((v - 0.42) * 6, 0, 1)[:, :, None]   # not the spiral, the iron ring or the eyes
    straw = np.clip((sat - 0.5) * 5, 0, 1)[:, :, None]
    detail = rgb[:, :, 1:2] / np.maximum(rgb.mean(2, keepdims=True), 1e-3)
    pale = v[:, :, None] * (np.array([0.95, 0.85, 0.69]) * (1 - straw) + np.array([0.96, 0.78, 0.45]) * straw) * np.clip(detail, 0.85, 1.1)
    px[:, :, :3] = np.clip(rgb * (1 - light) + pale * light, 0, 1)
    red = (rgb[:, :, 0] > 2.2 * rgb[:, :, 1]) & (v < 0.6) & (v > 0.15)
    px[red, :3] = np.clip(px[red, :3] * (1.7, 1.0, 1.0), 0, 1)
    img.pixels.foreach_set(px.ravel()); img.update()


def windows(o, nt, b, img):
    px = pixels(img); r, g, bl = px[:, :, 0], px[:, :, 1], px[:, :, 2]
    glass = np.clip((bl - np.maximum(g, r * 0.6) - 0.06) * 6, 0, 1)
    out = px.copy(); out[:, :, :3] *= glass[:, :, None]
    e = bpy.data.images.new('drum windows', *img.size); e.pixels.foreach_set(out.ravel()); e.update(); e.pack()
    n = nt.nodes.new('ShaderNodeTexImage'); n.image = e
    nt.links.new(n.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1
    print('windows:', round(float((glass > 0.5).mean()) * 100, 1), '% of the texture')


drum, straw, dst = sys.argv[sys.argv.index('--') + 1:][:3]
bpy.ops.wm.read_factory_settings(use_empty=True)
d = load(drum, 'drum', DRUM_H, DRUM_TRIS); windows(d, *plain(d, DRUM_TEX))
s = load(straw, 'straw', STRAW_H, STRAW_TRIS); img = plain(s, STRAW_TEX)[2]; clean_back(s, img); dry(img)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88, export_yup=True)
