"""A sheet of an exported character holding its prop, drawn on the CPU, for judging the grip in a cloud session
(render.py --inspect needs a graphics context). About ten seconds for eight pictures.

  /tmp/bvenv/bin/python tools/sprites-3d/held_shot.py <model.glb> <sheet.jpg> <prop> [--hand RightHand] [shot ...]

A shot is <clip>:<seconds>:<bearing>:<height>:<width>[:hand], angles in degrees, the width in metres; with `:hand` the
picture is centred on the hand. A prop is named as in props.py; a wrong name lists the model's own. Example:
  chieftain.glb sheet.jpg maul walk:.2:-50:35:6 attack0:1.17:180:20:7 walk:.2:180:10:1.8:hand
"""
import argparse, json, math, os, struct, tempfile
import bpy
from mathutils import Matrix, Quaternion, Vector
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument("glb"); ap.add_argument("sheet"); ap.add_argument("prop")
ap.add_argument("shots", nargs="*")
ap.add_argument("--hand", default="RightHand")
SIZE = 440
DEFAULT = ["walk:.2:-50:35:6", "walk:.2:130:35:6", "attack0:0.9:-140:35:7", "attack0:1.17:180:20:7",
           "walk:.2:-90:10:1.8:hand", "walk:.2:180:10:1.8:hand", "walk:.2:-45:50:1.8:hand", "attack0:1.17:-140:30:1.8:hand"]


def rest_places(glb, hand, prop):
    """Where each piece of the prop sits relative to the armature at rest. Blender's importer puts a prop that hangs from a bone in
    the wrong place, so this reads the file itself: the bind pose, then everything under the prop's `carrier`."""
    data = open(glb, "rb").read()
    n = struct.unpack("<I", data[12:16])[0]
    j, blob = json.loads(data[20:20 + n]), data[20 + n + 8:]
    nodes = j["nodes"]
    index = {x.get("name"): i for i, x in enumerate(nodes)}

    def local(x):
        q = x.get("rotation", [0, 0, 0, 1])
        return Matrix.LocRotScale(Vector(x.get("translation", (0, 0, 0))), Quaternion((q[3], *q[:3])),
                                  Vector(x.get("scale", (1, 1, 1))))

    skin = j["skins"][0]
    acc = j["accessors"][skin["inverseBindMatrices"]]
    view = j["bufferViews"][acc["bufferView"]]
    at = view.get("byteOffset", 0) + acc.get("byteOffset", 0) + 64 * skin["joints"].index(index[hand])
    f = struct.unpack_from("<16f", blob, at)
    bind = Matrix([f[i::4] for i in range(4)]).inverted()
    up = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))    # glTF's y up to Blender's z up
    if f"{prop} carrier" not in index:
        raise SystemExit(f"no such prop; this model has: {', '.join(n[:-8] for n in index if n and n.endswith(' carrier'))}")
    out = {}

    def walk(x, m):
        m = m @ local(x)
        if "mesh" in x: out[x["name"]] = up @ m @ up.inverted()
        for c in x.get("children", []): walk(nodes[c], m)

    walk(nodes[index[f"{prop} carrier"]], bind)
    return out


def main():
    a = ap.parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=a.glb)
    sc = bpy.context.scene
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    for o in list(bpy.data.objects):
        if o.name.startswith("Icosphere"): bpy.data.objects.remove(o)    # the importer's bone shape
    rest = {bpy.data.objects[name]: m for name, m in rest_places(a.glb, a.hand, a.prop).items()}
    for o in rest: o.parent = None

    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes["Background"].inputs
    bg[0].default_value = (1, 1, 1, 1); bg[1].default_value = 0.9
    sc.render.engine = "CYCLES"; sc.cycles.samples = 6
    sc.render.resolution_x = sc.render.resolution_y = SIZE
    sc.view_settings.view_transform = "Standard"
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    cam.data.type = "ORTHO"; sc.collection.objects.link(cam); sc.camera = cam

    shots = a.shots or DEFAULT
    cols = min(4, len(shots))
    sheet = Image.new("RGB", (cols * SIZE, -(-len(shots) // cols) * SIZE))
    with tempfile.TemporaryDirectory() as tmp:
        for n, s in enumerate(shots):
            clip, t, bearing, height, width, *close = s.split(":")
            for tr in arm.animation_data.nla_tracks: tr.mute = True
            act = next(x for x in bpy.data.actions if x.name.startswith(clip))
            arm.animation_data.action = act
            if act.slots: arm.animation_data.action_slot = act.slots[0]
            sc.frame_set(round(float(t) * sc.render.fps))
            bone = arm.pose.bones[a.hand]
            moved = arm.matrix_world @ bone.matrix @ bone.bone.matrix_local.inverted() @ arm.matrix_world.inverted()
            for o, m in rest.items(): o.matrix_world = moved @ m
            at = arm.matrix_world @ (bone.head if close else arm.pose.bones["Hips"].head)
            if not close: at = at + Vector((0, 0, 0.4))
            b, h = math.radians(float(bearing)), math.radians(float(height))
            d = Vector((math.cos(b) * math.cos(h), math.sin(b) * math.cos(h), math.sin(h)))
            cam.location = at + d * 20
            cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
            cam.data.ortho_scale = float(width)
            sc.render.filepath = os.path.join(tmp, f"{n}.png")
            bpy.ops.render.render(write_still=True)
            with Image.open(sc.render.filepath) as im:
                sheet.paste(im.convert("RGB"), (n % cols * SIZE, n // cols * SIZE))
    sheet.save(a.sheet, quality=90)


main()
