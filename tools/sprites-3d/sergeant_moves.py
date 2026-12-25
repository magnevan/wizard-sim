"""The yard sergeant's moves: Meshy's clips for the body, and the maul's own path with both hands kept on its haft.

  $BLENDER --background --python tools/sprites-3d/sergeant_moves.py -- <moves.glb> <out clips.glb>

Meshy's clips swing empty hands, so a maul fixed to one hand points anywhere and the other hand floats beside it. Here
each move says where the maul is (MOVES: the right hand's grip and the way the haft points, keyed in time) and which
stretch of which Meshy clip the body plays; the arms are then solved to the haft, frame by frame. The maul stays a prop
on the right hand (props.py `sergeant-maul`), so the game needs nothing new. The hands are closed round the haft in the
mesh itself: Meshy's rig has no finger bones.

Lengths are metres of Meshy's 1.7 m rig, Blender axes: she faces -Y, her right is -X. A grip is (across, ahead of the
hips, up); `pitch` is the haft's, grip to head: 0 ahead, 90 up, 180 behind her, -90 straight down.
"""
import math, sys
import bpy
from mathutils import Matrix, Quaternion, Vector

FPS = 24
# the maul: from its butt to the right hand and to the middle of its head
MAUL = dict(right=0.27, head=1.03)
# in a hand's frame (render.py `frame`: X along the forearm, Y down for the right hand's palm, Z forward in the T-pose):
# the haft's direction through the fist, and the fist's middle from the wrist (`palm` toward the palm)
HAFT = Vector((0.35, 0, 1)).normalized()
FIST = dict(along=0.13, palm=0.062)
CURL = 1.7         # the fingers' turn round the haft, over their own length's (they are drawn short)
BUTT_HAND = -0.17   # the left hand's place on the haft, from the right's

