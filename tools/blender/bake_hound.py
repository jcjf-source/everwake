"""
Bakes the sculpted Hound (Models/hound/Everwake-Hound.glb: one rigged, textured mesh, a
gaunt werewolf on two legs, with an idle and a walk) down to what Everwake's figures are:
one small mesh of flat-coloured triangles. As the Stair-warden (bake_stair_warden.py, whose
steps these are) it is written in more than one pose on the same triangles, so the game can
move it between them (render/glFigures.js):

  base            the first frame of the idle;
  sway            the frame of the idle furthest from it (the game rocks between the two,
                  once round in the idle's length);
  walk0 .. walk7  the walk, once round, at even times (the game goes round them as the Hound
                  crosses the map, a share of each of the two either side: a straight line from
                  one pose to the next shortens whatever turns, so they are close together).
                  The walk is on the spot: whatever the sculpt's hips travel is taken out.

The sculpt has no fight in it: these are scripted here, from the idle's first frame (the dials
BLOCK, WINDUP, SWEEP and STRIKE, with bake_stair_warden.py's Rig):

  block1, block   the guard: a short step back with the left foot, hunched, the forearms crossed
                  before the face, the claws up (block1 is half way there, so the arms rise in an
                  arc and do not shrink);
  up1, up2,
  windup          the left arm drawn out wide and back, the left shoulder turned away, the weight
                  going back onto the left foot (the left is the side a fight is seen from);
  swing1 .. swing3,
  strike          the blow: a step in with the left foot and the arm swept wide across the front,
                  from out at its left to low at its right;
  recover         on the way back from it to standing.

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_hound.py -- [--preview dir] [--sheet dir]
(--sheet: every scripted pose side by side in two pictures, the quickest look.)

The body is decimated once, in its rest pose and with its bone weights, so the rig still
moves the small mesh: each pose is then that mesh as the rig leaves it. It prints the line
for render/figureModels.js STANCES: copy it there.

It writes tools/blender/baked/hound.json; build_models.py reads it in place of its scripted
Hound, so run that afterwards to rebuild the pack.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402
import bake_stair_warden as warden  # noqa: E402

SRC_DIR = os.path.join(bake.ROOT, "Models", "hound")
SRC = "Everwake-Hound.glb"
OUT_PATH = os.path.join(bake.ROOT, "tools", "blender", "baked", "hound.json")

# ---- the dials -------------------------------------------------------------
HEIGHT = 0.593         # its highest point in the idle's first frame, in Everwake model units (before MODEL_SCALE): as tall as the scripted Hound
BODY_TRIS = 3400
PALETTE = 24           # flat colours (one material each in the pack)
# Each colour is raised (c ** GAMMA * GAIN, on the stored 0..1 value) and the metalness scaled.
COLOUR_GAMMA = 0.85
COLOUR_GAIN = 1.25
METAL_SCALE = 0.0      # hide, fur and claw: nothing here is metal
# The sculpt's eyes are a dull red in dark sockets, the only red on it: a palette colour this
# red (after the lift) is an eye. It glows by GLOW, in GLOW_COLOUR (the ember the Hound's eyes burn with).
GLOW = 1.0
GLOW_COLOUR = (255, 88, 32)
# The hands are small and clawed: they keep more of their triangles.
HAND_BONES = ("Hand.L", "Hand.R")
IDLE = "Idle"          # the action the poses are read from
IDLE_SAMPLES = 16      # how many of its frames are looked at for "sway"
WALK = "Walk"
WALK_POSES = 8         # the walk's poses, at even times round it
FEET = ("Paw.L", "Paw.R")
HIPS = "Pelvis"

# ---- the fight's poses ------------------------------------------------------
# Source space is Blender's: the Hound faces -Y, its left is +X, Z is up, and it is about 2 tall.
# Turns are in degrees: about X, a positive turn tips what is above forward; about Z, a positive
# turn brings the right shoulder forward. A pose's dials (what is not given is as the idle has it):
#   hips            how far the hips go (to the left, back, up);
#   lean, twist     the hips, the waist and the chest each tipped forward, and turned;
#   neck_tip, neck_turn   the head tipped forward and turned;
#   step_L, step_R  where the feet go (the hocks: the paws go with them);
#   hand_L, hand_R  each wrist, from its own shoulder; elbow_L, elbow_R: the way that elbow points;
#   claw_L, claw_R  the hand bent at the wrist, towards the way given by the same dial's "claw_to".
# A fight is seen from the Hound's left (it faces the wanderer, and the camera looks across them): the
# arm that swings and the foot that steps are its left ones, the near ones.
BLOCK = {
    "hips": (0.0, 0.15, -0.10),
    "lean": (4.0, 7.0, 10.0), "twist": (0.0, 0.0, 0.0),
    "neck_tip": 22.0, "neck_turn": 0.0,
    "step_L": (0.03, 0.26, 0.0), "step_R": (0.0, 0.03, 0.0),
    "hand_L": (-0.38, -0.55, 0.04), "elbow_L": (0.4, -0.6, -1.0),
    "hand_R": (0.38, -0.62, 0.10), "elbow_R": (-0.4, -0.6, -1.0),
}
WINDUP = {
    "hips": (0.04, 0.10, -0.06),
    "lean": (-3.0, -4.0, -4.0), "twist": (10.0, 14.0, 16.0),
    "neck_tip": 4.0, "neck_turn": -30.0,
    "step_L": (0.06, 0.22, 0.0), "step_R": (0.0, 0.0, 0.0),
    "hand_L": (0.68, 0.40, 0.18), "elbow_L": (0.2, 1.0, -0.6),
    "hand_R": (-0.10, -0.45, -0.40), "elbow_R": (-1.0, 0.3, -0.5),
}
STRIKE = {
    "hips": (-0.05, -0.26, -0.12),
    "lean": (9.0, 10.0, 9.0), "twist": (-10.0, -14.0, -16.0),
    "neck_tip": -16.0, "neck_turn": 28.0,
    "step_L": (-0.03, -0.32, 0.0), "step_R": (0.0, 0.0, 0.0),
    "hand_L": (-0.55, -0.62, -0.25), "elbow_L": (0.6, 0.2, -1.0),
    "hand_R": (-0.30, 0.28, -0.55), "elbow_R": (-0.6, 1.0, 0.0),
}
# The middle of the swing: half way between the wind-up and the strike in everything but the arm,
# which is straight out before its left shoulder (the two ends are nearly opposite each other
# about the shoulder: this says which way round the arm goes, level and across the front).
SWEEP = {"hand_L": (0.50, -0.72, 0.02), "elbow_L": (0.8, 0.3, -0.6)}
# The blow's poses: (name, where on the track, which two stations it lies between and how far).
BLOW = (
    ("up1", 0.33, "IDLE", "WINDUP", 1.0 / 3.0), ("up2", 0.67, "IDLE", "WINDUP", 2.0 / 3.0), ("windup", 1.0, "IDLE", "WINDUP", 1.0),
    ("swing1", 1.25, "WINDUP", "SWEEP", 0.5), ("swing2", 1.5, "WINDUP", "SWEEP", 1.0), ("swing3", 1.75, "SWEEP", "STRIKE", 0.5), ("strike", 2.0, "SWEEP", "STRIKE", 1.0),
    ("recover", 2.5, "STRIKE", "IDLE", 0.5),
)


def glow_of(rgb):
    """(glow, colour) for a palette colour (0..255) that is an eye, or None."""
    r, g, b = rgb
    return (GLOW, GLOW_COLOUR) if r >= 100 and r - g >= 35 and r - b >= 35 else None


def play(arm, name):
    """Make `name` the armature's one action; returns (first frame, last frame, seconds)."""
    action = next(a for a in bpy.data.actions if a.name == name or a.name.startswith(name + "_") or a.name.startswith(name + "."))
    ad = arm.animation_data or arm.animation_data_create()
    for track in list(ad.nla_tracks):
        ad.nla_tracks.remove(track)
    ad.action = action
    if hasattr(ad, "action_slot") and ad.action_slot is None and len(action.slots):
        ad.action_slot = action.slots[0]
    first, last = action.frame_range
    scene = bpy.context.scene
    return first, last, (last - first) / (scene.render.fps / scene.render.fps_base)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objs = bake.import_glb(SRC, SRC_DIR)
    scene = bpy.context.scene
    arm = next(o for o in objs if o.type == 'ARMATURE')
    body = next(o for o in objs if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers))
    for o in objs:
        if o not in (arm, body):
            bpy.data.objects.remove(o)
    print(f"  actions: {[a.name for a in bpy.data.actions]}; bones: {[b.name for b in arm.data.bones]}")

    # ---- the body: made small once, at rest, and its colours read there
    arm.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    full = bake.world_mesh(body, evaluated=True)
    low = warden.low_body(body, BODY_TRIS, HAND_BONES)
    bpy.context.view_layer.update()
    low_rest = bake.world_mesh(low, evaluated=True)
    print(f"  body    {len(full.polygons):6d} -> {len(low_rest.polygons):5d} tris, at rest")
    arm.data.pose_position = 'POSE'
    base_img, mr_img = bake.material_images(body)
    body_source = bake.Source(full, bake.pixels(base_img), bake.pixels(mr_img))

    def body_at(frame):
        scene.frame_set(int(frame), subframe=frame - int(frame))
        bpy.context.view_layer.update()
        return [v.co.copy() for v in bake.world_mesh(low, evaluated=True).vertices]

    # ---- the idle: its first frame, and the frame furthest from it
    first, last, seconds = play(arm, IDLE)
    poses = {"base": body_at(first)}
    far = 0.0
    for i in range(1, IDLE_SAMPLES):
        frame = first + (last - first) * i / IDLE_SAMPLES
        now = body_at(frame)
        gone = sum((a - b).length for a, b in zip(now, poses["base"])) / len(now)
        if gone > far:
            far, far_frame = gone, frame
            poses["sway"] = now
    xs = [v.x for v in poses["base"]]
    ys = [v.y for v in poses["base"]]
    zs = [v.z for v in poses["base"]]
    floor, top = min(zs), max(zs)
    print(f"  idle: frames {first:.0f} to {last:.0f} ({seconds:.2f} s); frame {far_frame:.1f} is {far:.4f} from the first, on average")
    print(f"  base: x {min(xs):+.3f}..{max(xs):+.3f}  y {min(ys):+.3f}..{max(ys):+.3f}  z {floor:+.3f}..{top:+.3f}")

    # ---- the walk: once round, on the spot
    world = arm.matrix_world
    head = lambda name: world @ arm.pose.bones[name].head
    w_first, w_last, w_seconds = play(arm, WALK)
    frames = [w_first + (w_last - w_first) * i / WALK_POSES for i in range(WALK_POSES)]
    body_at(w_first)
    hips0 = head(HIPS)
    reach = {name: [] for name in FEET}
    for i, frame in enumerate(frames):
        now = body_at(frame)
        gone = head(HIPS) - hips0
        gone.z = 0.0                      # (its rise and fall is the walk's own)
        poses[f"walk{i}"] = [v - gone for v in now]
        for name in FEET:
            reach[name].append((head(name) - head(HIPS)).y)
    # A foot on the ground goes back under the hips for half the walk: twice how far it goes is a stride.
    span = sum(max(r) - min(r) for r in reach.values()) / len(reach)
    scale = HEIGHT / (top - floor)
    print(f"  walk: frames {w_first:.0f} to {w_last:.0f} ({w_seconds:.2f} s); a foot goes {span:.3f} fore and aft of the hips: a stride of {2 * span * scale:.3f} Everwake units a round")
    names = ", ".join(f"'walk{i}'" for i in range(WALK_POSES))
    print(f"  STANCES (render/figureModels.js): hound: {{ track: [[0, null]], sway: 'sway', swaySeconds: {seconds:.1f}, ease: 7, walk: {{ poses: [{names}], stride: {2 * span * scale:.3f} }} }}")

    # ---- the fight's poses: scripted, from the idle's first frame held as a plain pose
    play(arm, IDLE)
    body_at(first)
    rig = warden.Rig(arm)
    idle = rig.basis()
    arm.animation_data_clear()
    rig.restore(idle)
    sides = ("L", "R")
    hocks = {s: (rig.head(f"Hock.{s}"), rig.matrix(f"Hock.{s}").to_3x3()) for s in sides}
    bend = lambda a, joint, end: rig.head(joint) - (rig.head(a) + rig.head(end)) / 2.0     # the way a knee or an elbow points
    knees = {s: bend(f"Thigh.{s}", f"Shin.{s}", f"Hock.{s}") for s in sides}
    stations = {"IDLE": {"hips": (0.0, 0.0, 0.0), "lean": (0.0, 0.0, 0.0), "twist": (0.0, 0.0, 0.0), "neck_tip": 0.0, "neck_turn": 0.0}}
    for s in sides:
        stations["IDLE"][f"step_{s}"] = (0.0, 0.0, 0.0)
        stations["IDLE"][f"hand_{s}"] = tuple(rig.head(f"Hand.{s}") - rig.head(f"UpperArm.{s}"))
        stations["IDLE"][f"elbow_{s}"] = tuple(bend(f"UpperArm.{s}", f"Forearm.{s}", f"Hand.{s}").normalized())

    def mixed(a, b, u):
        """Dials `u` of the way from `a` to `b`: each hand goes round its shoulder (its way and its distance each a share of the two), not straight through it."""
        d = {k: (tuple(x + (y - x) * u for x, y in zip(a[k], b[k])) if isinstance(a[k], tuple) else a[k] + (b[k] - a[k]) * u) for k in a}
        for s in sides:
            va, vb = Vector(a[f"hand_{s}"]), Vector(b[f"hand_{s}"])
            d[f"hand_{s}"] = tuple(va.normalized().slerp(vb.normalized(), u) * (va.length + (vb.length - va.length) * u))
        return d

    for name, dials in (("BLOCK", BLOCK), ("WINDUP", WINDUP), ("STRIKE", STRIKE)):
        stations[name] = {**stations["IDLE"], **dials}
    stations["SWEEP"] = {**mixed(stations["WINDUP"], stations["STRIKE"], 0.5), **SWEEP}

    def figure(d):
        """The Hound as a pose's dials have it."""
        rig.restore(idle)
        rig.shift(HIPS, Vector(d["hips"]))
        for name, lean, twist in zip((HIPS, "Spine", "Chest"), d["lean"], d["twist"]):
            rig.turn(name, 'X', lean)
            rig.turn(name, 'Z', twist)
        rig.turn("Neck", 'X', d["neck_tip"])
        rig.turn("Neck", 'Z', d["neck_turn"])
        miss = 0.0
        for s in sides:
            at, rot = hocks[s]
            rig.reach(f"Thigh.{s}", f"Shin.{s}", f"Hock.{s}", at + Vector(d[f"step_{s}"]), knees[s])
            miss = max(miss, (rig.head(f"Hock.{s}") - at - Vector(d[f"step_{s}"])).length)
            rig.hold(f"Hock.{s}", rot)
            want = rig.head(f"UpperArm.{s}") + Vector(d[f"hand_{s}"])
            rig.reach(f"UpperArm.{s}", f"Forearm.{s}", f"Hand.{s}", want, Vector(d[f"elbow_{s}"]))
            miss = max(miss, (rig.head(f"Hand.{s}") - want).length)
            if d.get(f"claw_{s}"):
                along = (rig.head(f"Hand.{s}") - rig.head(f"Forearm.{s}")).normalized()
                rig.turn(f"Hand.{s}", along.cross(Vector(d[f"claw_to_{s}"])).normalized(), d[f"claw_{s}"])
        return miss

    def record(pose, d):
        miss = figure(d)
        bpy.context.view_layer.update()
        poses[pose] = [v.co.copy() for v in bake.world_mesh(low, evaluated=True).vertices]
        at = poses[pose]
        tip = rig.bones["Hand.L"].tail
        print(f"  pose {pose:8s} lowest {min(v.z for v in at) - floor:+.3f} | top {max(v.z for v in at) - floor:.2f} | forward to {-min(v.y for v in at):.2f}, back to {max(v.y for v in at):.2f}"
              f" | x {min(v.x for v in at):+.2f}..{max(v.x for v in at):+.2f} | left claws ({tip.x:+.2f}, {tip.y:+.2f}, {tip.z - floor:.2f}) | a limb misses by {miss:.3f}")

    figure(stations["IDLE"])
    bpy.context.view_layer.update()
    off = max((a.co - b).length for a, b in zip(bake.world_mesh(low, evaluated=True).vertices, poses["base"]))
    print(f"  the idle, posed from its own dials, is within {off:.4f} of the idle's first frame")
    record("block1", mixed(stations["IDLE"], stations["BLOCK"], 0.5))
    record("block", stations["BLOCK"])
    for pose, _place, was, to, u in BLOW:
        record(pose, mixed(stations[was], stations[to], u))
    rig.restore(idle)
    track = ", ".join(f"[{place:g}, '{pose}']" for pose, place, *_ in BLOW)
    print(f"  STANCES track (render/figureModels.js): track: [[-1, 'block'], [-0.5, 'block1'], [0, null], {track}, [3, null]], wrap: 3, wrapFrom: 1.1")

    if "--sheet" in bake.ARGV:
        for o in (body, low):
            bpy.data.objects.remove(o)
        blow = [b[0] for b in BLOW]
        import bake_wanderer  # (it imports the other bakes itself: brought in here, as bake_iron_keeper.py does)
        bake_wanderer.sheet(bake.ARGV[bake.ARGV.index("--sheet") + 1], {"body": low_rest}, {pose: {"body": pts} for pose, pts in poses.items()}, floor,
                            [["base", "block1", "block", "recover"], blow[:4], blow[4:8]], ("body",), "hound")

    parts = [("body", low_rest, body_source, poses)]
    bake.finish(parts, {"body": None}, floor, top - floor, HEIGHT, OUT_PATH,
                "Models/hound, baked by tools/blender/bake_hound.py", "hound",
                palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE,
                glow_of=glow_of)


if __name__ == "__main__":
    main()
