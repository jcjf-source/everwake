"""
Bakes the sculpted Wanderer (Models/wanderer/wanderer-holding-rigged.glb: one rigged, textured
mesh that already holds its staff and its lantern; it has a skeleton and no animation) down to
what Everwake's figures are: one small mesh of flat-coloured triangles. As the Stair-warden
(bake_stair_warden.py) it is written in more than one pose on the same triangles, so the game can
move it between them (render/glFigures.js). Nothing in the sculpt moves: every pose is scripted here.

  base              standing, the staff in its right hand, the lantern held a little out in front;
  sway              the idle's other pose: a breath, the weight on the other foot (the game rocks
                    between the two);
  walk0 .. walk7    a walk, once round, at even times, on the spot (the right leg is under the body
                    and coming forward at 0, as render/gait.js counts a stride): upright and easy,
                    the staff set down with the step;
  run0 .. run7      a run, the same way: longer, lower, the staff carried off the ground;
  block             the guard: low, the right foot back, the staff across the body;
  up1, windup       on the way to a blow: the staff lifted over the right shoulder;
  swing1, swing2,
  strike            the blow: a step forward, the staff brought down in front;
  recover           on the way back from it to standing.
                    (A straight line from one pose to the next shortens whatever turns, so the keys
                    of a turn are no more than about 50 degrees apart.)

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_wanderer.py -- [--preview dir] [--sheet dir]
(--preview: four views of every pose, in colour; --sheet: every pose side by side in two pictures, to look the poses over at once.)

The sculpt (nearly two million triangles, in loose and tangled shells) is thinned and wrapped in
one clean skin at rest, as it was before it had a rig; the skin is decimated, and each of its
vertices then takes the bone weights of the sculpt nearest it, so the rig moves the small mesh.
The sculpt weights the staff to the hand that holds it: here the staff (what the hand's bone moves
that lies along the staff's line, above and below the fist) is cut out of the skin, joined up
through the fist, and made a part of its own on the staff's own bone, so it can slide through the
hand (the blow holds it by its foot). The holes it leaves in the fist are closed.
The lantern (whatever is weighted to its bone) is a part of its own. Colours are read from the
sculpt's texture and gathered into a small palette (bake_iron_keeper.py `finish`).

The wanderer is the one figure the game recolours, so its palette colours are tagged
(build_models.py puts the tag in the material's name, src/render/glbLoader.js reads it back as a
vertex's role):
  cloak, cloak_dark   the green cloth, lighter and darker: drawn in the cloak chosen
  lantern             the lantern's panes: drawn in the flame chosen, and glowing
  lamp                the rest of the lantern: it swings with the panes
  trim                the pale edging of the cloth: it moves with the cloth

It prints the lines src/render/figureModels.js needs (LANTERN_SCULPTED and STANCES.player): copy
them there. It writes tools/blender/baked/player.json; build_models.py reads it in place of its
scripted wanderer, so run that afterwards to rebuild the pack.

The source is large and is not needed to build the pack: only the baked file is.
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402
import bake_stair_warden as warden  # noqa: E402

SRC_DIR = os.path.join(bake.ROOT, "Models", "wanderer")
SRC = "wanderer-holding-rigged.glb"
OUT_PATH = os.path.join(bake.ROOT, "tools", "blender", "baked", "player.json")

# ---- the dials -------------------------------------------------------------
HEIGHT = 0.70          # the top of the hood as it stands, in Everwake model units (before MODEL_SCALE)
THIN = 160000          # the sculpt is thinned to this many triangles before anything else
# The sculpt is many loose and tangled shells, which will not decimate far: it is first wrapped
# in one clean skin of this fineness (the colours are still read from the sculpt itself).
SKIN = 0.008
TRIS = {"body": 3000, "lantern": 240, "staff": 150}
PALETTE = 26           # flat colours (one material each in the pack)
COLOUR_GAMMA = 1.0     # each colour is raised (c ** GAMMA * GAIN, on the stored 0..1 value)
COLOUR_GAIN = 1.25     # the leather and the plate are dark in the game's light
METAL_SCALE = 0.3
# Source space is Blender's: the figure faces -Y, its left (the lantern's side) is +X, Z is up,
# and it is about 1.9 tall. Heights below are from the ground it stands on.
# Below this height the cloth hangs free (the skirt of the tunic, the cloak behind): its pale
# edging there is tagged to move with it.
WAIST = 1.0
# A green this dark (r + g + b of the palette colour) is the cloak's shadow.
CLOAK_DARK = 150
# Bone weights are taken from the sculpt nearest each vertex of the skin, then evened out over
# the skin's own edges this many times (the sculpt's shells meet at hard seams).
SMOOTH = 2
# A vertex that is this much the lantern's or the staff hand's (their bones' weight) is wholly so: they are stiff.
STIFF = 0.5
# The staff is what the staff hand's bone moves that lies within STAFF_WIDE of the staff's line and
# further than FIST from the grip along it, either way (nearer than that are the fingers).
FIST = 0.09
STAFF_WIDE = 0.075

# Turns are in degrees: about X, a positive turn tips what is above forward (and swings what
# hangs below back); about Z, a positive turn brings the right shoulder forward.
# How the lantern is held as it stands: the arm turned forward at the shoulder and the elbow.
HOLD = {"shoulder": 6.0, "elbow": 30.0}
# The idle's other pose.
SWAY = {
    "hips": (0.022, 0.0, -0.004),       # the weight goes over the left foot
    "tilt": 1.5,                        # the hips tip that way, and the chest stays upright over them
    "breath": -1.6,                     # the chest lifts
    "head": 5.0,                        # the head turns a little
    "lantern_arm": 3.0,                 # the lantern arm sinks a little at the elbow
    "staff": 1.5,                       # the staff tips
}
SWAY_SECONDS = 5.0
# The walk, on the spot: upright and unhurried (the run below is the one that leans in).
# A leg's angles follow its own phase (the left's is half a turn behind the right's).
WALK = {
    "hip": 20.0, "hip_forward": 1.5,    # how far a thigh swings forward and back, and how much further forward
    "knee": 44.0, "knee_lead": 0.45, "knee_sharp": 1.4, "knee_rest": 3.0,   # the knee bends as the leg comes forward
    "flat": 0.85, "toe": 16.0, "toe_at": 0.3,                               # the boot stays near level, and tips as it pushes off
    "lean": 0.5,                        # the trunk leans into the walk
    "hips_turn": 4.0, "chest_turn": -5.0,   # the hips turn with the leading leg, the chest against it
    "air": 0.0,                         # how far it leaves the ground between steps
    "arm": 9.0, "arm_forward": 3.0, "elbow": 8.0,   # the lantern arm swings with the right leg
    "lantern": 0.85,                    # how much of the arm's swing the lantern does not take (it hangs)
    "staff": 17.0,                      # how far the staff tips about the hand: its foot goes with the left leg
    "staff_lift": 12.0,                 # how far the forearm lifts it as it comes forward
    "staff_carry": 0.0,                 # how far it is tipped forward all the while (a run carries it)
    "staff_arm": 0.0, "staff_elbow": 0.0,   # the staff arm's swing from the shoulder, and how far its elbow is bent
    "cape": 2.5, "cape_swing": 2.0,     # the cape hangs back, and swishes twice a round
}
RUN = {
    "hip": 40.0, "hip_forward": 12.0,
    "knee": 96.0, "knee_lead": 0.15, "knee_sharp": 1.6, "knee_rest": 18.0,
    "flat": 0.55, "toe": 30.0, "toe_at": 0.25,
    "lean": 18.0,
    "hips_turn": 9.0, "chest_turn": -13.0,
    "air": 0.05,
    "arm": 24.0, "arm_forward": 10.0, "elbow": 40.0,
    "lantern": 0.9,
    "staff": 7.0,
    "staff_lift": 0.0,
    "staff_carry": 38.0,
    "staff_arm": 20.0, "staff_elbow": 28.0,
    "cape": 16.0, "cape_swing": 5.0,
}
CYCLE = 8              # the poses of a walk or a run, at even times round it
# The guard, and the blow's three stations. `hips`: how far the hips go (left, back, up);
# `lean`, `twist`: the hips, the waist and the chest each tipped forward and turned;
# `step_L`, `step_R`: where the feet go; `foot_yaw_R`: how far the right foot turns out;
# `hand`: the staff hand, from the right shoulder; `elbow`: the way that elbow points;
# `staff`: the staff tipped forward (below 0: back), and `staff_roll`: its top tipped to the figure's left;
# `slide`: how far the staff has slid up through the hand (the blow holds it near its foot);
# `lantern_arm`: the lantern arm's upper arm turned about X, Y and Z, and `lantern_elbow`: bent further.
BLOCK = {
    "hips": (0.0, 0.05, -0.09),
    "lean": (4.0, 4.0, 3.0),
    "twist": (-8.0, -8.0, -8.0),
    "neck_tip": -8.0, "neck_turn": 22.0,
    "step_L": (0.0, -0.10, 0.0),
    "step_R": (-0.05, 0.22, 0.0), "foot_yaw_R": -24.0,
    "hand": (0.10, -0.40, -0.16), "elbow": (-1.0, 0.4, -0.6),
    "staff": 12.0, "staff_roll": 38.0, "slide": 0.0,
    "lantern_arm": (18.0, 0.0, 0.0), "lantern_elbow": 0.0,
}
WINDUP = {
    "hips": (-0.02, 0.07, -0.03),
    "lean": (-2.0, -3.0, -3.0),
    "twist": (-7.0, -9.0, -10.0),
    "neck_tip": 4.0, "neck_turn": 22.0,
    "step_L": (0.0, -0.06, 0.0),
    "step_R": (-0.04, 0.16, 0.0), "foot_yaw_R": -20.0,
    "hand": (-0.14, 0.02, 0.30), "elbow": (-1.0, 0.5, -0.2),
    "staff": -42.0, "staff_roll": 0.0, "slide": 0.72,
    "lantern_arm": (-22.0, 0.0, 0.0), "lantern_elbow": 12.0,
}
STRIKE = {
    "hips": (0.0, -0.20, -0.10),
    "lean": (9.0, 9.0, 8.0),
    "twist": (5.0, 7.0, 9.0),
    "neck_tip": -18.0, "neck_turn": -16.0,
    "step_L": (0.0, -0.40, 0.0),
    "step_R": (0.0, 0.04, 0.0), "foot_yaw_R": -10.0,
    "hand": (0.06, -0.50, -0.10), "elbow": (-0.7, 0.2, -1.0),
    "staff": 84.0, "staff_roll": 0.0, "slide": 0.72,
    "lantern_arm": (30.0, 0.0, 0.0), "lantern_elbow": 6.0,
}
# The blow's poses: (name, where on the track, which two stations it lies between and how far).
BLOW = (
    ("up1", 0.2, None, WINDUP, 0.5), ("windup", 0.4, None, WINDUP, 1.0),
    ("swing1", 0.6, WINDUP, STRIKE, 1 / 3), ("swing2", 0.8, WINDUP, STRIKE, 2 / 3), ("strike", 1.0, WINDUP, STRIKE, 1.0),
    ("recover", 1.5, STRIKE, None, 0.5),
)


def pane(rgb):
    r, _g, b = rgb
    return r >= 200 and r - b >= 35


def tag_of(name, rgb, centre):
    """What a face's palette colour is tagged with (see the top of this file), or None."""
    r, g, b = rgb
    if name == "lantern":
        return {"tag": "lantern", "glow": 1.0} if pane(rgb) else {"tag": "lamp"}
    if name == "staff":
        return None
    if g > r + 6 and g >= b:
        return {"tag": "cloak" if r + g + b >= CLOAK_DARK else "cloak_dark"}
    if centre.z - tag_of.floor < WAIST and r >= b + 15 and r + g + b >= 300:
        return {"tag": "trim"}
    return None


