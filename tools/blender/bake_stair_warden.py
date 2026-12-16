"""
Bakes the sculpted Stair-warden (Models/stair-warden/Stair-Warden-v5.glb: a rigged, textured
suit of armour with a tower shield on its left forearm, a hammer in its right hand, four rune
stones that circle its head, and an idle animation) down to what Everwake's figures are: one
small mesh of flat-coloured triangles. Unlike the other bakes it is written in several poses,
all on the same triangles, so the game can move it between them (render/glFigures.js):

  base            the first frame of the idle;
  sway            the frame of the idle furthest from it (the idle is a slow shift of the weight,
                  a hand's width at most: the game rocks between the two, once round in the
                  idle's six seconds);
  block           a step forward behind the shield, leaning into it;
  up1 .. up4      on the way from the idle to the wind-up: the hammer arm lifts forward from the
                  shoulder, straight for the first 45 degrees, then bends at the elbow as it goes
                  on up (a straight line from one pose to the next shortens whatever turns, so
                  the keys are no more than about 50 degrees of the hammer's turn apart);
  windup          drawn back onto the right foot, the arm up and folded, the hammer back over the shoulder;
  swing1, swing2,
  strike, recover the blow: a long step in, the hammer brought down in front, and half way back to standing;
  stagger         rocked back on its heels, the hammer arm fallen (a blow that has told: the turn of a phase);
  bared           its last watch: bent forward over its feet, the shield arm empty and held out, the hammer low;
  kneel1, kneel   down on its right knee over the planted hammer, both hands on the end of it, its head bowed.

The shield's faces are tagged ("shield"): in its last watch the game stops drawing them and lays the shield on
the stair instead (render/figureModels.js).

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_stair_warden.py -- [--preview dir]

The body is decimated once, in its rest pose and with its bone weights, so the rig still moves
the small mesh: each pose is then that mesh as the rig leaves it. The shield, the hammer and
the stones are stiff: each is decimated by itself and set where its bone has it. The sculpt's
right hand is open, its fingers hanging along the haft: before anything else the hammer is laid
across the palm and the fingers are bent round it (`grip`). The stones do
not circle here: they are tagged ("orbit") and the figure shader turns them about the head
(render/figureModels.js ORBIT: copy the line this prints), so in every pose they are simply
carried with the head. The colours are read as in bake_iron_keeper.py, whose steps these are.

It writes tools/blender/baked/stairWarden.json; build_models.py reads it in place of its
scripted Stair-warden, so run that afterwards to rebuild the pack.
"""
import math
import os
import sys

import bpy
import bmesh
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402

SRC_DIR = os.path.join(bake.ROOT, "Models", "stair-warden")
SRC = "Stair-Warden-v5.glb"
OUT_PATH = os.path.join(bake.ROOT, "tools", "blender", "baked", "stairWarden.json")

# ---- the dials -------------------------------------------------------------
HEIGHT = 0.885         # the tip of the helm, in Everwake model units (before MODEL_SCALE)
BODY_TRIS = 3200
TRIS = {"body": None, "shield": 640, "hammer": 440, "stone0": 44, "stone1": 44, "stone2": 44, "stone3": 44}
PALETTE = 30           # flat colours (one material each in the pack)
# Each colour is raised (c ** GAMMA * GAIN, on the stored 0..1 value) and the metalness scaled.
COLOUR_GAMMA = 0.9
COLOUR_GAIN = 1.2
METAL_SCALE = 0.5
# A palette colour this pale and this blue-green (after the lift) is rune light: the visor, the
# shield's runes, the stones' marks. It glows by GLOW, in GLOW_COLOUR. The runes are thin lines on
# dark panels, and a face of the small mesh reads as the two mixed: a colour less blue-green than
# that is such a panel, and glows less (PANEL_GLOW), in a deeper colour (PANEL_COLOUR).
GLOW = 0.8
GLOW_COLOUR = (150, 236, 222)
PANEL_GLOW = 0.4
PANEL_COLOUR = (96, 172, 166)
# The hands are small and grip a haft and a strap: they keep more of their triangles (as bake_iron_keeper.py's fist).
HAND_BONES = ("LeftHand", "RightHand")
# The idle is 144 frames, six seconds. The figure is written at IDLE_BASE; "sway" is whichever
# of the frames looked at (every IDLE_STEP) moves the body furthest from it.
IDLE_BASE = 0
IDLE_FRAMES = 144
IDLE_STEP = 12
IDLE_SECONDS = 6.0

