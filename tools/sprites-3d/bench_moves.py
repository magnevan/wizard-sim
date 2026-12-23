"""The hurt soldier on the ledge's bench (sim wayside.ts `bench`): one move, `leg`, on the `young-soldier` body.

  $BLENDER --background --python tools/sprites-3d/bench_moves.py [-- <preview.png>]

He sits sideways, along the bench: the parapet in front of it hides whatever hangs down, so his bandaged right leg lies
straight out on the seat, where the game's camera sees it. The left foot is on the ground. He is bent over the leg with both
hands round the thigh above the bandage, head down, rocking a little, LOOP s long. It goes to output/young-soldier/more-bench.glb, which
export.sh adds to the body's other clips. Metres and axes as in pair_moves.py: he faces -Y, his left at +X.
"""
import math, os, sys
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pair_moves import OUT, frame, load, shift, turn
from sergeant_moves import FPS, set_world, solve, write_clips

LOOP = 3.0
SEAT = 0.75   # the hips' height, of what it is standing: as in his `rest`, which was made for the same bench


def limb(arm, side, foot, pole):
    """The leg on `side` with its ankle at `foot` and its knee towards `pole`; the foot keeps its own turn."""
    up, low, ft = (arm.pose.bones[side + n] for n in ('UpLeg', 'Leg', 'Foot'))
    keep = ft.matrix.to_3x3().normalized()
    s, k0, a0 = up.head.copy(), low.head.copy(), ft.head.copy(); a, b = (k0 - s).length, (a0 - k0).length
    v = Vector(foot) - s; d = min(v.length, (a + b) * 0.998); n = v.normalized()
    pole = Vector(pole); pole = (pole - n * pole.dot(n)).normalized()
    c = (a * a + d * d - b * b) / (2 * d); knee = s + n * c + pole * math.sqrt(max(0, a * a - c * c)); ank = s + n * d
    q1 = (k0 - s).rotation_difference(knee - s) @ up.matrix.to_quaternion()
    set_world(arm, up, q1.to_matrix(), s); bpy.context.view_layer.update()
    q2 = (ft.head - low.head).rotation_difference(ank - knee) @ low.matrix.to_quaternion()
    set_world(arm, low, q2.to_matrix(), low.head.copy()); set_world(arm, ft, keep, ft.head.copy())


def pose(arm, u):
    """At u of the rocking, 0 to 1."""
    b = arm.pose.bones
    ground = b['LeftFoot'].head.z
    shift(arm, (0, 0, (SEAT - 1) * b['Hips'].head.z))
    turn(arm, 'Hips', 'X', -14)
    turn(arm, 'Spine02', 'X', 22 + 5 * u); turn(arm, 'neck', 'X', 10 + 3 * u); turn(arm, 'Head', 'Z', 24)
    hip = b['RightUpLeg'].head.copy()
    limb(arm, 'Right', hip + Vector((-0.02, -2, -0.03)), (0, 0, 1)); turn(arm, 'RightFoot', 'X', -72)
    limb(arm, 'Left', (0.36, -0.2, ground), (0.75, -0.6, 0.5)); turn(arm, 'LeftFoot', 'Z', 35)
    knee, ankle = b['RightLeg'].head.copy(), b['RightFoot'].head.copy(); thigh = knee.lerp(hip, 0.35)
    solve(arm, 'Right', frame((0.35, -0.75, -0.55), (0.5, 0.6, -0.5)), thigh + Vector((-0.11, 0.03, 0.08)), 1)
    solve(arm, 'Left', frame((-0.6, -0.55, -0.55), (-0.3, 0.8, -0.4)), thigh + Vector((0.12, 0.0, 0.08)), 1)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arm, mesh, basis = load('young-soldier')
    n = round(LOOP * FPS); frames = []
    for i in range(n + 1):
        for pb, m in zip(arm.pose.bones, basis): pb.matrix_basis = m
        bpy.context.view_layer.update()
        pose(arm, 0.5 - 0.5 * math.cos(i / n * math.tau)); bpy.context.view_layer.update()
        frames.append([(pb.location.copy(), pb.rotation_quaternion.copy()) for pb in arm.pose.bones])
        if '--' in sys.argv: preview(sys.argv[-1]); return   # one still is enough
    write_clips(bpy.context.scene, arm, {'leg': frames})
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)   # the bones alone: the body is in clips.glb
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'young-soldier', 'more-bench.glb'), export_format='GLB', use_selection=True,
                              export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_yup=True)


def preview(path, look='bench'):
    """From the game's camera, lower on that side, and his front and other side, in one strip."""
    from PIL import Image
    sc = bpy.context.scene
    look = os.path.join(OUT, '../../../game/content/assets/models', f'young-soldier~{look}.jpg')
    for m in bpy.data.materials:
        for n in m.node_tree.nodes if m.node_tree else ():
            if n.type == 'TEX_IMAGE' and n.outputs['Color'].links and n.outputs['Color'].links[0].to_socket.name == 'Base Color': n.image = bpy.data.images.load(os.path.abspath(look))
    sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.1
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 8; sc.cycles.device = 'CPU'; sc.render.resolution_x = sc.render.resolution_y = 420
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    if look == 'bench': bpy.ops.mesh.primitive_cube_add(size=1, location=(-0.05, -0.35, 0.13)); bpy.context.object.scale = (0.4, 1.3, 0.26)   # about the seat
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.8; shots = []
    for k, (az, el) in enumerate(((0, 50), (0, 12), (-90, 25), (180, 25))):
        a, e = math.radians(az), math.radians(el); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
        cam.location = Vector((0, -0.3, 0.5)) + d * 10; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{path}.{k}.png'; bpy.ops.render.render(write_still=True); shots.append(Image.open(sc.render.filepath).convert('RGB'))
    strip = Image.new('RGB', (420 * len(shots), 420))
    for k, s in enumerate(shots): strip.paste(s, (420 * k, 0)); os.remove(f'{path}.{k}.png')
    strip.save(path)


if __name__ == '__main__': main()
