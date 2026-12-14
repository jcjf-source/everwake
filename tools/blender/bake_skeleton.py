"""
Bakes the sculpted Skeleton warrior (Models/skeleton/skeleton-warrior-rigged.glb: one rigged,
textured mesh that already holds its sword in its right hand and its round shield in its left;
it has a skeleton and no animation) down to what Everwake's figures are: one small mesh of
flat-coloured triangles. As the wanderer (bake_wanderer.py, whose steps these are) it is written
in more than one pose on the same triangles, so the game can move it between them
(render/glFigures.js). Nothing in the sculpt moves: every pose is scripted here.

  base              standing as sculpted, the sword low at its right, the shield at its left;
  sway              the idle's other pose: the weight shifted, the head a little aside (the game
                    rocks between the two);
  block1, block     the guard: a step forward with the left foot, low, the shield brought up square
                    before the body and the head just over its rim, the sword held back (block1 is
                    half way there, so the shield arm rises in an arc and does not shrink);
  up1 .. up3,
  windup            the sword lifted in front and on up over the right shoulder, the weight going
                    back onto the right foot, the shield kept before it;
  swing1 .. swing3,
  strike            the blow: a step in with the right foot, the sword brought down in front, the
                    shield swung aside;
  recover           on the way back from it to standing.
                    (A straight line from one pose to the next shortens whatever turns, so the keys
                    of the sword's turn are no more than about 45 degrees apart.)

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_skeleton.py -- [--preview dir] [--sheet dir] [--only pose,pose]
(--preview: four views of every pose, in colour; --sheet: every pose side by side in two pictures,
the quickest look; --only: with --preview, just those poses: the file written is then not the whole figure.)

The sculpt (nearly two million triangles, in loose and tangled shells) is thinned and wrapped in
one clean skin at rest; the skin is decimated, and each of its vertices then takes the bone
weights of the sculpt nearest it, so the rig moves the small mesh. The sword and the shield are
the hands' own (the sculpt weights each to the hand that holds it), and stiff: a pose says where
the sword points and which way the shield faces, and the hands are turned to suit. The figure is
stood over the middle of its feet. Colours are read from the sculpt's texture and gathered into a
small palette (bake_iron_keeper.py `finish`).

It prints the line for render/figureModels.js STANCES: copy it there. It writes
tools/blender/baked/skeleton.json in Everwake coordinates (x forward, y up, feet at y = 0);
build_models.py reads that file in place of its scripted skeleton, so run it afterwards to
rebuild the pack.

The source is large and is not needed to build the pack: only the baked file is.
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

SRC_DIR = os.path.join(bake.ROOT, "Models", "skeleton")
SRC = "skeleton-warrior-rigged.glb"
OUT_PATH = os.path.join(bake.ROOT, "tools", "blender", "baked", "skeleton.json")

# ---- the dials -------------------------------------------------------------
HEIGHT = 0.70          # the top of the helm as it stands, in Everwake model units (before MODEL_SCALE)
THIN = 220000          # the sculpt is thinned to this many triangles before anything else
# The sculpt is many loose and tangled shells, which will not decimate far (it stops near 27,000
# triangles): it is first wrapped in one clean skin of this fineness, in source units (the figure
# is about 1.9 tall). The colours are still read from the sculpt itself. Coarser, and the ribs
# and the fingers run together.
SKIN = 0.007
TRIS = 3600
PALETTE = 24           # flat colours (one material each in the pack)
# Each colour is raised (c ** GAMMA * GAIN, on the stored 0..1 value) and the metalness scaled.
COLOUR_GAMMA = 0.9
COLOUR_GAIN = 1.25      # the iron and the leather are dark in the game's light
METAL_SCALE = 0.4
# The figure is stood over the middle of its feet, not of its whole width: the sword reaches
# further out than the shield. What lies below this share of its height is taken for the feet.
FEET = 0.08
HANDS = ("Hand.R", "Hand.L")   # the sword's and the shield's

# ---- the poses ---------------------------------------------------------------
# Source space is Blender's: the figure faces -Y, its left (the shield's side) is +X, Z is up, and
# it is about 1.9 tall. Turns are in degrees: about X, a positive turn tips what is above forward
# (and swings what hangs below back); about Z, a positive turn brings the right shoulder forward.
# A pose's dials (what is not given is as the sculpt stands):
#   hips            how far the hips go (to the left, back, up);
#   lean, twist     the hips, the waist and the chest each tipped forward, and turned;
#   neck_tip, neck_turn   the head tipped forward and turned;
#   step_L, step_R  where the feet go; foot_yaw_R: how far the right foot turns out (below 0);
#   hand            the sword hand, from the right shoulder; elbow: the way that elbow points;
#   pitch           the sword, from its hilt to its point: 0 level and forward, 90 straight up,
#                   past that back over the shoulder; below 0 the point hangs;
#   out             the sword turned out to the right of straight ahead;
#   roll            the blade's edge turned out of the plane of the swing (0: it cuts);
#   shield_hand     the shield hand, from the left shoulder; elbow_L: the way that elbow points;
#   shield          the way the shield's face looks: turned out to the left of straight ahead, and tipped up.
# A fight is seen from the skeleton's left, the shield's side (it faces the wanderer, and the camera
# looks across them): the shield is held before the body, not at its near side, where it would hide
# the figure, and the sword goes up over the head, where it is seen past it.
SWAY = {"hips": (0.014, 0.004, -0.005), "lean": (0.0, -0.8, -1.4), "neck_turn": -6.0, "hand": (0.0, 0.004, 0.012), "pitch": 4.0, "shield_hand": (0.0, -0.006, 0.010)}
SWAY_SECONDS = 4.6
BLOCK = {
    "hips": (0.0, -0.05, -0.13),
    "lean": (7.0, 6.0, 5.0), "twist": (4.0, 5.0, 5.0),
    "neck_tip": -12.0, "neck_turn": -8.0,
    "step_L": (-0.04, -0.20, 0.0), "step_R": (-0.02, 0.14, 0.0), "foot_yaw_R": -22.0,
    "hand": (-0.14, 0.14, -0.42), "elbow": (-0.6, 1.0, 0.0),
    "pitch": 12.0, "out": 26.0, "roll": 0.0,
    "shield_hand": (-0.17, -0.40, -0.10), "elbow_L": (0.8, 0.2, -1.0),
    "shield": (-4.0, 4.0),
}
WINDUP = {
    "hips": (-0.03, 0.10, -0.06),
    "lean": (-3.0, -4.0, -4.0), "twist": (-8.0, -11.0, -12.0),
    "neck_tip": 4.0, "neck_turn": 24.0,
    "step_L": (0.0, -0.06, 0.0), "step_R": (-0.05, 0.20, 0.0), "foot_yaw_R": -24.0,
    "hand": (-0.14, 0.05, 0.30), "elbow": (-0.8, -0.5, 0.2),
    "pitch": 128.0, "out": 0.0, "roll": 0.0,
    "shield_hand": (-0.08, -0.38, -0.22), "elbow_L": (0.8, 0.3, -0.8),
    "shield": (10.0, 2.0),
}
STRIKE = {
    "hips": (-0.10, -0.22, -0.12),
    "lean": (10.0, 10.0, 9.0), "twist": (7.0, 10.0, 12.0),
    "neck_tip": -20.0, "neck_turn": -18.0,
    "step_L": (0.0, 0.0, 0.0), "step_R": (0.03, -0.34, 0.0), "foot_yaw_R": -6.0,
    "hand": (0.04, -0.47, -0.22), "elbow": (-0.6, 0.3, -1.0),
    "pitch": -26.0, "out": 0.0, "roll": 0.0,
    "shield_hand": (0.20, 0.02, -0.40), "elbow_L": (0.9, 0.6, -0.2),
    "shield": (62.0, 0.0),
}
# The blow's poses: (name, where on the track, which two stations it lies between and how far).
BLOW = (
    ("up1", 0.25, "IDLE", "WINDUP", 0.25), ("up2", 0.5, "IDLE", "WINDUP", 0.5), ("up3", 0.75, "IDLE", "WINDUP", 0.75), ("windup", 1.0, "IDLE", "WINDUP", 1.0),
    ("swing1", 1.25, "WINDUP", "STRIKE", 0.25), ("swing2", 1.5, "WINDUP", "STRIKE", 0.5), ("swing3", 1.75, "WINDUP", "STRIKE", 0.75), ("strike", 2.0, "WINDUP", "STRIKE", 1.0),
    ("recover", 2.5, "STRIKE", "IDLE", 0.5),
)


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


def axes_of(points):
    """(the middle of some points, the three ways they lie, longest first)."""
    pts = np.array([p[:] for p in points], dtype=np.float64)
    mid = pts.mean(axis=0)
    ways = np.linalg.svd(pts - mid, full_matrices=False)[2]
    return Vector(mid), [Vector(w) for w in ways]


def sword_frame(pitch, out, roll):
    """The sword as a pose's dials have it: a rotation whose columns are the blade's edge, its flat and its length (hilt to point)."""
    p = math.radians(pitch)
    turn = Matrix.Rotation(math.radians(-out), 3, 'Z')
    along = turn @ Vector((0.0, -math.cos(p), math.sin(p)))
    edge = Matrix.Rotation(math.radians(roll), 3, along) @ (turn @ Vector((0.0, -math.sin(p), -math.cos(p))))
    return Matrix((edge, along.cross(edge), along)).transposed()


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

    # ---- the sculpt thinned, at rest, keeping its weights and its texture's layout
    mod = body.modifiers.new("thin", "DECIMATE")
    mod.ratio = min(1.0, THIN / max(1, len(body.data.polygons)))
    with bpy.context.temp_override(object=body, active_object=body, selected_objects=[body], selected_editable_objects=[body]):
        bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)  # before the armature
        bpy.ops.object.modifier_apply(modifier=mod.name)
    thin = body.data
    print(f"  thinned to {len(thin.polygons)} faces; bones: {bones}")
    weights = wanderer.Weights(body, bones)
    base_img, mr_img = bake.material_images(body)
    source = bake.Source(thin, bake.pixels(base_img), bake.pixels(mr_img))

    # ---- one skin round it, made small, on the sculpt's weights
    low = bake.decimated(skinned(thin), TRIS, "body_low")
    rest = np.array([v.co[:] for v in low.vertices], dtype=np.float64)
    skin_w = weights.of(low, HANDS)
    print(f"  body    {len(low.polygons):5d} tris, {len(low.vertices)} vertices")
    floor, top = rest[:, 2].min(), rest[:, 2].max()
    feet_pts = rest[rest[:, 2] < floor + FEET * (top - floor)]
    centre = np.array([(feet_pts[:, 0].min() + feet_pts[:, 0].max()) / 2.0, (feet_pts[:, 1].min() + feet_pts[:, 1].max()) / 2.0, 0.0])
    print(f"  floor {floor:+.3f}, top {top:+.3f}; the middle of its feet ({centre[0]:+.3f}, {centre[1]:+.3f})")

    world = arm.matrix_world.copy()
    rest_inv = {b.name: (world @ b.matrix_local).inverted() for b in arm.data.bones}

    def now():
        """The small mesh as the rig has it, moved by its bones, over the middle of its feet."""
        bpy.context.view_layer.update()
        mats = np.array([np.array(world @ arm.pose.bones[b].matrix @ rest_inv[b]) for b in bones])    # (bones, 4, 4)
        h = np.concatenate([rest, np.ones((len(rest), 1))], axis=1)                                   # (verts, 4)
        moved = np.einsum('bij,vj->vbi', mats, h)[:, :, :3]                                           # (verts, bones, 3)
        return (moved * skin_w[:, :, None]).sum(axis=1) - centre

    # ---- the sword and the shield, as the sculpt holds them
    held = lambda bone: [weights.co[i] for i in np.nonzero(weights.w[:, bones.index(bone)] >= wanderer.STIFF)[0]]
    basis0 = rig.basis()
    hand_R, hand_L = rig.matrix("Hand.R").to_3x3(), rig.matrix("Hand.L").to_3x3()
    sword_mid, (along0, edge0, _flat) = axes_of(held("Hand.R"))
    along0 *= 1.0 if (sword_mid - rig.head("Hand.R")).dot(along0) > 0.0 else -1.0
    pitch0 = math.degrees(math.atan2(along0.z, math.hypot(along0.x, along0.y)))
    out0 = math.degrees(math.atan2(-along0.x, -along0.y))
    plain = sword_frame(pitch0, out0, 0.0).col[0]
    edge0 = (edge0 - along0 * edge0.dot(along0)).normalized()
    edge0 *= 1.0 if edge0.dot(plain) > 0.0 else -1.0             # (a blade has two edges: the one nearer the swing's plane)
    roll0 = math.degrees(math.atan2(plain.cross(edge0).dot(along0), plain.dot(edge0)))
    sword_in_hand = hand_R.inverted() @ Matrix((edge0, along0.cross(edge0), along0)).transposed()
    shield_mid, (_a, _b, face0) = axes_of(held("Hand.L"))
    face0 *= 1.0 if face0.dot(Vector((shield_mid.x - rig.head("Hips").x, -0.3, 0.0))) > 0.0 else -1.0   # its face looks forward and away from the body
    face_in_hand = hand_L.inverted() @ face0
    mid_in_hand = rig.matrix("Hand.L").inverted() @ shield_mid
    print(f"  sword: pitch {pitch0:+.0f}, out {out0:+.0f}, roll {roll0:+.0f} as sculpted; its middle {(sword_mid - rig.head('Hand.R')).length:.2f} from the wrist")
    print(f"  shield: its face looks ({face0.x:+.2f}, {face0.y:+.2f}, {face0.z:+.2f}) as sculpted; its middle {(shield_mid - rig.head('Hand.L')).length:.2f} from the wrist")

    feet = {s: (rig.head(f"Foot.{s}"), rig.matrix(f"Foot.{s}").to_3x3()) for s in "LR"}
    bend = lambda a, joint, end: rig.head(joint) - (rig.head(a) + rig.head(end)) / 2.0     # the way a knee or an elbow points
    rel0 = {s: rig.matrix(f"Forearm.{s}").to_3x3().inverted() @ rig.matrix(f"Hand.{s}").to_3x3() for s in "LR"}
    stations = {"IDLE": {
        "hips": (0.0, 0.0, 0.0), "lean": (0.0, 0.0, 0.0), "twist": (0.0, 0.0, 0.0), "neck_tip": 0.0, "neck_turn": 0.0,
        "step_L": (0.0, 0.0, 0.0), "step_R": (0.0, 0.0, 0.0), "foot_yaw_R": 0.0,
        "hand": tuple(rig.head("Hand.R") - rig.head("UpperArm.R")), "elbow": tuple(bend("UpperArm.R", "Forearm.R", "Hand.R").normalized()),
        "pitch": pitch0, "out": out0, "roll": roll0,
        "shield_hand": tuple(rig.head("Hand.L") - rig.head("UpperArm.L")), "elbow_L": tuple(bend("UpperArm.L", "Forearm.L", "Hand.L").normalized()),
        "shield": (math.degrees(math.atan2(face0.x, -face0.y)), math.degrees(math.asin(max(-1.0, min(1.0, face0.z))))),
    }}
    for name, dials in (("BLOCK", BLOCK), ("WINDUP", WINDUP), ("STRIKE", STRIKE)):
        stations[name] = {**stations["IDLE"], **dials}

    def wrist(s):
        """How far a hand is turned from the way its forearm carries it as sculpted, in degrees."""
        rel = rig.matrix(f"Forearm.{s}").to_3x3().inverted() @ rig.matrix(f"Hand.{s}").to_3x3()
        return math.degrees((rel @ rel0[s].inverted()).to_quaternion().angle)

    def untwist(s):
        """Turn a forearm about its own length to face the way its hand has been turned, so the wrist bends and is not wrung."""
        fore, hand = f"Forearm.{s}", f"Hand.{s}"
        f3 = rig.matrix(fore).to_3x3()
        q = ((f3.inverted() @ rig.matrix(hand).to_3x3()) @ rel0[s].inverted()).to_quaternion()
        angle = 2.0 * math.atan2(q.y, q.w)
        angle = (angle + math.pi) % (2.0 * math.pi) - math.pi
        keep = rig.matrix(hand).copy()
        rig.turn(fore, (f3 @ Vector((0.0, 1.0, 0.0))).normalized(), math.degrees(angle))
        rig.set(hand, keep)

    def mixed(a, b, u):
        """Dials `u` of the way from `a` to `b`: each hand goes round its shoulder (its way and its distance each a share of the two), not straight through it."""
        d = {k: (tuple(x + (y - x) * u for x, y in zip(a[k], b[k])) if isinstance(a[k], tuple) else a[k] + (b[k] - a[k]) * u) for k in a}
        for k in ("hand", "shield_hand"):
            va, vb = Vector(a[k]), Vector(b[k])
            d[k] = tuple(va.normalized().slerp(vb.normalized(), u) * (va.length + (vb.length - va.length) * u))
        return d

    def figure(d):
        """The figure as a pose's dials have it. Returns how far a limb misses where it was asked to be."""
        rig.restore(basis0)
        rig.shift("Hips", Vector(d["hips"]))
        for name, lean, twist in zip(("Hips", "Spine", "Chest"), d["lean"], d["twist"]):
            rig.turn(name, 'X', lean)
            rig.turn(name, 'Z', twist)
        rig.turn("Neck", 'X', d["neck_tip"])
        rig.turn("Neck", 'Z', d["neck_turn"])
        miss = 0.0
        for s, sign in (("L", 1.0), ("R", -1.0)):
            foot, rot = feet[s]
            rig.reach(f"Thigh.{s}", f"Shin.{s}", f"Foot.{s}", foot + Vector(d[f"step_{s}"]), (0.25 * sign, -1.0, 0.1))
            miss = max(miss, (rig.head(f"Foot.{s}") - foot - Vector(d[f"step_{s}"])).length)
            rig.hold(f"Foot.{s}", rot, d["foot_yaw_R"] if s == "R" else 0.0)
        # The sword hand: set from the shoulder, and turned to hold the sword where the pose has it.
        want = rig.head("UpperArm.R") + Vector(d["hand"])
        rig.reach("UpperArm.R", "Forearm.R", "Hand.R", want, Vector(d["elbow"]))
        miss = max(miss, (rig.head("Hand.R") - want).length)
        hold = (sword_frame(d["pitch"], d["out"], d["roll"]) @ sword_in_hand.inverted()).to_4x4()
        hold.translation = rig.head("Hand.R")
        rig.set("Hand.R", hold)
        untwist("R")
        # The shield hand: set from the shoulder, and turned the least that faces the shield the way the pose has it.
        want = rig.head("UpperArm.L") + Vector(d["shield_hand"])
        rig.reach("UpperArm.L", "Forearm.L", "Hand.L", want, Vector(d["elbow_L"]))
        miss = max(miss, (rig.head("Hand.L") - want).length)
        yaw, tip = (math.radians(x) for x in d["shield"])
        face = Vector((math.sin(yaw) * math.cos(tip), -math.cos(yaw) * math.cos(tip), math.sin(tip)))
        at = rig.head("Hand.L")
        q = (rig.matrix("Hand.L").to_3x3() @ face_in_hand).rotation_difference(face)
        rig.set("Hand.L", Matrix.Translation(at) @ q.to_matrix().to_4x4() @ Matrix.Translation(-at) @ rig.matrix("Hand.L"))
        untwist("L")
        return miss

    at = {}

    def record(pose, d):
        miss = figure(d)
        at[pose] = now()
        pts = at[pose]
        point = rig.head("Hand.R") + (rig.matrix("Hand.R").to_3x3() @ sword_in_hand).col[2] * 0.6 - Vector(centre)
        boss = rig.matrix("Hand.L") @ mid_in_hand - Vector(centre)
        print(f"  pose {pose:8s} lowest {pts[:, 2].min() - floor:+.3f} | top {pts[:, 2].max() - floor:.2f} | forward to {-pts[:, 1].min():.2f}, back to {pts[:, 1].max():.2f} | x {pts[:, 0].min():+.2f}..{pts[:, 0].max():+.2f}"
              f" | sword towards ({point.x:+.2f}, {point.y:+.2f}, {point.z - floor:.2f}) | shield at ({boss.x:+.2f}, {boss.y:+.2f}, {boss.z - floor:.2f}) | wrists L {wrist('L'):3.0f} R {wrist('R'):3.0f} | a limb misses by {miss:.3f}")

    asis = now()
    record("base", stations["IDLE"])
    print(f"  standing, posed from its own dials, is within {np.abs(at['base'] - asis).max():.4f} of the sculpt as it stands")
    record("sway", {k: (tuple(x + y for x, y in zip(v, SWAY[k])) if isinstance(v, tuple) else v + SWAY[k]) if k in SWAY else v for k, v in stations["IDLE"].items()})
    record("block1", mixed(stations["IDLE"], stations["BLOCK"], 0.5))
    record("block", stations["BLOCK"])
    for pose, _place, was, to, u in BLOW:
        record(pose, mixed(stations[was], stations[to], u))
    rig.restore(basis0)

    blow = [b[0] for b in BLOW]
    order = ["base", "sway", "block1", "block", *blow]
    track = ", ".join(f"[{place:g}, '{pose}']" for pose, place, *_ in BLOW)
    print("  STANCES (render/figureModels.js): skeleton: Object.freeze({ track: Object.freeze([[-1, 'block'], [-0.5, 'block1'], [0, null], %s, [3, null]]), wrap: 3, wrapFrom: 1.1, sway: 'sway', swaySeconds: %g, ease: 10 }),"
          % (track, SWAY_SECONDS))
    if "--sheet" in bake.ARGV:
        bpy.data.objects.remove(body)
        wanderer.sheet(bake.ARGV[bake.ARGV.index("--sheet") + 1], {"body": low}, {pose: {"body": pts} for pose, pts in at.items()}, floor,
                       [["base", "sway", "block1", "block", "recover"], blow[:4], blow[4:8]], ("body",), "skeleton")

    if "--only" in bake.ARGV:   # (for a quicker look with --preview: the file written is then not the whole figure)
        wanted = bake.ARGV[bake.ARGV.index("--only") + 1].split(",")
        order = ["base"] + [p for p in order if p in wanted]
    parts = [("body", low, source, {pose: [Vector(p) for p in at[pose]] for pose in order})]
    bake.finish(parts, {}, floor, at["base"][:, 2].max() - floor, HEIGHT, OUT_PATH,
                "Models/skeleton, baked by tools/blender/bake_skeleton.py", "skeleton",
                palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE)


if __name__ == "__main__":
    main()
