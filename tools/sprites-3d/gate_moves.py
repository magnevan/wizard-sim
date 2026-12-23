"""The main gate and the harbor's people (sim main-gate.ts, harbor-folk.ts): one move each on three bodies.

  $BLENDER --background --python tools/sprites-3d/gate_moves.py [-- <preview.png>]

`push` (the `old-soldier` body): both hands flat on the gate's leaf ahead of him, his back low behind them, one leg bent under him and
the other straight behind. `carry` (the `wounded` body): bent under somebody on his right shoulder, his right arm up round
their legs; the game walks his own legs under it. `draped` (the `young-soldier` body): the one he has there, hung over
at the hips, arms and head down his back: they face the other way from him, and the game lifts them to his shoulder. Each LOOP s long. They go to output/<slug>/more-gate.glb, which
export.sh adds to the body's other clips. Metres and axes as in pair_moves.py: a body faces -Y, its left at +X.
"""
import math, os, sys
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pair_moves import OUT, frame, leg, load, shift, turn
from sergeant_moves import FPS, solve, write_clips

LOOP = 1.0


def push(arm, u):
    b = arm.pose.bones; feet = {s: b[s + 'Foot'].head.copy() for s in ('Left', 'Right')}
    shift(arm, (0, 0.22 - 0.03 * u, -0.17 - 0.015 * u))
    turn(arm, 'Hips', 'X', 24); turn(arm, 'Spine02', 'X', 18 + 2 * u); turn(arm, 'Spine01', 'X', 8)
    turn(arm, 'neck', 'X', -8); turn(arm, 'Head', 'X', -4 + 4 * u)
    leg(arm, 'Left', feet['Left'] + Vector((0.03, -0.12, 0))); leg(arm, 'Right', feet['Right'] + Vector((-0.04, 0.62, 0.04))); turn(arm, 'RightFoot', 'X', 24)
    for side, s in (('Left', 1), ('Right', -1)): solve(arm, side, frame((0, -0.45, 0.9), (0, -0.9, -0.45) if s < 0 else (0, 0.9, 0.45)), Vector((s * 0.22, -0.68, 0.98 if s > 0 else 0.86)), 1)


def carry(arm, u):
    b = arm.pose.bones; feet = {s: b[s + 'Foot'].head.copy() for s in ('Left', 'Right')}
    shift(arm, (0, 0, -0.05 - 0.02 * u))
    turn(arm, 'Spine02', 'X', 16); turn(arm, 'Spine02', 'Y', 6); turn(arm, 'Head', 'X', -12); turn(arm, 'Head', 'Y', 8)
    for s in feet: leg(arm, s, feet[s])
    sh = b['RightArm'].head.copy()
    solve(arm, 'Right', frame((0.75, -0.1, 0.6), (0.3, 0.9, -0.2)), sh + Vector((-0.10, -0.30, 0.0)), 1)
    solve(arm, 'Left', frame((-0.55, -0.7, -0.1), (0.1, 0.6, -0.8)), b['LeftArm'].head + Vector((-0.05, -0.32, -0.30)), 1)


def draped(arm, u):
    b = arm.pose.bones
    turn(arm, 'Hips', 'X', 62); turn(arm, 'Spine02', 'X', 46 + 3 * u); turn(arm, 'Spine01', 'X', 20); turn(arm, 'neck', 'X', 14); turn(arm, 'Head', 'X', 8 + 5 * u)
    hips = {s: b[s + 'UpLeg'].head.copy() for s in ('Left', 'Right')}
    for s, dx in (('Left', 0.02), ('Right', -0.02)): leg(arm, s, hips[s] + Vector((dx, 0.10, -0.66))); turn(arm, s + 'Foot', 'X', 40)
    for side, s in (('Left', 1), ('Right', -1)):
        sh = b[side + 'Arm'].head.copy()
        solve(arm, side, frame((0, -0.05, -1), (0, -1, 0) if s < 0 else (0, 1, 0)), sh + Vector((s * 0.03, -0.03 - 0.04 * u, -0.5)), 1)


MOVES = (('old-soldier', 'push', push), ('wounded', 'carry', carry), ('young-soldier', 'draped', draped))


def main():
    see = '--' in sys.argv; rows = []
    for slug, name, pose in MOVES:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        arm, _, basis = load(slug); n = round(LOOP * FPS); frames = []
        for i in range(n + 1):
            for pb, m in zip(arm.pose.bones, basis): pb.matrix_basis = m
            bpy.context.view_layer.update()
            pose(arm, 0.5 - 0.5 * math.cos(i / n * math.tau)); bpy.context.view_layer.update()
            frames.append([(pb.location.copy(), pb.rotation_quaternion.copy()) for pb in arm.pose.bones])
        if see: rows.append(preview(arm, frames, sys.argv[-1])); continue
        write_clips(bpy.context.scene, arm, {name: frames})
        bpy.ops.object.select_all(action='DESELECT')
        arm.select_set(True)   # the bones alone: the body is in clips.glb
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, slug, 'more-gate.glb'), export_format='GLB', use_selection=True,
                                  export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_yup=True)
    if see:
        from PIL import Image
        sheet = Image.new('RGB', (rows[0].width, sum(r.height for r in rows)))
        for k, r in enumerate(rows): sheet.paste(r, (0, k * r.height))
        sheet.save(sys.argv[-1])


def preview(arm, frames, path):
    """Its middle moment from its side, its front and the game's height, in one row."""
    from PIL import Image
    sc = bpy.context.scene
    sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.1
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 8; sc.cycles.device = 'CPU'; sc.render.resolution_x = sc.render.resolution_y = 300
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.6; row = Image.new('RGB', (1200, 300))
    for pb, (loc, q) in zip(arm.pose.bones, frames[len(frames) // 2]): pb.location = loc; pb.rotation_quaternion = q
    for k, (az, el) in enumerate(((180, 8), (-90, 10), (90, 10), (-60, 50))):
        a, e = math.radians(az), math.radians(el); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
        cam.location = Vector((0, 0, 0.9)) + d * 10; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{path}.tmp.png'; bpy.ops.render.render(write_still=True); row.paste(Image.open(sc.render.filepath).convert('RGB'), (300 * k, 0))
    os.remove(f'{path}.tmp.png')
    return row


if __name__ == '__main__': main()
