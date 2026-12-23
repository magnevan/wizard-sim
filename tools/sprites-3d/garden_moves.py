"""The garden walk's two (docs/decisions/code/2026-12-23-goblins-in-the-garden.md): moves no clip has, posed here.

  $BLENDER --background --python tools/sprites-3d/garden_moves.py [-- <preview.png> [gardener|goblin]]

`point`, on the `groundskeeper` body: the gardener has been knocked down and sits up on the ground, legs out in front, propped on the
right hand behind, the left arm out after the goblins, shaking the finger once each LOOP s. Side-on to the game's camera, facing the way they went.

`lug`, on the `raider-goggles` body: a goblin runs under a lantern nearly its own size, hugged upright before its chest with both arms,
its face turned to the game's camera beside it.
LUG s long, played once and never looped: view3d/garden.ts knows from sim garden.ts when each part comes. Its steps are short and quick; at
TRIP it catches a foot and all but goes down under the load, gets it up again, and at DIVE throws itself forward into the bushes.
The lantern is a prop (props.py `lantern`), and the hands are put where it hangs.

They go to output/<slug>/more-garden.glb, which export.sh adds to the body's other clips. Metres and axes as in pair_moves.py: facing -Y, left at +X.
"""
import math, os, sys
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import props
from bench_moves import limb
from pair_moves import OUT, frame, load, shift, turn
from sergeant_moves import FPS, solve, write_clips

LOOP = 2.4
START = {'raider-goggles': 'sprint'}   # it has no idle


def ease(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)


def point(arm, t):
    """At t s of the loop: the finger goes out, shakes twice, and sinks a little while they get their breath."""
    b = arm.pose.bones
    out = 0.75 + 0.25 * math.cos(t / LOOP * math.tau); shake = math.sin(t * 13) * ease((t - 0.1) * 6) * (1 - ease((t - 0.8) * 5))
    breath = 0.5 - 0.5 * math.cos(t / LOOP * math.tau)
    shift(arm, (0, 0, 0.1 - b['Hips'].head.z))
    turn(arm, 'Hips', 'X', -34); turn(arm, 'Spine02', 'X', 4 + 5 * out); turn(arm, 'Spine02', 'Z', -16); turn(arm, 'neck', 'X', 4 + 2 * breath); turn(arm, 'Head', 'X', -10); turn(arm, 'Head', 'Z', -4)
    hip = {s: b[s + 'UpLeg'].head.copy() for s in ('Left', 'Right')}
    limb(arm, 'Right', (hip['Right'].x - 0.1, hip['Right'].y - 0.44, 0.09), (-0.2, -0.3, 1)); turn(arm, 'RightFoot', 'X', -8)
    limb(arm, 'Left', (hip['Left'].x + 0.1, hip['Left'].y - 0.74, 0.1), (0.3, -0.2, 1)); turn(arm, 'LeftFoot', 'X', -52)
    s, l = b['RightArm'].head.copy(), b['LeftArm'].head.copy()
    # the far arm points, along the trail and clear of the legs as the camera sees them; the near one props
    solve(arm, 'Left', frame((0.6, -1, 0.5 + 0.35 * shake), (0, 0.1, 1)), l + Vector((0.5, -0.8 * out, 0.4 + 0.2 * out + 0.12 * shake)), 1)
    solve(arm, 'Right', frame((-0.35, 0.5, -0.8), (-0.2, -0.9, -0.3)), Vector((s.x - 0.16, s.y + 0.26, 0.08)), 1)


LUG, TRIP, DIVE = 2.7, 1.1, 2.4   # s: sim garden.ts GARDEN
STEP = 0.17   # s a step takes
UNITS = 1.98   # the prop's units to a metre of this body


def lean(t):
    """How far the load has it over: 0 running, 1 all but down (t in s)."""
    u = (t - TRIP) / 0.75
    return 0 if not 0 < u < 1 else math.sin(math.pi * min(1, u ** 0.7))


