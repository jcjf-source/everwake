"""
Bakes the sculpted boar (Models/boar/boar-rigged.glb: one rigged, textured mesh, already low in
triangles, with no animation in it) down to what Everwake's figures are: one small mesh of
flat-coloured triangles, in several poses on the same triangles (bake_beast.py, whose steps these
are; its dials are explained there):

  base            the sculpt as it stands;
  sway            its idle's other pose: a breath, the head a little aside, the tail swung;
  block1, block   its guard: it falls back a step, the head down and the tusks forward;
  up1, windup     gathered to charge: its weight back, the head low, the near fore foot lifted to paw the ground;
  swing1, strike  the charge: a lurch forward off its fore feet, the head thrown up to gore;
  recover         on the way back from it to standing.

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_boar.py -- [--sheet dir] [--preview dir]

It writes tools/blender/baked/boar.json; build_models.py reads that file in place of its scripted
boar, so run it afterwards to rebuild the pack. It prints the line for render/figureModels.js
STANCES: copy it there.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402
import bake_beast as beast  # noqa: E402

# ---- the fight's poses (bake_beast.py explains the dials) -------------------
SWAY = {"hips": (0.0, 0.0, -0.003), "bend": (0.4, 0.8), "neck": (1.5, 6.0), "head": (0.0, 4.0), "tail_swing": 12.0}
BLOCK = {
    "hips": (0.0, 0.08, -0.03), "pitch": -3.0,
    "neck": (-16.0, 0.0), "head": (-8.0, 0.0), "tail": 12.0,
    "step_HL": (0.0, 0.04, 0.0), "step_HR": (0.0, 0.015, 0.0), "step_FL": (0.0, 0.025, 0.0),
}
WINDUP = {
    "hips": (0.0, 0.06, -0.035), "pitch": -6.0,
    "neck": (-20.0, 0.0), "head": (-12.0, 0.0), "tail": 25.0,
    "paw_FL": (0.0, 0.025, -0.185), "curl_FL": -35.0,
}
STRIKE = {
    "hips": (0.0, -0.10, -0.01), "pitch": 2.0, "bend": (1.0, 2.0),
    "neck": (14.0, 0.0), "head": (16.0, 0.0), "tail": 40.0,
    "paw_FL": (0.0, -0.15, -0.13), "paw_FR": (0.0, -0.08, -0.18), "curl_FL": 20.0,
    "step_HL": (0.0, -0.05, 0.0), "step_HR": (0.0, -0.01, 0.0),
}

SPEC = {
    "name": "boar", "script": "bake_boar.py", "note": "Models/boar",
    "src_dir": os.path.join(bake.ROOT, "Models", "boar"), "src": "boar-rigged.glb",
    "out": os.path.join(bake.ROOT, "tools", "blender", "baked", "boar.json"),
    "height": 0.444,       # the top of the bristles on its shoulders as it stands, in Everwake model units (before MODEL_SCALE)
    "tris": 2600,
    "keep": ("head",),     # the head holds on to its triangles: the tusks are small
    "palette": 18,         # flat colours (one material each in the pack)
    "bones": {
        "hips": "hips", "spine": "spine", "chest": "chest", "neck": "neck", "head": "head",
        "tail": ("tail_01", "tail_02", "tail_03", "tail_04"),
        "FL": ("front_upper.L", "front_lower.L", "front_pastern.L"), "FR": ("front_upper.R", "front_lower.R", "front_pastern.R"),
        "HL": ("hind_upper.L", "hind_lower.L", "hind_pastern.L"), "HR": ("hind_upper.R", "hind_lower.R", "hind_pastern.R"),
    },
    "stations": {"SWAY": SWAY, "BLOCK": BLOCK, "WINDUP": WINDUP, "STRIKE": STRIKE},
    # The poses: (name, where on the track (None: not on it), which two stations it lies between and how far).
    "poses": (
        ("sway", None, "IDLE", "SWAY", 1.0),
        ("block1", -0.5, "IDLE", "BLOCK", 0.5), ("block", -1.0, "IDLE", "BLOCK", 1.0),
        ("up1", 0.5, "IDLE", "WINDUP", 0.5), ("windup", 1.0, "IDLE", "WINDUP", 1.0),
        ("swing1", 1.5, "WINDUP", "STRIKE", 0.5), ("strike", 2.0, "WINDUP", "STRIKE", 1.0),
        ("recover", 2.5, "STRIKE", "IDLE", 0.5),
    ),
    "wrap": 3, "wrap_from": 1.1, "sway_seconds": 4.6, "ease": 10,
    "sheet": [["base", "sway", "block1", "block"], ["up1", "windup", "swing1", "strike"], ["recover"]],
}


if __name__ == "__main__":
    beast.run(SPEC)
