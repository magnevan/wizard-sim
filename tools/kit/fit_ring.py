"""The armillary's outer ring come off its track: hung from a bent bracket, its foot in the broken paving (one kit piece).

  blender --background --python tools/kit/fit_ring.py -- <armillary.glb> <kit-src/armillary-ring folder> <out.glb>

It stands about the armillary's own middle, so it is placed where setpiece.armillary is, and it leans out over the front
(glTF axes, u). Nodes:
  ring      the armillary's own outer ring (its `ring-0`, whose node `spin-0` must be hidden meanwhile); its origin is
            where the bracket holds it, so that it swings there. Its extras `home` and `homeTurn` put it back on its track:
            the position and the rotation (quaternion x, y, z, w) at which it is the armillary's again, with `spin-0`
            held at 0
  bracket   holds it, and can go once it is back
  paving    where its foot broke the court: just over it at its rim, the raw magic's stain down its
            groove, and slabs of it tipped up against the ring
why: code/2026-12-24-hanging-ring
"""
import math, os, sys
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector

ARMILLARY, SRC, OUT = sys.argv[sys.argv.index('--') + 1:]
T, R = Matrix.Translation, Matrix.Rotation
RADIUS, CORE = 4.95, Vector((0, 0, 12.364))      # as armillary.py makes it
HANG, FOOT = Vector((0, -4.9, 8.85)), Vector((0, -8.75, -0.30))      # the ring's top and its lowest point, sunk in the ground (Blender axes: the front is -y)
bpy.ops.wm.read_factory_settings(use_empty=True)


def load(path, want=None):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); new = [o for o in bpy.data.objects if o not in before]
    ob = next(o for o in new if o.type == 'MESH' and (want is None or o.name == want))
    bpy.context.view_layer.update(); w = Matrix() if want else ob.matrix_world.copy(); ob.parent = None; ob.data = ob.data.copy(); ob.matrix_world = Matrix(); ob.data.transform(w)
    for o in new:
        if o is not ob: bpy.data.objects.remove(o)
    return ob


def made(name, budget):
    ob = load(os.path.join(SRC, name, 'model.glb')); bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(ob.data); bm.free()
    for m in ob.data.materials: m.use_backface_culling = False
    n = sum(len(p.vertices) - 2 for p in ob.data.polygons); md = ob.modifiers.new('thin', 'DECIMATE'); md.ratio = min(1, budget / n)
    with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob]): bpy.ops.object.modifier_apply(modifier='thin')
    return ob


def repaint(ob, tint):
    for im in {n.image for m in ob.data.materials for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and any(l.to_socket.name == 'Base Color' for l in n.outputs['Color'].links)}:
        px = np.empty(len(im.pixels), 'f'); im.pixels.foreach_get(px); px = px.reshape(-1, 4); px[:, :3] = np.clip(px[:, :3] * tint, 0, 1); im.pixels.foreach_set(px.ravel()); im.update(); im.pack()


# the ring: made upright with its thin side along x; turned to face out, then leant so that it runs from HANG to FOOT
ring = load(ARMILLARY, 'ring-0'); up = (HANG - FOOT).normalized(); lean = math.atan2(up.y, up.z)
middle = HANG - up * RADIUS; turn = R(-lean, 4, 'X') @ R(math.pi / 2, 4, 'Z'); size = Matrix.Scale(RADIUS, 4)
at_home, hung = T(CORE) @ size, T(middle) @ turn @ size
ring.data.transform(T(-HANG) @ hung); ring.location = HANG
back = at_home @ hung.inverted() @ T(HANG)      # what the node has to be for the ring to stand where the armillary had it
p, q = back.to_translation(), back.to_quaternion()
ring['home'] = [p.x, p.z, -p.y]; ring['homeTurn'] = [q.x, q.z, -q.y, q.w]      # in glTF axes
ring.name = ring.data.name = 'ring'

# the bracket: its hook square to the ring's band, its long arm shortened and bent up toward the armillary
K, BEND, ARM = 3.7, 0.30, 0.1
b = made('ring-bracket', 3000); tilt = -lean + math.radians(30)
for v in b.data.vertices:
    d = BEND - v.co.x
    if d <= 0: continue
    a = min(1, d / 0.18) * tilt; d = min(d, 0.18) + max(0, d - 0.18) * ARM; pivot = Vector((BEND, 0, 0.30)); off = Vector((-d, 0, v.co.z - pivot.z))
    v.co = pivot + Vector((0, v.co.y, 0)) + R(a, 3, 'Y') @ off