# Source space is Blender's: the figure faces -Y, its left is +X, Z is up, about 1.9 tall.
# Turns are in degrees: about X, a positive turn tips what is above forward (and swings what
# hangs below back); about Z, a positive turn brings the right shoulder forward.
BLOCK = {
    "hips": (0.0, -0.17, -0.07),        # the hips go forward and down
    "lean": (7.0, 7.0, 6.0),            # the hips, the waist and the chest each tip forward
    "twist": 6.0,                       # and turn the shield side a little back, square behind it
    "neck": -12.0,                      # the head stays up, looking over the rim
    "left_step": (0.0, -0.34, 0.0),     # the left foot steps forward
    "right_step": (0.0, 0.04, 0.0),
    "shield_at": (0.10, -0.66, 0.85),  # the middle of the shield, asked lower than the arm reaches: the arm hangs as low as it goes, and the face shows over the top
    "shield_yaw": 4.0,                  # its face square to the front (the idle holds it turned out 22 degrees)
    "shield_tip": 3.0,                  # its top tipped forward
    "hammer_arm": 16.0,                 # the hammer arm drawn back
}
WINDUP = {
    "hips": (-0.03, 0.13, -0.05),       # the hips go back, over the right foot
    "lean": (-3.0, -4.0, -4.0),         # tipped back a little
    "twist": (-8.0, -11.0, -11.0),      # the hips, waist and chest turn the hammer shoulder back
    "neck": 14.0,                       # the head keeps facing front
    "left_step": (0.0, 0.0, 0.0),
    "right_step": (-0.06, 0.24, 0.0),   # the right foot steps back
    "right_foot_yaw": -22.0,            # and turns out
    "shield_arm": (-10.0, 0.0, -14.0),  # the shield arm, turned about X, Y and Z: drawn in across the body
    # The hammer arm lifts forward from the shoulder (about the line through the two shoulders):
    "lift_straight": 45.0,              # this far from hanging with the elbow as it was,
    "lift": 100.0,                      # then on up to this, the elbow bending all the way,
    "bend": 141.0,                      # until it has bent this much: 45 degrees are left between the forearm and the upper arm
}
# The blow, from the wind-up: what the figure comes to as the hammer lands ("lift" and "bend" as in WINDUP), and the keys on the way.
STRIKE = {
    "hips": (0.02, -0.30, -0.15),
    "lean": (14.0, 15.0, 14.0),
    "twist": (6.0, 10.0, 11.0),
    "neck": -24.0,
    "left_step": (0.0, -0.42, 0.0),
    "right_step": (-0.03, 0.10, 0.0),
    "right_foot_yaw": -14.0,
    "shield_arm": (22.0, 0.0, 10.0),
    "lift": 56.0, "bend": 6.0,
}
BLOW_KEYS = (("swing1", 1.35, 0.34), ("swing2", 1.7, 0.68), ("strike", 2, 1.0))
STAGGER = {
    "hips": (0.04, 0.26, -0.07),
    "lean": (-9.0, -11.0, -11.0),
    "twist": (4.0, 9.0, 10.0),
    "neck": -16.0,
    "left_step": (0.02, 0.06, 0.0),
    "right_step": (-0.05, 0.42, 0.0),
    "right_foot_yaw": -18.0,
    "shield_arm": (-24.0, -16.0, 10.0),
    "lift": -20.0, "bend": 12.0,
}
BARED = {
    "hips": (0.0, -0.07, -0.13),
    "lean": (9.0, 11.0, 10.0),
    "twist": (-5.0, -7.0, -8.0),
    "neck": -22.0,
    "left_step": (0.07, -0.26, 0.0),
    "right_step": (-0.10, 0.16, 0.0),
    "right_foot_yaw": -16.0,
    "shield_arm": (12.0, -30.0, -12.0),
    "lift": 8.0, "bend": 40.0,
}
# Down on the right knee. "plant": where the hammer's end stands over the ground (right of the middle is -X, the front -Y)
# and how far its head points below level (90: straight down).
KNEEL = (
    ("kneel1", {"hips": (0.0, 0.02, -0.26), "lean": (7.0, 9.0, 9.0), "twist": (0.0, 0.0, 0.0), "neck": -4.0, "left_step": (0.03, -0.22, 0.0), "right_step": (-0.02, 0.28, 0.03), "toes": 28.0, "knee": (-0.2, -1.0, -0.4), "plant": (-0.04, -0.46, 0.92), "pitch": 58.0}),
    ("kneel", {"hips": (0.0, 0.06, -0.50), "lean": (10.0, 14.0, 14.0), "twist": (0.0, 0.0, 0.0), "neck": 0.0, "bow": 26.0, "left_step": (0.04, -0.34, 0.0), "right_step": (-0.02, 0.44, 0.06), "toes": 58.0, "knee": (-0.2, -0.7, -1.0), "plant": (0.02, -0.50, 0.0), "pitch": 90.0}),
)
WIND_KEYS = 5          # the poses from the idle to the wind-up, the wind-up among them: the first is where the elbow starts to bend
# The grip. The hammer lies across the right palm, its head out of the thumb's side of the fist, and
# droops from square to the forearm towards the fingers by "droop" degrees (0: square across, as a
# hammer is held; 90: along the fingers, as the sculpt has it, which no fist can hold). "at": where
# on the haft the fist is, along the hammer's own z from its origin (the wrapped grip is about -0.1 to 0.1, the pommel's end at -0.22: at -0.13 the pommel just shows behind the fist).
# "in": how far the haft is sunk into the palm (the fingers close that much tighter).
# The thumb hangs beside the forefinger in the sculpt, where the haft would cross it: it is turned
# "thumb" degrees towards the palm about its root, so it hooks round the near side of the haft and
# the haft leaves the fist between it and the forefinger. "thumb_from": where the thumb is, as
# (along the fingers from the wrist, towards the thumb's side), read from the sculpt.
GRIP = {"droop": 25.0, "at": -0.13, "in": 0.015, "thumb": 80.0, "thumb_from": (0.06, 0.095)}
# The left hand is open in the sculpt too: it closes on a grip of this radius, across the palm.
LEFT_GRIP = 0.022
# The idle holds the shield with its top tipped forward; it is stood up to this many degrees of
# tip (0: upright), turned about the left hand, in every pose but the block (which has its own).
SHIELD_TIP = 0.0
# The shield's shape: what is above the arm that carries it is made this much of its sculpted
# height, and what is below it this much (1, 1: as sculpted). The middle of the forearm stays where it is.
SHIELD_ABOVE = 0.6
SHIELD_BELOW = 1.4


