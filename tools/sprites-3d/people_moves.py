"""The scenery people's moves (the yard's soldiers, the start court's teacher and graduates, more of the infirmary's wounded's): one clips file each, from
Meshy's downloads, with the arms a clip can't give.

  $BLENDER --background --python tools/sprites-3d/people_moves.py -- <folder of Meshy downloads> <slug> <out clips.glb>

PEOPLE names each move's file, clip and stretch. A move marked `swing` runs there and back, so any clip loops. Arms are
posed once and hold that place on the chest through the whole move (HOLDS): the hurt soldier's left arm lies in a sling,
the old one clutches his once the drum has hit him, the teacher's left hand carries her list, and the graduates hold
their hilts clear of their faces. The sling (a cradle
under the forearm, a strap round the neck) is laid on that pose and skinned to the chest alone, which is what the still
arm hangs on. Lengths are metres of Meshy's 1.7 m rig, Blender axes: facing -Y, the left hand at +X.
"""
import math, os, sys
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props import mat
from sergeant_moves import FPS, close_fists, solve, write_clips

# move: (folder/file, clip name part or None for the file's only one, from s, to s or None for its end, swing, arms held)
PEOPLE = {
    'old-soldier': {
        'teach': ('old-soldier-clips/animation.glb', 'talk_with', 0, None, False, None),
        'walking': ('old-soldier-rig/walking.glb', None, 0, None, False, None),
        'hurt': ('old-soldier-hurt2/animation.glb', None, 1.6, 3.9, True, 'clutch'),
        'rest': ('old-soldier-sit/animation.glb', None, 0, None, False, None),
        'groan': ('old-soldier-ground/animation.glb', 'groan', 0, None, False, None),
        'standup': ('old-soldier-ground/animation.glb', 'stand_up', 0, None, False, None),
        'floor': ('old-soldier-ground/animation.glb', 'floor', 0, None, False, None),
        'idle': ('old-soldier-clips/animation.glb', 'long_breathe', 0, 2.5, True, None),
        'hop': ('old-soldier-fight/animation.glb', 'back_jump_inplace', 0.08, None, False, None),
        'strike': ('old-soldier-fight/animation.glb', 'right_hand_sword_slash', 0, None, False, None),
        'fall': ('old-soldier-fight/animation.glb', 'knock_down', 0, None, False, None),
        'rise': ('old-soldier-rise/animation.glb', None, 0, None, False, None),
    },
    'young-soldier': {
        'practise': ('young-soldier-clips/animation.glb', 'right_hand', 0, None, False, None),
        'walking': ('young-soldier-rig/walking.glb', None, 0, None, False, None),
        # leading the way (sim guide.ts): he runs, stands and waves you on
        'running': ('young-soldier-rig/running.glb', None, 0, None, False, None),
        'idle': ('young-soldier-lead/animation.glb', 'idle', 0, None, False, None),
        'wave': ('young-soldier-lead/animation.glb', 'idle', 0, 2.2, False, None),   # his right arm is `wave_high`'s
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
    'master': {
        'read': ('master-clips/animation.glb', 'long_breathe', 0, None, False, 'board'),
        'say': ('master-clips/animation.glb', 'right_hand_open', 0, None, False, 'board'),
        'walking': ('master-rig/walking.glb', None, 0, None, False, 'board'),
    },
    'graduate-1': {
        'cheer': ('graduate-1-cheer/animation.glb', 'motivational', 0, None, False, None),
        'running': ('graduate-1-rig/running.glb', None, 0, None, False, None),
        'watch': ('graduate-1-show/animation.glb', None, 0.6, None, True, None),
        'after': ('graduate-1-clips/animation.glb', 'short_breathe', 0, None, False, 'clasp'),
        'walking': ('graduate-1-rig/walking.glb', None, 0, None, False, None),
    },
    'graduate-2': {
        'cheer': ('graduate-2-clap/animation.glb', None, 0, None, False, None),
        'running': ('graduate-2-rig/running.glb', None, 0, None, False, None),
        'watch': ('graduate-2-nervous/animation.glb', None, 0.6, None, True, 'hilt'),
        'after': ('graduate-2-clips/animation.glb', 'confused_scratch', 0, None, False, 'hilt'),
        'walking': ('graduate-2-rig/walking.glb', None, 0, None, False, 'hilt'),
    },
    # the goblin tied up at the main gate (sim captive.ts), on the hooker's body; `strain` is timed by STRAIN
    'captive': {
        'sit': ('captive-sit/animation.glb', None, 0, None, True, 'bound'),
        'strain': ('captive-lunge/animation.glb', None, 0, 4.4, False, 'bound'),
        'walking': ('captive-walk/animation.glb', 'walking', 0, None, False, 'bound'),
    },
}
LEFT, RIGHT = ('LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand'), ('RightShoulder', 'RightArm', 'RightForeArm', 'RightHand')
HOLDS = {'bound': LEFT + RIGHT, 'sling': LEFT, 'clutch': LEFT + RIGHT, 'board': LEFT, 'hilt': LEFT, 'clasp': LEFT + RIGHT}
TAKEN = {'clasp': ('graduate-1-shock/animation.glb', 0.42)}   # holds taken from a clip as it stands at that second
# whose hands are closed, and which: the graduates' for the hilt, the old soldier's right for his practice sword
FISTS = {'graduate-1': ('Right', 'Left'), 'graduate-2': ('Right', 'Left'), 'old-soldier': ('Right',)}
# hair tinted after Meshy (its texture's red, green and blue times these): the court's golden light turns brown to red
HAIR = {'graduate-1': (0.36, 0.40, 0.50), 'graduate-2': (0.66, 0.80, 0.98)}
# a pointed hat, as metres on the bind pose: where the brim's middle is on the head, how far it tips back (degrees), its crown's
# radius at the brim, and which way the point flops. Its cloth and band take the navy and gold of the coat's own texture
HATS = {
    'graduate-1': {'at': (0.02, 0.03, 1.47), 'tip': 9, 'crown': 0.275, 'flop': (0.5, 1)},
    'graduate-2': {'at': (-0.015, 0.01, 1.50), 'tip': 9, 'crown': 0.25, 'flop': (-0.7, 1)},
}
NAVY, GOLD = (0.10, 0.11, 0.27), (0.82, 0.58, 0.20)   # what to look for in the coat's texture (sRGB)
# the captive's pull at the rope, as keys (s, the clip's own s, degrees the whole body leans past its feet, metres it is thrown forward,
# degrees the head hangs, how hard it thrashes, how much it is sitting): off the ground, out over its toes with its face up, and back down on its seat
STRAIN = [(0, 1.05, 0, 0, 0, 0, 1), (0.14, 1.0, -6, 0, 6, 0, 1), (0.5, 2.45, 26, 0.14, -30, 0.3, 0), (0.62, 2.6, 36, 0.2, -42, 1, 0), (1.05, 2.4, 24, 0.12, -30, 0.8, 0), (1.3, 2.6, 38, 0.21, -42, 1, 0),
          (1.75, 2.4, 24, 0.12, -30, 0.8, 0), (2.0, 2.6, 37, 0.2, -42, 1, 0), (2.45, 2.45, 28, 0.15, -20, 0.5, 0), (2.8, 1.25, 2, 0.02, 14, 0.1, 0.8), (3.0, 1.02, -7, 0, 26, 0, 1), (3.5, 1.05, 0, 0, 34, 0, 1), (4.4, 1.05, 0, 0, 0, 0, 1)]
UPRIGHT = 24   # degrees the captive's back is brought up from the clip's slouch, against the post
ROPE = (0.56, 0.40, 0.19)   # pale hemp, light enough to show at the game's camera
NOD = {('master', 'read'): 16}   # degrees the head bows on top of the clip
# an open hand held out to the side, palm up, over (slug, move): s when it starts out, is out, starts back, is back
OFFERS = {('master', 'say'): (0.35, 0.95, 1.75, 2.4)}
SKIN = {'captive': 512}   # texels a side of the body's texture, 1024 if not named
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
    if how == 'bound':   # both hands behind the back, wrists crossed
        hips = pose['Hips'].head; up = (mid - hips).normalized(); back = Vector((0, up.z, -up.y))
        for side, s in (('Left', 1), ('Right', -1)):
            solve(arm, side, frame(Vector((-0.8 * s, 0, 0)) - up * 0.6 + back * 0.1, back), hips.lerp(mid, 0.3 - 0.06 * s) + back * 0.14 + Vector((0.05 * s, 0, 0)), 1)
            bpy.context.view_layer.update()
        return {b: pose[b].matrix_basis.copy() for b in HOLDS[how]}, mid, None
    if how == 'board':   # the left hand out in front, palm up under the board, which tips toward her face
        rot = frame((-0.4, -0.65, 0.65), (-0.2, -0.6, -0.75))
        solve(arm, 'Left', rot, mid + Vector((0.13, -0.24, -0.2)), 1)
        return {b: pose[b].matrix_basis.copy() for b in HOLDS[how]}, mid, rot
    if how == 'hilt':   # the left fist up beside the belly, thumb up
        rot = frame((-0.25, -0.95, 0.15), (0.95, -0.25, 0))
        solve(arm, 'Left', rot, mid + Vector((0.17, -0.24, -0.24)), 1)
        return {b: pose[b].matrix_basis.copy() for b in HOLDS[how]}, mid, rot
    # the left across the chest, the hand a little higher than the elbow, the thumb up
    rot = frame((-0.93, -0.25, 0.22), (0, -1, 0))
    solve(arm, 'Left', rot, mid + Vector((FIST[0], -FIST[1], FIST[2] - 0.16)), 1)
    if how == 'clutch':   # the right hand closed over the left forearm
        fore = pose['LeftForeArm'].head.lerp(pose['LeftHand'].head, 0.55)
        solve(arm, 'Right', frame((0.93, -0.1, 0.1), (0, 1, -0.3)), fore + Vector((0, -0.07, 0.03)), 1)
    return {b: pose[b].matrix_basis.copy() for b in HOLDS[how]}, mid, rot


def wave_high(arm, s):
    """The right hand up over the head, swung side to side three times in 2.2 s: a wave to be seen from down the road.
    Up in the first quarter second and down in the last."""
    k = max(0.0, min(1.0, s / 0.25, (2.2 - s) / 0.25)); swing = math.sin((s - 0.25) / 1.7 * 3 * math.tau)
    at = arm.pose.bones['RightArm'].head + Vector((-0.28 + 0.18 * swing, -0.08, 0.66 - 0.04 * abs(swing)))
    solve(arm, 'Right', frame((0.8 * swing - 0.35, -0.1, 1), (1, 0, 0)), at, k * k * (3 - 2 * k))


def about(pb, at, axis, deg):
    """Turns a bone, and all it carries, by deg round `axis` through `at` (armature space)."""
    pb.matrix = Matrix.Translation(at) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-at) @ pb.matrix
    bpy.context.view_layer.update()


