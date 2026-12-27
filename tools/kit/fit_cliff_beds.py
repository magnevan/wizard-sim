"""The mountain pass's cliff rock from Astra's crag (Meshy, image to 3D): a run in the cliff run's own box, whole and cut
into halves, thirds and sixths, each part closed at its ends, for world/kit-cliff.ts runPart to choose from. Needs bpy.

  python3 tools/kit/fit_cliff_beds.py <model.glb>      (writes game/content/generated/meshy/kit/cliff-run-beds.glb)

why: docs/decisions/code/2026-12-27-cliff-in-beds.md
"""
import os
import sys

import bpy
import bmesh   # (after bpy, which brings it)
import numpy as np

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'game', 'content', 'generated', 'meshy', 'kit', 'cliff-run-beds.glb')
# cliff-run.glb's length, depth and tallest point (u); how near the tallest point every part of the top comes; the
# picture's size (px) and its middle colour, a little deeper than the pass's slabs' (fit_rocks.py TONE)
LONG, DEEP, TALL, LEVEL, PX, TONE = 25.9, 9.3, 9.91, 0.985, 2048, (150, 134, 118)
# into how many parts it is cut, and the triangles of each
PARTS = {1: 10000, 2: 5400, 3: 3800, 6: 2200}
# a part lies on past its ends by this (u), so two side by side overlap; and its face curves back over this much of each end
# (u, or a share of a short part), to this far behind the middle (u): a cut straight through reads as a sawn plank at every bend
OVER, ROUND, SHARE, BEHIND = 0.7, 2.6, 0.36, 2.5
# behind the edge (u from the middle, toward the front) the rock stays under the turf: from where, over how far, and how high (u)
BACK, EASE, UNDER = 0.9, 1.6, 8.8


def roof(front):
    """How high the rock may stand (u) this far in front of the run's middle."""
    return UNDER + (TALL - UNDER) * np.clip((front - BACK) / EASE + 1, 0, 1)


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=sys.argv[1])
rock = next(o for o in bpy.data.objects if o.type == 'MESH')
bpy.context.view_layer.objects.active = rock
rock.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=1e-5)
bpy.ops.object.mode_set(mode='OBJECT')

at = np.empty(len(rock.data.vertices) * 3)
rock.data.vertices.foreach_get('co', at)
at = at.reshape(-1, 3)
part = (at - at.min(0)) / (at.max(0) - at.min(0))
x, y, z = part.T
# the broken top's dips come up to nearly level, or the floor's plain side shows over them
N = 130
col = np.clip((x * N).astype(int), 0, N - 1)
top = np.array([z[col == i].max() if (col == i).any() else 1 for i in range(N)])
lift = np.maximum(top, LEVEL + (1 - LEVEL) * top) / top
lift = np.convolve(np.pad(lift, 6, 'edge'), np.ones(13) / 13, 'valid')
z = z * (1 + (np.interp(x * N - 0.5, np.arange(N), lift) - 1) * np.clip(z / 0.5, 0, 1))
x, front, z = (x - 0.5) * LONG, (0.5 - y) * DEEP, z / z.max() * TALL
z = np.minimum(z, roof(front))
rock.data.vertices.foreach_set('co', np.stack([x, -front, z], 1).ravel())
rock.data.update()

plain = None
for im in bpy.data.images:
    if im.size[0] < 8:
        continue
    im.scale(PX, PX)
    px = np.empty(PX * PX * 4, np.float32)
    im.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    px[:, :3] = np.clip(px[:, :3] * (np.array(TONE) / 255 / px[:, :3].mean(0)), 0, 1)
    im.pixels.foreach_set(px.ravel())
    im.update()
    # a calm patch a little darker than the middle, for the cut ends
    small = px.reshape(PX, PX, 4)[:, :, :3].reshape(64, PX // 64, 64, PX // 64, 3)
    mean, rough = small.mean((1, 3)), small.std((1, 3)).sum(2)
    j, i = np.unravel_index(np.argmin(rough + np.abs(mean - np.array(TONE) / 255 * 0.85).sum(2)), rough.shape)
    plain = ((i + 0.5) / 64, (j + 0.5) / 64)


def cut(n, k):
    """Part k of n, its middle at 0, its cut ends closed with bare rock."""
    o = rock.copy()
    o.data = rock.data.copy()
    o.name = o.data.name = f'part-{n}-{k}'
    bpy.context.collection.objects.link(o)
    a, b = -LONG / 2 + k * LONG / n, -LONG / 2 + (k + 1) * LONG / n
    bm = bmesh.new()
    bm.from_mesh(o.data)
    uv = bm.loops.layers.uv.active
    for end, side, inner in ((a - OVER, -1, k > 0), (b + OVER, 1, k < n - 1)):
        if not inner:
            continue
        made = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(end, 0, 0), plane_no=(side, 0, 0), clear_outer=True)
        edges = [e for e in made['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
        for f in bmesh.ops.triangle_fill(bm, edges=edges, use_beauty=True, normal=(side, 0, 0))['geom']:
            if isinstance(f, bmesh.types.BMFace):
                f.smooth = False
                for loop in f.loops:
                    # (each in the calm patch, laid out by where it is)
                    loop[uv].uv = (plain[0] + loop.vert.co.y / DEEP / 80, plain[1] + (loop.vert.co.z / TALL - 0.5) / 80)
    lo, hi, bend = min(v.co.x for v in bm.verts), max(v.co.x for v in bm.verts), min(ROUND, SHARE * LONG / n)
    for v in bm.verts:
        t = max(0, 1 - min(v.co.x - lo, hi - v.co.x) / bend)
        if t and -v.co.y > -BEHIND:
            v.co.y = BEHIND - (-v.co.y + BEHIND) * (1 - t * t) ** 0.5
            v.co.z = min(v.co.z, roof(-v.co.y))
    bmesh.ops.translate(bm, verts=bm.verts[:], vec=(-(a + b) / 2, 0, 0))
    bm.to_mesh(o.data)
    bm.free()
    bpy.context.view_layer.objects.active = o
    few = o.modifiers.new('few', 'DECIMATE')
    few.ratio = min(1, PARTS[n] / len(o.data.polygons))
    bpy.ops.object.modifier_apply(modifier='few')
    print(o.name, len(o.data.polygons), [round(v, 2) for v in o.dimensions])


for n in PARTS:
    for k in range(n):
        cut(n, k)
bpy.data.objects.remove(rock)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=85)
