"""
Bakes the sculpted wolf (Models/wolf/wolf-rigged.glb: one rigged, textured mesh, already low in
triangles, with no animation in it) down to what Everwake's figures are: one small mesh of
flat-coloured triangles, in several poses on the same triangles (bake_beast.py, whose steps these
are; its dials are explained there):

  base            the sculpt as it stands;
  sway            its idle's other pose: a breath, the head a little aside, the tail swung;
  block1, block   its guard: it falls back onto its haunches, the head low, the ears flat;
  up1, windup     gathered to spring: back and low in front, the lips just parted;
  swing1, strike  the bite: a lurch forward off its fore feet, the neck out and the jaws open;
  recover         on the way back from it to standing.

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_wolf.py -- [--sheet dir] [--preview dir]

It writes tools/blender/baked/wolf.json; build_models.py reads that file in place of its scripted
wolf, so run it afterwards to rebuild the pack. It prints the line for render/figureModels.js
STANCES: copy it there.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402
import bake_beast as beast  # noqa: E402

# ---- the fight's poses (bake_beast.py explains the dials) -------------------
SWAY = {"hips": (0.0, 0.0, -0.004), "bend": (0.5, 1.0), "neck": (2.0, 7.0), "head": (0.0, 5.0), "tail": 3.0, "tail_swing": 9.0}
BLOCK = {
    "hips": (0.0, 0.10, -0.055), "pitch": 3.0, "bend": (-2.0, -4.0),
    "neck": (-24.0, 0.0), "head": (14.0, 0.0), "ears": 35.0, "tail": -10.0, "jaw": 7.0,
    "step_HL": (0.0, 0.045, 0.0), "step_HR": (0.0, 0.02, 0.0), "step_FL": (0.0, 0.03, 0.0),
}
WINDUP = {
    "hips": (0.0, 0.05, -0.06), "pitch": -7.0,
    "neck": (-10.0, 0.0), "head": (12.0, 0.0), "ears": 20.0, "tail": 12.0, "jaw": 10.0,
}
STRIKE = {
    "hips": (0.0, -0.16, -0.02), "pitch": 4.0, "bend": (1.0, 2.0),
    "neck": (-14.0, 0.0), "head": (16.0, 0.0), "ears": 30.0, "tail": 22.0, "jaw": 42.0,
    "paw_FL": (0.0, -0.15, -0.15), "paw_FR": (0.0, -0.07, -0.21), "curl_FL": 25.0,
    "step_HL": (0.0, -0.06, 0.0), "step_HR": (0.0, -0.02, 0.0),
}

SPEC = {
    "name": "wolf", "script": "bake_wolf.py", "note": "Models/wolf",
    "src_dir": os.path.join(bake.ROOT, "Models", "wolf"), "src": "wolf-rigged.glb",
    "out": os.path.join(bake.ROOT, "tools", "blender", "baked", "wolf.json"),
    "height": 0.464,       # the tips of its ears as it stands, in Everwake model units (before MODEL_SCALE)
    "tris": 2400,
    "keep": ("head",),     # the head holds on to its triangles: the line of the mouth is in them
    "palette": 18,         # flat colours (one material each in the pack)
    "bones": {
        "hips": "hips", "spine": "spine", "chest": "chest", "neck": "neck", "head": "head",
        "ears": ("ear.L", "ear.R"), "tail": ("tail_1", "tail_2", "tail_3", "tail_4"),
        "FL": ("front_upper.L", "front_lower.L", "front_foot.L"), "FR": ("front_upper.R", "front_lower.R", "front_foot.R"),
        "HL": ("hind_upper.L", "hind_lower.L", "hind_foot.L"), "HR": ("hind_upper.R", "hind_lower.R", "hind_foot.R"),
    },
    # The sculpt's mouth is a dark line painted along the muzzle: its corner and its front end
    # (how far back, how high: the source's y and z), half the muzzle's width, and the jaw's depth under the line.
    "jaw": {"corner": (-0.378, 0.160), "front": (-0.455, 0.1405), "half_width": 0.05, "depth": 0.03},
    "stations": {"SWAY": SWAY, "BLOCK": BLOCK, "WINDUP": WINDUP, "STRIKE": STRIKE},
    # The poses: (name, where on the track (None: not on it), which two stations it lies between and how far).
    "poses": (
        ("sway", None, "IDLE", "SWAY", 1.0),
        ("block1", -0.5, "IDLE", "BLOCK", 0.5), ("block", -1.0, "IDLE", "BLOCK", 1.0),
        ("up1", 0.5, "IDLE", "WINDUP", 0.5), ("windup", 1.0, "IDLE", "WINDUP", 1.0),
        ("swing1", 1.5, "WINDUP", "STRIKE", 0.5), ("strike", 2.0, "WINDUP", "STRIKE", 1.0),
        ("recover", 2.5, "STRIKE", "IDLE", 0.5),
    ),
    "wrap": 3, "wrap_from": 1.1, "sway_seconds": 4.2, "ease": 10,
    "sheet": [["base", "sway", "block1", "block"], ["up1", "windup", "swing1", "strike"], ["recover"]],
}


if __name__ == "__main__":
    beast.run(SPEC)