tag_of.floor = 0.0


def cut(me, keep, mend=None):
    """
    A copy of a mesh with only the faces whose centre `keep` accepts. `mend`: what is done with the
    open edges that leaves: "fill" closes each hole; "bridge" joins the two there are (the staff's
    two lengths, through the fist) or, if there are not two, closes them.
    """
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f.calc_center_median())], context='FACES')
    # Scraps the cut leaves by themselves (a sliver of the hand left under the lantern) are dropped: all but the largest piece.
    if mend == "fill":
        bm.faces.ensure_lookup_table()
        piece, pieces = {}, []
        for f0 in bm.faces:
            if f0 in piece:
                continue
            stack, mine = [f0], []
            piece[f0] = len(pieces)
            while stack:
                x = stack.pop()
                mine.append(x)
                for e in x.edges:
                    for y in e.link_faces:
                        if y not in piece:
                            piece[y] = len(pieces)
                            stack.append(y)
            pieces.append(mine)
        pieces.sort(key=len, reverse=True)
        scraps = [f1 for p in pieces[1:] for f1 in p]
        if scraps:
            print(f"  cut: {len(pieces) - 1} scraps dropped ({len(scraps)} faces; the piece kept has {len(pieces[0])})")
            bmesh.ops.delete(bm, geom=scraps, context='FACES')
    if mend:
        open_edges = [e for e in bm.edges if e.is_boundary]
        seen, loops = set(), 0
        for e in open_edges:      # how many separate rings of open edges there are
            if e in seen:
                continue
            loops += 1
            stack = [e]
            while stack:
                x = stack.pop()
                if x in seen:
                    continue
                seen.add(x)
                stack += [y for v in x.verts for y in v.link_edges if y.is_boundary and y not in seen]
        if mend == "bridge" and loops == 2:
            bmesh.ops.bridge_loops(bm, edges=open_edges)
        elif open_edges:
            bmesh.ops.holes_fill(bm, edges=open_edges, sides=0)
        left = sum(1 for e in bm.edges if e.is_boundary)
        print(f"  cut ({mend}): {loops} rings of open edges, {left} open edges left")
        bmesh.ops.triangulate(bm, faces=bm.faces)
    out = bpy.data.meshes.new("part")
    bm.to_mesh(out)
    bm.free()
    return out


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