# Each move: where the left hand rests when it isn't on the haft (HIP, or None for the clip's own arm), the source clip,
# then keys: (s, source s, grip, pitch, yaw, left hand on the haft 0..1, its place on it, back bend, and
# the right hand on it, 1 unless given). `yaw` turns the haft's plane (degrees, + toward her left). Between keys everything eases; `snap` keys arrive at speed.
CARRY = ((-0.25, 0.20, 1.05), 143, 24)
UP = ((-0.02, 0.24, 1.40), 112, 0)
DOWN = ((-0.02, 0.29, 0.56), -28, 0)
HIP = 'hip'
def carry(left, clip, t0, t1): return (left, clip, [(0, t0, *CARRY, 0, BUTT_HAND, 0), (t1 - t0, t1, *CARRY, 0, BUTT_HAND, 0)])
def bare(clip, t0, t1): return (None, clip, [(0, t0, *CARRY, 0, BUTT_HAND, 0, 0), (t1 - t0, t1, *CARRY, 0, BUTT_HAND, 0, 0)])
MOVES = {
    'sgt_idle': carry(HIP, 'stand', 0.3, 3.8),
    'sgt_walk': carry(None, 'walking', 0, 1.0),   # (walking and running play their whole clip)
    'sgt_run': carry(None, 'running', 0, 1.0),
    # up over her head (0.5 s), held with a slow sway (to 1.1), down (1.7), the head on the ground and she leans on it (to 3.3)
    'sgt_smash': (None, 'smash2', [
        (0.0, 1.2, *CARRY, 0, BUTT_HAND, 0), (0.18, 1.55, (-0.12, 0.33, 1.12), 95, 0, 1, BUTT_HAND, 0),
        (0.5, 2.12, *UP, 1, BUTT_HAND, -6), (0.8, 2.15, (-0.02, 0.23, 1.41), 118, 0, 1, BUTT_HAND, -9), (1.1, 2.18, *UP, 1, BUTT_HAND, -6),
        (1.35, 2.4, (-0.02, 0.38, 1.30), 80, 0, 1, BUTT_HAND, 0), (1.7, 2.9, *DOWN, 1, BUTT_HAND, 6),
        (1.82, 2.93, (-0.02, 0.29, 0.60), -25, 0, 1, BUTT_HAND, 9), (1.95, 2.95, *DOWN, 1, BUTT_HAND, 8),
        (2.6, 2.98, (-0.02, 0.29, 0.555), -28, 0, 1, BUTT_HAND, 2), (3.3, 2.95, *DOWN, 1, BUTT_HAND, 8)]),
    # rocked by a Heavy with the maul's head still down: her back is thrown up and she settles onto the haft again
    'sgt_rock': (None, 'smash2', [
        (0.0, 2.95, *DOWN, 1, BUTT_HAND, 8), (0.09, 2.95, (-0.02, 0.26, 0.60), -30, 0, 1, BUTT_HAND, -44),
        (0.2, 2.95, (-0.02, 0.25, 0.61), -31, 0, 1, BUTT_HAND, -50), (0.5, 2.95, *DOWN, 1, BUTT_HAND, 8)]),
    # drawn back to her right hip (0.35, held), then straight out (0.65) and back
    'sgt_thrust': (None, 'thrust1', [
        (0.0, 0.2, *CARRY, 0, BUTT_HAND, 0), (0.35, 0.65, (-0.16, 0.14, 0.82), 6, 4, 1, BUTT_HAND, 0),
        (0.5, 0.7, (-0.16, 0.12, 0.82), 6, 4, 1, BUTT_HAND, 0), (0.65, 1.15, (-0.08, 0.50, 0.90), 2, 2, 1, BUTT_HAND, 4),
        (0.8, 1.2, (-0.08, 0.48, 0.90), 1, 2, 1, BUTT_HAND, 4), (1.4, 1.75, (-0.18, 0.24, 0.98), 70, 0, 1, BUTT_HAND, 0),
        (1.7, 2.2, *CARRY, 0, BUTT_HAND, 0)]),
    # without the maul (the game hides it): her two fists against whatever is there (0.75), she strains (to 1.35), is thrown back (1.6)
    # and stands; then how she stands and walks with nothing in her hands, the clips' own arms
    'sgt_shove': (None, 'thrust1', [
        (0.0, 0.2, (-0.22, 0.20, 0.90), 6, 84, 0, 0.42, 0, 0), (0.45, 0.65, (-0.22, 0.26, 1.06), 6, 84, 1, 0.42, -4),
        (0.75, 1.15, (-0.22, 0.40, 1.08), 4, 88, 1, 0.42, 20), (1.05, 1.17, (-0.22, 0.42, 1.10), 4, 88, 1, 0.42, 27),
        (1.35, 1.2, (-0.22, 0.46, 1.10), 4, 88, 1, 0.42, 30), (1.6, 0.8, (-0.22, 0.27, 1.06), 8, 84, 1, 0.42, -10),
        (2.1, 2.2, (-0.22, 0.20, 0.90), 8, 84, 0, 0.42, 0, 0)]),
    'sgt_stand': bare('stand', 0.3, 3.8),
    'sgt_stride': bare('walking', 0, 1.0),
    # down on one knee with the maul stood on its head before her
    'sgt_kneel': (None, 'kneel_on_one_knee_and_stand', [
        (0.0, 1.7, *CARRY, 0, BUTT_HAND, 0), (0.25, 1.0, (-0.10, 0.44, 0.92), -20, 0, 1, 0.16, 0),
        (0.5, 0.15, (-0.03, 0.40, 0.83), -72, 0, 1, 0.16, 0), (1.5, 0.05, (-0.03, 0.40, 0.82), -72, 0, 1, 0.16, 5),
        (2.5, 0.15, (-0.03, 0.40, 0.83), -72, 0, 1, 0.16, 0)]),
}


def keys_at(keys, t):
    k = max(0, min(len(keys) - 2, next((i for i in range(len(keys) - 1) if t < keys[i + 1][0]), len(keys) - 2)))
    a, b = keys[k], keys[k + 1]
    u = min(1, max(0, (t - a[0]) / (b[0] - a[0])))
    e = u * u * (3 - 2 * u)
    f = lambda x, y, w=e: x + (y - x) * w
    return dict(src=f(a[1], b[1], u), grip=Vector([f(p, q) for p, q in zip(a[2], b[2])]), pitch=f(a[3], b[3]), yaw=f(a[4], b[4]),
                left=f(a[5], b[5]), place=f(a[6], b[6]), bend=f(a[7], b[7]), right=f(a[8] if len(a) > 8 else 1, b[8] if len(b) > 8 else 1))


def rest_frame(arm, hand):
    """render.py's hand frame in the bind pose, as a rotation: X along the forearm, Z as near forward as that allows."""
    b = arm.data.bones[hand]
    x = (b.head_local - b.parent.head_local).normalized()
    z = Vector((0, -1, 0)); z = (z - x * z.dot(x)).normalized()
    return Matrix((x, z.cross(x), z)).transposed()


