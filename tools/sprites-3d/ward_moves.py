"""The hurt guard at the main gate (sim gate-fight.ts): one move, `ward`, on the `young-soldier` body.

  $BLENDER --background --python tools/sprites-3d/ward_moves.py [-- <preview.png>]

He has been knocked down: he sits on the ground, thrown back on his left hand, his feet to the goblin that stands over him, and
keeps his right arm, the one towards the camera, up over his face. On one knee he was as tall as the goblin, and a new player
took the two for partners in a fight. A blow lands on the arm at HIT s of each LOOP (the goblin's `attack2` in time with it), drives
it down onto his face and him further back; then the arm comes up again. It goes to output/young-soldier/more-ward.glb,
which export.sh adds to the body's other clips. Metres and axes as in pair_moves.py: he faces -Y, his left at +X.
"""
import os, sys
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bench_moves import limb, preview
from pair_moves import OUT, frame, load, shift, turn
from sergeant_moves import FPS, solve, write_clips

LOOP, HIT = 1.25, 0.54   # s: view3d/gate-fight.ts BEAT
DROP, BACK = 0.06, 0.32   # s the blow takes to drive the arm down, and to come up again after


def struck(t):
    """How far down the blow has him at t, 0 to 1."""
    if t < HIT: return 0
    if t < HIT + DROP: return (t - HIT) / DROP
    u = min(1, (t - HIT - DROP) / BACK)
    return 1 - u * u * (3 - 2 * u)


def pose(arm, u):
    b = arm.pose.bones
    shift(arm, (0, 0, 0.09 - b['Hips'].head.z))
    turn(arm, 'Hips', 'X', -46 - 8 * u); turn(arm, 'Hips', 'Z', 10)
    turn(arm, 'Spine02', 'X', 8 - 10 * u); turn(arm, 'neck', 'X', 12 - 6 * u); turn(arm, 'Head', 'X', 14 - 16 * u); turn(arm, 'Head', 'Z', -14 * u)
    for side, out, far in (('Right', -0.12, 0.42), ('Left', 0.15, 0.62 + 0.08 * u)):   # one knee drawn up, the other leg pushing him away
        hip = b[side + 'UpLeg'].head.copy()
        limb(arm, side, (hip.x + out, hip.y - far, 0.12), (0.5 * out, -0.3, 1)); turn(arm, side + 'Foot', 'X', 30)
    s, r = b['RightArm'].head.copy(), b['LeftArm'].head.copy()
    # the forearm across over his face, its outside to the blow
    solve(arm, 'Right', frame((0.75, -0.25, 0.6 - 0.35 * u), (0.1, -0.7, -0.7)), s + Vector((0.1, -0.38 + 0.18 * u, 0.42 - 0.2 * u)), 1)
    solve(arm, 'Left', frame((0.35, 0.45, -0.8), (0.2, -0.9, -0.3)), Vector((r.x + 0.2, r.y + 0.12, 0.09)), 1)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arm, mesh, basis = load('young-soldier')
    frames = []
    for i in range(round(LOOP * FPS) + 1):
        for pb, m in zip(arm.pose.bones, basis): pb.matrix_basis = m
        bpy.context.view_layer.update()
        pose(arm, float(os.environ['WARD_AT']) if 'WARD_AT' in os.environ else struck(i / FPS)); bpy.context.view_layer.update()
        frames.append([(pb.location.copy(), pb.rotation_quaternion.copy()) for pb in arm.pose.bones])
        if '--' in sys.argv: preview(sys.argv[-1], 'gate'); return   # one still is enough
    write_clips(bpy.context.scene, arm, {'ward': frames})
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)   # the bones alone: the body is in clips.glb
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'young-soldier', 'more-ward.glb'), export_format='GLB', use_selection=True,
                              export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_yup=True)


if __name__ == '__main__': main()