def staff_of(weights, grip, along):
    """
    The staff's own line in the thinned sculpt: (a point on it by the grip, the way it runs).
    `grip`, `along`: about where the hand holds it and the way it runs (its bone's).
    """
    held = weights.w[:, weights.bones.index("hand.R")] >= STIFF
    for _ in range(2):   # fitted to what lies near the bone's line, then again to what lies near the fitted one
        off = np.array([((c - grip) - along * (c - grip).dot(along)).length for c in weights.co])
        t = np.array([(c - grip).dot(along) for c in weights.co])
        pts = np.array([weights.co[i][:] for i in np.nonzero(held & (off < STAFF_WIDE) & (np.abs(t) > FIST))[0]])
        mid = pts.mean(axis=0)
        line = Vector(np.linalg.svd(pts - mid)[2][0])
        line *= 1.0 if line.dot(along) > 0.0 else -1.0
        grip, along = Vector(mid) + line * (grip - Vector(mid)).dot(line), line
    print(f"  staff: {len(pts)} vertices of the sculpt, from {t[held & (off < STAFF_WIDE)].min():+.2f} to {t[held & (off < STAFF_WIDE)].max():+.2f} along its line")
    return grip, along


class Weights:
    """The thinned sculpt's bone weights, to be read at any point near it."""

    def __init__(self, obj, bones):
        me = obj.data
        me.calc_loop_triangles()
        self.bones = bones
        col = {obj.vertex_groups[b].index: i for i, b in enumerate(bones) if b in obj.vertex_groups}
        self.w = np.zeros((len(me.vertices), len(bones)), dtype=np.float32)
        for v in me.vertices:
            for g in v.groups:
                if g.group in col:
                    self.w[v.index, col[g.group]] = g.weight
        total = self.w.sum(axis=1, keepdims=True)
        self.w /= np.where(total > 0.0, total, 1.0)
        self.co = [obj.matrix_world @ v.co for v in me.vertices]
        self.tris = [tuple(t.vertices) for t in me.loop_triangles]
        self.bvh = BVHTree.FromPolygons(self.co, self.tris)

    def at(self, p):
        loc, _n, idx, _d = self.bvh.find_nearest(p)
        a, b, c = self.tris[idx]
        k = poly_3d_calc([self.co[a], self.co[b], self.co[c]], loc)
        return self.w[a] * k[0] + self.w[b] * k[1] + self.w[c] * k[2]

    def of(self, me, hands=("hand.R", "hand.L")):
        """The weights of every vertex of a mesh that lies on the sculpt (evened out; the hands are stiff). (`hands`: another figure's hand bones.)"""
        w = np.array([self.at(v.co) for v in me.vertices], dtype=np.float64)
        hard = np.zeros(len(w), dtype=bool)
        for i in (self.bones.index(hands[0]), self.bones.index(hands[1])):
            mine = w[:, i] >= STIFF
            w[mine] = 0.0
            w[mine, i] = 1.0
            hard |= mine
        edges = np.array([e.vertices[:] for e in me.edges], dtype=np.int64)
        for _ in range(SMOOTH):
            total = w.copy()
            count = np.ones(len(w))
            for a, b in ((0, 1), (1, 0)):
                np.add.at(total, edges[:, a], w[edges[:, b]])
                np.add.at(count, edges[:, a], 1.0)
            even = total / count[:, None]
            even[hard] = w[hard]
            w = even
        return w / w.sum(axis=1, keepdims=True)


