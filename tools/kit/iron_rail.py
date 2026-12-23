"""Builds the causeway's iron railing: two posts with rails between, and the bent end that hangs out over the break.

  blender --background --python tools/kit/iron_rail.py -- <out-dir>      writes causeway-rail.glb and causeway-rail-bent.glb

Both stand on a kerb's top, in u, the run along x. The bent one starts at its post (its origin) and reaches toward +x.
"""
import math, os, random, sys
import bpy
from mathutils import Vector

out = sys.argv[sys.argv.index('--') + 1]
POST, H, HIGH, LOW, LEN = 0.13, 1.55, 1.36, 0.62, 4.0      # u: a post's radius and height, the rails' heights, a straight length
RUST = (0.075, 0.034, 0.018, 1)


def rod(pts, r, sides=6):
    c = bpy.data.curves.new('rod', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = max(0, sides // 2 - 2); c.use_fill_caps = True
    s = c.splines.new('POLY'); s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts): p.co = (*q, 1)
    o = bpy.data.objects.new('rod', c); bpy.context.collection.objects.link(o)


def ball(at, r):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=r, location=at)


def post(x):
    rod([(x, 0, -0.1), (x, 0, H)], POST, 10)
    for z in (0.05, LOW, HIGH): rod([(x, 0, z - 0.05), (x, 0, z + 0.05)], POST * 1.4, 10)
    ball((x, 0, H + 0.1), POST * 1.45)


def straight():
    for x in (-LEN / 2, LEN / 2): post(x)
    for z in (LOW, HIGH): rod([(-LEN / 2, 0, z), (LEN / 2, 0, z)], 0.055)
    for k in range(1, 8): rod([(-LEN / 2 + k * LEN / 8, 0, 0.1), (-LEN / 2 + k * LEN / 8, 0, HIGH)], 0.035)


def bent():
    rnd = random.Random(4); post(0)
    def run(z, reach, drop, side):      # the rail out from the post: level at first, then falling away and to one side
        return [Vector((reach * t, -side * t ** 2, z + 0.12 * math.sin(math.pi * min(1, t * 2)) - drop * t ** 2.4)) for t in (k / 12 for k in range(13))]
    hi, lo = run(HIGH, 3.1, 1.9, 0.55), run(LOW, 2.2, 1.5, 0.75)
    rod(hi, 0.055); rod(lo, 0.055)
    for k in range(1, 6):               # its bars: still between both rails near the post, then torn off one of them
        a, b = hi[k * 2], lo[min(12, int(k * 2.6))]
        if k <= 3: rod([a, a.lerp(b, 0.5) + Vector((0.05, rnd.uniform(-0.1, 0.1), 0)), b], 0.035)
        else: rod([a, a + Vector((0.12, -0.05, -0.3)), a + Vector((0.05, rnd.uniform(-0.2, 0.1), -0.62))], 0.035)
    rod([lo[9], lo[9] + Vector((0.2, 0.1, -0.28)), lo[9] + Vector((0.1, 0.2, -0.55))], 0.035)
    rod([(-0.02, 0, HIGH), (-0.45, 0.05, HIGH + 0.02), (-0.75, 0.2, HIGH - 0.12)], 0.055)      # a stub the other way


for name, build in (('causeway-rail', straight), ('causeway-rail-bent', bent)):
    bpy.ops.wm.read_factory_settings(use_empty=True); build()
    m = bpy.data.materials.new('iron'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = RUST; b.inputs['Metallic'].default_value = 0.35; b.inputs['Roughness'].default_value = 0.6
    obs = list(bpy.context.scene.objects); bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active; ob.name = name; ob.data.materials.clear(); ob.data.materials.append(m)
    bpy.ops.object.shade_auto_smooth(angle=math.radians(50)) if hasattr(bpy.ops.object, 'shade_auto_smooth') else None
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, name + '.glb'), export_format='GLB', export_apply=True)
    print(name, sum(len(p.vertices) - 2 for p in ob.data.polygons), 'triangles')
