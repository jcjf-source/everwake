"""
Bakes the sculpted Thorn-keeper (Models/thornKeeper/thorn-keeper-idle.glb: one rigged,
textured mesh that already carries its club and bark shield, with an idle animation)
down to what Everwake's figures are: one small static mesh of flat-coloured triangles.

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_thorn_keeper.py -- [--preview dir]

It stands the rig at one frame of its idle, decimates it, reads every face's colour,
roughness and metalness from the source textures, gathers the colours into a small
palette, marks the pale green of the fissures as glowing, and writes
tools/blender/baked/thornKeeper.json in Everwake coordinates (x forward, y up, feet at
y = 0). build_models.py reads that file in place of its scripted Thorn-keeper, so run it
afterwards to rebuild the pack. The steps are bake_iron_keeper.py's; only the dials and
the source differ.

The source is large and is not needed to build the pack: only the baked file is.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402

SRC_DIR = os.path.join(bake.ROOT, "Models", "thornKeeper")
OUT_PATH = os.path.join(bake.ROOT, "tools", "blender", "baked", "thornKeeper.json")

# ---- the dials -------------------------------------------------------------
HEIGHT = 0.84          # the top of the hood, in Everwake model units (before MODEL_SCALE)
TRIS = {"body": 3400}
PALETTE = 26           # flat colours (one material each in the pack)
# The moss is dark in the game's light, as the Iron-keeper's plate was.
# Each colour is raised (c ** GAMMA * GAIN, on the stored 0..1 value) and the metalness scaled.
COLOUR_GAMMA = 0.85
COLOUR_GAIN = 1.2
METAL_SCALE = 0.0      # moss, stone and bark: nothing here is metal
# Which frame of the idle to stand it at (the rest pose holds the arms straight out).
FRAME = 1
# The idle holds the shield far out to the left, past the edge of a hex: the left arm is swung
# about its shoulder by these angles (degrees, about the source X, Y and Z axes, in that order)
# to bring the shield round before the left side.
LEFT_ARM_TURN = (0.0, 0.0, -60.0)
# Source space is Blender's (Z up). The bake wants the figure facing -Y: turn it by this much.
YAW = math.radians(0)
# A palette colour this pale and this green (after the lift) is the light in the fissures:
# it glows by GLOW, in GLOW_COLOUR (the thin lines wash out pale when read a face at a time).
GLOW = 0.7
GLOW_COLOUR = (190, 240, 150)


def glow_of(rgb):
    """(glow, colour) for a palette colour (0..255) that is the fissures' pale yellow-green, or None."""
    r, g, b = rgb
    return (GLOW, GLOW_COLOUR) if g >= 195 and g - b >= 36 and g > r else None


def turn(arm, pb, degrees):
    """Turn a pose bone about its head, by angles about the world axes."""
    world = arm.matrix_world
    head = world @ pb.head
    rot = Matrix.Identity(4)
    for axis, deg in zip("XYZ", degrees):
        rot = Matrix.Rotation(math.radians(deg), 4, axis) @ rot
    pb.matrix = world.inverted() @ Matrix.Translation(head) @ rot @ Matrix.Translation(-head) @ world @ pb.matrix
    bpy.context.view_layer.update()


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objs = bake.import_glb("thorn-keeper-idle.glb", SRC_DIR)
    arm = next(o for o in objs if o.type == 'ARMATURE')
    body = next(o for o in objs if o.type == 'MESH' and o.parent == arm)
    for o in objs:
        if o is not arm and o is not body:
            bpy.data.objects.remove(o)
    bpy.context.scene.frame_set(FRAME)
    bpy.context.view_layer.update()
    # Keep that frame as a plain pose, so the arm can be turned without the animation undoing it.
    held = [(pb, pb.matrix_basis.copy()) for pb in arm.pose.bones]
    arm.animation_data_clear()
    for pb, basis in held:
        pb.matrix_basis = basis
    bpy.context.view_layer.update()
    turn(arm, arm.pose.bones["LeftArm"], LEFT_ARM_TURN)
    me = bake.world_mesh(body, evaluated=True)
    me.transform(Matrix.Rotation(YAW, 4, 'Z'))
    zs = [v.co.z for v in me.vertices]
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    floor = min(zs)
    print(f"  frame {FRAME}: x {min(xs):+.3f}..{max(xs):+.3f}  y {min(ys):+.3f}..{max(ys):+.3f}  z {floor:+.3f}..{max(zs):+.3f}")
    base, mr = bake.material_images(body)
    parts = [("body", me, bake.Source(me, bake.pixels(base), bake.pixels(mr)))]
    bake.finish(parts, TRIS, floor, max(zs) - floor, HEIGHT, OUT_PATH,
                "Models/thornKeeper, baked by tools/blender/bake_thorn_keeper.py", "thornkeeper",
                palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE,
                glow_of=glow_of)


if __name__ == "__main__":
    main()
