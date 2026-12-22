"""Puts a soldier's left arm in a sling: the arm held across the chest through a whole clip, and the cloth made.

  $BLENDER --background --python tools/sprites-3d/arm_sling.py -- <in clips.glb> <out clips.glb> <clip name part>[,...]

The arm is posed once, to the first clip's first frame, and keeps that place on the chest in every frame of the clips
kept. The cloth (a cradle under the forearm, a strap round the neck) is laid on that pose and then skinned to the chest
alone, which is what the still arm hangs on. Lengths are metres of Meshy's 1.7 m rig, Blender axes: facing -Y, the left hand at +X.
"""
import math, os, sys
import bpy, bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props import mat
from sergeant_moves import FPS, solve, write_clips

ARM = ('LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand')
FIST = (-0.03, 0.27, -0.06)   # the fist from the chest's middle: to the left, ahead, up
BLUE = (0.045, 0.12, 0.42)    # a guard's neckerchief, pressed into service
OFF, WIDE = 0.018, 0.035      # the strap: off the shirt, and half its width


def ribbon(bm, pts, out, wide):
    """A strap along pts, lying flat on what `out` (a normal per point) points away from."""
    rows = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        s = d.cross(out[i]).normalized() * wide
        n = out[i] * 0.012
        rows.append([bm.verts.new(p + s), bm.verts.new(p + n), bm.verts.new(p - s), bm.verts.new(p - n)])
    for a, b in zip(rows, rows[1:]):
        for k in range(4): bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))


