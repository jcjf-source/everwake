"""
Bakes the sculpted Skeleton warrior (Models/skeleton/skeleton-warrior.glb: one static,
textured mesh that already holds its sword and its shield) down to what Everwake's
figures are: one small static mesh of flat-coloured triangles.

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_skeleton.py -- [--preview dir]

It thins the sculpt (nearly two million triangles) to something that can be read,
turns it to face the way the figures do, stands it on the hex's centre, wraps it in one
clean skin (it is many loose shells, which will not decimate far), decimates that,
reads every face's colour, roughness and metalness from the source textures, gathers
the colours into a small palette, and writes tools/blender/baked/skeleton.json in
Everwake coordinates (x forward, y up, feet at y = 0). build_models.py reads that file
in place of its scripted skeleton, so run it afterwards to rebuild the pack. The steps
are bake_iron_keeper.py's; only the dials and the source differ.

The source is large and is not needed to build the pack: only the baked file is.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402

SRC_DIR = os.path.join(bake.ROOT, "Models", "skeleton")
OUT_PATH = os.path.join(bake.ROOT, "tools", "blender", "baked", "skeleton.json")

# ---- the dials -------------------------------------------------------------
HEIGHT = 0.70          # the top of the helm, in Everwake model units (before MODEL_SCALE)
THIN = 220000          # the sculpt is thinned to this many triangles before anything else
# The sculpt is many loose and tangled shells, which will not decimate far (it stops near 27,000
# triangles): it is first wrapped in one clean skin of this fineness, in source units (the figure
# is about 1.9 tall). The colours are still read from the sculpt itself. Coarser, and the ribs
# and the fingers run together.
SKIN = 0.007
TRIS = {"body": 3600}
PALETTE = 24           # flat colours (one material each in the pack)
# Each colour is raised (c ** GAMMA * GAIN, on the stored 0..1 value) and the metalness scaled.
COLOUR_GAMMA = 0.9
COLOUR_GAIN = 1.25      # the iron and the leather are dark in the game's light
METAL_SCALE = 0.4
# Source space is Blender's (Z up). The bake wants the figure facing -Y: turn it by this much.
YAW = math.radians(0)
# The figure is stood over the middle of its feet, not of its whole width: the sword reaches
# further out than the shield. What lies below this share of its height is taken for the feet.
FEET = 0.08


def skinned(me):
    """One closed skin round a mesh (a voxel remesh), as a new mesh."""
    obj = bpy.data.objects.new("skin", me.copy())
    bpy.context.scene.collection.objects.link(obj)
    mod = obj.modifiers.new("skin", "REMESH")
    mod.mode = 'VOXEL'
    mod.voxel_size = SKIN
    bpy.context.view_layer.update()
    out = bake.world_mesh(obj, evaluated=True)
    bpy.data.objects.remove(obj)
    return out


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    body = max((o for o in bake.import_glb("skeleton-warrior.glb", SRC_DIR) if o.type == 'MESH'), key=lambda o: len(o.data.polygons))
    mod = body.modifiers.new("thin", "DECIMATE")
    mod.ratio = min(1.0, THIN / max(1, len(body.data.polygons)))
    bpy.context.view_layer.update()
    me = bake.world_mesh(body, evaluated=True)
    me.transform(Matrix.Rotation(YAW, 4, 'Z'))
    zs = [v.co.z for v in me.vertices]
    floor, top = min(zs), max(zs)
    feet = [v.co for v in me.vertices if v.co.z < floor + FEET * (top - floor)]
    cx = (min(p.x for p in feet) + max(p.x for p in feet)) / 2.0
    cy = (min(p.y for p in feet) + max(p.y for p in feet)) / 2.0
    me.transform(Matrix.Translation((-cx, -cy, 0.0)))
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    print(f"  thinned to {len(me.polygons)} faces: x {min(xs):+.3f}..{max(xs):+.3f}  y {min(ys):+.3f}..{max(ys):+.3f}  z {floor:+.3f}..{top:+.3f}")
    base, mr = bake.material_images(body)
    parts = [("body", skinned(me), bake.Source(me, bake.pixels(base), bake.pixels(mr)))]
    bake.finish(parts, TRIS, floor, top - floor, HEIGHT, OUT_PATH,
                "Models/skeleton, baked by tools/blender/bake_skeleton.py", "skeleton",
                palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE)


if __name__ == "__main__":
    main()
