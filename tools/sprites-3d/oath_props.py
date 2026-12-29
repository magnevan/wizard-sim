"""The oath's four props, from the one Meshy sheet they were made on: each in its hand's frame, with a texture of its own.

  bash tools/sprites-3d/bpy-blender.sh --background --python tools/sprites-3d/oath_props.py -- <the sheet's model.glb> <out folder>

The king's sword came out of Meshy with a torn grip and point, so it is made here from its picture instead: as wide as it is
there from pommel to point, round or edged by its parts, and painted with it from both sides.

A sword: the middle of its grip in the origin, its point along +y, its edges to +-x. The horn: its mouthpiece's end in the
origin, its bell ahead (+z) and up. The shield: its middle in the origin, its face to +z, a bar
behind it for the fist (the sheet shows only its front). All in the bodies' metres (1.7 tall).
"""
import math, os, subprocess, sys
import bpy, bmesh
import numpy as np
from PIL import Image
from scipy import ndimage
from mathutils import Matrix, Vector

sheet, out = sys.argv[sys.argv.index('--') + 1:][:2]
SLIM = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'meshy', 'slim.py')
# name: metres along its longest side, triangles, the share of its length from the pommel to the middle of the grip
THINGS = {'horn': (0.44, 2000, None), 'yrsa-sword': (0.72, 800, 0.16), 'shield': (0.78, 1000, None)}

# where each stands on the sheet, along it
PLACES = {'horn': (-0.33, 0.05), 'yrsa-sword': (0.05, 0.25), 'shield': (0.25, 1)}


def corners(o):
    a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)


def handle(me, back=0.12, half=0.1, thick=0.014):
    """A bar behind the shield for the fist to close round, `back` metres behind its middle, with a foot at each end. Stone like its rim."""
    bm = bmesh.new(); bm.from_mesh(me); lay = bm.loops.layers.uv.verify(); rim = max(bm.verts, key=lambda v: v.co.z).link_loops[0][lay].uv.copy()
    for at, by in (((0, back, 0), (thick, thick, half)), ((0, back / 2 + 0.01, half), (thick, back / 2 - 0.004, thick)), ((0, back / 2 + 0.01, -half), (thick, back / 2 - 0.004, thick))):
        for v in bmesh.ops.create_cube(bm, size=2, matrix=Matrix.Translation(at) @ Matrix.Diagonal((*by, 1)))['verts']:
            for l in v.link_loops: l[lay].uv = rim
    bm.to_mesh(me); bm.free()


for name, (size, tris, grip) in THINGS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=sheet)
    o = next(x for x in bpy.data.objects if x.type == 'MESH')
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # only what stands in its place on the row (split_sheet.py welds at half a millimetre: too much for things this small)
    a, b = PLACES[name]
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not a < v.co.x < b], context='VERTS')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bm.to_mesh(o.data); bm.free()
    o.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'X'))                       # as the file has it: y up, z to whoever looks at the picture
    a = corners(o); lo, hi = a.min(0), a.max(0); mid = (lo + hi) / 2
    k = size / (hi - lo).max()
    if grip:
        # stood on its point in the picture; the hand's middle line is the blade's, not the box's
        blade = a[a[:, 1] < lo[1] + 0.5 * (hi[1] - lo[1])]; cx, cz = (blade[:, 0].min() + blade[:, 0].max()) / 2, (blade[:, 2].min() + blade[:, 2].max()) / 2
        o.data.transform(Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Scale(k, 4) @ Matrix.Translation((-cx, -(hi[1] - grip * (hi[1] - lo[1])), -cz)))
        # one half of it, mirrored: Meshy bent the other end of the cross-guard
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], dist=1e-5, plane_co=(0, 0, 0), plane_no=(-1, 0, 0), clear_outer=True)
        bm.to_mesh(o.data); bm.free()
        m = o.modifiers.new('m', 'MIRROR'); m.use_axis = (True, False, False); m.use_clip = True; m.merge_threshold = 1e-4
        bpy.ops.object.modifier_apply(modifier='m')
    elif name == 'horn':
        # the picture's left is the mouthpiece
        end = a[a[:, 0] < lo[0] + 0.02 * (hi[0] - lo[0])].mean(0)
        o.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'Y') @ Matrix.Scale(k, 4) @ Matrix.Translation(-Vector(end)))
    else: o.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation(-Vector(mid)))
    o.data.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
    o.name = o.data.name = name; o.data.update()
    whole = f'{out}/{name}-whole.glb'
    bpy.ops.export_scene.gltf(filepath=whole, use_selection=True, export_format='GLB')
    subprocess.run([sys.executable, SLIM, whole, f'{out}/{name}.glb', '--tris', str(tris), '--tex', '512', '--repack'], check=True)
    os.remove(whole)
    # flat faces stay flat: Meshy's own normals run round every edge
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{out}/{name}.glb')
    o = next(x for x in bpy.data.objects if x.type == 'MESH'); bpy.context.view_layer.objects.active = o; o.select_set(True)
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free()
    if name == 'shield': handle(o.data)
    if 'custom_normal' in o.data.attributes: o.data.attributes.remove(o.data.attributes['custom_normal'])
    for p in o.data.polygons: p.use_smooth = True
    o.data.set_sharp_from_angle(angle=math.radians(38))
    bpy.ops.export_scene.gltf(filepath=f'{out}/{name}.glb', use_selection=True, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=90)
    a = corners(o); print('made', name, 'lo', a.min(0).round(3), 'hi', a.max(0).round(3), len(o.data.polygons), 'triangles')


