"""The hurt pair at the foot of the battery road (sim wayside.ts pair-0 and pair-1): one move each, made to fit the other
as they stand APART metres from each other. No clip has two people in it, so the arms are placed here (sergeant_moves.py `solve`).

  $BLENDER --background --python tools/sprites-3d/pair_moves.py [-- <preview.png>]

`held` (the `wounded` body): he can't walk. He sags toward her, head hanging, his right arm over her shoulders, his left
hand pressed to his side, his left knee drawn up off the ground. `holds` (the `wounded2` body): she stands square under his
weight, her left arm round his back and her right hand up at her shoulder on the wrist he has laid there. Both breathe
together, LOOP s long. They go to output/<slug>/more-pair.glb, which export.sh adds to the body's other clips.
Lengths are metres of Meshy's rig, Blender axes: facing -Y, the left hand at +X, so he stands on her left.
"""
import math, os, sys
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sergeant_moves import FPS, set_world, solve, write_clips

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'output')
APART = 0.6   # wayside.ts WAYSIDE has it in the game's units, 1.55 to a metre
LOOP = 3.0


def frame(x, y):
    """A hand's frame (render.py `frame`) from its X (along the forearm) and roughly its Y."""
    x = Vector(x).normalized(); y = Vector(y); y = (y - x * y.dot(x)).normalized()
    return Matrix((x, y, x.cross(y))).transposed()


def load(slug, start='idle'):
    """The body's rig and mesh, in metres, standing in the first frame of its Idle (or of the clip whose name has `start` in it)."""
    old = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, slug, 'clips.glb'))
    new = [o for o in bpy.data.objects if o not in old]
    arm = next(o for o in new if o.type == 'ARMATURE'); mesh = next(o for o in new if o.type == 'MESH' and o.parent is arm)
    for o in new:
        if o not in (arm, mesh): bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in (arm, mesh): o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    k = arm.scale.x   # the clips' own lengths are the file's
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ad = arm.animation_data
    for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
    for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'
    act = next(a for a in bpy.data.actions if start in a.name.lower())
    ad.action = act
    if len(act.slots): ad.action_slot = act.slots[0]
    bpy.context.scene.frame_set(0); bpy.context.view_layer.update()
    basis = [Matrix.LocRotScale(pb.location * k, pb.rotation_quaternion, None) for pb in arm.pose.bones]
    ad.action = None
    for pb, m in zip(arm.pose.bones, basis): pb.matrix_basis = m
    bpy.context.view_layer.update()
    for a in list(bpy.data.actions): bpy.data.actions.remove(a)
    return arm, mesh, basis


def turn(arm, bone, axis, deg):
    """Turns a bone, and what hangs on it, about a world axis through its head."""
    pb = arm.pose.bones[bone]
    set_world(arm, pb, Matrix.Rotation(math.radians(deg), 3, axis) @ pb.matrix.to_3x3().normalized(), pb.head.copy())


def shift(arm, by):
    pb = arm.pose.bones['Hips']; set_world(arm, pb, pb.matrix.to_3x3().normalized(), pb.head + Vector(by))


def leg(arm, side, foot):
    """The leg on `side` bent so that its ankle is at `foot`, the knee ahead; the foot keeps its own turn."""
    up, low, ft = (arm.pose.bones[side + n] for n in ('UpLeg', 'Leg', 'Foot'))
    keep = ft.matrix.to_3x3().normalized()
    s, k0, a0 = up.head.copy(), low.head.copy(), ft.head.copy(); a, b = (k0 - s).length, (a0 - k0).length
    v = Vector(foot) - s; d = min(v.length, (a + b) * 0.998); n = v.normalized()
    pole = Vector((0, -1, 0)); pole = (pole - n * pole.dot(n)).normalized()
    c = (a * a + d * d - b * b) / (2 * d); knee = s + n * c + pole * math.sqrt(max(0, a * a - c * c)); ank = s + n * d
    q1 = (k0 - s).rotation_difference(knee - s) @ up.matrix.to_quaternion(); q2 = (a0 - k0).rotation_difference(ank - knee) @ low.matrix.to_quaternion()
    set_world(arm, up, q1.to_matrix(), s); set_world(arm, low, q2.to_matrix(), low.head.copy()); set_world(arm, ft, keep, ft.head.copy())


