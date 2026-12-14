"""
Bakes the sculpted husk (Models/husk/husk-reliquary-rigged-v2.glb: one rigged, textured mesh,
robed, its arms held a little out from its sides; it has a skeleton and no animation) down to
what Everwake's figures are: one small mesh of flat-coloured triangles. It stands behind the
Iron-keeper's tower shield (Models/Ironkeeper/iron-keeper-shield.glb), planted before it, both
hands on its top. As the skeleton (bake_skeleton.py, whose steps these are) it is written in more
than one pose on the same triangles, so the game can move it between them (render/glFigures.js).
Nothing in the sculpt moves: every pose is scripted here. The shield never moves.

  base              standing behind the shield, a hand each side of the middle of its top;
  sway              the idle's other pose: a breath, the weight shifted, the head a little aside
                    (the hands stay on the shield; the game rocks between the two);
  block1, block     the guard: sunk down behind the shield and leaning into it, the head low
                    behind its rim, the hands still on its top;
  up1 .. up3,
  windup            the hands lifted off the shield and the arms opened out wide to either side,
                    the chest coming forward;
  swing1, strike    the blow: the chest thrust forward over the shield, the rune on it foremost,
                    the arms flung wide and back, the head thrown back;
  recover           on the way back from it, the hands coming back to the shield.

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_husk.py -- [--preview dir] [--sheet dir] [--only pose,pose]
(--preview: four views of every pose, in colour; --sheet: every pose side by side in two pictures,
the quickest look; --only: with --preview, just those poses: the file written is then not the whole figure.)

The sculpt is wrapped in one clean skin at rest (it is loose shells, which will not decimate far);
the skin is decimated, and each of its vertices then takes the bone weights of the sculpt nearest
it, so the rig moves the small mesh (bake_wanderer.py `Weights`). The figure is stood over the
middle of its feet. Its robe goes with its hips: what a pose would sink into the ground lies on
it. Colours are read from the sculpt's texture and gathered into a small palette, and the pale
violet of the rune on its breast is marked as glowing (bake_iron_keeper.py `finish`).

It prints the line for render/figureModels.js STANCES: copy it there. It writes
tools/blender/baked/husk.json in Everwake coordinates (x forward, y up, feet at y = 0);
build_models.py reads that file in place of its scripted husk, so run it afterwards to rebuild
the pack.
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402
import bake_stair_warden as warden  # noqa: E402
import bake_wanderer as wanderer  # noqa: E402
import bake_skeleton as skeleton  # noqa: E402  (its `skinned`)

SRC_DIR = os.path.join(bake.ROOT, "Models", "husk")
SRC = "husk-reliquary-rigged-v2.glb"
OUT_PATH = os.path.join(bake.ROOT, "tools", "blender", "baked", "husk.json")

# ---- the dials -------------------------------------------------------------
HEIGHT = 0.75          # the top of the mask as it stands, in Everwake model units (before MODEL_SCALE)
TRIS = {"body": 3600, "shield": 420}
PALETTE = 24           # flat colours (one material each in the pack)
# Each colour is raised (c ** GAMMA * GAIN, on the stored 0..1 value) and the metalness scaled.
COLOUR_GAMMA = 0.9
COLOUR_GAIN = 1.25      # the stone and the mail are dark in the game's light
METAL_SCALE = 0.4
# The figure is stood over the middle of its feet. What lies below this share of its height is
# taken for the feet.
FEET = 0.08
# A palette colour this pale and this violet (after the lift) is the rune on its breast: it glows
# by GLOW, in GLOW_COLOUR (the thin lines wash out near white when read a face at a time).
GLOW = 0.8
GLOW_COLOUR = (188, 170, 255)
HANDS = ("Hand.R", "Hand.L")

# The shield: the Iron-keeper's, this much of its size, its foot on the ground this far before
# the figure (source units, -Y is forward), its top tipped back towards the figure by SHIELD_TILT.
SHIELD_SCALE = 0.85
SHIELD_Y = -0.39
SHIELD_TILT = math.radians(4)
# Where the hands rest, from the middle of the shield's top edge: x to the side, y towards the
# figure, z above it. And the way the fingers point from the wrist (x is towards the middle).
HAND_AT = (0.085, 0.05, 0.03)
HAND_DIR = (0.25, -0.85, -0.45)
ELBOW_POLE = (1.0, 0.35, -0.5)         # the way the elbows point with the hands on the shield: out, back and down

# ---- the poses ---------------------------------------------------------------
# Source space is Blender's: the figure faces -Y, its left is +X, Z is up, and it is about 1.9
# tall. Turns are in degrees: about X, a positive turn tips what is above forward. The figure is
# the same on both sides, and so is every pose: an arm's dials are the left arm's (x out to its
# side), mirrored for the right. A pose's dials:
#   hips            how far the hips go (to the left, back, up);
#   lean            the hips, the waist and the chest each tipped forward (the robe hangs from the hips);
#   neck_tip        the head tipped forward;
#   free            how far the hands are off the shield (0: on it; 1: where "hand" has them);
#   hand            a hand off the shield, from its shoulder; elbow: the way that elbow points.
IDLE = {"hips": (0.0, 0.0, 0.0), "lean": (0.0, 0.0, 0.0), "neck_tip": 0.0, "free": 0.0, "hand": (0.40, -0.10, -0.20), "elbow": (0.3, 1.0, -0.6)}
# The idle's other pose: what is added to IDLE's dials.
SWAY = {"hips": (0.012, 0.004, -0.004), "lean": (0.0, -0.6, -1.4), "neck_tip": 3.0}
SWAY_SECONDS = 5.0
BLOCK = {"hips": (0.0, -0.03, -0.11), "lean": (0.0, 9.0, 9.0), "neck_tip": 12.0, "free": 0.0, "hand": (0.40, -0.10, -0.20), "elbow": (0.3, 1.0, -0.6)}
WINDUP = {"hips": (0.0, -0.03, -0.02), "lean": (0.0, -3.0, -6.0), "neck_tip": 2.0, "free": 1.0, "hand": (0.46, 0.02, -0.10), "elbow": (0.2, 1.0, -0.7)}
STRIKE = {"hips": (0.0, -0.15, -0.05), "lean": (3.0, -5.0, -13.0), "neck_tip": -12.0, "free": 1.0, "hand": (0.44, 0.20, 0.04), "elbow": (0.1, 1.0, -0.8)}
# The blow's poses: (name, where on the track, which two stations it lies between and how far).
BLOW = (
    ("up1", 0.25, "IDLE", "WINDUP", 0.25), ("up2", 0.5, "IDLE", "WINDUP", 0.5), ("up3", 0.75, "IDLE", "WINDUP", 0.75), ("windup", 1.0, "IDLE", "WINDUP", 1.0),
    ("swing1", 1.5, "WINDUP", "STRIKE", 0.5), ("strike", 2.0, "WINDUP", "STRIKE", 1.0),
    ("recover", 2.5, "STRIKE", "IDLE", 0.5),
)


def glow_of(rgb):
    """(glow, colour) for a palette colour (0..255) that is the rune's pale violet, or None."""
    r, g, b = rgb
    return (GLOW, GLOW_COLOUR) if b - g >= 12 and b - r >= 10 and b >= 180 else None


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objs = bake.import_glb(SRC, SRC_DIR)
    arm = next(o for o in objs if o.type == 'ARMATURE')
    body = next(o for o in objs if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers))
    for o in objs:
        if o not in (arm, body):
            bpy.data.objects.remove(o)
    assert body.matrix_world.translation.length < 1e-6 and abs(body.matrix_world.to_scale().x - 1.0) < 1e-6, "the body is expected at the origin, unscaled"
    rig = warden.Rig(arm)
    bones = [b.name for b in arm.data.bones]
    sculpt = body.data
    print(f"  sculpt: {len(sculpt.polygons)} faces; bones: {bones}")
    weights = wanderer.Weights(body, bones)
    base_img, mr_img = bake.material_images(body)
    source = bake.Source(sculpt, bake.pixels(base_img), bake.pixels(mr_img))

    # ---- one skin round it, made small, on the sculpt's weights
    low = {"body": bake.decimated(skeleton.skinned(sculpt), TRIS["body"], "body_low")}
    rest = np.array([v.co[:] for v in low["body"].vertices], dtype=np.float64)
    skin_w = weights.of(low["body"], HANDS)
    floor, top = rest[:, 2].min(), rest[:, 2].max()
    feet_pts = rest[rest[:, 2] < floor + FEET * (top - floor)]
    centre = np.array([(feet_pts[:, 0].min() + feet_pts[:, 0].max()) / 2.0, (feet_pts[:, 1].min() + feet_pts[:, 1].max()) / 2.0, 0.0])
    print(f"  body    {len(low['body'].polygons):5d} tris, {len(rest)} vertices; floor {floor:+.3f}, top {top:+.3f}; the middle of its feet ({centre[0]:+.3f}, {centre[1]:+.3f})")

    # ---- the shield: upright before it, its foot on the ground, its top tipped back a little (where the figure is once it is stood over its feet)
    shield = next(o for o in bake.import_glb("iron-keeper-shield.glb") if o.type == 'MESH')
    sme = bake.world_mesh(shield)
    sme.transform(Matrix.Scale(SHIELD_SCALE, 4))
    lowest = min(v.co.z for v in sme.vertices)
    sme.transform(Matrix.Translation((0.0, SHIELD_Y, floor)) @ Matrix.Rotation(-SHIELD_TILT, 4, 'X') @ Matrix.Translation((0.0, 0.0, -lowest)))
    sme.transform(Matrix.Translation((0.0, 0.0, floor - min(v.co.z for v in sme.vertices))))
    stop = max(v.co.z for v in sme.vertices)
    edge = [v.co for v in sme.vertices if v.co.z > stop - 0.03 and abs(v.co.x) < 0.12]
    top_y = sum(p.y for p in edge) / len(edge)
    s_base, s_mr = bake.material_images(shield)
    shield_source = bake.Source(sme, bake.pixels(s_base), bake.pixels(s_mr))
    low["shield"] = bake.decimated(sme, TRIS["shield"], "shield_low")
    shield_pts = np.array([v.co[:] for v in low["shield"].vertices], dtype=np.float64)
    on_shield = {s: Vector((sign * HAND_AT[0], top_y + HAND_AT[1], stop + HAND_AT[2])) + Vector(centre) for s, sign in (("L", 1.0), ("R", -1.0))}
    print(f"  shield  {len(low['shield'].polygons):5d} tris; its top at y {top_y:+.3f} z {stop:+.3f}")

    world = arm.matrix_world.copy()
    rest_inv = {b.name: (world @ b.matrix_local).inverted() for b in arm.data.bones}

    def now():
        """The small mesh as the rig has it, moved by its bones, over the middle of its feet; the shield where it stands."""
        bpy.context.view_layer.update()
        mats = np.array([np.array(world @ arm.pose.bones[b].matrix @ rest_inv[b]) for b in bones])    # (bones, 4, 4)
        h = np.concatenate([rest, np.ones((len(rest), 1))], axis=1)                                   # (verts, 4)
        moved = np.einsum('bij,vj->vbi', mats, h)[:, :, :3]                                           # (verts, bones, 3)
        pts = (moved * skin_w[:, :, None]).sum(axis=1) - centre
        pts[:, 2] = np.maximum(pts[:, 2], floor)          # (the robe's hem, where a pose sinks it: it lies on the ground)
        return {"body": pts, "shield": shield_pts}

    basis0 = rig.basis()
    feet = {s: (rig.head(f"Foot.{s}"), rig.matrix(f"Foot.{s}").to_3x3()) for s in "LR"}
    tail = lambda name: rig.world @ rig.bones[name].tail

    def mixed(a, b, u):
        return {k: (tuple(x + (y - x) * u for x, y in zip(a[k], b[k])) if isinstance(a[k], tuple) else a[k] + (b[k] - a[k]) * u) for k in a}

    def figure(d):
        """The figure as a pose's dials have it. Returns how far a limb misses where it was asked to be."""
        rig.restore(basis0)
        rig.shift("Hips", Vector(d["hips"]))
        for name, lean in zip(("Hips", "Spine", "Chest"), d["lean"]):
            rig.turn(name, 'X', lean)
        rig.turn("Neck", 'X', d["neck_tip"])
        miss = 0.0
        for s, sign in (("L", 1.0), ("R", -1.0)):
            foot, rot = feet[s]
            rig.reach(f"Thigh.{s}", f"Shin.{s}", f"Foot.{s}", foot, (0.25 * sign, -1.0, 0.1))
            miss = max(miss, (rig.head(f"Foot.{s}") - foot).length)
            rig.hold(f"Foot.{s}", rot)
            # A hand: on the shield's top, or off it where the pose has it, or part way between.
            flip = Vector((sign, 1.0, 1.0))
            free = d["free"]
            want = on_shield[s].lerp(rig.head(f"UpperArm.{s}") + Vector(d["hand"]) * flip, free)
            rig.reach(f"UpperArm.{s}", f"Forearm.{s}", f"Hand.{s}", want, (Vector(ELBOW_POLE) * flip).lerp(Vector(d["elbow"]) * flip, free))
            miss = max(miss, (rig.head(f"Hand.{s}") - want).length)
            if free < 1.0:   # its fingers over the shield's top
                at = rig.head(f"Hand.{s}")
                carried = (tail(f"Hand.{s}") - at).normalized()
                rig.aim(f"Hand.{s}", tail(f"Hand.{s}"), at + carried.slerp((Vector(HAND_DIR) * Vector((-sign, 1.0, 1.0))).normalized(), 1.0 - free))
        return miss

    at = {}

    def record(pose, d):
        miss = figure(d)
        at[pose] = now()
        pts = at[pose]["body"]
        hand = rig.head("Hand.L") - Vector(centre)
        print(f"  pose {pose:8s} lowest {pts[:, 2].min() - floor:+.3f} | top {pts[:, 2].max() - floor:.2f} | forward to {-pts[:, 1].min():.2f}, back to {pts[:, 1].max():.2f} | out to {np.abs(pts[:, 0]).max():.2f}"
              f" | left hand ({hand.x:+.2f}, {hand.y:+.2f}, {hand.z - floor:.2f}) | a limb misses by {miss:.3f}")

    stations = {"IDLE": IDLE, "BLOCK": BLOCK, "WINDUP": WINDUP, "STRIKE": STRIKE}
    record("base", IDLE)
    record("sway", {k: (tuple(x + y for x, y in zip(v, SWAY[k])) if isinstance(v, tuple) else v + SWAY[k]) if k in SWAY else v for k, v in IDLE.items()})
    record("block1", mixed(IDLE, BLOCK, 0.5))
    record("block", BLOCK)
    for pose, _place, was, to, u in BLOW:
        record(pose, mixed(stations[was], stations[to], u))
    rig.restore(basis0)

    blow = [b[0] for b in BLOW]
    order = ["base", "sway", "block1", "block", *blow]
    names = ("body", "shield")
    track = ", ".join(f"[{place:g}, '{pose}']" for pose, place, *_ in BLOW)
    print("  STANCES (render/figureModels.js): husk: Object.freeze({ track: Object.freeze([[-1, 'block'], [-0.5, 'block1'], [0, null], %s, [3, null]]), wrap: 3, wrapFrom: 1.1, sway: 'sway', swaySeconds: %g, ease: 10 }),"
          % (track, SWAY_SECONDS))
    if "--sheet" in bake.ARGV:
        for o in (body, shield):
            bpy.data.objects.remove(o)
        wanderer.sheet(bake.ARGV[bake.ARGV.index("--sheet") + 1], low, at, floor, [["base", "sway", "block1", "block", "recover"], blow[:4], blow[4:6]], names, "husk")

    if "--only" in bake.ARGV:   # (for a quicker look with --preview: the file written is then not the whole figure)
        wanted = bake.ARGV[bake.ARGV.index("--only") + 1].split(",")
        order = ["base"] + [p for p in order if p in wanted]
    sources = {"body": source, "shield": shield_source}
    parts = [(name, low[name], sources[name], {pose: [Vector(p) for p in at[pose][name]] for pose in order}) for name in names]
    bake.finish(parts, {}, floor, at["base"]["body"][:, 2].max() - floor, HEIGHT, OUT_PATH,
                "Models/husk, baked by tools/blender/bake_husk.py", "husk",
                palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE,
                glow_of=glow_of)


if __name__ == "__main__":
    main()
