"""
Bakes the sculpted Thorn-keeper (Models/thornKeeper/thornkeeper-v6.glb: a rigged, hooded and
antlered figure in a green cloak, a thorn spear in its right hand and a round woven shield on
its left, each glove a mesh of its own, with an idle animation) down to what Everwake's figures
are: one small mesh of flat-coloured triangles. As the Stair-warden (bake_stair_warden.py, whose
steps these are) it is written in several poses on the same triangles, so the game can move it
between them (render/glFigures.js):

  base            the first frame of the idle;
  sway            the frame of the idle furthest from it (the game rocks between the two, once
                  round in the idle's six seconds);
  block           one step forward, the shield brought round in front of the body;
  up1 .. up3      on the way from the idle to the aim: the spear hand lifts past the shoulder as
                  the spear tips forward (a straight line from one pose to the next shortens
                  whatever turns, so the keys are close together);
  aim             drawn back onto the right foot, the spear hand up beside the head, the spear
                  levelled over the shoulder and pointed at the wanderer.

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_thorn_keeper.py -- [--preview dir]

Every part is skinned to the rig (the spear and the shield each wholly to a mount bone on its
hand), so each is decimated once, at rest and with its bone weights, and a pose is that small
mesh as the rig leaves it. The hands have finger bones and already grip: nothing is closed here.
The body, the spear and the shield are textured; the gloves and the shield's handle are plain
materials, read as their own colours (`PartSource`). It prints the line for
render/figureModels.js STANCES: copy it there.

It writes tools/blender/baked/thornKeeper.json; build_models.py reads it in place of its
scripted Thorn-keeper, so run that afterwards to rebuild the pack.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402
import bake_stair_warden as warden  # noqa: E402

SRC_DIR = os.path.join(bake.ROOT, "Models", "thornKeeper")
SRC = "thornkeeper-v6.glb"
OUT_PATH = os.path.join(bake.ROOT, "tools", "blender", "baked", "thornKeeper.json")

# ---- the dials -------------------------------------------------------------
HEIGHT = 1.06          # the tips of the antlers, in Everwake model units (before MODEL_SCALE): the hood's top is at about 0.79
# The parts (what its object's name holds) and the triangles each is cut to.
PARTS = (("body", "Body", 3600), ("glove_l", "Shield glove", 150), ("glove_r", "Spear glove", 150), ("spear", "Thorn Spear", 260), ("shield", "Woven Shield", 700))
PALETTE = 28           # flat colours (one material each in the pack)
# Each colour is raised (c ** GAMMA * GAIN, on the stored 0..1 value) and the metalness scaled.
COLOUR_GAMMA = 0.9
COLOUR_GAIN = 1.15
METAL_SCALE = 0.0      # cloth, wood and leaf: nothing here is metal
# The idle is 144 frames, six seconds. The figure is written at IDLE_BASE; "sway" is whichever
# of the frames looked at (every IDLE_STEP) moves the body furthest from it.
IDLE_BASE = 0
IDLE_FRAMES = 144
IDLE_STEP = 12
IDLE_SECONDS = 6.0

# Source space is Blender's: the figure faces -Y, its left (the shield's side) is +X, Z is up; the
# hood's top is at about 1.76 and the antlers' tips at 2.35.
# Turns are in degrees: about X, a positive turn tips what is above forward (and swings what
# hangs below back); about Z, a positive turn brings the right shoulder forward.
BLOCK = {
    "hips": (0.0, -0.17, -0.06),        # the hips go forward and down
    "lean": (5.0, 5.0, 4.0),            # the hips, the waist and the chest each tip forward
    "twist": (-3.0, -4.0, -5.0),        # and turn the shield shoulder forward
    "neck_tip": -12.0,                  # the head stays up, looking over the rim
    "neck_turn": 12.0,                  # and facing front
    "step_L": (0.0, -0.34, 0.0),        # the left foot steps forward
    "step_R": (0.0, 0.03, 0.0),
    "shield_at": (0.10, -0.64, 1.10),   # the middle of the shield: before the body, not out to the left of it
    "shield_yaw": 0.0,                  # its face square to the front
    "shield_tip": 4.0,                  # its top tipped forward
    "shoulder_L": -14.0,                # the left collar bone swung forward (about Z)
    "spear_arm": 8.0,                   # the spear arm drawn back a little (about X)
}
AIM = {
    "hips": (-0.03, 0.10, -0.04),       # the hips go back, over the right foot
    "lean": (-2.0, -3.0, -3.0),         # tipped back a little
    "twist": (-5.0, -7.0, -8.0),        # the hips, waist and chest turn the spear shoulder back
    "neck_tip": 4.0,
    "neck_turn": 19.0,                  # the head keeps facing front
    "step_L": (0.0, -0.04, 0.0),
    "step_R": (-0.05, 0.24, 0.0),       # the right foot steps back
    "foot_yaw_R": -24.0,                # and turns out
    "shield_arm": (0.0, 0.0, 0.0),      # the shield arm, turned about X, Y and Z
    "hand": (-0.16, 0.03, 0.22),        # the spear hand, from the right shoulder: out and up beside the head, the shaft clear of the mantle's thorns
    "elbow": (-1.0, 0.7, -0.5),         # the way the elbow points: out to the right, back and down
    # What the spear points at: the wanderer's chest, in this figure's own space. In a fight the two stand a hex
    # apart (1.73 hex sizes) and are drawn half as large again: a unit here is 1.19 hex sizes there, and the
    # wanderer's chest is about 1.1 hex sizes up.
    "at": (0.0, -1.45, 0.92),
    "slide": -0.15,                     # how far the shaft slides back through the hand (below 0: forward, so it is held nearer the butt and its end stays out of the antlers)
}
AIM_KEYS = 4           # the poses from the idle to the aim, the aim among them, at even shares of the way
SKIRT = 0.8            # how much of a leg's swing the cloth before it takes


def srgb(c):
    return c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1.0 / 2.4) - 0.055


_pixels = {}


def look_of(mat):
    """(base colour pixels or None, metal-roughness pixels or None, its plain (r, g, b, rough, metal)) of a material."""
    base = mr = None
    for link in mat.node_tree.links:
        img = getattr(link.from_node, "image", None)
        if img is None:
            continue
        if link.to_socket.name == "Base Color":
            base = img
        elif link.to_node.type == "SEPARATE_COLOR":
            mr = img
    px = []
    for img in (base, mr):
        if img is not None and img.name not in _pixels:
            _pixels[img.name] = bake.pixels(img)
        px.append(_pixels[img.name] if img is not None else None)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    c = bsdf.inputs["Base Color"].default_value
    plain = (srgb(c[0]), srgb(c[1]), srgb(c[2]), bsdf.inputs["Roughness"].default_value, bsdf.inputs["Metallic"].default_value)
    return px[0], px[1], plain


class PartSource(bake.Source):
    """A full-detail mesh of more than one material, some textured and some plain, to read colours from."""

    def __init__(self, me):
        super().__init__(me, None, None)
        self.mat = [t.material_index for t in me.loop_triangles]
        self.looks = [look_of(m) for m in me.materials]

    def sample(self, p):
        _loc, _n, idx, _d = self.bvh.find_nearest(p)
        self.base, self.mr, plain = self.looks[self.mat[idx]]
        return plain if self.base is None else super().sample(p)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objs = bake.import_glb(SRC, SRC_DIR)
    scene = bpy.context.scene
    arm = next(o for o in objs if o.type == 'ARMATURE')
    meshes = {name: next(o for o in objs if o.type == 'MESH' and key in o.name) for name, key, _tris in PARTS}
    for o in objs:
        if o is not arm and o not in meshes.values():
            bpy.data.objects.remove(o)
    rig = warden.Rig(arm)

    # ---- every part made small once, at rest, and its colours read there
    arm.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    sources = {name: PartSource(bake.world_mesh(o, evaluated=True)) for name, o in meshes.items()}
    low = {name: warden.low_body(meshes[name], tris, ()) for name, _key, tris in PARTS}
    bpy.context.view_layer.update()
    low_rest = {name: bake.world_mesh(o, evaluated=True) for name, o in low.items()}
    for name, o in meshes.items():
        print(f"  {name:8s} {len(o.data.polygons):6d} -> {len(low_rest[name].polygons):5d} tris, at rest")
    arm.data.pose_position = 'POSE'

    def now():
        bpy.context.view_layer.update()
        return {name: [v.co.copy() for v in bake.world_mesh(o, evaluated=True).vertices] for name, o in low.items()}

    # ---- the idle's frames
    at = {}
    far = 0.0
    for frame in range(IDLE_BASE, IDLE_BASE + IDLE_FRAMES, IDLE_STEP):
        scene.frame_set(frame)
        here = now()
        if frame == IDLE_BASE:
            at["base"] = here
            continue
        gone = sum((a - b).length for a, b in zip(here["body"], at["base"]["body"])) / len(here["body"])
        if gone > far:
            far = gone
            at["sway"] = here
            print(f"  idle: frame {frame} is {gone:.4f} from frame {IDLE_BASE}, on average")

    # ---- hold the idle's first frame as a plain pose, to pose from
    scene.frame_set(IDLE_BASE)
    bpy.context.view_layer.update()
    idle = rig.basis()
    arm.animation_data_clear()
    rig.restore(idle)
    floor = min(v.z for v in at["base"]["body"])
    top = max(v.z for pts in at["base"].values() for v in pts)
    feet = {side: (rig.head(f"Foot.{side}"), rig.matrix(f"Foot.{side}").to_3x3()) for side in "LR"}
    # The shield: its middle, as the left hand carries it, and how the hand is turned.
    mid = sum(at["base"]["shield"], Vector()) / len(at["base"]["shield"])
    shield_in_hand = rig.matrix("Hand.L").inverted() @ mid
    hand_l = rig.matrix("Hand.L").to_3x3()
    # The spear: its line (butt to tip), and the point of it the right hand holds.
    pts = sorted(at["base"]["spear"], key=lambda v: v.z)
    n = max(1, len(pts) // 20)
    butt, tip = sum(pts[:n], Vector()) / n, sum(pts[-n:], Vector()) / n
    along0 = (tip - butt).normalized()
    grip0 = butt + along0 * (rig.head("Spear_Mount") - butt).dot(along0)
    hand_r = rig.matrix("Hand.R").copy()
    shoulder0 = rig.head("UpperArm.R")
    elbow0 = rig.head("Forearm.R") - (shoulder0 + rig.head("Hand.R")) / 2.0
    print(f"  spear: butt ({butt.x:+.2f}, {butt.y:+.2f}, {butt.z:.2f}) tip ({tip.x:+.2f}, {tip.y:+.2f}, {tip.z:.2f}), held {(grip0 - butt).length:.2f} from the butt, {(tip - grip0).length:.2f} from the tip")
    print(f"  shield: its middle at ({mid.x:+.2f}, {mid.y:+.2f}, {mid.z:.2f}); floor {floor:+.3f}, top {top:.3f}")

    def record(pose):
        at[pose] = now()
        s = sum(at[pose]["shield"], Vector()) / len(at[pose]["shield"])
        low_z = min(v.z for pts_ in at[pose].values() for v in pts_) - floor
        feet_z = min(v.z for v in at[pose]["body"]) - floor
        fwd = -min(v.y for pts_ in at[pose].values() for v in pts_)
        print(f"  pose {pose:6s} lowest {low_z:+.3f} (feet {feet_z:+.3f}) | forward to {fwd:.2f} | shield at ({s.x:+.2f}, {s.y:+.2f}, {s.z:.2f})")

    def stand(d):
        """The trunk and the legs of a pose: the hips moved, the spine tipped and turned, the feet set down, the cloth taken with the legs."""
        was = {name: rig.matrix(name).copy() for side in "LR" for name in (f"Skirt.01.{side}", f"Skirt.02.{side}")}
        marks = {side: (rig.head(f"Shin.{side}"), rig.head(f"Foot.{side}")) for side in "LR"}
        rig.shift("Pelvis", Vector(d["hips"]))
        for name, lean, turn in zip(("Pelvis", "Spine", "Chest"), d["lean"], d["twist"]):
            rig.turn(name, 'X', lean)
            rig.turn(name, 'Z', turn)
        rig.turn("Neck", 'X', d["neck_tip"])
        rig.turn("Neck", 'Z', d["neck_turn"])
        for side, sign in (("L", 1.0), ("R", -1.0)):
            foot, rot = feet[side]
            rig.reach(f"Thigh.{side}", f"Shin.{side}", f"Foot.{side}", foot + Vector(d[f"step_{side}"]), (0.25 * sign, -1.0, 0.1))
            rig.hold(f"Foot.{side}", rot, d.get(f"foot_yaw_{side}", 0.0))
            # The cloth before each leg: its upper bone follows the knee, its lower one the ankle.
            for bone, mark, joint in ((f"Skirt.01.{side}", marks[side][0], f"Shin.{side}"), (f"Skirt.02.{side}", marks[side][1], f"Foot.{side}")):
                carried = rig.matrix(bone) @ was[bone].inverted() @ mark
                rig.aim(bone, carried, carried.lerp(rig.head(joint), SKIRT))

    def part(d, u):
        """A pose's dials, `u` of the way from standing."""
        return {k: (tuple(x * u for x in v) if isinstance(v, tuple) else v * u) for k, v in d.items()}

    # ---- the block: one step forward, the shield brought round before the body
    stand(BLOCK)
    rig.turn("Clavicle.L", 'Z', BLOCK["shoulder_L"])
    rot = Matrix.Rotation(math.radians(BLOCK["shield_yaw"]), 3, 'Z') @ Matrix.Rotation(math.radians(BLOCK["shield_tip"]), 3, 'X') @ hand_l
    want = Vector(BLOCK["shield_at"]) - rot @ shield_in_hand
    rig.reach("UpperArm.L", "Forearm.L", "Hand.L", want, (0.8, 0.3, -1.0))
    print(f"  block: the left hand is {(rig.head('Hand.L') - want).length:.3f} from where the shield asks for it (the arm's reach)")
    m = rot.to_4x4()
    m.translation = rig.head("Hand.L")
    rig.set("Hand.L", m)
    rig.turn("UpperArm.R", 'X', BLOCK["spear_arm"])
    record("block")

    # ---- the aim: back onto the right foot, the spear hand up beside the head, the spear levelled at the wanderer
    def aim(u, q):
        """The figure `u` of the way (0..1) from the idle to the aim, the spear and its hand turned by `q` from where the idle has them. Returns how far the wrist is bent, and the spear's line."""
        rig.restore(idle)
        stand(part({k: v for k, v in AIM.items() if k not in ("hand", "elbow", "at", "slide", "shield_arm")}, u))
        for axis, deg in zip("XYZ", AIM["shield_arm"]):
            rig.turn("UpperArm.L", axis, deg * u)
        shoulder = rig.head("UpperArm.R")
        grip = shoulder + (grip0 - shoulder0).lerp(Vector(AIM["hand"]), u)
        along = q @ along0
        hand = Matrix.Translation(grip) @ q.to_matrix().to_4x4() @ Matrix.Translation(-grip0) @ hand_r
        pole = elbow0.normalized().lerp(Vector(AIM["elbow"]).normalized(), u)
        rig.reach("UpperArm.R", "Forearm.R", "Hand.R", hand.translation, pole)
        hand.translation = rig.head("Hand.R")
        rig.set("Hand.R", hand)
        rig.shift("Spear_Mount", along * (-AIM["slide"] * u))
        fore = (rig.head("Hand.R") - rig.head("Forearm.R")).normalized()
        return math.degrees(fore.angle(hand.to_3x3() @ Vector((0.0, 1.0, 0.0)))), along

    # Where the spear points in the end: from the raised hand at the wanderer. It may be turned about its own
    # line without changing that: the turn that bends the wrist least in the aim is taken. On the way there
    # the spear tips forward the short way, beside the body (the one turn that would take the hand straight
    # from the idle to the aim sweeps the shaft across the face), and takes a share of that turn about its
    # line at each key. The wrist is bent on the way: no hand holds a spear both ways without letting go.
    aim(1.0, Quaternion())
    to = (Vector(AIM["at"]) - (rig.head("UpperArm.R") + Vector(AIM["hand"]))).normalized()
    arc = along0.rotation_difference(to)
    def whole(r, u=1.0):
        tipped = Quaternion().slerp(arc, u)
        return Quaternion(tipped @ along0, math.radians(r * u)) @ tipped

    roll = min(range(-180, 180, 5), key=lambda r: aim(1.0, whole(r))[0])
    print(f"  aim: the spear tips {math.degrees(arc.angle):.0f} degrees and is turned {roll} about its line: {math.degrees(arc.angle) / AIM_KEYS:.0f} and {roll / AIM_KEYS:.0f} a key")
    names = [f"up{i + 1}" for i in range(AIM_KEYS - 1)] + ["aim"]
    for i, pose in enumerate(names):
        u = (i + 1) / AIM_KEYS
        bent, along = aim(u, whole(roll, u))
        g = rig.head("Hand.R")
        print(f"  {pose}: hand at ({g.x:+.2f}, {g.y:+.2f}, {g.z:.2f}), the spear along ({along.x:+.2f}, {along.y:+.2f}, {along.z:+.2f}), wrist {bent:.0f}")
        record(pose)
    rig.restore(idle)
    track = ", ".join(f"[{(i + 1) / AIM_KEYS:.3g}, '{pose}']" for i, pose in enumerate(names))
    print(f"  STANCES (render/figureModels.js): thornKeeper: Object.freeze({{ track: Object.freeze([[-1, 'block'], [0, null], {track}]), sway: 'sway', swaySeconds: {IDLE_SECONDS:g}, ease: 7 }}),")

    order = ["base", "sway", "block", *names]
    parts = [(name, low_rest[name], sources[name], {pose: at[pose][name] for pose in order}) for name, _key, _tris in PARTS]
    bake.finish(parts, {}, floor, top - floor, HEIGHT, OUT_PATH,
                "Models/thornKeeper, baked by tools/blender/bake_thorn_keeper.py", "thornkeeper",
                palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE)


if __name__ == "__main__":
    main()