def main():
    src, dst, names = sys.argv[sys.argv.index('--') + 1:][:3]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)
    sc = bpy.context.scene
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    mesh = next(o for o in bpy.data.objects if o.type == 'MESH' and o.parent is arm)
    for o in list(bpy.data.objects):
        if o not in (arm, mesh): bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in (arm, mesh): o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ad = arm.animation_data
    for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
    for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'
    acts = [next(a for a in bpy.data.actions if n in a.name.lower()) for n in names.split(',')]
    fps = sc.render.fps

    def show(act, s):
        ad.action = act
        if len(act.slots): ad.action_slot = act.slots[0]
        f = s * fps; sc.frame_set(int(f), subframe=f - int(f)); bpy.context.view_layer.update()
        basis = [pb.matrix_basis.copy() for pb in arm.pose.bones]
        ad.action = None
        for pb, m in zip(arm.pose.bones, basis): pb.matrix_basis = m
        bpy.context.view_layer.update()

    # the arm, once: across the chest, the hand a little higher than the elbow, the thumb up
    show(acts[0], 0)
    pose = arm.pose.bones
    chest = pose['LeftShoulder'].parent
    mid = (pose['LeftArm'].head + pose['RightArm'].head) / 2
    x = Vector((-0.93, -0.25, 0.22)).normalized()
    y = Vector((0, -1, 0)); y = (y - x * y.dot(x)).normalized()
    rot = Matrix((x, y, x.cross(y))).transposed()
    short = solve(arm, 'Left', rot, mid + Vector((FIST[0], -FIST[1], FIST[2] - 0.16)), 1)
    held = {b: pose[b].matrix_basis.copy() for b in ARM}
    print(f'the fist is {short * 100:.1f} cm short; chest bone {chest.name}')

    # the cloth, on that pose
    dg = bpy.context.evaluated_depsgraph_get(); ev = mesh.evaluated_get(dg)
    em = ev.to_mesh(); arms = {mesh.vertex_groups[n].index for n in ARM[1:] if n in mesh.vertex_groups}
    inarm = [sum(g.weight for g in v.groups if g.group in arms) > 0.5 for v in mesh.data.vertices]
    faces = [tuple(p.vertices) for p in em.polygons]
    body = BVHTree.FromPolygons([v.co for v in em.vertices], [f for f in faces if not any(inarm[i] for i in f)])
    limb = BVHTree.FromPolygons([v.co for v in em.vertices], [f for f in faces if all(inarm[i] for i in f)])
    E, W, K = pose['LeftForeArm'].head, pose['LeftHand'].head, pose['LeftHand'].head + rot @ Vector((0.07, 0, 0))
    along = (K - E).normalized(); up = Vector((0, 0, 1)); up = (up - along * up.dot(along)).normalized(); side = along.cross(up)
    bm = bmesh.new(); rows = []
    N, A = 10, 14
    for i in range(N + 1):
        c = E.lerp(K, i / N) - along * (0.05 * (1 - i / N)); row = []
        for k in range(A + 1):
            a = math.radians(115 + 310 * k / A)   # open along the top
            d = side * math.cos(a) + up * math.sin(a)
            hit = limb.ray_cast(c + d * 0.25, -d, 0.25)[0]
            r = min(max((hit - c).length if hit else 0.07, 0.05), 0.13) + 0.018
            row.append(bm.verts.new(c + d * r))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for k in range(A): bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
    # the elbow end is folded shut
    e = bm.verts.new(E - along * 0.075 - up * 0.01)
    for k in range(A): bm.faces.new((rows[0][k + 1], rows[0][k], e))

    neck = pose['neck'].head
    way = [K + up * 0.06 - along * 0.02, mid + Vector((-0.07, -0.2, -0.05)), neck + Vector((-0.09, -0.08, 0.0)), neck + Vector((-0.10, 0.02, 0.03)),
           neck + Vector((0, 0.12, 0.03)), neck + Vector((0.10, 0.02, 0.03)), mid + Vector((0.13, -0.12, 0.02)), mid + Vector((0.19, -0.2, -0.12)), E + up * 0.07 + along * 0.05]
    pts, out = [], []
    for i in range(len(way) - 1):
        for k in range(5):
            p = way[i].lerp(way[i + 1], k / 5)
            hit, n, _, _ = body.find_nearest(p)
            pts.append(hit + n * OFF); out.append(n)
    pts[0], pts[-1] = way[0], pts[-1]
    pts.append(way[-1]); out.append(out[-1])
    for _ in range(12):   # drawn taut
        pts = [pts[0]] + [(pts[i - 1] + pts[i] * 2 + pts[i + 1]) / 4 for i in range(1, len(pts) - 1)] + [pts[-1]]
        out = [out[0]] + [(out[i - 1] + out[i] + out[i + 1]).normalized() for i in range(1, len(out) - 1)] + [out[-1]]
    lifted = []
    for p, n in zip(pts, out):
        hit, hn, _, _ = body.find_nearest(p)
        lifted.append(hit + hn * OFF if (p - hit).dot(hn) < OFF else p)
    for _ in range(2): lifted = [lifted[0]] + [(lifted[i - 1] + lifted[i] * 2 + lifted[i + 1]) / 4 for i in range(1, len(lifted) - 1)] + [lifted[-1]]
    ribbon(bm, lifted, out, WIDE)

    # back to the bind pose by the chest, whose skin it is
    M = chest.matrix @ arm.data.bones[chest.name].matrix_local.inverted()
    for v in bm.verts: v.co = M.inverted() @ v.co
    bmesh.ops.solidify(bm, geom=[f for f in bm.faces if len(f.verts) >= 3 and f.verts[0] in {v for r in rows for v in r}], thickness=0.008)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    cm = bpy.data.meshes.new('sling'); bm.to_mesh(cm); bm.free()
    cm.uv_layers.new(name=mesh.data.uv_layers.active.name)
    for p in cm.polygons: p.use_smooth = True
    cloth = bpy.data.objects.new('sling', cm); sc.collection.objects.link(cloth); cm.materials.append(mat('sling', BLUE))
    cloth.vertex_groups.new(name=chest.name).add(range(len(cm.vertices)), 1, 'REPLACE')
    ev.to_mesh_clear()
    bpy.ops.object.select_all(action='DESELECT'); cloth.select_set(True); mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh; bpy.ops.object.join()

    made = {}
    for act in acts:
        n = round(act.frame_range[1] / fps * FPS); made[act.name.split('|')[-2 if act.name.count('|') > 1 else -1]] = frames = []
        for i in range(n + 1):
            show(act, min(i / FPS, act.frame_range[1] / fps))
            for b, m in held.items(): pose[b].matrix_basis = m
            frames.append([(pb.location.copy(), pb.rotation_quaternion.copy()) for pb in pose])
    write_clips(sc, arm, made)
    for img in bpy.data.images:
        if img.size[0] > 1024: img.scale(1024, 1024)
    bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_animation_mode='NLA_TRACKS', export_image_format='JPEG',
                              export_jpeg_quality=92, export_force_sampling=True, export_yup=True)


main()
