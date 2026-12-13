"""
Bakes the sculpted Wanderer (Models/wanderer/wanderer-holding.glb: one static, textured
mesh that already holds its staff and its lantern) down to what Everwake's figures are:
one small static mesh of flat-coloured triangles.

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_wanderer.py -- [--preview dir]

It thins the sculpt (nearly two million triangles) to something that can be read, wraps
it in one clean skin, cuts
the lantern off as a part of its own, decimates each part, reads every face's colour from
the source texture, gathers the colours into a small palette, and writes
tools/blender/baked/player.json in Everwake coordinates (x forward, y up, feet at y = 0).
build_models.py reads that file in place of its scripted wanderer, so run it afterwards
to rebuild the pack. The steps are bake_iron_keeper.py's; what differs is the tags.

The wanderer is the one figure the game recolours and moves, so its palette colours are
tagged (build_models.py puts the tag in the material's name, src/render/glbLoader.js
reads it back as a vertex's role):
  cloak, cloak_dark   the green cloth, lighter and darker: drawn in the cloak chosen
  lantern             the lantern's panes: drawn in the flame chosen, and glowing
  lamp                the rest of the lantern: it swings with the panes
  trim                the pale edging of the cloth: it moves with the cloth

It prints the numbers src/render/figureModels.js needs (LANTERN_AT, SWING_PIVOT): copy
them there (into LANTERN_SCULPTED, as `at` and `pivot`) when the pose or the height changes.

The source is large and is not needed to build the pack: only the baked file is.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402

SRC_DIR = os.path.join(bake.ROOT, "Models", "wanderer")
OUT_PATH = os.path.join(bake.ROOT, "tools", "blender", "baked", "player.json")

# ---- the dials -------------------------------------------------------------
HEIGHT = 0.70          # the top of the hood, in Everwake model units (before MODEL_SCALE)
THIN = 160000          # the sculpt is thinned to this many triangles before anything else
# The sculpt is many loose and tangled shells, which will not decimate far: it is first wrapped
# in one clean skin of this fineness (the colours are still read from the sculpt itself).
SKIN = 0.008
TRIS = {"body": 3000, "lantern": 240}
PALETTE = 26           # flat colours (one material each in the pack)
COLOUR_GAMMA = 1.0     # each colour is raised (c ** GAMMA * GAIN, on the stored 0..1 value)
COLOUR_GAIN = 1.25      # the leather and the plate are dark in the game's light
METAL_SCALE = 0.3
# Source space is Blender's (Z up). The bake wants the figure facing -Y: turn it by this much.
YAW = math.radians(0)
# The sculpt is stood feet at z = 0 and made this tall, so the lengths below do not depend on
# the size it came at (the keepers' sculpts are about this tall, and the previews are framed for it).
TALL = 1.9
# The lantern is found by its panes (the pale warm faces low on the figure's left) and cut off
# as a box round them: this much wider than the panes, this far below them, and this far above
# them, where the handle meets the hand. The lantern swings from the middle of the box's top.
PANES_BELOW = 0.8      # the panes are looked for below this height
LANTERN_WIDER = 0.035
LANTERN_BELOW = 0.05
LANTERN_ABOVE = 0.12
# Below this height the cloth hangs free (the skirt of the tunic, the cloak behind): its pale
# edging there is tagged to move with it.
WAIST = 1.0
# A green this dark (r + g + b of the palette colour) is the cloak's shadow.
CLOAK_DARK = 150


def pane(rgb):
    r, _g, b = rgb
    return r >= 200 and r - b >= 35


def tag_of(name, rgb, centre):
    """What a face's palette colour is tagged with (see the top of this file), or None."""
    r, g, b = rgb
    if name == "lantern":
        return {"tag": "lantern", "glow": 1.0} if pane(rgb) else {"tag": "lamp"}
    if g > r + 6 and g >= b:
        return {"tag": "cloak" if r + g + b >= CLOAK_DARK else "cloak_dark"}
    if centre.z < WAIST and r >= b + 15 and r + g + b >= 300:
        return {"tag": "trim"}
    return None


def cut(me, keep):
    """A copy of a mesh with only the faces whose centre `keep` accepts."""
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f.calc_center_median())], context='FACES')
    out = bpy.data.meshes.new("part")
    bm.to_mesh(out)
    bm.free()
    return out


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
    objs = bake.import_glb("wanderer-holding.glb", SRC_DIR)
    body = max((o for o in objs if o.type == 'MESH'), key=lambda o: len(o.data.polygons))
    mod = body.modifiers.new("thin", "DECIMATE")
    mod.ratio = min(1.0, THIN / max(1, len(body.data.polygons)))
    bpy.context.view_layer.update()
    me = bake.world_mesh(body, evaluated=True)
    me.transform(Matrix.Rotation(YAW, 4, 'Z'))
    zs = [v.co.z for v in me.vertices]
    floor, top = min(zs), max(zs)
    me.transform(Matrix.Scale(TALL / (top - floor), 4) @ Matrix.Translation((0.0, 0.0, -floor)))
    base, mr = bake.material_images(body)
    source = bake.Source(me, bake.pixels(base), bake.pixels(mr))

    # ---- the lantern: found by its panes, cut off as a box round them
    panes = []
    for poly in me.polygons:
        c = poly.center
        if c.z < PANES_BELOW and c.x > 0.0 and pane([v * 255 for v in source.sample(c)[:3]]):
            panes.append(c.copy())
    lo = [min(p[i] for p in panes) for i in range(3)]
    hi = [max(p[i] for p in panes) for i in range(3)]
    box_lo = (lo[0] - LANTERN_WIDER, lo[1] - LANTERN_WIDER, lo[2] - LANTERN_BELOW)
    box_hi = (hi[0] + LANTERN_WIDER, hi[1] + LANTERN_WIDER, hi[2] + LANTERN_ABOVE)

    def in_box(p):
        return all(box_lo[i] <= p[i] <= box_hi[i] for i in range(3))

    skin = skinned(me)
    parts = [("body", cut(skin, lambda p: not in_box(p)), source), ("lantern", cut(skin, in_box), source)]
    scale = HEIGHT / TALL
    at = bake.to_everwake(Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2)), scale)
    pivot = bake.to_everwake(Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, box_hi[2])), scale)
    print(f"  panes: {len(panes)} faces, x {lo[0]:+.3f}..{hi[0]:+.3f}  y {lo[1]:+.3f}..{hi[1]:+.3f}  z {lo[2]:.3f}..{hi[2]:.3f}")
    print(f"  LANTERN_AT = {{ x: {at[0]:.3f}, y: {at[1]:.3f}, z: {at[2]:.3f} }}")
    print(f"  SWING_PIVOT = {{ x: {pivot[0]:.3f}, y: {pivot[1]:.3f}, z: {pivot[2]:.3f} }}")

    bake.finish(parts, TRIS, 0.0, TALL, HEIGHT, OUT_PATH,
                "Models/wanderer, baked by tools/blender/bake_wanderer.py", "wanderer",
                palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE,
                tag_of=tag_of)


if __name__ == "__main__":
    main()
