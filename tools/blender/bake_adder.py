"""
Bakes the sculpted adder (Models/adder/adder.glb: one rigged, textured mesh, a coiled snake
with its neck reared, and an idle) down to what Everwake's figures are: one small mesh of
flat-coloured triangles. As the Hound (bake_hound.py, whose steps these are) it is written
in more than one pose on the same triangles, so the game can move it between them
(render/glFigures.js):

  base            the first frame of the idle;
  sway            the frame of the idle furthest from it (the game rocks between the two,
                  once round in the idle's length).

The sculpt has no fight in it: these are scripted here, from the idle's first frame (the dials
BLOCK, WINDUP and STRIKE: how far each bone of the neck is tipped, with bake_stair_warden.py's Rig):

  block1, block   the guard: the neck drawn back and down over the coils, the head held low and level;
  up1, windup     reared up and back, the neck folded tight behind the head, the nose tipped down;
  swing1, strike  the bite: the neck thrown out straight in front, the head low and far past the coils;
  recover         on the way back from it to how it lies.

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_adder.py -- [--preview dir] [--sheet dir]
(--sheet: every scripted pose side by side in two pictures, the quickest look.)

The body is decimated once, in its rest pose and with its bone weights, so the rig still
moves the small mesh: each pose is then that mesh as the rig leaves it. It prints the line
for render/figureModels.js STANCES: copy it there. (The sculpt has no walk.)

It writes tools/blender/baked/adder.json; build_models.py reads it in place of its scripted
adder, so run that afterwards to rebuild the pack.
"""
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402
import bake_stair_warden as warden  # noqa: E402
import bake_hound as hound  # noqa: E402

SRC_DIR = os.path.join(bake.ROOT, "Models", "adder")
SRC = "adder.glb"
OUT_PATH = os.path.join(bake.ROOT, "tools", "blender", "baked", "adder.json")

# ---- the dials -------------------------------------------------------------
HEIGHT = 0.328         # its highest point in the idle's first frame, in Everwake model units (before MODEL_SCALE): as tall as the scripted adder
BODY_TRIS = 2400
PALETTE = 20           # flat colours (one material each in the pack)
# Each colour is raised (c ** GAMMA * GAIN, on the stored 0..1 value) and the metalness scaled.
COLOUR_GAMMA = 1.0
COLOUR_GAIN = 1.0
METAL_SCALE = 0.0      # scale and fang: nothing here is metal
# The eyes are amber, the warmest and brightest colour on it: a palette colour like that (after
# the lift) is an eye. It glows by GLOW, in GLOW_COLOUR (the scripted adder's eyes).
GLOW = 0.5
GLOW_COLOUR = (242, 206, 108)
IDLE = "Idle"          # the action the poses are read from
IDLE_SAMPLES = 16      # how many of its frames are looked at for "sway"

# ---- the fight's poses ------------------------------------------------------
# Source space is Blender's: the adder faces -Y, Z is up, and it is about 1 tall. The coils lie
# still; the neck rises from them in an S. A pose is how far each of these is tipped from the
# idle's first frame, in degrees, each about its own foot (above 0: what is above it goes forward).
NECK = ("Neck_Lower", "Neck_Mid", "Neck_Upper", "Head")
BLOCK = (-22.0, -30.0, 40.0, 14.0)
WINDUP = (-8.0, -26.0, -30.0, 72.0)
STRIKE = (60.0, 30.0, 0.0, -68.0)
# The blow's poses: (name, where on the track, which two stations it lies between and how far).
BLOW = (
    ("up1", 0.5, "IDLE", "WINDUP", 0.5), ("windup", 1.0, "IDLE", "WINDUP", 1.0),
    ("swing1", 1.5, "WINDUP", "STRIKE", 0.5), ("strike", 2.0, "WINDUP", "STRIKE", 1.0),
    ("recover", 2.5, "STRIKE", "IDLE", 0.5),
)


def glow_of(rgb):
    """(glow, colour) for a palette colour (0..255) that is an eye, or None."""
    r, _g, b = rgb
    return (GLOW, GLOW_COLOUR) if r >= 165 and r - b >= 60 else None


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
    low = warden.low_body(body, BODY_TRIS, ())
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
    first, last, seconds = hound.play(arm, IDLE)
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

    # ---- the fight's poses: scripted, from the idle's first frame held as a plain pose
    body_at(first)
    rig = warden.Rig(arm)
    idle = rig.basis()
    arm.animation_data_clear()
    rig.restore(idle)
    stations = {"IDLE": (0.0, 0.0, 0.0, 0.0), "BLOCK": BLOCK, "WINDUP": WINDUP, "STRIKE": STRIKE}

    def record(pose, was, to, u):
        rig.restore(idle)
        for name, a, b in zip(NECK, stations[was], stations[to]):
            rig.turn(name, 'X', a + (b - a) * u)
        bpy.context.view_layer.update()
        poses[pose] = at = [v.co.copy() for v in bake.world_mesh(low, evaluated=True).vertices]
        nose = rig.bones["Head"].tail
        print(f"  pose {pose:8s} lowest {min(v.z for v in at) - floor:+.3f} | top {max(v.z for v in at) - floor:.2f} | forward to {-min(v.y for v in at):.2f}, back to {max(v.y for v in at):.2f} | nose ({nose.y:+.2f}, {nose.z - floor:.2f})")

    record("block1", "IDLE", "BLOCK", 0.5)
    record("block", "IDLE", "BLOCK", 1.0)
    for pose, _place, was, to, u in BLOW:
        record(pose, was, to, u)
    rig.restore(idle)
    track = ", ".join(f"[{place:g}, '{pose}']" for pose, place, *_ in BLOW)
    print(f"  STANCES (render/figureModels.js): adder: Object.freeze({{ track: Object.freeze([[-1, 'block'], [-0.5, 'block1'], [0, null], {track}, [3, null]]), wrap: 3, wrapFrom: 1.1, sway: 'sway', swaySeconds: {seconds:.1f}, ease: 10 }}),")

    if "--sheet" in bake.ARGV:
        for o in (body, low):
            bpy.data.objects.remove(o)
        import bake_wanderer  # (it imports the other bakes itself: brought in here, as bake_iron_keeper.py does)
        bake_wanderer.sheet(bake.ARGV[bake.ARGV.index("--sheet") + 1], {"body": low_rest}, {pose: {"body": pts} for pose, pts in poses.items()}, floor,
                            [["base", "block1", "block", "recover"], [b[0] for b in BLOW[:4]]], ("body",), "adder")

    parts = [("body", low_rest, body_source, poses)]
    bake.finish(parts, {"body": None}, floor, top - floor, HEIGHT, OUT_PATH,
                "Models/adder, baked by tools/blender/bake_adder.py", "adder",
                palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE,
                glow_of=glow_of)


if __name__ == "__main__":
    main()