def king_sword(picture, size=1.12, broad=1.45):
    px = np.asarray(Image.open(picture).convert('RGB')).astype(int)
    solid = ndimage.binary_fill_holes(ndimage.binary_opening(np.abs(px - px[3, 3]).max(2) > 26, iterations=1))
    rows = np.where(solid.sum(1) > 2)[0]; top, foot = rows[0], rows[-1]; k = size / (foot - top)
    wide = np.array([np.ptp(np.where(solid[r])[0]) if solid[r].sum() > 1 else 1 for r in range(top, foot + 1)], float)
    mid = np.median([np.where(solid[r])[0].mean() for r in range(top, foot + 1)])
    at = lambda share: int(top + share * (foot - top))
    guard = np.where(wide > 0.55 * wide.max())[0] + top; g0, g1 = guard[0], guard[-1]
    grip = top + 0.155 * (foot - top)
    pos, uv, tri = [], [], []

    def add(x, y, z): pos.append(((x - mid) * k * broad, (y - grip) * k, z)); uv.append((x / px.shape[1], y / px.shape[0])); return len(pos) - 1

    def ring(rings):
        """Joins rows of points round a thing, and closes its ends."""
        n = len(rings[0])
        for a, b in zip(rings, rings[1:]):
            for i in range(n): j = (i + 1) % n; tri.extend([(a[i], b[i], b[j]), (a[i], b[j], a[j])])
        for r, turn in ((rings[0], 1), (rings[-1], -1)):
            for i in range(1, n - 1): tri.append((r[0], r[i], r[i + 1])[::turn])

    def lathe(ys, half, deep, n):
        ring([[add(mid + half(y) * math.cos(t), y, deep(y) * math.sin(t)) for t in (2 * math.pi * i / n for i in range(n))] for y in ys])
    w = lambda y: wide[min(len(wide) - 1, max(0, int(y) - top))] / 2 * 0.97
    ball = top + int(np.argmin(wide[int(0.05 * len(wide)):int(0.12 * len(wide))])) + int(0.05 * len(wide))      # the pommel's neck
    lathe(np.linspace(top + 1, ball, 9), w, lambda y: w(y) * k, 12)
    haft = lambda y: min(w(y), w(grip) * 1.15)      # (not as wide as the guard it runs into)
    lathe(np.linspace(ball, g0 + 4, 7), haft, lambda y: max(haft(y) * k, 0.016), 10)
    # the cross-guard, along it: as high there as the picture has it
    xs = np.where(solid[g0:g1 + 1].any(0))[0]; rings = []
    for x in np.linspace(xs[0] + 1, xs[-1] - 1, 25):
        col = np.where(solid[g0 - 6:g1 + 30, int(x)])[0] + g0 - 6
        near = abs(x - mid) < wide[int(0.6 * len(wide))] / 2
        a, b = (g0 + 1, min(col.max(), g1 + 0.35 * (g1 - g0)) if len(col) else g1) if near else (col.min(), col.max())
        c, h = (a + b) / 2, max(2, (b - a) / 2)
        d = 0.034 if near else max(0.018, min(h * k, 0.03))
        rings.append([add(x, c + h * math.cos(t), d * math.sin(t)) for t in (2 * math.pi * i / 10 for i in range(10))])
    ring(rings)
    # the blade: a ridge down each side, an edge along each
    ys = [*np.linspace(g1 - 2, foot - 0.13 * (foot - top), 8), *np.linspace(foot - 0.11 * (foot - top), foot, 7)]
    edge = lambda y: min(w(y), w(g1 + 0.12 * (foot - top)) * 1.02)
    ring([[add(mid + edge(y) * a, y, b * min(0.022, 0.012 + edge(y) * k * 0.3) * min(1, (foot - y) / (0.1 * (foot - top)) + 0.1)) for a, b in ((1, 0), (0.3, 0.8), (0, 1), (-0.3, 0.8), (-1, 0), (-0.3, -0.8), (0, -1), (0.3, -0.8))] for y in ys])

    # its colours run out past its outline, so that no grey of the paper shows at an edge
    inner = ndimage.binary_erosion(solid, iterations=3); near = ndimage.distance_transform_edt(~inner, return_distances=False, return_indices=True)
    x0, x1, y0, y1 = xs[0] - 6, xs[-1] + 7, top - 6, foot + 7
    art = Image.fromarray(px[near[0], near[1]].astype('uint8')).crop((x0, y0, x1, y1)); full = art.size; art = art.resize((256, 1024), Image.LANCZOS)
    path = f'{out}/king-sword.png'; art.save(path)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new('king-sword'); me.from_pydata([(x, -z, y) for x, y, z in pos], [], tri); lay = me.uv_layers.new()
    for l in me.loops: u, v = uv[l.vertex_index]; lay.data[l.index].uv = ((u * px.shape[1] - x0) / full[0], 1 - (v * px.shape[0] - y0) / full[1])
    o = bpy.data.objects.new('king-sword', me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(38))
    m = bpy.data.materials.new('king-sword'); m.use_nodes = True; tex = m.node_tree.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(path)
    b = m.node_tree.nodes['Principled BSDF']; m.node_tree.links.new(tex.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.8
    me.materials.append(m)
    bpy.ops.export_scene.gltf(filepath=f'{out}/king-sword.glb', use_selection=True, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=90)
    os.remove(path); a = corners(o); print('made king-sword lo', a.min(0).round(3), 'hi', a.max(0).round(3), len(me.polygons), 'triangles')


king_sword(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'input', 'oath', 'king-sword.png'))