def upright(arm, k=1):
    """The seated captive's back brought up by UPRIGHT, its face still ahead."""
    about(arm.pose.bones['Spine02'], arm.pose.bones['Spine02'].head.copy(), 'X', UPRIGHT * k)
    about(arm.pose.bones['Head'], arm.pose.bones['Head'].head.copy(), 'X', -UPRIGHT * 0.7 * k)


def strain(arm, act, show, s):
    """The captive at s of its pull (STRAIN), eased from key to key."""
    k = next(k for k in range(len(STRAIN) - 1) if s <= STRAIN[k + 1][0] + 1e-6)
    a, b = STRAIN[k], STRAIN[k + 1]; u = min(1, max(0, (s - a[0]) / (b[0] - a[0]))); u = u * u * (3 - 2 * u)
    _, t, lean, out, hang, wild, sat = (x + (y - x) * u for x, y in zip(a, b))
    show(act, t); pose = arm.pose.bones
    toes = (pose['LeftToeBase'].head + pose['RightToeBase'].head) / 2
    about(pose['Hips'], toes, 'X', lean)
    hips = pose['Hips']; hips.matrix = Matrix.Translation((0, -out, 0)) @ hips.matrix; bpy.context.view_layer.update()
    swing = math.sin(s * math.tau * 1.7) * wild
    about(pose['Spine02'], pose['Spine02'].head.copy(), 'Z', 16 * swing); upright(arm, sat)
    about(pose['Head'], pose['Head'].head.copy(), 'Z', 24 * math.sin(s * math.tau * 2.6) * wild); about(pose['Head'], pose['Head'].head.copy(), 'X', hang)


