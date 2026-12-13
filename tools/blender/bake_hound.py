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

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_hound.py -- [--preview dir]

The body is decimated once, in its rest pose and with its bone weights, so the rig still
moves the small mesh: each pose is then that mesh as the rig leaves it. It prints the line
for render/figureModels.js STANCES: copy it there.

It writes tools/blender/baked/hound.json; build_models.py reads it in place of its scripted
Hound, so run that afterwards to rebuild the pack.
"""
import os
import sys

import bpy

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

    parts = [("body", low_rest, body_source, poses)]
    bake.finish(parts, {"body": None}, floor, top - floor, HEIGHT, OUT_PATH,
                "Models/hound, baked by tools/blender/bake_hound.py", "hound",
                palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE,
                glow_of=glow_of)


if __name__ == "__main__":
    main()
