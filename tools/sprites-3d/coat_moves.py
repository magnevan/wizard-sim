"""The old soldier beating at the burning straw with his coat (sim yard-fire.ts): two moves on the `old-soldier` body.

  $BLENDER --background --python tools/sprites-3d/coat_moves.py [-- <preview.png>]

`beat`: the coat held by its shoulders in both fists, flung up over his head and brought down in front of him, LOOP s long and
the same at its end as at its start. `point`: his right arm straight out ahead, the left hanging with the coat in it. The coat is
the game's own cloth, hung from the two hands (view3d/coat.ts), so only the hands' paths are here. They go to
output/old-soldier/more-coat.glb, which export.sh adds to the body's other clips. Metres and axes as in pair_moves.py: he
faces -Y, his left at +X.
"""
import math, os, sys
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pair_moves import OUT, frame, leg, load, shift, turn
from sergeant_moves import FPS, solve, write_clips

LOOP = 1.25
# s, the fists' middle (ahead, up), the way they reach (ahead, up), back bend, hips down, hips ahead. Between keys it eases; the blow (0.42 to 0.62) lands at speed.
BEAT = [(0.0, 0.20, 1.72, 0.25, 1.0, -8, 0.02, -0.02), (0.30, 0.02, 1.80, -0.25, 1.0, -16, 0.03, -0.05), (0.42, 0.16, 1.78, 0.1, 1.0, -10, 0.03, -0.02),
        (0.62, 0.62, 0.72, 0.9, -0.5, 40, 0.13, 0.05), (0.75, 0.58, 0.68, 0.85, -0.55, 42, 0.14, 0.05), (1.0, 0.50, 1.20, 1.0, 0.3, 14, 0.07, 0.02), (LOOP, 0.20, 1.72, 0.25, 1.0, -8, 0.02, -0.02)]
FAST = 0.42   # the key the blow starts from: it gathers speed all the way down
APART = 0.23  # each fist from his middle line


def at(t):
    k = next((i for i in range(len(BEAT) - 1) if t < BEAT[i + 1][0]), len(BEAT) - 2); a, b = BEAT[k], BEAT[k + 1]
    u = (t - a[0]) / (b[0] - a[0]); e = u * u if a[0] == FAST else u * u * (3 - 2 * u)
    return [p + (q - p) * e for p, q in zip(a[1:], b[1:])]


def beat(arm, t):
    ahead, up, dy, dz, bend, down, lead = at(t); b = arm.pose.bones
    feet = {s: b[s + 'Foot'].head.copy() for s in ('Left', 'Right')}
    shift(arm, (0, -lead, -down))
    for bone, part in (('Spine02', 0.6), ('Spine01', 0.4)): turn(arm, bone, 'X', bend * part)
    turn(arm, 'Head', 'X', -bend * 0.35)
    leg(arm, 'Left', feet['Left'] + Vector((0.05, -0.22, 0))); leg(arm, 'Right', feet['Right'] + Vector((-0.06, 0.12, 0)))
    for side, s in (('Left', 1), ('Right', -1)): solve(arm, side, frame((0, -dy, dz), (0, -dz, -dy) if s < 0 else (0, dz, dy)), Vector((s * APART, -ahead, up)), 1)


def point(arm, t):
    u = 0.5 - 0.5 * math.cos(t / LOOP * math.tau); b = arm.pose.bones
    shoulder = b['RightArm'].head.copy()
    turn(arm, 'Spine01', 'Z', 10); turn(arm, 'Head', 'Z', -8)
    solve(arm, 'Right', frame((0.04, -1, 0.06), (0, 0, -1)), shoulder + Vector((-0.02, -0.62, 0.04 + 0.012 * u)), 1)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arm, _, basis = load('old-soldier')
    see = '--' in sys.argv; made = {}
    for name, pose in (('beat', beat), ('point', point)):
        n = round(LOOP * FPS); frames = made[name] = []
        for i in range(n + 1):
            for pb, m in zip(arm.pose.bones, basis): pb.matrix_basis = m
            bpy.context.view_layer.update()
            pose(arm, i / n * LOOP); bpy.context.view_layer.update()
            frames.append([(pb.location.copy(), pb.rotation_quaternion.copy()) for pb in arm.pose.bones])
    if see: preview(arm, made, sys.argv[-1]); return
    write_clips(bpy.context.scene, arm, made)
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)   # the bones alone: the body is in clips.glb
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'old-soldier', 'more-coat.glb'), export_format='GLB', use_selection=True,
                              export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_yup=True)


def preview(arm, made, path):
    """Five moments of the blow and one of the pointing, from his side and from the front, in one sheet."""
    from PIL import Image
    sc = bpy.context.scene
    sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.1
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 8; sc.cycles.device = 'CPU'; sc.render.resolution_x = sc.render.resolution_y = 300
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.5
    moments = [('beat', t) for t in (0, 0.3, 0.5, 0.62, 1.0)] + [('point', 0)]; sheet = Image.new('RGB', (300 * len(moments), 600))
    for k, (name, t) in enumerate(moments):
        for pb, (loc, q) in zip(arm.pose.bones, made[name][round(t * FPS)]): pb.location = loc; pb.rotation_quaternion = q
        for r, (az, el) in enumerate(((180, 10), (-60, 35))):
            a, e = math.radians(az), math.radians(el); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
            cam.location = Vector((0, -0.2, 1)) + d * 10; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = f'{path}.tmp.png'; bpy.ops.render.render(write_still=True); sheet.paste(Image.open(sc.render.filepath).convert('RGB'), (300 * k, 300 * r))
    os.remove(f'{path}.tmp.png'); sheet.save(path)


if __name__ == '__main__': main()