def bonds(arm, mesh):
    """Turns of rope round the chest and the arms bound to it, on the pose they are held in, skinned to the chest."""
    pose = arm.pose.bones; chest = pose['LeftShoulder'].parent
    ev = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get()); em = ev.to_mesh()
    head = {mesh.vertex_groups[n].index for n in ('Head', 'headfront', 'head_end', 'neck', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg') if n in mesh.vertex_groups}
    off = [sum(g.weight for g in v.groups if g.group in head) > 0.5 for v in mesh.data.vertices]
    skin = BVHTree.FromPolygons([v.co for v in em.vertices], [tuple(p.vertices) for p in em.polygons if not any(off[i] for i in p.vertices)])
    top, low = (pose['LeftArm'].head + pose['RightArm'].head) / 2, pose['Hips'].head
    up = (top - low).normalized(); side = Vector((1, 0, 0)); side = (side - up * side.dot(up)).normalized(); fwd = up.cross(side)
    N, A, THICK = 28, 7, 0.03; bm = bmesh.new()
    for turn, at in enumerate((0.88, 0.73, 0.58, 0.43)):
        c = low.lerp(top, at); pts = []
        for k in range(N):
            a = math.tau * k / N; d = side * math.cos(a) + fwd * math.sin(a); tip = up * (0.02 * math.sin(a + turn * 2))
            hit = skin.ray_cast(c + tip + d * 0.6, -d, 0.6)[0]
            pts.append(((hit - c - tip).length if hit else 0.16, d, c + tip))
        r = [p[0] for p in pts]
        for _ in range(3): r = [max(r[i], (r[i - 1] + r[(i + 1) % N]) / 2) for i in range(N)]   # taut: it spans the hollows
        way = [p[2] + p[1] * (q + THICK * 0.45) for p, q in zip(pts, r)]; rows = []
        for i in range(N):
            ahead = (way[(i + 1) % N] - way[i - 1]).normalized(); out = pts[i][1]; over = ahead.cross(out).normalized()
            rows.append([bm.verts.new(way[i] + (out * math.cos(b) + over * math.sin(b)) * THICK) for b in (math.tau * j / A for j in range(A))])
        for i in range(N):
            for j in range(A): bm.faces.new((rows[i][j], rows[i][(j + 1) % A], rows[(i + 1) % N][(j + 1) % A], rows[(i + 1) % N][j]))
    M = (chest.matrix @ arm.data.bones[chest.name].matrix_local.inverted()).inverted()
    for v in bm.verts: v.co = M @ v.co
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    cm = bpy.data.meshes.new('bonds'); bm.to_mesh(cm); bm.free(); ev.to_mesh_clear()
    cm.uv_layers.new(name=mesh.data.uv_layers.active.name)
    for p in cm.polygons: p.use_smooth = True
    rope = bpy.data.objects.new('bonds', cm); bpy.context.scene.collection.objects.link(rope); cm.materials.append(mat('rope', ROPE))
    rope.vertex_groups.new(name=chest.name).add(range(len(cm.vertices)), 1, 'REPLACE')
    bpy.ops.object.select_all(action='DESELECT'); rope.select_set(True); mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh; bpy.ops.object.join()


def offer(arm, s, times):
    """The right hand held out to the side at the shoulder, eased in and out by `times`, at s of the move."""
    pose = arm.pose.bones; a, b, c, d = times
    u = min(1, max(0, (s - a) / (b - a)), max(0, (d - s) / (d - c))); u = u * u * (3 - 2 * u)
    if not u: return
    mid = (pose['LeftArm'].head + pose['RightArm'].head) / 2
    solve(arm, 'Right', frame((-0.92, -0.35, 0.2), (0.15, -0.25, 0.95)), mid + Vector((-0.62, -0.24, -0.02)), u)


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


def swatch(mesh, want):
    """The middle of the evenest patch of colour `want` in the body's texture, as a UV: what takes it needs no material of its own."""
    img = next(n for n in mesh.data.materials[0].node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].links[0].from_node.image
    w, h = img.size; px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[..., :3]
    B = 12; blocks = px[:h // B * B, :w // B * B].reshape(h // B, B, w // B, B, 3)
    mean, dev = blocks.mean((1, 3)), blocks.std((1, 3)).sum(-1)
    y, x = np.unravel_index(np.argmin(np.abs(mean - np.array(want)).sum(-1) + dev), dev.shape)
    print('swatch', want, 'is', mean[y, x].round(2), 'spread', dev[y, x].round(3))
    return ((x + 0.5) * B / w, (y + 0.5) * B / h)


def part_boots(mesh):
    """Takes out the faces Meshy left between the two legs, which stretch into a web as they stride."""
    def side(v):
        g = max(v.groups, key=lambda g: g.weight, default=None); n = mesh.vertex_groups[g.group].name if g else ''
        return n[0] if n.endswith(('Leg', 'Foot', 'ToeBase', 'Toe_end')) and not n.endswith('UpLeg') else ''
    sides = [side(v) for v in mesh.data.vertices]
    bm = bmesh.new(); bm.from_mesh(mesh.data)
    web = [f for f in bm.faces if len({sides[v.index] for v in f.verts} - {''}) == 2]
    bmesh.ops.delete(bm, geom=web, context='FACES'); bm.to_mesh(mesh.data); bm.free()
    print('web between the boots:', len(web), 'faces')


def hat(mesh, at, tip, crown, flop):
    """A tall pointed hat with a wide brim, worn by the head bone; the hair inside it is drawn in under the cloth."""
    navy, gold = swatch(mesh, NAVY), swatch(mesh, GOLD)
    at = Vector(at); turn = Matrix.Rotation(math.radians(-tip), 3, 'X'); back = turn.transposed()
    for v in mesh.data.vertices:
        p = back @ (v.co - at); r = math.hypot(p.x, p.y)
        if p.z > -0.02 and abs(p.x) < 0.5 and abs(p.y) < 0.5:
            most = crown * max(0.15, 0.9 - 0.9 * max(0, p.z))
            if r > most: p.x *= most / r; p.y *= most / r
            v.co = at + turn @ p
    # rings from under the brim, out round its rim, up the band and the crown: (height, radius, cloth)
    rings = [(0.0, crown * 0.8, 0), (-0.02, 0.36, 0), (-0.035, 0.455, 0), (-0.018, 0.47, 0), (0.002, 0.45, 0), (0.018, 0.34, 0), (0.03, crown + 0.012, 0),
             (0.032, crown + 0.022, 1), (0.095, crown + 0.008, 1), (0.097, crown - 0.006, 0)]
    TALL, N = 0.66, 28
    for k in range(1, 9):
        u = k / 9; rings.append((0.1 + (TALL - 0.1) * u, (crown - 0.006) * (1 - u) ** 0.86 + 0.012, 0))
    bm = bmesh.new(); uv = bm.loops.layers.uv.new(mesh.data.uv_layers.active.name); rows = []
    way = Vector((*flop, 0)).normalized()
    def off(z): return way * 0.20 * max(0, (z - 0.25) / (TALL - 0.25)) ** 2 - Vector((0, 0, 0.09 * max(0, (z - 0.35) / (TALL - 0.35)) ** 2))
    for z, r, _ in rings:
        rows.append([bm.verts.new(at + turn @ (Vector((math.cos(a) * r, math.sin(a) * r, z)) + off(z))) for a in (math.tau * i / N for i in range(N))])
    point = bm.verts.new(at + turn @ (Vector((0, 0, TALL)) + off(TALL)))
    def paint(f, c):
        for l in f.loops: l[uv].uv = c
    for (a, b, ring) in zip(rows, rows[1:], rings):
        for i in range(N): paint(bm.faces.new((a[i], a[(i + 1) % N], b[(i + 1) % N], b[i])), gold if ring[2] else navy)
    for i in range(N): paint(bm.faces.new((rows[-1][i], rows[-1][(i + 1) % N], point)), navy)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('hat'); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new('hat', me); bpy.context.scene.collection.objects.link(o); me.materials.append(mesh.data.materials[0])
    o.vertex_groups.new(name='Head').add(range(len(me.vertices)), 1, 'REPLACE')
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh; bpy.ops.object.join()


def tint_hair(mesh, tint):
    """Tints the hair: the head's faces that are brown and darker than skin (not the skin, the eyes' whites or a bow)."""
    me = mesh.data
    img = next(n for n in me.materials[0].node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].links[0].from_node.image
    w, h = img.size; px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    head = {g.index for g in mesh.vertex_groups if g.name.lower().startswith('head')}
    on = [sum(g.weight for g in v.groups if g.group in head) > 0.4 for v in me.vertices]
    uv = me.uv_layers.active.data; me.calc_loop_triangles()
    r, g, b = px[..., 0], px[..., 1], px[..., 2]
    hair = (r > g) & (g >= b * 0.8) & (r < 0.62) & (g < r * 0.72)
    mask = np.zeros((h, w), bool)
    for t in me.loop_triangles:
        if not all(on[i] for i in t.vertices): continue
        p = [(uv[l].uv[0] % 1.0001 * w, uv[l].uv[1] % 1.0001 * h) for l in t.loops]
        x0, x1 = int(min(q[0] for q in p)) - 1, int(max(q[0] for q in p)) + 2
        y0, y1 = int(min(q[1] for q in p)) - 1, int(max(q[1] for q in p)) + 2
        if x0 < 0 or y0 < 0: x0, y0 = max(x0, 0), max(y0, 0)
        X, Y = np.meshgrid(np.arange(x0, min(x1, w)) + 0.5, np.arange(y0, min(y1, h)) + 0.5)
        s = [(p[(i + 1) % 3][0] - p[i][0]) * (Y - p[i][1]) - (p[(i + 1) % 3][1] - p[i][1]) * (X - p[i][0]) for i in range(3)]
        lens = [math.dist(p[i], p[(i + 1) % 3]) + 1e-6 for i in range(3)]
        turn = 1 if (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]) > 0 else -1
        mask[y0:min(y1, h), x0:min(x1, w)] |= np.all([turn * s[i] / lens[i] > -1.5 for i in range(3)], axis=0)   # and a texel and a half round it
    mask &= hair
    for c in range(3): px[..., c][mask] *= tint[c]
    img.pixels[:] = px.ravel(); img.update(); img.pack()
    print(f'hair: {mask.sum()} texels tinted')


def main():
    folder, slug, dst = sys.argv[sys.argv.index('--') + 1:][:3]
    moves = PEOPLE[slug]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; arm = mesh = None; acts = {}
    for path in dict.fromkeys([m[0] for m in moves.values()] + [TAKEN[m[5]][0] for m in moves.values() if m[5] in TAKEN]):
        old, had = set(bpy.data.objects), set(bpy.data.actions)
        bpy.ops.import_scene.gltf(filepath=os.path.join(folder, path))
        new = [o for o in bpy.data.objects if o not in old]
        acts[path] = [a for a in bpy.data.actions if a not in had]
        if arm is None:
            arm = next(o for o in new if o.type == 'ARMATURE')
            mesh = next(o for o in new if o.type == 'MESH' and o.parent is arm)
        for o in new:
            if o not in (arm, mesh): bpy.data.objects.remove(o)
    unit = arm.scale.x   # Meshy's first rigs are in centimetres, and their clips move the hips in them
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
        for m in basis: m.translation *= unit
        ad.action = None
        for pb, m in zip(pose, basis): pb.matrix_basis = m
        bpy.context.view_layer.update()

    made, held = {}, {}
    for name, (path, part, t0, t1, swing, how) in moves.items():
        act = next(a for a in acts[path] if not part or part in a.name.lower())
        end = act.frame_range[1] / fps; t1 = min(t1 or end, end)
        if how and how not in held:
            if how in TAKEN:
                show(acts[TAKEN[how][0]][0], TAKEN[how][1]); held[how] = {b: pose[b].matrix_basis.copy() for b in HOLDS[how]}
            else:
                show(act, t0)
                if how == 'bound': upright(arm)
                held[how], mid, rot = hold(arm, how)
            if how == 'sling': sling(arm, mesh, mid, rot)
            if how == 'bound': bpy.context.view_layer.update(); bonds(arm, mesh)
        n = round((t1 - t0) * FPS); made[name] = frames = []
        for i in range(n + 1):
            if (slug, name) == ('captive', 'strain'): strain(arm, act, show, min(i / FPS, t1))
            else: show(act, min(t0 + i / FPS, t1))
            if (slug, name) == ('captive', 'sit'): upright(arm)
            for b, m in held.get(how, {}).items(): pose[b].matrix_basis = m
            if (slug, name) == ('young-soldier', 'wave'): wave_high(arm, i / FPS); bpy.context.view_layer.update()
            if (slug, name) in NOD:
                head = pose['Head']; head.matrix_basis = head.matrix_basis @ Matrix.Rotation(math.radians(NOD[slug, name]), 4, 'X')
            if (slug, name) in OFFERS: offer(arm, i / FPS, OFFERS[slug, name])
            frames.append([(pb.location.copy(), pb.rotation_quaternion.copy()) for pb in pose])
        if swing: frames += frames[-2:0:-1] + frames[:1]
        print(f'{slug} {name}: {(len(frames) - 1) / FPS:.2f} s')
    write_clips(sc, arm, made)
    if slug in FISTS: close_fists(arm, mesh, FISTS[slug])
    if slug in HATS: part_boots(mesh); hat(mesh, **HATS[slug])
    for img in bpy.data.images:
        if img.size[0] > SKIN.get(slug, 1024): img.scale(*[SKIN.get(slug, 1024)] * 2)
    if slug in HAIR: tint_hair(mesh, HAIR[slug])
    bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_animation_mode='NLA_TRACKS', export_image_format='JPEG',
                              export_jpeg_quality=92, export_force_sampling=True, export_yup=True)


main()
