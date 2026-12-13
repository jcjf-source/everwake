"""
Bakes the sculpted Stone-keeper (Models/stoneKeeper/stone-keeper.glb: one textured
mesh, no rig) down to what Everwake's figures are: one small static mesh of
flat-coloured triangles.

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_stone_keeper.py -- [--preview dir]

It takes the sculpt off its dark display base (its own stone plinth stays),
turns it to face the way the figures do, decimates it, reads every
face's colour, roughness and metalness from the source textures, gathers the
colours into a small palette, and writes tools/blender/baked/stoneKeeper.json in
Everwake coordinates (x forward, y up, feet at y = 0). build_models.py reads that
file in place of its scripted Stone-keeper, so run it afterwards to rebuild the pack.
The steps are bake_iron_keeper.py's; only the dials and the source differ.

The source is large and is not needed to build the pack: only the baked file is.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402

SRC_DIR = os.path.join(bake.ROOT, "Models", "stoneKeeper")
OUT_PATH = os.path.join(bake.ROOT, "tools", "blender", "baked", "stoneKeeper.json")

# ---- the dials -------------------------------------------------------------
HEIGHT = 0.84          # the top of the figure, in Everwake model units (before MODEL_SCALE)
TRIS = {"body": 3200}
PALETTE = 24           # flat colours (one material each in the pack)
# Each colour is raised (c ** GAMMA * GAIN, on the stored 0..1 value) and the metalness scaled.
COLOUR_GAMMA = 1.0
COLOUR_GAIN = 1.0
METAL_SCALE = 0.6
# Source space is Blender's (Z up). The bake wants the figure facing -Y: turn it by this much.
YAW = math.radians(0)
# The sculpt stands on a dark hexagonal display base this tall (source units, about 1.9 in all):
# everything up to its top face is left out, and the figure's own plinth stands on the ground.
BASE = 0.163


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    body = next(o for o in bake.import_glb("stone-keeper.glb", SRC_DIR) if o.type == 'MESH')
    me = bake.world_mesh(body)
    me.transform(Matrix.Rotation(YAW, 4, 'Z'))
    zs = [v.co.z for v in me.vertices]
    floor = min(zs) + BASE
    xs = [v.co.x for v in me.vertices if v.co.z > floor]
    ys = [v.co.y for v in me.vertices if v.co.z > floor]
    me.transform(Matrix.Translation((-(min(xs) + max(xs)) / 2.0, -(min(ys) + max(ys)) / 2.0, 0.0)))  # stand it on the hex's centre
    base, mr = bake.material_images(body)
    source = bake.Source(me, bake.pixels(base), bake.pixels(mr))

    # ---- off the display base: every face that lies wholly at or under its top
    bm = bmesh.new()
    bm.from_mesh(me)
    under = [f for f in bm.faces if all(v.co.z <= floor for v in f.verts)]
    bmesh.ops.delete(bm, geom=under, context='FACES')
    stood = bpy.data.meshes.new("stood")
    bm.to_mesh(stood)
    bm.free()
    print(f"  display base: {len(under)} faces left out, up to z {floor:+.3f}")
    parts = [("body", stood, source)]
    bake.finish(parts, TRIS, floor, max(zs) - floor, HEIGHT, OUT_PATH,
                "Models/stoneKeeper, baked by tools/blender/bake_stone_keeper.py", "stonekeeper",
                palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE)


if __name__ == "__main__":
    main()
