"""
Bakes the sculpted bear (Models/bear/bear-low-poly.glb: one static, textured mesh, already
low in triangles) down to what Everwake's figures are: one small static mesh of
flat-coloured triangles.

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_bear.py -- [--preview dir]

It turns the sculpt to face the way the figures do, stands it on the hex's centre,
decimates it a little, reads every face's colour from the source texture (it has no
roughness or metalness texture: fur is rough and not metal), gathers the colours into a
small palette, and writes tools/blender/baked/bear.json in Everwake coordinates (x
forward, y up, feet at y = 0). build_models.py reads that file in place of its scripted
bear, so run it afterwards to rebuild the pack. The steps are bake_iron_keeper.py's;
only the dials and the source differ.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402

SRC_DIR = os.path.join(bake.ROOT, "Models", "bear")
OUT_PATH = os.path.join(bake.ROOT, "tools", "blender", "baked", "bear.json")

# ---- the dials -------------------------------------------------------------
HEIGHT = 0.525         # the top of the shoulder hump, in Everwake model units (before MODEL_SCALE)
TRIS = {"body": 2600}
PALETTE = 18           # flat colours (one material each in the pack)
# Each colour is raised (c ** GAMMA * GAIN, on the stored 0..1 value) and the metalness scaled.
COLOUR_GAMMA = 1.0
COLOUR_GAIN = 1.0
METAL_SCALE = 0.0      # fur and claw: nothing here is metal
# Source space is Blender's (Z up). The bake wants the figure facing -Y: turn it by this much.
YAW = math.radians(0)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    body = max((o for o in bake.import_glb("bear-low-poly.glb", SRC_DIR) if o.type == 'MESH'), key=lambda o: len(o.data.polygons))
    me = bake.world_mesh(body)
    me.transform(Matrix.Rotation(YAW, 4, 'Z'))
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    me.transform(Matrix.Translation((-(min(xs) + max(xs)) / 2.0, -(min(ys) + max(ys)) / 2.0, 0.0)))  # stand it on the hex's centre
    zs = [v.co.z for v in me.vertices]
    floor, top = min(zs), max(zs)
    print(f"  {len(me.polygons)} faces: x {min(xs):+.3f}..{max(xs):+.3f}  y {min(ys):+.3f}..{max(ys):+.3f}  z {floor:+.3f}..{top:+.3f}")
    base, mr = bake.material_images(body)
    parts = [("body", me, bake.Source(me, bake.pixels(base), bake.pixels(mr)))]
    bake.finish(parts, TRIS, floor, top - floor, HEIGHT, OUT_PATH,
                "Models/bear, baked by tools/blender/bake_bear.py", "bear",
                palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE)


if __name__ == "__main__":
    main()