def lug(arm, t):
    b, down, dive = arm.pose.bones, lean(t), ease((t - DIVE) / 0.3)
    ph = t / STEP * math.pi; sway = math.sin(ph)
    ground, h = b['LeftFoot'].head.z, b['Hips'].head.z
    shift(arm, (0.05 * sway, 0, -0.13 * h - 0.2 * h * down - 0.35 * h * dive + 0.03 * abs(math.cos(ph))))
    turn(arm, 'Hips', 'X', 2 + 28 * down + 58 * dive); turn(arm, 'Hips', 'Y', 9 * sway - 13 * down)
    turn(arm, 'Spine02', 'X', -7 + 16 * down); turn(arm, 'Spine02', 'Y', -7 * sway + 4)
    # the head up, and a look back over its free shoulder before the trip
    back = ease((t - 0.35) / 0.2) * (1 - ease((t - 0.95) / 0.2))
    turn(arm, 'Head', 'X', -4 - 24 * down - 40 * dive); turn(arm, 'Head', 'Z', -42 - 34 * back)
    for k, side in enumerate(('Left', 'Right')):
        p = ph + k * math.pi; hip = b[side + 'UpLeg'].head.copy(); out = 1 if side == 'Left' else -1
        reach, lift = -0.24 * math.cos(p), max(0, math.sin(p)) * 0.17
        if down and side == 'Right': reach, lift = reach * (1 - down) + 0.3 * down, lift * (1 - down) + 0.26 * down   # the caught foot trails, up behind it
        if down and side == 'Left': reach = reach * (1 - down) - 0.26 * down; lift *= 1 - down
        limb(arm, side, (hip.x + out * (0.05 + 0.08 * down), hip.y + reach, max(ground, ground + lift + 0.3 * dive)), (0.35 * out, -1, 0.15)); turn(arm, side + 'Foot', 'X', 25 * math.sin(p))
    at = load_at(arm)
    mid, up = at @ Vector((0, 0, 0.42)), at.to_3x3().col[2].normalized()
    solve(arm, 'Left', frame(Vector((-0.2, -0.9, 0.3)), (0, 0.2, 1)), mid - up * 0.26 + Vector((0.1, -0.1, 0)), 1)    # one hand low round its far side
    solve(arm, 'Right', frame(Vector((0.75, -0.4, 0.5)), (0, -1, 0.2)), mid + up * 0.02 + Vector((-0.13, -0.08, 0)), 1)   # the other higher, round the near one


def load_at(arm):
    """Where the lantern is: before the chest as props.py `lantern_at` hangs it from the upper back."""
    pb, bones = arm.pose.bones['Spine02'], arm.data.bones
    head, x = bones['Spine02'].head_local, (bones['Spine02'].head_local - bones['Spine02'].parent.head_local).normalized()
    fwd = Vector((0, -1, 0)); f = Matrix((x, (fwd - x * fwd.dot(x)).normalized().cross(x), (fwd - x * fwd.dot(x)).normalized())).transposed().to_4x4(); f.translation = head   # render.py's frame for a prop
    return pb.matrix @ bones['Spine02'].matrix_local.inverted() @ f @ Matrix.Scale(1 / UNITS, 4) @ props.lantern_at()


def make(slug, move, fn, seconds):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arm, mesh, basis = load(slug, START.get(slug, 'idle')); frames, marks = [], []
    for i in range(round(seconds * FPS) + 1):
        for pb, m in zip(arm.pose.bones, basis): pb.matrix_basis = m
        bpy.context.view_layer.update(); fn(arm, i / FPS); bpy.context.view_layer.update()
        frames.append([(pb.location.copy(), pb.rotation_quaternion.copy()) for pb in arm.pose.bones])
    return arm, mesh, basis, frames


def export(slug, move, fn, seconds):
    arm, _, _, frames = make(slug, move, fn, seconds)
    write_clips(bpy.context.scene, arm, {move: frames})
    bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, slug, 'more-garden.glb'), export_format='GLB', use_selection=True,
                              export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_yup=True)


def preview(path, slug, fn, times, size):
    """A row of moments side-on from the game's height, and under it the same from in front."""
    from PIL import Image
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arm, mesh, basis = load(slug, START.get(slug, 'idle')); sc = bpy.context.scene
    lantern = None
    if fn is lug:
        bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, '../../../game/content/assets/garden/lantern.glb'))
        lantern = [o for o in bpy.context.selected_objects if o.type == 'MESH']
    sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.1
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 6; sc.cycles.device = 'CPU'; sc.render.resolution_x = sc.render.resolution_y = 300
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = size; sheet = Image.new('RGB', (300 * len(times), 600))
    for i, t in enumerate(times):
        for pb, m in zip(arm.pose.bones, basis): pb.matrix_basis = m
        bpy.context.view_layer.update(); fn(arm, t); bpy.context.view_layer.update()
        if lantern:
            for o in lantern: o.matrix_world = load_at(arm)
        for row, (az, el) in enumerate(((180, 46), (-90, 20))):
            a, e = math.radians(az), math.radians(el); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
            cam.location = Vector((0, -0.1, size * 0.33)) + d * 10; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = f'{path}.t.png'; bpy.ops.render.render(write_still=True)
            sheet.paste(Image.open(f'{path}.t.png').convert('RGB'), (300 * i, 300 * row))
    os.remove(f'{path}.t.png'); sheet.save(path)



if __name__ == '__main__':
    if '--' in sys.argv:
        path, who = sys.argv[sys.argv.index('--') + 1:][:2]
        if who == 'gardener': preview(path, 'groundskeeper', point, (0, 0.4, 1.2), 1.9)
        else: preview(path, 'raider-goggles', lug, (0, 0.17, 0.6, 1.3, 1.5, 1.7, 2.1, 2.6), 1.55)
    else:
        export('groundskeeper', 'point', point, LOOP); export('raider-goggles', 'lug', lug, LUG)