repaint(b, (1.12, 0.88, 0.55))      # Meshy's brass came out olive: nearer the ring's own gold
hook = Vector((0.66, 0, -0.27))      # the middle of its grip
b.data.transform(T(HANG - up * 0.1) @ R(-lean, 4, 'X') @ R(-math.pi / 2, 4, 'Z') @ Matrix.Scale(K, 4) @ T(-hook)); b.name = b.data.name = 'bracket'

# the paving: its groove under the ring's foot, its rim just over the court, in the court's own warm stone, with copies of its slabs tipped up against the ring
S, WARM = 3.3, (1.46, 0.95, 0.80)
pv = made('broken-paving', 9000); z = [v.co.z for v in pv.data.vertices]; rim = 0.075; repaint(pv, WARM)
pv.data.transform(T((0, FOOT.y, 0.17 - rim * S)) @ Matrix.Scale(S, 4) @ T((-0.06, 0, -min(z)))); pv.name = pv.data.name = 'paving'


def slab(cut, at, tip, turn):
    """A copy of one of its slabs, cut out of it by `cut` (x and y from, x and y to) and tipped up by `tip` degrees: its raised edge at +y, turned by `turn` about z. `at`: its low edge's middle."""
    x0, y0, x1, y1 = cut; me = pv.data.copy(); bm = bmesh.new(); bm.from_mesh(me); uv = bm.loops.layers.uv.active
    top = max(v.co.z for v in bm.verts if x0 < v.co.x < x1 and y0 < v.co.y < y1); low = top - 0.30
    for co, no in (((x0, 0, 0), (-1, .06, 0)), ((x1, 0, 0), (1, .05, 0)), ((0, y0, 0), (.04, -1, 0)), ((0, y1, 0), (-.05, 1, 0)), ((0, 0, low), (0, 0, -1))):
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co if co[2] else ((x0 + x1) / 2 if not co[0] else co[0], (y0 + y1) / 2 if not co[1] else co[1], 0), plane_no=no, clear_outer=True)
        rim = [e for e in bm.edges if e.is_boundary]
        # a broken side takes the colour of the stone just above it
        for f in bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=rim)['geom'] if rim else ():
            if isinstance(f, bmesh.types.BMFace):
                for l in f.loops:
                    near = next((k for k in l.vert.link_loops if k.face is not f and abs(k.face.normal.z) > .3), None)
                    if near: l[uv].uv = near[uv].uv
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new('slab', me); bpy.context.scene.collection.objects.link(ob)
    me.transform(T(at) @ R(math.radians(turn), 4, 'Z') @ R(math.radians(tip), 4, 'X') @ T((-(x0 + x1) / 2, -y0, -low))); return ob


BACK, BACK2, FRONT, FRONT2 = (-1.15, -8.32, -0.28, -7.30), (-0.24, -8.32, 0.55, -7.64), (-1.14, -10.36, -0.38, -9.24), (-0.16, -10.40, 0.56, -9.24)
slabs = [slab(*a) for a in [(BACK, (-1.80, -9.95, 0.06), 38, 16), (FRONT, (-0.45, -9.95, 0.10), 47, -8), (BACK2, (0.55, -9.80, 0.08), 33, -20), (FRONT2, (1.50, -9.75, 0.05), 42, -20),
                            (FRONT2, (1.35, -7.45, 0.04), 40, 160), (BACK2, (-0.95, -7.40, 0.04), 32, 194)]]
with bpy.context.temp_override(object=pv, active_object=pv, selected_objects=[pv, *slabs], selected_editable_objects=[pv, *slabs]): bpy.ops.object.join()
# lifted, since the court lies a little over the armillary's own foot; and hard edges kept hard
pv.data.transform(T((0, 0, 0.15))); bm = bmesh.new(); bm.from_mesh(pv.data)
for f in bm.faces: f.smooth = True
for e in bm.edges: e.smooth = e.is_manifold and e.calc_face_angle(9) < math.radians(28)
bm.to_mesh(pv.data); bm.free()
if 'custom_normal' in pv.data.attributes: pv.data.attributes.remove(pv.data.attributes['custom_normal'])

for o in bpy.data.objects:
    v = np.array([o.matrix_world @ x.co for x in o.data.vertices]); print(o.name, v.min(0).round(2), v.max(0).round(2), sum(len(f.vertices) - 2 for f in o.data.polygons), 'triangles')
print('home', [round(x, 3) for x in ring['home']], [round(x, 4) for x in ring['homeTurn']])
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88, export_extras=True)
