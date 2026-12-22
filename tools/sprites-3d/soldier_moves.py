"""The yard's three soldiers' moves, and more of the infirmary's wounded's: one clips file each, from Meshy's downloads, with the arms a clip can't give.

  $BLENDER --background --python tools/sprites-3d/soldier_moves.py -- <folder of Meshy downloads> <slug> <out clips.glb>

SOLDIERS names each move's file, clip and stretch. A move marked `swing` runs there and back, so any clip loops. Arms are
posed once and hold that place on the chest through the whole move (HOLDS): the hurt soldier's left arm lies in a sling,
and the old one clutches his once the drum has hit him. The sling (a cradle under the forearm, a strap round the neck) is
laid on that pose and skinned to the chest alone, which is what the still arm hangs on. Lengths are metres of Meshy's
1.7 m rig, Blender axes: facing -Y, the left hand at +X.
"""
import math, os, sys
import bpy, bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props import mat
from sergeant_moves import FPS, solve, write_clips

# move: (folder/file, clip name part or None for the file's only one, from s, to s or None for its end, swing, arms held)
SOLDIERS = {
    'old-soldier': {
        'teach': ('old-soldier-clips/animation.glb', 'talk_with', 0, None, False, None),
        'walking': ('old-soldier-rig/walking.glb', None, 0, None, False, None),
        'hurt': ('old-soldier-hurt2/animation.glb', None, 1.6, 3.9, True, 'clutch'),
        'rest': ('old-soldier-sit/animation.glb', None, 0, None, False, None),
        'groan': ('old-soldier-ground/animation.glb', 'groan', 0, None, False, None),
        'standup': ('old-soldier-ground/animation.glb', 'stand_up', 0, None, False, None),
        'floor': ('old-soldier-ground/animation.glb', 'floor', 0, None, False, None),
    },
    'young-soldier': {
        'practise': ('young-soldier-clips/animation.glb', 'right_hand', 0, None, False, None),
        'walking': ('young-soldier-rig/walking.glb', None, 0, None, False, None),
        'scared': ('young-soldier-scared/animation.glb', None, 0, 2.1, True, None),
        'rest': ('young-soldier-sit/animation.glb', 'idle_f', 0, None, False, None),
        'standup': ('young-soldier-ground/animation.glb', 'stand_up', 0, None, False, None),
        'floor': ('young-soldier-ground/animation.glb', 'floor', 0, None, False, None),
        'limp': ('young-soldier-ground/animation.glb', 'limp', 0, None, False, None),
    },
    'sling-soldier': {
        'sit': ('sling-soldier-clips/animation.glb', 'sitting_answering', 0, None, False, 'sling'),
        'walking': ('sling-soldier-rig/walking.glb', None, 0, None, False, 'sling'),
        'tense': ('sling-soldier-tense/animation.glb', None, 0, None, True, 'sling'),
    },
    # the infirmary's wounded come limping to its well: their other moves are Meshy's own clips.glb
    **{w: {
        'floor': (w + '-ground/animation.glb', 'floor', 0, None, False, None),
        'limp': (w + '-ground/animation.glb', 'limp', 0, None, False, None),
        'hobble': (w + '-ground/animation.glb', 'injured', 0, None, False, None),
    } for w in ('wounded', 'wounded2')},
}
LEFT, RIGHT = ('LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand'), ('RightShoulder', 'RightArm', 'RightForeArm', 'RightHand')
HOLDS = {'sling': LEFT, 'clutch': LEFT + RIGHT}
FIST = (-0.03, 0.27, -0.06)   # the left fist from the chest's middle: to the left, ahead, up
BLUE = (0.045, 0.12, 0.42)    # a guard's neckerchief, pressed into service
OFF, WIDE = 0.018, 0.035      # the strap: off the shirt, and half its width


def frame(x, y):
    """A hand's frame (render.py `frame`) from its X (along the forearm) and roughly its Y."""
    x = Vector(x).normalized(); y = Vector(y); y = (y - x * y.dot(x)).normalized()
    return Matrix((x, y, x.cross(y))).transposed()