def sheet(out_dir, low, at, floor, rows, names=("body", "lantern", "staff"), title="wanderer"):
    """Every pose side by side, in plain grey, from the side and from the front: two pictures. (`names`, `title`: another figure's parts and name.)"""
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    world = bpy.data.worlds.new("sheet")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.5, 0.52, 0.55, 1.0)
    bg.inputs[1].default_value = 1.2
    tris, off = [], 0
    for name in names:
        tris += [tuple(off + v for v in p.vertices) for p in low[name].polygons]
        off += len(low[name].vertices)
    wide, tall = 2.3, 2.6
    cols = max(len(r) for r in rows)
    for view, across, look in (("side", Vector((0.0, -1.0, 0.0)), Vector((1.0, -0.15, -0.12))), ("front", Vector((1.0, 0.0, 0.0)), Vector((0.35, 1.0, -0.2)))):
        made = []
        for r, row in enumerate(rows):
            for c, pose in enumerate(row):
                pts = np.concatenate([at[pose][name] for name in names])
                me = bpy.data.meshes.new(pose)
                me.from_pydata([tuple(Vector(p) - Vector((0.0, 0.0, floor)) + across * (c * wide) - Vector((0.0, 0.0, r * tall))) for p in pts], [], tris)
                obj = bpy.data.objects.new(pose, me)
                scene.collection.objects.link(obj)
                made.append(obj)
        bpy.ops.object.light_add(type='SUN')
        sun = bpy.context.active_object
        sun.data.energy = 3.5
        bpy.ops.object.camera_add()
        cam = bpy.context.active_object
        cam.data.type = 'ORTHO'
        cam.data.ortho_scale = cols * wide
        scene.camera = cam
        scene.render.resolution_x = 1800
        scene.render.resolution_y = int(1800 * len(rows) * tall / (cols * wide))
        target = across * ((cols - 1) * wide / 2.0) + Vector((0.0, 0.0, tall / 2.0 - 0.3 - (len(rows) - 1) * tall / 2.0))
        cam.location = target - look.normalized() * 30.0
        cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sun.rotation_euler = ((target - cam.location) + Vector((0.3, 0.0, -0.6)) * 20.0).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(out_dir, f"{title}-sheet-{view}.png")
        bpy.ops.render.render(write_still=True)
        for o in (*made, sun, cam):
            bpy.data.objects.remove(o)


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
    assert not arm.data.bones["pelvis"].use_connect, "the hips must be free to move"

    # ---- the sculpt thinned, at rest, keeping its weights and its texture's layout
    mod = body.modifiers.new("thin", "DECIMATE")
    mod.ratio = min(1.0, THIN / max(1, len(body.data.polygons)))
    with bpy.context.temp_override(object=body, active_object=body, selected_objects=[body], selected_editable_objects=[body]):
        bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)  # before the armature
        bpy.ops.object.modifier_apply(modifier=mod.name)
    thin = body.data
    print(f"  thinned to {len(thin.polygons)} faces; bones: {bones}")
    weights = Weights(body, bones)
    used = weights.w.sum(axis=0)
    print("  weight by bone: " + ", ".join(f"{b} {used[i]:.0f}" for i, b in enumerate(bones) if used[i] > 0.5))
    base_img, mr_img = bake.material_images(body)
    source = bake.Source(thin, bake.pixels(base_img), bake.pixels(mr_img))

    # ---- one skin round it, cut into the body and the lantern, each made small
    staff_at, staff_line = staff_of(weights, rig.head("staff_socket"), (rig.matrix("staff_socket").to_3x3() @ Vector((0.0, 1.0, 0.0))).normalized())
    skin = skinned(thin)
    lantern_bone, hand_bone = bones.index("lantern"), bones.index("hand.R")
    is_lantern = lambda p: weights.at(p)[lantern_bone] >= STIFF

    def is_staff(p):
        d = p - staff_at
        t = d.dot(staff_line)
        return abs(t) > FIST and (d - staff_line * t).length < STAFF_WIDE and weights.at(p)[hand_bone] >= STIFF

    low = {"body": bake.decimated(cut(skin, lambda p: not is_lantern(p) and not is_staff(p), "fill"), TRIS["body"], "body_low"),
           "lantern": bake.decimated(cut(skin, is_lantern), TRIS["lantern"], "lantern_low"),
           "staff": bake.decimated(cut(skin, is_staff, "bridge"), TRIS["staff"], "staff_low")}
    rest = {name: np.array([v.co[:] for v in me.vertices], dtype=np.float64) for name, me in low.items()}
    skin_w = {"body": weights.of(low["body"])}
    for name, bone in (("lantern", lantern_bone), ("staff", bones.index("staff_socket"))):
        skin_w[name] = np.zeros((len(rest[name]), len(bones)))
        skin_w[name][:, bone] = 1.0
    for name, me in low.items():
        print(f"  {name:8s} {len(me.polygons):5d} tris, {len(me.vertices)} vertices")

    staff_in_bone = rig.matrix("staff_socket").to_3x3().inverted() @ staff_line   # the staff's line, as its bone carries it
    world = arm.matrix_world.copy()
    rest_inv = {b.name: (world @ b.matrix_local).inverted() for b in arm.data.bones}

    def now():
        """Every part as the rig has it: the small mesh moved by its bones."""
        bpy.context.view_layer.update()
        mats = np.array([np.array(world @ arm.pose.bones[b].matrix @ rest_inv[b]) for b in bones])   # (bones, 4, 4)
        out = {}
        for name, pts in rest.items():
            h = np.concatenate([pts, np.ones((len(pts), 1))], axis=1)                                  # (verts, 4)
            moved = np.einsum('bij,vj->vbi', mats, h)[:, :, :3]                                        # (verts, bones, 3)
            out[name] = (moved * skin_w[name][:, :, None]).sum(axis=1)
        return out

    floor = min(pts[:, 2].min() for pts in rest.values())
    tag_of.floor = floor
    basis0 = rig.basis()
    soles = lambda: min(rig.head(n).z for n in ("foot.L", "foot.R", "toe.L", "toe.R"))

    rel0 = {side: rig.matrix(f"forearm.{side}").to_3x3().inverted() @ rig.matrix(f"hand.{side}").to_3x3() for side in "LR"}

    def untwist(side):
        """Turn a forearm about its own length to face the way its hand has been turned, so the wrist bends and is not wrung."""
        fore, hand = f"forearm.{side}", f"hand.{side}"
        f3 = rig.matrix(fore).to_3x3()
        q = ((f3.inverted() @ rig.matrix(hand).to_3x3()) @ rel0[side].inverted()).to_quaternion()
        angle = 2.0 * math.atan2(q.y, q.w)
        angle = (angle + math.pi) % (2.0 * math.pi) - math.pi
        keep = rig.matrix(hand).copy()
        rig.turn(fore, (f3 @ Vector((0.0, 1.0, 0.0))).normalized(), math.degrees(angle))
        rig.set(hand, keep)
        return math.degrees(angle)

    def hang(bone, was):
        """Turn the lantern back upright about the hand: it hangs, whatever the arm does (`was`: its matrix when it hung)."""
        m = was.to_3x3().to_4x4()
        m.translation = rig.head(bone)
        rig.set(bone, m)

    # ---- standing: the lantern held out a little in front
    lantern_rest = rig.matrix("lantern").copy()
    rig.turn("upper_arm.L", 'X', -HOLD["shoulder"])
    rig.turn("forearm.L", 'X', -HOLD["elbow"])
    hang("lantern", lantern_rest)
    stand = rig.basis()
    at = {"base": now()}
    top = at["base"]["body"][:, 2].max()
    scale = HEIGHT / (top - floor)
    feet = {side: (rig.head(f"foot.{side}"), rig.matrix(f"foot.{side}").to_3x3()) for side in "LR"}
    sole0 = soles()
    shoulder0 = rig.head("upper_arm.R")
    hand0 = rig.matrix("hand.R").copy()
    grip0 = rig.head("hand.R") - shoulder0
    elbow0 = (rig.head("forearm.R") - (shoulder0 + rig.head("hand.R")) / 2.0).normalized()
    lantern_hung = rig.matrix("lantern").copy()
    pivot = rig.head("lantern")
    lamp = Vector(at["base"]["lantern"].mean(axis=0))
    ev = lambda p: bake.to_everwake(Vector((p.x, p.y, p.z - floor)), scale)
    print(f"  floor {floor:+.3f}, top {top:+.3f}; the staff hand {tuple(round(c, 2) for c in grip0)} from its shoulder")
    print("  LANTERN_SCULPTED (render/figureModels.js): Object.freeze({ at: Object.freeze({ x: %.3f, y: %.3f, z: %.3f }), pivot: Object.freeze({ x: %.3f, y: %.3f, z: %.3f }) })" % (*ev(lamp), *ev(pivot)))

    def record(pose):
        at[pose] = now()
        every = np.concatenate(list(at[pose].values()))
        print(f"  pose {pose:8s} lowest {every[:, 2].min() - floor:+.3f} | top {every[:, 2].max() - floor:.3f} | forward to {-every[:, 1].min():.2f}, back to {every[:, 1].max():.2f} | out to {np.abs(every[:, 0]).max():.2f}")

    def plant(d):
        """The trunk and the legs of a pose that stands: the hips moved, the spine tipped and turned, the feet set down."""
        rig.shift("pelvis", Vector(d["hips"]))
        for name, lean, turn in zip(("pelvis", "spine", "chest"), d["lean"], d["twist"]):
            rig.turn(name, 'X', lean)
            rig.turn(name, 'Z', turn)
        rig.turn("neck", 'X', d["neck_tip"])
        rig.turn("neck", 'Z', d["neck_turn"])
        for side, sign in (("L", 1.0), ("R", -1.0)):
            foot, rot = feet[side]
            rig.reach(f"thigh.{side}", f"shin.{side}", f"foot.{side}", foot + Vector(d[f"step_{side}"]), (0.25 * sign, -1.0, 0.1))
            rig.hold(f"foot.{side}", rot, d.get(f"foot_yaw_{side}", 0.0))

    # ---- the idle's other pose
    rig.shift("pelvis", Vector(SWAY["hips"]))
    rig.turn("pelvis", 'Y', SWAY["tilt"])
    rig.turn("spine", 'Y', -SWAY["tilt"])
    rig.turn("chest", 'X', SWAY["breath"])
    rig.turn("head", 'Z', SWAY["head"])
    for side, sign in (("L", 1.0), ("R", -1.0)):
        foot, rot = feet[side]
        rig.reach(f"thigh.{side}", f"shin.{side}", f"foot.{side}", foot, (0.25 * sign, -1.0, 0.1))
        rig.hold(f"foot.{side}", rot)
    rig.turn("forearm.L", 'X', SWAY["lantern_arm"])
    hang("lantern", lantern_hung)
    rig.turn("hand.R", 'Y', SWAY["staff"])
    record("sway")

    # ---- the walk and the run, once round, on the spot
    def stride(d, turn):
        """The figure `turn` of the way round a walk with dials `d` (0: the right leg under the body, coming forward)."""
        rig.restore(stand)
        ph = 2.0 * math.pi * turn
        s = math.sin(ph)
        rig.turn("pelvis", 'X', d["lean"] * 0.4)
        rig.turn("spine", 'X', d["lean"] * 0.3)
        rig.turn("chest", 'X', d["lean"] * 0.3)
        rig.turn("neck", 'X', -d["lean"] * 0.6)
        rig.turn("pelvis", 'Z', d["hips_turn"] * s)
        rig.turn("spine", 'Z', (d["chest_turn"] - d["hips_turn"]) * s / 2.0)
        rig.turn("chest", 'Z', (d["chest_turn"] - d["hips_turn"]) * s / 2.0)
        rig.turn("neck", 'Z', -d["chest_turn"] * s)
        for side, p in (("R", ph), ("L", ph + math.pi)):
            hip = d["hip"] * math.sin(p) + d["hip_forward"]
            knee = d["knee"] * max(0.0, math.cos(p + d["knee_lead"])) ** d["knee_sharp"] + d["knee_rest"]
            toe = d["toe"] * max(0.0, -math.sin(p + d["toe_at"])) ** 3
            rig.turn(f"thigh.{side}", 'X', -hip - d["lean"] * 0.4)
            rig.turn(f"shin.{side}", 'X', knee)
            rig.turn(f"foot.{side}", 'X', d["flat"] * (hip - knee) + toe)
        # The lantern arm swings with the right leg, and the lantern hangs from the hand, a little behind the swing.
        w = d["arm"] * s + d["arm_forward"] * s * s
        rig.turn("upper_arm.L", 'X', -w)
        rig.turn("forearm.L", 'X', -d["elbow"] * (0.5 + 0.5 * s))
        hang("lantern", lantern_hung)
        rig.turn("lantern", 'X', -(1.0 - d["lantern"]) * w - 6.0 * math.sin(ph - 0.5) * d["arm"] / 13.0)
        # The staff goes with the left leg: lifted and swung forward as that leg steps, then passed as the body goes by.
        lift = d["staff_lift"] * max(0.0, -math.cos(ph)) ** 1.3
        rig.turn("upper_arm.R", 'X', d["staff_arm"] * s - d["staff_elbow"] * 0.3)
        rig.turn("forearm.R", 'X', -lift - d["staff_elbow"])
        rig.turn("hand.R", 'X', d["staff"] * s + lift + d["staff_elbow"] * 1.3 - d["staff_arm"] * s + d["staff_carry"])
        rig.turn("cape_upper", 'X', d["cape"] * 0.3)
        rig.turn("cape_middle", 'X', d["cape"] * 0.4 + d["cape_swing"] * math.sin(2.0 * ph))
        rig.turn("cape_lower", 'X', d["cape"] * 0.3 + d["cape_swing"] * math.sin(2.0 * ph - 0.8))
        # The lower boot is on the ground, but for a run's moment in the air (the legs furthest apart).
        rig.shift("pelvis", Vector((0.0, 0.0, sole0 - soles() + d["air"] * s * s)))

    reach = {}
    for name, d in (("walk", WALK), ("run", RUN)):
        span = []
        for i in range(CYCLE):
            stride(d, i / CYCLE)
            record(f"{name}{i}")
            span.append((rig.head("foot.R") - rig.head("pelvis")).y)
        # A foot on the ground goes back under the hips for half the round: twice how far it goes is a stride.
        reach[name] = 2.0 * (max(span) - min(span)) * scale

    # ---- the guard and the blow
    def fight(d, u, was=None):
        """The figure `u` of the way from `was` (a station's dials; None: standing) to `d` (None: standing)."""
        rig.restore(stand)
        zero = {k: (tuple(0.0 for _ in v) if isinstance(v, tuple) else 0.0) for k, v in BLOCK.items()}
        zero["hand"], zero["elbow"] = tuple(grip0), tuple(elbow0)
        a, b = was or zero, d or zero
        mix = {k: (tuple(x + (y - x) * u for x, y in zip(a[k], b[k])) if isinstance(a[k], tuple) else a[k] + (b[k] - a[k]) * u) for k in zero}
        plant(mix)
        for axis, deg in zip("XYZ", mix["lantern_arm"]):
            rig.turn("upper_arm.L", axis, deg)
        rig.turn("forearm.L", 'X', -mix["lantern_elbow"])
        hang("lantern", lantern_hung)
        # The staff hand goes round the shoulder (its way and its distance each a share of the two stations'), not straight through it.
        va, vb = Vector(a["hand"]), Vector(b["hand"])
        way = va.normalized().slerp(vb.normalized(), u) * (va.length + (vb.length - va.length) * u)
        rig.reach("upper_arm.R", "forearm.R", "hand.R", rig.head("upper_arm.R") + way, Vector(mix["elbow"]))
        # The staff, and the hand with it: tipped forward and to the left from how it stands.
        turn = Matrix.Rotation(math.radians(mix["staff_roll"]), 3, 'Y') @ Matrix.Rotation(math.radians(mix["staff"]), 3, 'X')
        m = (turn @ hand0.to_3x3()).to_4x4()
        m.translation = rig.head("hand.R")
        rig.set("hand.R", m)
        untwist("R")
        rig.shift("staff_socket", (rig.matrix("staff_socket").to_3x3() @ staff_in_bone).normalized() * mix["slide"])

    fight(BLOCK, 1.0)
    record("block")
    for pose, _place, was, to, u in BLOW:
        fight(to, u, was)
        record(pose)
    rig.restore(basis0)

    order = ["base", "sway", *[f"walk{i}" for i in range(CYCLE)], *[f"run{i}" for i in range(CYCLE)], "block", *[b[0] for b in BLOW]]
    if "--sheet" in bake.ARGV:
        bpy.data.objects.remove(body)
        sheet(bake.ARGV[bake.ARGV.index("--sheet") + 1], low, at, floor,
              [["base", "sway", "block", *[b[0] for b in BLOW]], [f"walk{i}" for i in range(CYCLE)], [f"run{i}" for i in range(CYCLE)]])
    cycle = lambda name: "[" + ", ".join(f"'{name}{i}'" for i in range(CYCLE)) + "]"
    track = ", ".join(f"[{place:g}, '{pose}']" for pose, place, *_ in BLOW)
    print("  STANCES (render/figureModels.js): player: { track: [[-1, 'block'], [0, null], %s, [2, null]], wrap: 2, sway: 'sway', swaySeconds: %g, ease: 14, walk: { poses: %s, stride: %.3f }, run: { poses: %s, stride: %.3f } }"
          % (track, SWAY_SECONDS, cycle("walk"), reach["walk"], cycle("run"), reach["run"]))

    if "--only" in bake.ARGV:   # (for a quicker look with --preview: the file written is then not the whole figure)
        wanted = bake.ARGV[bake.ARGV.index("--only") + 1].split(",")
        order = ["base"] + [p for p in order if p in wanted]
    parts = [(name, low[name], source, {pose: [Vector(p) for p in at[pose][name]] for pose in order}) for name in ("body", "lantern", "staff")]
    bake.finish(parts, {}, floor, top - floor, HEIGHT, OUT_PATH,
                "Models/wanderer, baked by tools/blender/bake_wanderer.py", "wanderer",
                palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE,
                tag_of=tag_of)


if __name__ == "__main__":
    main()