def pose_pair(his, hers, u):
    """Both at u of the breath, 0 to 1. The rigs stand each on its own origin; `to` takes a point of hers to his."""
    to = Vector((-APART, 0, 0)); him, her = his.pose.bones, hers.pose.bones
    # she: feet apart, braced, leaning a little out from under him
    feet = {s: her[s + 'Foot'].head.copy() for s in ('Left', 'Right')}
    shift(hers, (-0.01, 0, -0.035 - 0.012 * u))
    turn(hers, 'Spine02', 'X', 7 + 1.5 * u); turn(hers, 'Spine02', 'Y', -4)
    for s, dx in (('Left', 0.02), ('Right', -0.07)): leg(hers, s, feet[s] + Vector((dx, 0, 0)))
    turn(hers, 'Head', 'X', -14)
    # he: hips slack toward her, chest fallen forward and onto her, head hanging
    feet = {s: him[s + 'Foot'].head.copy() for s in ('Left', 'Right')}
    shift(his, (-0.04, 0, -0.085 - 0.02 * u))
    turn(his, 'Spine02', 'X', 14 + 2 * u); turn(his, 'Spine02', 'Y', -13)
    turn(his, 'neck', 'X', 14 + 3 * u); turn(his, 'Head', 'X', 4); turn(his, 'Head', 'Y', -8)
    leg(his, 'Right', feet['Right'] + Vector((0.03, 0, 0)))
    leg(his, 'Left', feet['Left'] + Vector((-0.02, -0.03, 0.17))); turn(his, 'LeftFoot', 'X', -28)
    # his right arm over her shoulders, the hand hanging down in front of the far one
    far = her['RightArm'].head; near = her['LeftArm'].head
    wrist = far + Vector((0.03, -0.17, -0.11))
    solve(his, 'Right', frame((-0.55, -0.35, -0.85), (0.2, 0.75, -0.45)), wrist + to, 1)
    # her right hand on that wrist, her left arm round his waist
    solve(hers, 'Right', frame((0.55, -0.2, 0.8), (-0.2, 0.95, 0.3)), wrist + Vector((0.04, -0.06, 0.03)), 1)
    waist = him['Spine02'].head
    solve(hers, 'Left', frame((0.85, 0.45, -0.1), (0.1, -0.9, 0.2)), waist - to + Vector((0.06, 0.17, 0.05)), 1)
    # his left hand pressed to his ribs
    solve(his, 'Left', frame((-0.8, -0.5, -0.2), (0.2, 0.9, -0.1)), him['Spine01'].head + Vector((0.11, -0.2, -0.05)), 1)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rigs = [load('wounded'), load('wounded2')]
    (his, *_), (hers, *_) = rigs
    n = round(LOOP * FPS); made = [[], []]
    for i in range(n + 1):
        for arm, _, basis in rigs:
            for pb, m in zip(arm.pose.bones, basis): pb.matrix_basis = m
        bpy.context.view_layer.update()
        pose_pair(his, hers, 0.5 - 0.5 * math.cos(i / n * math.tau))
        bpy.context.view_layer.update()
        for (arm, *_), frames in zip(rigs, made): frames.append([(pb.location.copy(), pb.rotation_quaternion.copy()) for pb in arm.pose.bones])
    if '--' in sys.argv: preview(rigs, sys.argv[-1]); return
    for (arm, mesh, _), frames, slug, move in zip(rigs, made, ('wounded', 'wounded2'), ('held', 'holds')):
        write_clips(bpy.context.scene, arm, {move: frames})
        bpy.ops.object.select_all(action='DESELECT')
        arm.select_set(True)   # the bones alone: the body is in clips.glb
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, slug, 'more-pair.glb'), export_format='GLB', use_selection=True,
                                  export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_yup=True)
        for t in list(arm.animation_data.nla_tracks): arm.animation_data.nla_tracks.remove(t)
        print(slug, move, f'{(len(frames) - 1) / FPS:.2f} s')


def preview(rigs, path):
    """The two side by side as they stand in the game, from the front, the game's camera, behind and each side, in one strip."""
    from PIL import Image
    sc = bpy.context.scene; rigs[1][0].location.x = -APART
    sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.1
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 8; sc.cycles.device = 'CPU'; sc.render.resolution_x = sc.render.resolution_y = 420
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.1; shots = []
    for k, (az, el) in enumerate(((-90, 10), (-90, 50), (-130, 25), (-50, 25), (90, 25))):
        a, e = math.radians(az), math.radians(el); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
        cam.location = Vector((-APART / 2, 0, 0.85)) + d * 10; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{path}.{k}.png'; bpy.ops.render.render(write_still=True); shots.append(Image.open(sc.render.filepath).convert('RGB'))
    strip = Image.new('RGB', (420 * len(shots), 420))
    for k, s in enumerate(shots): strip.paste(s, (420 * k, 0)); os.remove(f'{path}.{k}.png')
    strip.save(path)


if __name__ == '__main__': main()