def hold(arm, how):
    """Poses the arms of HOLDS[how] on the body as it stands; each bone's own turn, to keep."""
    pose = arm.pose.bones
    mid = (pose['LeftArm'].head + pose['RightArm'].head) / 2
    # the left across the chest, the hand a little higher than the elbow, the thumb up
    rot = frame((-0.93, -0.25, 0.22), (0, -1, 0))
    solve(arm, 'Left', rot, mid + Vector((FIST[0], -FIST[1], FIST[2] - 0.16)), 1)
    if how == 'clutch':   # the right hand closed over the left forearm
        fore = pose['LeftForeArm'].head.lerp(pose['LeftHand'].head, 0.55)
        solve(arm, 'Right', frame((0.93, -0.1, 0.1), (0, 1, -0.3)), fore + Vector((0, -0.07, 0.03)), 1)
    return {b: pose[b].matrix_basis.copy() for b in HOLDS[how]}, mid, rot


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


def sling(arm, mesh, mid, rot):
    """The cloth, on the pose the arm is held in."""
    pose = arm.pose.bones; chest = pose['LeftShoulder'].parent
    dg = bpy.context.evaluated_depsgraph_get(); ev = mesh.evaluated_get(dg)
    em = ev.to_mesh(); arms = {mesh.vertex_groups[n].index for n in LEFT[1:] if n in mesh.vertex_groups}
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
    cloth = bpy.data.objects.new('sling', cm); bpy.context.scene.collection.objects.link(cloth); cm.materials.append(mat('sling', BLUE))
    cloth.vertex_groups.new(name=chest.name).add(range(len(cm.vertices)), 1, 'REPLACE')
    ev.to_mesh_clear()
    bpy.ops.object.select_all(action='DESELECT'); cloth.select_set(True); mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh; bpy.ops.object.join()


def main():
    folder, slug, dst = sys.argv[sys.argv.index('--') + 1:][:3]
    moves = SOLDIERS[slug]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; arm = mesh = None; acts = {}
    for path in dict.fromkeys(m[0] for m in moves.values()):
        old, had = set(bpy.data.objects), set(bpy.data.actions)
        bpy.ops.import_scene.gltf(filepath=os.path.join(folder, path))
        new = [o for o in bpy.data.objects if o not in old]
        acts[path] = [a for a in bpy.data.actions if a not in had]
        if arm is None:
            arm = next(o for o in new if o.type == 'ARMATURE')
            mesh = next(o for o in new if o.type == 'MESH' and o.parent is arm)
        for o in new:
            if o not in (arm, mesh): bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in (arm, mesh): o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ad = arm.animation_data
    for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
    pose = arm.pose.bones
    for pb in pose: pb.rotation_mode = 'QUATERNION'
    fps = sc.render.fps

    def show(act, s):
        ad.action = act
        if len(act.slots): ad.action_slot = act.slots[0]
        f = s * fps; sc.frame_set(int(f), subframe=f - int(f)); bpy.context.view_layer.update()
        basis = [pb.matrix_basis.copy() for pb in pose]
        ad.action = None
        for pb, m in zip(pose, basis): pb.matrix_basis = m
        bpy.context.view_layer.update()

    made, held = {}, {}
    for name, (path, part, t0, t1, swing, how) in moves.items():
        act = next(a for a in acts[path] if not part or part in a.name.lower())
        end = act.frame_range[1] / fps; t1 = min(t1 or end, end)
        if how and how not in held:
            show(act, t0); held[how], mid, rot = hold(arm, how)
            if how == 'sling': sling(arm, mesh, mid, rot)
        n = round((t1 - t0) * FPS); made[name] = frames = []
        for i in range(n + 1):
            show(act, min(t0 + i / FPS, t1))
            for b, m in held.get(how, {}).items(): pose[b].matrix_basis = m
            frames.append([(pb.location.copy(), pb.rotation_quaternion.copy()) for pb in pose])
        if swing: frames += frames[-2:0:-1] + frames[:1]
        print(f'{slug} {name}: {(len(frames) - 1) / FPS:.2f} s')
    write_clips(sc, arm, made)
    for img in bpy.data.images:
        if img.size[0] > 1024: img.scale(1024, 1024)
    bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_animation_mode='NLA_TRACKS', export_image_format='JPEG',
                              export_jpeg_quality=92, export_force_sampling=True, export_yup=True)


main()
