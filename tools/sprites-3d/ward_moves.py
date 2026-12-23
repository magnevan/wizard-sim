"""The hurt guard at the main gate (sim gate-fight.ts): one move, `ward`, on the `young-soldier` body.

  $BLENDER --background --python tools/sprites-3d/ward_moves.py [-- <preview.png>]

He is down on his left knee, his left hand on the ground behind him, and keeps his right arm, the one towards the camera,
up over his head against the goblin beating at him. A blow lands on the arm at HIT s of each LOOP (the goblin's `attack2` in time with it), drives
it down onto his head and rocks him back; then the arm comes up again. It goes to output/young-soldier/more-ward.glb,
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
    ground = b['RightFoot'].head.z
    thigh, shin = (b['LeftLeg'].head - b['LeftUpLeg'].head).length, (b['LeftFoot'].head - b['LeftLeg'].head).length
    shift(arm, (0, 0, thigh * 0.98 + 0.05 - 0.03 * u - b['LeftUpLeg'].head.z))
    turn(arm, 'Hips', 'X', -6 - 5 * u); turn(arm, 'Hips', 'Z', 14)
    turn(arm, 'Spine02', 'X', -4 + 12 * u); turn(arm, 'neck', 'X', 2 + 16 * u); turn(arm, 'Head', 'X', -10 + 14 * u); turn(arm, 'Head', 'Z', -10 * u)
    hip = b['LeftUpLeg'].head.copy()
    limb(arm, 'Left', (hip.x + 0.03, hip.y + shin * 0.98, 0.07), (0, -0.35, -1)); turn(arm, 'LeftFoot', 'X', 58)
    front = b['RightUpLeg'].head.copy()
    limb(arm, 'Right', (front.x - 0.07, front.y - thigh * 1.05, ground), (-0.25, -1, 0.6))
    s, r = b['RightArm'].head.copy(), b['LeftArm'].head.copy()
    # the forearm across over his brow, its outside to the blow
    solve(arm, 'Right', frame((0.75, -0.35, 0.5 - 0.35 * u), (0.1, -0.7, -0.7)), s + Vector((0.12, -0.27 + 0.05 * u, 0.42 - 0.17 * u)), 1)
    solve(arm, 'Left', frame((0.25, 0.35, -0.9), (0.2, -0.9, -0.3)), Vector((r.x + 0.17, r.y + 0.2, 0.05)), 1)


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