def glow_of(rgb):
    """(glow, colour) for a palette colour (0..255) that is rune light, or None."""
    r, g, b = rgb
    if g >= 150 and b >= 140 and g - r >= 40 and b - r >= 25:
        return (GLOW, GLOW_COLOUR)
    if g >= 170 and g - r >= 25 and b - r >= 20:
        return (PANEL_GLOW, PANEL_COLOUR)
    return None


def tag_of(name, _rgb, _centre):
    return {"tag": "orbit"} if name.startswith("stone") else {"tag": "shield"} if name == "shield" else None


class Rig:
    """The armature, posed in world space."""

    def __init__(self, arm):
        self.arm = arm
        self.world = arm.matrix_world.copy()
        self.bones = arm.pose.bones

    def update(self):
        bpy.context.view_layer.update()

    def matrix(self, name):
        return self.world @ self.bones[name].matrix

    def set(self, name, m):
        self.bones[name].matrix = self.world.inverted() @ m
        self.update()

    def head(self, name):
        return self.world @ self.bones[name].head

    def shift(self, name, by):
        self.set(name, Matrix.Translation(by) @ self.matrix(name))

    def turn(self, name, axis, degrees):
        """Turn a bone about its head, about a world axis ('X', 'Y', 'Z', or a vector)."""
        at = self.head(name)
        self.set(name, Matrix.Translation(at) @ Matrix.Rotation(math.radians(degrees), 4, axis) @ Matrix.Translation(-at) @ self.matrix(name))

    def aim(self, name, tip, target):
        """Turn a bone about its head so that `tip` (a point that goes with it) lies towards `target`."""
        at = self.head(name)
        q = (tip - at).rotation_difference(target - at)
        self.set(name, Matrix.Translation(at) @ q.to_matrix().to_4x4() @ Matrix.Translation(-at) @ self.matrix(name))

    def reach(self, upper, lower, end, target, pole):
        """Two bones (a thigh and a shin, an upper arm and a forearm) bent so `end`'s head is at `target`, the joint towards `pole`."""
        a = self.head(upper)
        l1 = (self.head(lower) - a).length
        l2 = (self.head(end) - self.head(lower)).length
        d = target - a
        dist = min(d.length, (l1 + l2) * 0.998)
        dn = d.normalized()
        x = (l1 * l1 - l2 * l2 + dist * dist) / (2.0 * dist)
        h = math.sqrt(max(0.0, l1 * l1 - x * x))
        out = Vector(pole) - dn * Vector(pole).dot(dn)
        out.normalize()
        self.aim(upper, self.head(lower), a + dn * x + out * h)
        self.aim(lower, self.head(end), a + dn * dist)

    def hold(self, name, rot, yaw=0.0):
        """Give a bone a world rotation (3x3), turned by `yaw` degrees about the upright, where its head now is."""
        m = (Matrix.Rotation(math.radians(yaw), 3, 'Z') @ rot).to_4x4()
        m.translation = self.head(name)
        self.set(name, m)

    def basis(self):
        return {pb.name: pb.matrix_basis.copy() for pb in self.bones}

    def restore(self, basis):
        for pb in self.bones:
            pb.matrix_basis = basis[pb.name]
        self.update()


