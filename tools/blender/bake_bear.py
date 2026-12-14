"""
Bakes the sculpted bear (Models/bear/bear-low-poly-rigged.glb: one rigged, textured mesh, already
low in triangles, with no animation in it) down to what Everwake's figures are: one small mesh of
flat-coloured triangles, in several poses on the same triangles (bake_beast.py, whose steps these
are; its dials are explained there):

  base            the sculpt as it stands, on all fours;
  sway            its idle's other pose: a breath, the head a little aside;
  block1, block   its guard: on all fours, sunk back a little, the head low and turned aside
                  (to its left: the side a fight is seen from);
  up1 .. up3,
  windup          reared up on its hind legs, the left paw raised over its shoulder (it holds
                  there while it means to strike);
  swing1, swing2,
  strike          the blow: it comes down forward and the raised paw is swept down in front;
  recover         on the way back from it to standing.

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_bear.py -- [--sheet dir] [--preview dir]

It writes tools/blender/baked/bear.json; build_models.py reads that file in place of its scripted
bear, so run it afterwards to rebuild the pack. It prints the line for render/figureModels.js
STANCES: copy it there.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402
import bake_beast as beast  # noqa: E402

# ---- the fight's poses (bake_beast.py explains the dials) -------------------
SWAY = {"hips": (0.0, 0.0, -0.004), "bend": (0.5, 1.0), "neck": (-2.0, 6.0), "head": (0.0, 4.0)}
BLOCK = {
    "hips": (0.0, 0.04, -0.03), "pitch": -2.0, "twist": (0.0, 5.0),
    "neck": (-10.0, 28.0), "head": (4.0, 30.0),
    "step_HL": (0.0, 0.02, 0.0),
}
WINDUP = {
    "hips": (0.0, 0.07, 0.01), "pitch": 66.0, "bend": (3.0, 5.0),
    "neck": (-32.0, 0.0), "head": (-24.0, 0.0),
    "paw_FL": (0.14, -0.08, 0.25), "curl_FL": -60.0,
    "paw_FR": (-0.02, -0.17, -0.13), "curl_FR": 0.0,
}
STRIKE = {
    "hips": (0.0, -0.07, -0.02), "pitch": 6.0,
    "neck": (-8.0, -8.0), "head": (0.0, -6.0),
    "paw_FL": (0.02, -0.27, -0.22), "curl_FL": 25.0,
    "step_FR": (0.0, -0.05, 0.0), "step_HL": (0.0, -0.03, 0.0),
}

SPEC = {
    "name": "bear", "script": "bake_bear.py", "note": "Models/bear",
    "src_dir": os.path.join(bake.ROOT, "Models", "bear"), "src": "bear-low-poly-rigged.glb",
    "out": os.path.join(bake.ROOT, "tools", "blender", "baked", "bear.json"),
    "height": 0.525,       # the top of the shoulder hump as it stands on all fours, in Everwake model units (before MODEL_SCALE)
    "tris": 2600,
    "keep": ("Front_Paw.L", "Front_Paw.R"),     # the fore paws hold on to their triangles: the claws are small
    "palette": 18,         # flat colours (one material each in the pack)
    "bones": {
        "hips": "Pelvis", "spine": "Spine", "chest": "Chest", "neck": "Neck", "head": "Head",
        "tail": ("Tail",),
        "FL": ("Front_Upper.L", "Front_Lower.L", "Front_Paw.L"), "FR": ("Front_Upper.R", "Front_Lower.R", "Front_Paw.R"),
        "HL": ("Hind_Upper.L", "Hind_Lower.L", "Hind_Paw.L"), "HR": ("Hind_Upper.R", "Hind_Lower.R", "Hind_Paw.R"),
    },
    "stations": {"SWAY": SWAY, "BLOCK": BLOCK, "WINDUP": WINDUP, "STRIKE": STRIKE},
    # The poses: (name, where on the track (None: not on it), which two stations it lies between and how far).
    "poses": (
        ("sway", None, "IDLE", "SWAY", 1.0),
        ("block1", -0.5, "IDLE", "BLOCK", 0.5), ("block", -1.0, "IDLE", "BLOCK", 1.0),
        ("up1", 0.25, "IDLE", "WINDUP", 0.25), ("up2", 0.5, "IDLE", "WINDUP", 0.5), ("up3", 0.75, "IDLE", "WINDUP", 0.75), ("windup", 1.0, "IDLE", "WINDUP", 1.0),
        ("swing1", 1.33, "WINDUP", "STRIKE", 1.0 / 3.0), ("swing2", 1.67, "WINDUP", "STRIKE", 2.0 / 3.0), ("strike", 2.0, "WINDUP", "STRIKE", 1.0),
        ("recover", 2.5, "STRIKE", "IDLE", 0.5),
    ),
    "wrap": 3, "wrap_from": 1.1, "sway_seconds": 5.2, "ease": 10,
    "sheet": [["base", "sway", "block1", "block"], ["up1", "up2", "up3", "windup"], ["swing1", "swing2", "strike", "recover"]],
}


if __name__ == "__main__":
    beast.run(SPEC)
