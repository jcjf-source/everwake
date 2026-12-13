"""
Bakes the sculpted adder (Models/adder/adder.glb: one rigged, textured mesh, a coiled snake
with its neck reared, and an idle) down to what Everwake's figures are: one small mesh of
flat-coloured triangles. As the Hound (bake_hound.py, whose steps these are) it is written
in more than one pose on the same triangles, so the game can move it between them
(render/glFigures.js):

  base            the first frame of the idle;
  sway            the frame of the idle furthest from it (the game rocks between the two,
                  once round in the idle's length).

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_adder.py -- [--preview dir]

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
    print(f"  STANCES (render/figureModels.js): adder: {{ track: [[0, null]], sway: 'sway', swaySeconds: {seconds:.1f}, ease: 7 }}")

    parts = [("body", low_rest, body_source, poses)]
    bake.finish(parts, {"body": None}, floor, top - floor, HEIGHT, OUT_PATH,
                "Models/adder, baked by tools/blender/bake_adder.py", "adder",
                palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE,
                glow_of=glow_of)


if __name__ == "__main__":
    main()