def haft_axes(k):
    """The haft's direction, and the head's long axis (the striking faces), for one key."""
    y, p = math.radians(k['yaw']), math.radians(k['pitch'])
    side = Vector((math.cos(y), math.sin(y), 0))
    ahead = Vector((math.sin(y), -math.cos(y), 0))
    d = ahead * math.cos(p) + Vector((0, 0, 1)) * math.sin(p)
    return d, side.cross(d), side


def hand_rot(k):
    d, b, side = haft_axes(k)
    local = Matrix((HAFT, Vector((HAFT.z, 0, -HAFT.x)), Vector((0, 1, 0)))).transposed()
    return Matrix((d, b, side)).transposed() @ local.inverted()


def set_world(arm, pb, rot, head):
    m = rot.to_4x4(); m.translation = head
    pb.matrix = m
    bpy.context.view_layer.update()


def on_hip(hips):
    """The left hand's frame and fist with the knuckles on her hip, the elbow out."""
    x = Vector((-0.62, -0.45, -0.64)).normalized()
    y = Vector((0.75, -0.2, -0.6)); y = (y - x * y.dot(x)).normalized()
    rot = Matrix((x, y, x.cross(y))).transposed()
    return rot, Vector((hips.x + 0.25, hips.y - 0.05, 0.80))


def solve(arm, side, rot, grip, w):
    """The arm on `side` reaching so that its fist is at `grip` turned by `rot` (a hand frame), eased in by w. How far short it falls."""
    up, fore, hand = (arm.pose.bones[side + n] for n in ('Arm', 'ForeArm', 'Hand'))
    palm = 1 if side == 'Right' else -1
    hrest = rest_frame(arm, side + 'Hand').inverted() @ arm.data.bones[side + 'Hand'].matrix_local.to_3x3()
    wrist = grip - rot @ Vector((FIST['along'], palm * FIST['palm'], 0))
    q0 = [b.matrix.to_quaternion() for b in (up, fore, hand)]
    s, e0, w0 = up.head.copy(), fore.head.copy(), hand.head.copy()
    a, b = (e0 - s).length, (w0 - e0).length
    v = wrist - s; dist = v.length; short = max(0, dist - (a + b) * 0.995)
    dd = min(dist, (a + b) * 0.995); n = v.normalized()
    # the elbow: out to her side and down, a little toward where the clip had it
    pole = (e0 - (s + w0) / 2) * 0.8 + Vector((-0.5 * palm, 0.15, -0.6)) * 0.3
    pole = (pole - n * pole.dot(n)).normalized()
    c = (a * a + dd * dd - b * b) / (2 * dd); h = math.sqrt(max(0, a * a - c * c))
    el = s + n * c + pole * h; wr = s + n * dd
    q1 = (e0 - s).rotation_difference(el - s) @ q0[0]
    q2 = (w0 - e0).rotation_difference(wr - el) @ q0[1]
    q3 = (rot @ hrest).to_quaternion()
    set_world(arm, up, q0[0].slerp(q1, w).to_matrix(), s)
    set_world(arm, fore, q0[1].slerp(q2, w).to_matrix(), fore.head.copy())
    set_world(arm, hand, q0[2].slerp(q3, w).to_matrix(), hand.head.copy())
    return short * w


def write_clips(sc, arm, made):
    """Replaces the file's clips by these: name -> a pose (location, rotation) per bone for each frame, at FPS."""
    for a in list(bpy.data.actions): bpy.data.actions.remove(a)
    sc.render.fps = FPS
    ad = arm.animation_data or arm.animation_data_create()
    for name, poses in made.items():
        act = bpy.data.actions.new(name); ad.action = act
        last = {}
        for i, pose in enumerate(poses):
            for pb, (loc, q) in zip(arm.pose.bones, pose):
                if pb.name in last and last[pb.name].dot(q) < 0: q = -q
                last[pb.name] = q
                pb.rotation_quaternion = q
                pb.keyframe_insert('rotation_quaternion', frame=i)
                if pb.name == 'Hips': pb.location = loc; pb.keyframe_insert('location', frame=i)
        act.use_fake_user = True
        ad.action = None
        tr = ad.nla_tracks.new(); tr.name = name; st = tr.strips.new(name, 0, act)
        if len(act.slots): st.action_slot = act.slots[0]
        tr.mute = False
    for pb in arm.pose.bones: pb.matrix_basis = Matrix()


