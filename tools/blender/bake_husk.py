"""
Bakes the sculpted husk (Models/husk/husk-reliquary.glb: one static, textured mesh, its
arms held a little out from its sides) down to what Everwake's figures are: one small
static mesh of flat-coloured triangles. It stands behind the Iron-keeper's tower shield
(Models/Ironkeeper/iron-keeper-shield.glb), planted before it, both hands on its top.

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_husk.py -- [--preview dir]

It thins the sculpt (nearly two million triangles) to something that can be read,
turns it to face the way the figures do, stands it on the hex's centre, brings its arms
forward to the shield (the sculpt has no bones: the arms' vertices are turned about the
shoulder, the elbow and the wrist, see ARM), wraps it in one
clean skin (should it be loose shells, which will not decimate far), decimates that,
reads every face's colour, roughness and metalness from the source textures, gathers
the colours into a small palette, marks the pale violet of the rune on its breast as
glowing, and writes tools/blender/baked/husk.json in Everwake coordinates (x forward,
y up, feet at y = 0). build_models.py reads that file in place of its scripted husk, so
run it afterwards to rebuild the pack. The steps are bake_iron_keeper.py's; only the
dials and the source differ.

The source is large and is not needed to build the pack: only the baked file is.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402

SRC_DIR = os.path.join(bake.ROOT, "Models", "husk")
OUT_PATH = os.path.join(bake.ROOT, "tools", "blender", "baked", "husk.json")

# ---- the dials -------------------------------------------------------------
HEIGHT = 0.75          # the top of the mask, in Everwake model units (before MODEL_SCALE)
THIN = 220000          # the sculpt is thinned to this many triangles before anything else
# The sculpt is wrapped in one clean skin of this fineness before it is decimated, in source
# units (the figure is about 1.9 tall): loose and tangled shells will not decimate far. The
# colours are still read from the sculpt itself. Coarser, and the fingers and the hanging
# chains run together.
SKIN = 0.007
TRIS = {"body": 3600, "shield": 420}
PALETTE = 24           # flat colours (one material each in the pack)
# Each colour is raised (c ** GAMMA * GAIN, on the stored 0..1 value) and the metalness scaled.
COLOUR_GAMMA = 0.9
COLOUR_GAIN = 1.25      # the stone and the mail are dark in the game's light
METAL_SCALE = 0.4
# Source space is Blender's (Z up). The bake wants the figure facing -Y: turn it by this much.
YAW = math.radians(0)
# The figure is stood over the middle of its feet. What lies below this share of its height is
# taken for the feet.
FEET = 0.08
# A palette colour this pale and this violet (after the lift) is the rune on its breast: it glows
# by GLOW, in GLOW_COLOUR (the thin lines wash out near white when read a face at a time).
GLOW = 0.8
GLOW_COLOUR = (188, 170, 255)

# The shield: the Iron-keeper's, this much of its size, its foot on the ground this far before
# the figure (source units, -Y is forward), its top tipped back towards the figure by SHIELD_TILT.
SHIELD_SCALE = 0.85
SHIELD_Y = -0.39
SHIELD_TILT = math.radians(4)
# The arms, measured from the sculpt (source units, the right arm: x is mirrored for the left).
# The sculpt has no bones, so its arms are found by where they lie: below the armpit, what is
# further out than a line between the body and the arm; above it, the shoulder, fading in.
ARM = {
    "shoulder": (0.235, 0.025, 0.48),
    "elbow": (0.33, 0.03, 0.25),
    "wrist": (0.42, -0.02, 0.07),
    "tip": (0.455, -0.09, -0.2),       # the fingertips
    "armpit": 0.36,                    # the height the arm parts from the body at
    "inner": (0.19, 0.27, 0.10, 0.33), # below the armpit the arm is outside x = a + (armpit - z) * b; below z = c, outside d
    "top": (0.56, 0.40),               # the shoulder's turn fades in between these heights
    "side": (0.16, 0.21),              # and, above the armpit, between these x
    "band": 0.04,                      # half the length a joint's bend is spread over
}
# Where the hands rest, from the middle of the shield's top edge: x to the side, y towards the
# figure, z above it. And the way the fingers point from the wrist (x is towards the middle).
HAND_AT = (0.085, 0.05, 0.03)
HAND_DIR = (0.25, -0.85, -0.45)
ELBOW_POLE = (1.0, 0.35, -0.5)         # the way the elbows point: out, back and down


def smooth(a, b, v):
    k = min(1.0, max(0.0, (v - a) / (b - a)))
    return k * k * (3.0 - 2.0 * k)


def pose_arm(me, side, target):
    """Bring one arm (side 1: +x) forward so its wrist is at `target`, its hand along HAND_DIR."""
    flip = Vector((side, 1.0, 1.0))
    S, E, W, H = (Vector(ARM[k]) * flip for k in ("shoulder", "elbow", "wrist", "tip"))
    l1, l2 = (E - S).length, (W - E).length
    reach = target - S
    d = min(reach.length, (l1 + l2) * 0.995)
    u = reach.normalized()
    T = S + u * d
    a = (l1 * l1 - l2 * l2 + d * d) / (2.0 * d)
    pole = Vector(ELBOW_POLE) * flip
    pole = (pole - u * pole.dot(u)).normalized()
    E2 = S + u * a + pole * math.sqrt(max(0.0, l1 * l1 - a * a))
    r1 = (E - S).rotation_difference(E2 - S)
    q = (r1 @ (W - S) + S - E2).rotation_difference(T - E2)
    k = (q @ (r1 @ (H - W))).rotation_difference(Vector(HAND_DIR) * Vector((-side, 1.0, 1.0)))
    fore, hand = (W - E).normalized(), (H - W).normalized()
    a0, b0, c0, d0 = ARM["inner"]
    band = ARM["band"]
    n = 0
    for v in me.vertices:
        p = v.co
        x = p.x * side
        if p.z > ARM["armpit"]:
            ws = smooth(ARM["top"][0], ARM["top"][1], p.z) * smooth(ARM["side"][0], ARM["side"][1], x)
        else:
            ws = 1.0 if x > (d0 if p.z < c0 else a0 + (ARM["armpit"] - p.z) * b0) else 0.0
        if ws <= 0.0:
            continue
        n += 1
        wf = smooth(-band, band, (p - E).dot(fore)) * ws
        wh = smooth(-band, band, (p - W).dot(hand)) * ws
        p1 = p.lerp(S + r1 @ (p - S), ws)
        p2 = p1.lerp(E2 + q @ (p1 - E2), wf)
        v.co = p2.lerp(T + k @ (p2 - T), wh)
    print(f"  arm {side:+d}: {n} verts, wrist to ({T.x:+.3f}, {T.y:+.3f}, {T.z:+.3f}), elbow at ({E2.x:+.3f}, {E2.y:+.3f}, {E2.z:+.3f})")


def glow_of(rgb):
    """(glow, colour) for a palette colour (0..255) that is the rune's pale violet, or None."""
    r, g, b = rgb
    return (GLOW, GLOW_COLOUR) if b - g >= 12 and b - r >= 10 and b >= 180 else None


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
    body = max((o for o in bake.import_glb("husk-reliquary.glb", SRC_DIR) if o.type == 'MESH'), key=lambda o: len(o.data.polygons))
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

    # ---- the shield: upright before it, its foot on the ground, its top tipped back a little
    shield = next(o for o in bake.import_glb("iron-keeper-shield.glb") if o.type == 'MESH')
    sme = bake.world_mesh(shield)
    sme.transform(Matrix.Scale(SHIELD_SCALE, 4))
    low = min(v.co.z for v in sme.vertices)
    sme.transform(Matrix.Translation((0.0, SHIELD_Y, floor)) @ Matrix.Rotation(-SHIELD_TILT, 4, 'X') @ Matrix.Translation((0.0, 0.0, -low)))
    sme.transform(Matrix.Translation((0.0, 0.0, floor - min(v.co.z for v in sme.vertices))))
    stop = max(v.co.z for v in sme.vertices)
    edge = [v.co for v in sme.vertices if v.co.z > stop - 0.03 and abs(v.co.x) < 0.12]
    top_y = sum(p.y for p in edge) / len(edge)
    print(f"  shield top at y {top_y:+.3f} z {stop:+.3f}")

    # ---- the arms: brought forward, a hand each side of the middle of the shield's top
    for side in (1, -1):
        pose_arm(me, side, Vector((side * HAND_AT[0], top_y + HAND_AT[1], stop + HAND_AT[2])))

    base, mr = bake.material_images(body)
    parts = [("body", skinned(me), bake.Source(me, bake.pixels(base), bake.pixels(mr)))]
    base, mr = bake.material_images(shield)
    parts.append(("shield", sme, bake.Source(sme, bake.pixels(base), bake.pixels(mr))))
    bake.finish(parts, TRIS, floor, top - floor, HEIGHT, OUT_PATH,
                "Models/husk, baked by tools/blender/bake_husk.py", "husk",
                palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE,
                glow_of=glow_of)


if __name__ == "__main__":
    main()