def look_at_hand(out_dir, name, target, views):
    """Close renders of a hand as sculpted (with --hands dir), to set the grip's dials by."""
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = scene.render.resolution_y = 700
    if scene.world is None:
        scene.world = bpy.data.worlds.new("w")
        bg = scene.world.node_tree.nodes.get("Background")
        bg.inputs[0].default_value = (0.5, 0.52, 0.55, 1.0)
        bg.inputs[1].default_value = 1.6
    made = []
    bpy.ops.object.light_add(type='SUN')
    made.append(bpy.context.active_object)
    made[0].data.energy = 4.0
    bpy.ops.object.camera_add()
    cam = bpy.context.active_object
    made.append(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 0.6
    scene.camera = cam
    for view, d in views.items():
        cam.location = target + d.normalized() * 6.0
        cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
        made[0].rotation_euler = cam.rotation_euler
        scene.render.filepath = os.path.join(out_dir, f"{name}-{view}.png")
        bpy.ops.render.render(write_still=True)
    for o in made:
        bpy.data.objects.remove(o)


def grip(body, hammer, hand_rest, hand_idle, left_rest, dials=None):
    """
    Closes the right hand on the hammer, with the rig at rest: the hammer is laid across the palm
    (GRIP) and the fingers of the open hand are bent round its haft (bake_iron_keeper.py
    close_fist), in the body's own mesh, so every pose has the fist. `hand_rest`: the hand bone's
    matrix at rest; `hand_idle`: its rotation in the idle, which says which side of the hand is the
    thumb's (the one that is forward when the arm hangs). `dials`: another figure's GRIP.
    `left_rest` None: the left hand is left open. Returns the right hand's (palm, fingers, thumb), the ways they face at rest.
    """
    GRIP = dials or globals()["GRIP"]
    me = body.data
    gi = body.vertex_groups["RightHand"].index
    idx = [v.index for v in me.vertices if any(g.group == gi and g.weight > 0.5 for g in v.groups)]
    assert (body.matrix_world.translation.length < 1e-6) and abs(body.matrix_world.to_scale().x - 1.0) < 1e-6, "the body is expected at the origin, unscaled"
    pts = [me.vertices[i].co for i in idx]
    wrist = hand_rest.translation
    far = sorted(pts, key=lambda q: (q - wrist).length)[-max(1, len(pts) // 10):]
    fingers = (sum(far, Vector()) / len(far) - wrist).normalized()
    # The palm is the side of the hand the sculpt has the haft on.
    middle = sum(pts, Vector()) / len(pts)
    was = hammer.matrix_world.copy()
    along = (was.to_3x3() @ Vector((0.0, 0.0, 1.0))).normalized()
    palm = was.translation + along * (middle - was.translation).dot(along) - middle
    if "palm" in GRIP:  # (a sculpt whose hammer does not lie in the palm says which way the palm faces)
        palm = Vector(GRIP["palm"])
    palm = (palm - fingers * palm.dot(fingers)).normalized()
    thumb = palm.cross(fingers)
    if ((hand_idle @ hand_rest.to_3x3().inverted()) @ thumb).y > 0.0:  # forward is -Y
        thumb = -thumb
    if "--hands" in bake.ARGV:
        inhand = set(idx)
        root = {i: i for i in idx}
        def find(i):
            while root[i] != i:
                root[i] = root[root[i]]
                i = root[i]
            return i
        for e in me.edges:
            a, b = e.vertices
            if a in inhand and b in inhand:
                root[find(a)] = find(b)
        # welded by place too (UV seams)
        seen = {}
        for i in idx:
            k = tuple(round(c, 4) for c in me.vertices[i].co)
            if k in seen:
                root[find(i)] = find(seen[k])
            seen[k] = i
        groups = {}
        for i in idx:
            groups.setdefault(find(i), []).append(i)
        for g in sorted(groups.values(), key=len, reverse=True)[:12]:
            q = [me.vertices[i].co - wrist for i in g]
            us, vs, ws = [p.dot(fingers) for p in q], [p.dot(thumb) for p in q], [p.dot(palm) for p in q]
            for r in range(15):
                u0 = -0.02 + r * 0.02
                row = ""
                for c in range(24):
                    v0 = -0.10 + c * 0.01
                    cell = [w for u, v, w in zip(us, vs, ws) if u0 <= u < u0 + 0.02 and v0 <= v < v0 + 0.01]
                    row += "." if not cell else ("P" if min(cell) > 0.0 else ("B" if max(cell) < 0.0 else "#"))
                print(f"  MAP {u0:+.2f} {row}")
            print(f"  ISLAND n={len(g):4d} along {min(us):+.3f}..{max(us):+.3f} thumbward {min(vs):+.3f}..{max(vs):+.3f} palmward {min(ws):+.3f}..{max(ws):+.3f}")
    # The thumb, out of the haft's way: turned about its root towards the palm (eased in over a centimetre, so the root does not tear).
    u0, v0 = GRIP["thumb_from"]
    hinge = wrist + fingers * u0 + thumb * v0
    sign = 1.0 if thumb.cross(fingers).dot(palm) > 0.0 else -1.0
    is_thumb = set()
    for i in idx:
        co = me.vertices[i].co
        q = co - wrist
        k = min(1.0, max(0.0, (q.dot(fingers) - (u0 - 0.01)) / 0.02)) * min(1.0, max(0.0, (q.dot(thumb) - (v0 - 0.01)) / 0.01))
        if "thumb_palm" in GRIP:  # (a thumb that hangs before the palm, beside a forefinger as far to that side: only what is this far to the palm's side is the thumb)
            k *= min(1.0, max(0.0, (q.dot(palm) - (GRIP["thumb_palm"] - 0.01)) / 0.01))
        if k > 0.0:
            is_thumb.add(i)
            co[:] = hinge + Matrix.Rotation(sign * math.radians(GRIP["thumb"]) * k, 3, thumb) @ (co - hinge)
    idx = [i for i in idx if i not in is_thumb]
    droop = math.radians(GRIP["droop"])
    want = thumb * math.cos(droop) + fingers * math.sin(droop)
    radius = GRIP.get("radius") or max(math.hypot(v.co.x, v.co.y) for v in hammer.data.vertices if abs(v.co.z) < 0.08)  # ("radius": for a haft with no vertices along its grip)
    centre, axis = bake.close_fist(me, idx, wrist, palm, wrist + fingers * 0.1 + want * 10.0, radius - GRIP["in"])
    zs = [v.co.z for v in hammer.data.vertices]
    print(f"  hammer: its own z runs {min(zs):.3f} to {max(zs):.3f}")
    # The other hand: the same fist, mirrored, on a thin grip across the palm.
    if left_rest is not None:
        li = body.vertex_groups["LeftHand"].index
        lidx = [v.index for v in me.vertices if any(g.group == li and g.weight > 0.5 for g in v.groups)]
        lpts = [me.vertices[i].co for i in lidx]
        lfar = sorted(lpts, key=lambda q: (q - left_rest.translation).length)[-max(1, len(lpts) // 10):]
        lfingers = (sum(lfar, Vector()) / len(lfar) - left_rest.translation).normalized()
        lpalm = Vector((-palm.x, palm.y, palm.z))
        lpalm = (lpalm - lfingers * lpalm.dot(lfingers)).normalized()
        bake.close_fist(me, lidx, left_rest.translation, lpalm, left_rest.translation + lfingers * 0.1 + lpalm.cross(lfingers) * 10.0, LEFT_GRIP)
        print(f"  left fist: {len(lidx)} hand vertices")
    me.update()
    x = (fingers - axis * fingers.dot(axis)).normalized()  # the head's long axis: in the plane of a swing
    to = Matrix((x, axis.cross(x), axis)).transposed().to_4x4()
    to.translation = centre - axis * GRIP["at"]
    hammer.matrix_world = to
    bpy.context.view_layer.update()
    if "--hands" in bake.ARGV:
        out = bake.ARGV[bake.ARGV.index("--hands") + 1]
        look_at_hand(out, "fist-right", centre, {"palm": palm, "back": -palm, "thumb": thumb, "little": -thumb, "tips": fingers + palm * 0.3})
        if left_rest is not None:
            look_at_hand(out, "fist-left", left_rest.translation + lfingers * 0.1, {"palm": lpalm, "back": -lpalm, "thumb": lpalm.cross(lfingers), "little": -lpalm.cross(lfingers)})
        raise SystemExit
    print(f"  grip: {len(idx)} hand vertices, haft radius {radius:.3f}, the fist {(centre - wrist).length:.3f} from the wrist")
    return palm, fingers, thumb


def low_body(body, tris, hand_bones=HAND_BONES):
    """A copy of the skinned body, decimated in its rest pose with its bone weights, still on the rig (`hand_bones` hold on to their triangles)."""
    low = body.copy()
    low.data = body.data.copy()
    body.users_collection[0].objects.link(low)
    bm = bmesh.new()
    bm.from_mesh(low.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)  # weld the UV seams, or they open
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(low.data)
    bm.free()
    # The modifier's weights are how readily a vertex goes: 1 everywhere but on the hands.
    hands = {low.vertex_groups[n].index for n in hand_bones}
    held = [v.index for v in low.data.vertices if any(g.group in hands and g.weight > 0.5 for g in v.groups)]
    keep = low.vertex_groups.new(name="keep")
    keep.add([v.index for v in low.data.vertices], 1.0, 'REPLACE')
    keep.add(held, bake.KEEP_WEIGHT, 'REPLACE')
    for _ in range(4):  # a sculpt in pieces can stop short of the count asked for: go again while it helps
        before = len(low.data.polygons)
        if before <= tris * 1.05:
            break
        mod = low.modifiers.new("decimate", "DECIMATE")
        mod.ratio = min(1.0, tris / before)
        mod.use_collapse_triangulate = True
        mod.vertex_group = "keep"
        mod.vertex_group_factor = bake.KEEP_FACTOR
        with bpy.context.temp_override(object=low, active_object=low, selected_objects=[low], selected_editable_objects=[low]):
            bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)  # before the armature
            bpy.ops.object.modifier_apply(modifier=mod.name)
        if len(low.data.polygons) > before * 0.9:
            break
    return low


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objs = bake.import_glb(SRC, SRC_DIR)
    scene = bpy.context.scene
    arm = next(o for o in objs if o.type == 'ARMATURE')
    body = next(o for o in objs if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers))
    shield = next(o for o in objs if o.name.startswith("Shield"))
    hammer = next(o for o in objs if o.name.startswith("Hammer"))
    stones = sorted((o for o in objs if o.name.startswith("Rune Stone")), key=lambda o: o.name)
    for o in objs:
        if o not in (arm, body, shield, hammer, *stones):
            bpy.data.objects.remove(o)
    rig = Rig(arm)

    # ---- the grip: the hammer across the palm and the fingers round it, at rest, before anything is read
    scene.frame_set(IDLE_BASE)
    bpy.context.view_layer.update()
    hand_idle = rig.matrix("RightHand").to_3x3()
    # The shield reshaped along its long axis, about where the forearm crosses it.
    inv = shield.matrix_world.inverted()
    up = max(range(3), key=lambda i: abs((shield.matrix_world.to_3x3().col[i]).z))
    way = 1.0 if shield.matrix_world.to_3x3().col[up].z > 0.0 else -1.0
    held = (inv @ ((rig.head("LeftForeArm") + rig.head("LeftHand")) / 2.0))[up]
    span = [v.co[up] for v in shield.data.vertices]
    for v in shield.data.vertices:
        h = (v.co[up] - held) * way
        v.co[up] = held + way * h * (SHIELD_ABOVE if h > 0.0 else SHIELD_BELOW)
    shield.data.update()
    print(f"  shield: its long axis is its own {'xyz'[up]} ({min(span):.2f} to {max(span):.2f}), the arm crosses it at {held:.2f}; above x{SHIELD_ABOVE}, below x{SHIELD_BELOW}")
    arm.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    grip(body, hammer, rig.world @ arm.data.bones["RightHand"].matrix_local, hand_idle, rig.world @ arm.data.bones["LeftHand"].matrix_local)

    # ---- the body: made small once, at rest, and its colours read there
    full = bake.world_mesh(body, evaluated=True)
    low = low_body(body, BODY_TRIS)
    bpy.context.view_layer.update()
    low_rest = bake.world_mesh(low, evaluated=True)
    print(f"  body    {len(full.polygons):6d} -> {len(low_rest.polygons):5d} tris, at rest")
    arm.data.pose_position = 'POSE'
    base_img, mr_img = bake.material_images(body)
    body_source = bake.Source(full, bake.pixels(base_img), bake.pixels(mr_img))

    def body_now():
        bpy.context.view_layer.update()
        return [v.co.copy() for v in bake.world_mesh(low, evaluated=True).vertices]

    # ---- the idle's frames: the body as the rig has it, the shield and the hammer where their bones are
    stiff = {"shield": shield, "hammer": hammer}
    body_at, stiff_at, pivot_at = {}, {name: {} for name in stiff}, {}
    far = 0.0
    for frame in range(IDLE_BASE, IDLE_BASE + IDLE_FRAMES, IDLE_STEP):
        scene.frame_set(frame)
        now = body_now()
        gone = 0.0 if frame == IDLE_BASE else sum((a - b).length for a, b in zip(now, body_at["base"])) / len(now)
        if frame != IDLE_BASE and gone <= far:
            continue
        pose = "base" if frame == IDLE_BASE else "sway"
        far = gone
        body_at[pose] = now
        pivot_at[pose] = rig.head("LeftHand")
        for name, o in stiff.items():
            stiff_at[name][pose] = o.matrix_world.copy()
        if pose == "sway":
            print(f"  idle: frame {frame} is {gone:.4f} from frame {IDLE_BASE}, on average")
    # The stones circle the head: where they are a moment later says which way (for ORBIT).
    scene.frame_set(IDLE_BASE + 6)
    bpy.context.view_layer.update()
    stone_later = stones[0].matrix_world.translation.copy()

    # ---- hold the idle's first frame as a plain pose, to pose from
    scene.frame_set(IDLE_BASE)
    bpy.context.view_layer.update()
    idle = rig.basis()
    kept = [(o, o.matrix_basis.copy()) for o in (shield, hammer, *stones)]
    for o in (arm, shield, hammer, *stones):
        o.animation_data_clear()
    for o, m in kept:
        o.matrix_basis = m
    rig.restore(idle)
    stone_base = [o.matrix_world.copy() for o in stones]
    head_base = rig.head("Head")
    floor = min(v.z for v in body_at["base"])
    top = max(v.z for v in body_at["base"])
    shield_on_arm = rig.matrix("LeftForeArm").inverted() @ shield.matrix_world
    feet = {side: (rig.head(f"{side}Foot"), rig.matrix(f"{side}Foot").to_3x3()) for side in ("Left", "Right")}

    def record(pose):
        body_at[pose] = body_now()
        pivot_at[pose] = rig.head("LeftHand")
        for name, o in stiff.items():
            stiff_at[name][pose] = o.matrix_world.copy()
        # The stones are carried with the head, upright: the shader turns them about it.
        stone_at[pose] = Matrix.Translation(rig.head("Head") - head_base)
        low_z = min(v.z for v in body_at[pose]) - floor
        s = shield.matrix_world.translation
        h = hammer.matrix_world @ Vector((0.0, 0.0, 0.5))
        print(f"  pose {pose:7s} feet {low_z:+.3f} | shield at ({s.x:+.2f}, {s.y:+.2f}, {s.z:+.2f}) | hammer head at ({h.x:+.2f}, {h.y:+.2f}, {h.z:+.2f})")

    def stand(d):
        """The trunk and the legs of a pose: the hips moved, the spine tipped and turned, the feet set down."""
        rig.shift("Hips", Vector(d["hips"]))
        twist = d["twist"] if isinstance(d["twist"], tuple) else (0.0, d["twist"] / 2.0, d["twist"] / 2.0)
        for name, lean, turn in zip(("Hips", "Spine02", "Spine01"), d["lean"], twist):
            rig.turn(name, 'X', lean)
            rig.turn(name, 'Z', turn)
        rig.turn("neck", 'X', d["neck"] if d["neck"] < 0 else 0.0)
        rig.turn("neck", 'Z', d["neck"] if d["neck"] > 0 else 0.0)
        for side, sign in (("Left", 1.0), ("Right", -1.0)):
            at, rot = feet[side]
            rig.reach(f"{side}UpLeg", f"{side}Leg", f"{side}Foot", at + Vector(d[f"{side.lower()}_step"]), (0.25 * sign, -1.0, 0.1))
            rig.hold(f"{side}Foot", rot, d.get(f"{side.lower()}_foot_yaw", 0.0))

    stone_at = {}

    # ---- the block: a step forward behind the shield, leaning into it
    stand(BLOCK)
    want = Matrix.Translation(BLOCK["shield_at"]) @ Matrix.Rotation(math.radians(BLOCK["shield_yaw"]), 4, 'Z') @ Matrix.Rotation(math.radians(BLOCK["shield_tip"]), 4, 'X')
    fore = want @ shield_on_arm.inverted()
    rig.aim("LeftArm", rig.head("LeftForeArm"), fore.translation)
    miss = (rig.head("LeftForeArm") - fore.translation).length
    fore.translation = rig.head("LeftForeArm")
    rig.set("LeftForeArm", fore)
    rig.turn("RightArm", 'X', BLOCK["hammer_arm"])
    print(f"  block: the shield is {miss:.3f} from where it was asked for (the arm's reach)")
    record("block")

    # ---- the wind-up: back onto the right foot, the hammer arm lifted forward and folded
    turned = WINDUP["lift"] + WINDUP["bend"]          # how far the hammer turns in all: the arm's lift and the elbow's bend

    def arm_at(h):
        """(lift, bend) once the hammer has turned `h` degrees: straight up to lift_straight, then both together."""
        a = WINDUP["lift_straight"]
        if h <= a:
            return h, 0.0
        k = (h - a) / (turned - a)
        return a + (WINDUP["lift"] - a) * k, WINDUP["bend"] * k

    def wind(u):
        """The figure `u` of the way (0..1) from the idle to the wind-up."""
        rig.restore(idle)
        stand({k: (tuple(x * u for x in v) if isinstance(v, tuple) else v * u) for k, v in WINDUP.items()})
        for axis, deg in zip("XYZ", WINDUP["shield_arm"]):
            rig.turn("LeftArm", axis, deg * u)
        lift, bend = arm_at(u * turned)
        # About the line through the shoulders (towards its left), a turn the other way lifts what hangs forward.
        across = (rig.head("LeftArm") - rig.head("RightArm")).normalized()
        rig.turn("RightArm", across, -lift)
        rig.turn("RightForeArm", across, -bend)
        return lift, bend

    # The keys: the first where the elbow starts to bend, the rest evenly on from there by the hammer's turn.
    first = WINDUP["lift_straight"]
    at_turn = [first + (turned - first) * i / (WIND_KEYS - 1) for i in range(WIND_KEYS)]
    wind_poses = [f"up{i + 1}" for i in range(WIND_KEYS - 1)] + ["windup"]
    for pose, h in zip(wind_poses, at_turn):
        lift, bend = wind(h / turned)
        up = rig.head("RightForeArm") - rig.head("RightArm")
        fore = rig.head("RightHand") - rig.head("RightForeArm")
        print(f"  {pose}: lift {lift:5.1f}, bend {bend:5.1f} (between the forearm and the upper arm: {180.0 - math.degrees(up.angle(fore)):5.1f})")
        record(pose)
    # ---- the blow, and the other poses that are made the same way: the trunk, both arms, the hammer arm's lift and bend
    def act(d):
        rig.restore(idle)
        stand(d)
        for axis, deg in zip("XYZ", d["shield_arm"]):
            rig.turn("LeftArm", axis, deg)
        across = (rig.head("LeftArm") - rig.head("RightArm")).normalized()
        rig.turn("RightArm", across, -d["lift"])
        rig.turn("RightForeArm", across, -d["bend"])

    def mixed(a, b, u):
        return {k: (tuple(x + (y - x) * u for x, y in zip(a[k], b[k])) if isinstance(a[k], tuple) else a[k] + (b[k] - a[k]) * u) for k in a if k in b}

    still = {k: (tuple(0.0 for _ in v) if isinstance(v, tuple) else 0.0) for k, v in STRIKE.items()}
    for pose, _place, u in BLOW_KEYS:
        act(mixed(WINDUP, STRIKE, u))
        record(pose)
    act(mixed(STRIKE, still, 0.5))
    record("recover")
    act(STAGGER)
    record("stagger")
    act(BARED)
    record("bared")

    # ---- the knee: the hammer stood on its head before it, and both hands brought to the end of the haft
    rig.restore(idle)
    hammer_in_hand = rig.matrix("RightHand").inverted() @ hammer.matrix_world
    hammer_top = max(v.co.z for v in hammer.data.vertices)
    for pose, d in KNEEL:
        rig.restore(idle)
        stand(d)
        if d.get("bow"):
            rig.turn("neck", 'X', d["bow"])
        at, rot = feet["Right"]
        rig.reach("RightUpLeg", "RightLeg", "RightFoot", at + Vector(d["right_step"]), d["knee"])
        rig.hold("RightFoot", rot)
        rig.turn("RightFoot", 'X', d["toes"])
        p = math.radians(-d["pitch"])
        along = Vector((0.0, -math.cos(p), math.sin(p)))           # the haft, from its end to its head
        face = Vector((0.0, -math.sin(p), -math.cos(p)))
        want = Matrix((face, along.cross(face), along)).transposed().to_4x4()
        x, y, z = d["plant"]
        want.translation = Vector((x, y, z if z else floor + hammer_top))
        hand = want @ hammer_in_hand.inverted()
        rig.reach("RightArm", "RightForeArm", "RightHand", hand.translation, (-1.0, 0.2, -0.5))
        miss = (rig.head("RightHand") - hand.translation).length
        hand.translation = rig.head("RightHand")
        rig.set("RightHand", hand)
        # The left hand closes over the right.
        rig.reach("LeftArm", "LeftForeArm", "LeftHand", rig.head("RightHand") + Vector((0.13, 0.02, 0.05)), (1.0, 0.2, -0.5))
        print(f"  {pose}: the hammer hand misses by {miss:.3f}")
        record(pose)
    rig.restore(idle)
    track = ", ".join(f"[{h / turned:.3f}, '{pose}']" for pose, h in zip(wind_poses, at_turn))
    track += "".join(f", [{place}, '{pose}']" for pose, place, _u in BLOW_KEYS) + ", [2.5, 'recover'], [3, null]"
    print(f"  TRACK (render/figureModels.js STANCES): [[-1, 'block'], [0, null], {track}]")

    # ---- the parts, in every pose
    order = ["base", "sway", "block", *wind_poses, *(k[0] for k in BLOW_KEYS), "recover", "stagger", "bared", *(k[0] for k in KNEEL)]
    # The shield stood up: the tip of its long axis in the idle, taken out about the hand that holds it.
    m0 = stiff_at["shield"]["base"].to_3x3()
    up = max((m0.col[i].normalized() * sgn for i in range(3) for sgn in (1.0, -1.0)), key=lambda a: a.z)
    tip = math.degrees(math.atan2(-up.y, up.z))
    print(f"  shield: tipped forward {tip:.1f} degrees in the idle (and {math.degrees(math.atan2(up.x, up.z)):+.1f} to its left), stood to {SHIELD_TIP:.1f}")
    for pose in order:
        if pose != "block":
            p = pivot_at[pose]
            stiff_at["shield"][pose] = Matrix.Translation(p) @ Matrix.Rotation(math.radians(SHIELD_TIP - tip), 4, 'X') @ Matrix.Translation(-p) @ stiff_at["shield"][pose]
    parts = [("body", low_rest, body_source, {pose: body_at[pose] for pose in order})]
    for name, o in stiff.items():
        b, m = bake.material_images(o)
        me = o.data.copy()
        parts.append((name, me, bake.Source(me, bake.pixels(b), bake.pixels(m)), {pose: stiff_at[name][pose] for pose in order}))
    for i, o in enumerate(stones):
        b, m = bake.material_images(o)
        me = o.data.copy()
        placed = {pose: stone_at.get(pose, Matrix.Identity(4)) @ stone_base[i] for pose in order}
        parts.append((f"stone{i}", me, bake.Source(me, bake.pixels(b), bake.pixels(m)), placed))

    scale = HEIGHT / (top - floor)
    cx, _cy, cz = bake.to_everwake(Vector((head_base.x, head_base.y, 0.0)), scale)

    def turn_of(p):  # the angle the figure shader turns by (from +x towards +z, Everwake)
        ex, _ey, ez = bake.to_everwake(Vector((p.x, p.y, 0.0)), scale)
        return math.atan2(ez - cz, ex - cx)
    step = (turn_of(stone_later) - turn_of(stone_base[0].translation) + math.pi) % (2.0 * math.pi) - math.pi
    rate = math.copysign(2.0 * math.pi / IDLE_SECONDS, step)
    print(f"  ORBIT (render/figureModels.js): {{ x: {cx:.3f}, z: {cz:.3f}, rate: {rate:.3f} }}")

    bake.finish(parts, TRIS, floor, top - floor, HEIGHT, OUT_PATH,
                "Models/stair-warden, baked by tools/blender/bake_stair_warden.py", "stairwarden",
                palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE,
                glow_of=glow_of, tag_of=tag_of)


if __name__ == "__main__":
    main()