def close_fists(arm, mesh, sides=('Right', 'Left'), size=1.0, thin=0.012):
    """Curls the fingers round the haft: past the palm each hand's skin is wound round a line across it. `size`: the hand's, against the sergeant's; `thin`: the least skin keeps from the haft's middle."""
    for side in sides:
        b = arm.data.bones[side + 'Hand']
        F = rest_frame(arm, side + 'Hand').to_4x4(); F.translation = b.head_local
        inv = F.inverted(); palm = 1 if side == 'Right' else -1
        gi = {mesh.vertex_groups[n].index for n in (side + 'Hand', side + 'Hand_End') if n in mesh.vertex_groups}
        R, x0 = FIST['palm'] * size, FIST['along'] * size
        for v in mesh.data.vertices:
            if sum(g.weight for g in v.groups if g.group in gi) < 0.5: continue
            p = inv @ v.co
            y = p.y * palm   # toward the palm
            if p.x > x0:
                th = min(CURL * (p.x - x0) / R, 3.4); r = max(R - y, thin)
                v.co = F @ Vector((x0 + r * math.sin(th), palm * (R - r * math.cos(th)), p.z * (1 - 0.12 * min(1, th))))


def main():
    argv = sys.argv[sys.argv.index('--') + 1:]
    src, dst = argv[0], argv[1]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)
    sc = bpy.context.scene
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    mesh = next(o for o in bpy.data.objects if o.type == 'MESH' and o.parent is arm)
    for o in list(bpy.data.objects):
        if o not in (arm, mesh): bpy.data.objects.remove(o)
    # the armature may come in turned (glTF's Y up): stood up in its own space, so bones and lengths here are Blender's
    bpy.ops.object.select_all(action='DESELECT')
    for o in (arm, mesh): o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    acts = {a.name.lower(): a for a in bpy.data.actions}
    ad = arm.animation_data or arm.animation_data_create()
    for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
    for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'
    fps = sc.render.fps

    made = {}
    for name, (left, clip, keys) in MOVES.items():
        act = acts[clip]
        length = act.frame_range[1] / fps
        if clip in ('walking', 'running'): keys = [keys[0], (length, length, *keys[1][2:])]
        T = keys[-1][0]; n = round(T * FPS); poses, worst = [], 0
        for i in range(n + 1):
            k = keys_at(keys, T * i / n)
            ad.action = act
            if len(act.slots): ad.action_slot = act.slots[0]
            f = min(k['src'], length) * fps
            sc.frame_set(int(f), subframe=f - int(f)); bpy.context.view_layer.update()
            basis = [pb.matrix_basis.copy() for pb in arm.pose.bones]
            ad.action = None
            for pb, m in zip(arm.pose.bones, basis): pb.matrix_basis = m
            bpy.context.view_layer.update()
            # her back, bent forward (+) or thrown back (-) over the clip's, shared by its three bones; the head stays up
            if k['bend']:
                for bn, part in (('Spine02', 1 / 3), ('Spine01', 1 / 3), ('Spine', 1 / 3), ('neck', -0.5)):
                    pb = arm.pose.bones[bn]
                    set_world(arm, pb, Matrix.Rotation(math.radians(k['bend'] * part), 3, 'X') @ pb.matrix.to_3x3(), pb.head.copy())
            hips = arm.pose.bones['Hips'].head
            grip = Vector((hips.x + k['grip'].x, hips.y - k['grip'].y, k['grip'].z))
            rot = hand_rot(k); d = haft_axes(k)[0]
            miss = solve(arm, 'Right', rot, grip, k['right']) if k['right'] > 0 else 0
            if k['left'] > 0: miss = max(miss, solve(arm, 'Left', rot, grip + d * k['place'], k['left']))
            if left == HIP: solve(arm, 'Left', *on_hip(hips), 1)
            worst = max(worst, miss)
            poses.append([(pb.location.copy(), pb.rotation_quaternion.copy()) for pb in arm.pose.bones])
        made[name] = poses
        head = grip + d * (MAUL['head'] - MAUL['right'])
        print(f'{name}: {T:.2f} s, arms at most {worst * 100:.1f} cm short; at its end the head is {hips.y - head.y:.2f} ahead of the hips, {head.z:.2f} up')

    write_clips(sc, arm, made)
    close_fists(arm, mesh)
    for img in bpy.data.images:
        if img.size[0] > 1024: img.scale(1024, 1024)
    bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_animation_mode='NLA_TRACKS', export_image_format='JPEG',
                              export_jpeg_quality=92, export_force_sampling=True, export_yup=True)


if __name__ == "__main__": main()
