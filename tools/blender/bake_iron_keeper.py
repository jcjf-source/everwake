"""
Bakes the sculpted Iron-keeper (Models/Ironkeeper/ironkeeper-game-rig.glb: a rigged, textured
suit of mail, with a hammer on a socket in its right hand and a shield on one on its left
forearm; it has a skeleton and no animation) down to what Everwake's figures are: one small mesh
of flat-coloured triangles. As the Stair-warden (bake_stair_warden.py) it is written in several
poses on the same triangles, so the game can move it between them (render/glFigures.js). Nothing
in the sculpt moves: every pose is scripted here.

The shield is not carried. It stands on the ground before the keeper's left side, on its point,
and the left hand rests on its top: the keeper stands behind it as behind cover, and the hand
never leaves it. The hammer is held in the right fist, near the end of its haft.

  base              standing behind the shield, the hammer at its side, the head low and forward;
  sway              the idle's other pose: a breath, the weight shifted (the game rocks between the two);
  block             the guard: down behind the shield, the shield drawn square before the body,
                    the head just over its rim, the hammer held back;
  up1 .. up3,
  windup            the hammer lifted in front and on up over the right shoulder, the weight going
                    back onto the right foot;
  swing1 .. swing3,
  strike            the blow: a step past the shield with the right foot, the hammer brought down in front;
  recover           on the way back from it to standing.
                    (A straight line from one pose to the next shortens whatever turns, so the keys
                    of the hammer's turn are no more than about 45 degrees apart.)

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_iron_keeper.py -- [--preview dir] [--sheet dir] [--hands dir]
(--preview: four views of every pose, in colour; --sheet: every pose side by side in two pictures;
--hands: close views of the right fist on the haft, and stop.)

The sculpt's hands are open and have no finger bones: before anything else the hammer is laid
across the right palm and the fingers are bent round its haft (bake_stair_warden.py `grip`), and
the left hand's fingers are bent a little, to lie over the shield's rim. The body is decimated
once, in its rest pose and with its bone weights, so the rig still moves the small mesh; the
shield and the hammer are stiff, each decimated by itself and set where the pose has it. Each
face's colour, roughness and metalness is read from the source textures and the colours are
gathered into a small palette.

It prints the line for render/figureModels.js STANCES: copy it there. It writes
tools/blender/baked/ironKeeper.json in Everwake coordinates (x forward, y up, feet at y = 0);
build_models.py reads that file in place of its scripted Iron-keeper, so run it afterwards to
rebuild the pack.

The functions here that read colours and write the file (`finish` and what it uses) are shared
with the other bake_*.py scripts. The sources are large and are not needed to build the pack:
only the baked file is.
"""
import json
import math
import os
import sys

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC_DIR = os.path.join(ROOT, "Models", "Ironkeeper")
SRC = "ironkeeper-game-rig.glb"
OUT_PATH = os.path.join(ROOT, "tools", "blender", "baked", "ironKeeper.json")

ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW_DIR = ARGV[ARGV.index("--preview") + 1] if "--preview" in ARGV else None

# ---- the dials -------------------------------------------------------------
HEIGHT = 0.84          # the top of the hood as it stands, in Everwake model units (before MODEL_SCALE)
TRIS = {"body": 2900, "shield": 420, "hammer": 420}
PALETTE = 28           # flat colours (one material each in the pack)
# The sculpt's textures are near black in the game's light, and full metal has no sky to mirror:
# each colour is raised (c ** GAMMA * GAIN, on the stored 0..1 value) and the metalness scaled down.
COLOUR_GAMMA = 0.85
COLOUR_GAIN = 1.25
METAL_SCALE = 0.6
TEX = 1024             # the textures are read at this size, which also smooths them
KNUCKLE = 0.45         # how far down the hand (wrist to fingertips) the fingers bend (`close_fist`)
FINGER = 0.016         # half a finger's thickness
# The hands are small: these keep triangles when a part is decimated.
KEEP_WEIGHT = 0.7      # how readily a kept vertex goes (1: as any other)
KEEP_FACTOR = 1.0

# Source space is Blender's: the figure faces -Y, its left (the shield's side) is +X, Z is up, and
# it is about 1.9 tall. Turns are in degrees: about X, a positive turn tips what is above forward
# (and swings what hangs below back); about Z, a positive turn brings the right shoulder forward.
# The grip (bake_stair_warden.py GRIP): the hammer across the right palm, its head out of the
# thumb's side of the fist. The haft's own z runs from -0.27 (its end) to 0.39 (under the head).
# The sculpt has the hammer behind the open hand, so "palm" says which way the palm faces (towards the
# body); its thumb hangs before the palm ("thumb_palm": how far to that side it starts).
GRIP = {"droop": 20.0, "at": -0.15, "in": 0.012, "radius": 0.036, "thumb": 80.0, "thumb_from": (0.12, 0.045), "thumb_palm": 0.035, "palm": (1.0, 0.0, 0.0)}
# The left hand lies on the shield's top: its fingers are bent over a rim of this radius.
DRAPE = 0.05
# Where on the shield the hand lies, in the shield's own space (x across, -y its face, z up its
# length, from -0.65 at its point to 0.65 at the peak of its top): the middle of the bend of the fingers.
HAND_ON = (0.0, -0.10, 0.60)
HAND_TIP = 12.0        # how far the hand's back slopes up from the knuckles to the wrist
HAND_TURN = 0.0        # the hand turned on the rim, about the upright (above 0: the fingers towards the keeper's right)
SHIELD_FOOT = (0.0, -0.09, -0.65)   # the point of the shield that stands on the ground, in its own space

# A pose's dials:
#   hips            how far the hips go (to the left, back, up);
#   lean, twist     the hips, the waist and the chest each tipped forward, and turned;
#   neck_tip, neck_turn   the head tipped forward and turned;
#   step_L, step_R  where the feet go; foot_yaw_R: how far the right foot turns out (below 0);
#   shield          where the shield's point stands (x, y), how far its face is turned out to the
#                   left, and how far its top is tipped back towards the keeper (it stands before the
#                   keeper, between it and the wanderer, not at its side: a fight is seen from the side,
#                   and a shield at the near side hides the figure; in the strike it is swung aside
#                   like a door, and the keeper steps past it);
#   elbow_L         the way the left elbow points;
#   hand            the hammer hand, from the right shoulder; elbow: the way that elbow points;
#   pitch           the hammer's haft, from its end to its head: 0 level and forward, 90 straight up,
#                   past that back over the shoulder; below 0 the head hangs;
#   out             the hammer's swing turned out to the right of straight ahead.
IDLE = {
    "hips": (0.02, 0.0, -0.03),
    "lean": (1.0, 1.0, 1.0), "twist": (-3.0, -4.0, -5.0),
    "neck_tip": 0.0, "neck_turn": 10.0,
    "step_L": (0.0, -0.10, 0.0), "step_R": (0.0, 0.07, 0.0), "foot_yaw_R": -12.0,
    "shield": (0.14, -0.52, 6.0, 3.0), "elbow_L": (0.8, 0.5, -0.5),
    "hand": (-0.07, 0.02, -0.52), "elbow": (-0.2, 1.0, -0.2),
    "pitch": -42.0, "out": 12.0,
}
# The idle's other pose: what is added to IDLE's dials.
SWAY = {"hips": (-0.016, 0.006, -0.006), "lean": (0.0, -0.8, -1.6), "neck_turn": -4.0, "hand": (0.0, 0.004, 0.012), "pitch": 4.0}
SWAY_SECONDS = 5.5
BLOCK = {
    "hips": (0.03, -0.10, -0.25),
    "lean": (9.0, 8.0, 6.0), "twist": (-5.0, -6.0, -6.0),
    "neck_tip": -18.0, "neck_turn": 14.0,
    "step_L": (0.0, -0.20, 0.0), "step_R": (-0.02, 0.16, 0.0), "foot_yaw_R": -26.0,
    "shield": (0.08, -0.52, 0.0, 6.0), "elbow_L": (1.0, 0.3, -0.4),
    "hand": (-0.12, 0.16, -0.40), "elbow": (-0.5, 1.0, 0.0),
    "pitch": -20.0, "out": 20.0,
}
WINDUP = {
    "hips": (-0.03, 0.11, -0.05),
    "lean": (-3.0, -4.0, -4.0), "twist": (-8.0, -11.0, -12.0),
    "neck_tip": 4.0, "neck_turn": 24.0,
    "step_L": (0.0, -0.10, 0.0), "step_R": (-0.05, 0.22, 0.0), "foot_yaw_R": -24.0,
    "shield": (0.14, -0.52, 6.0, 5.0), "elbow_L": (0.8, 0.3, -0.6),
    "hand": (-0.14, 0.04, 0.30), "elbow": (-0.8, -0.5, 0.2),
    "pitch": 132.0, "out": 0.0,
}
STRIKE = {
    "hips": (-0.13, -0.24, -0.11),
    "lean": (10.0, 10.0, 9.0), "twist": (7.0, 10.0, 12.0),
    "neck_tip": -20.0, "neck_turn": -18.0,
    "step_L": (0.0, -0.10, 0.0), "step_R": (-0.04, -0.30, 0.0), "foot_yaw_R": -6.0,
    "shield": (0.36, -0.48, 38.0, 0.0), "elbow_L": (0.9, 0.6, -0.3),
    "hand": (-0.08, -0.46, -0.20), "elbow": (-0.6, 0.3, -1.0),
    "pitch": -28.0, "out": 4.0,
}
# The blow's poses: (name, where on the track, which two stations it lies between and how far).
BLOW = (
    ("up1", 0.25, IDLE, WINDUP, 0.25), ("up2", 0.5, IDLE, WINDUP, 0.5), ("up3", 0.75, IDLE, WINDUP, 0.75), ("windup", 1.0, IDLE, WINDUP, 1.0),
    ("swing1", 1.25, WINDUP, STRIKE, 0.25), ("swing2", 1.5, WINDUP, STRIKE, 0.5), ("swing3", 1.75, WINDUP, STRIKE, 0.75), ("strike", 2.0, WINDUP, STRIKE, 1.0),
    ("recover", 2.5, STRIKE, IDLE, 0.5),
)


def import_glb(name, src_dir=SRC_DIR):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(src_dir, name))
    bpy.context.view_layer.update()
    return [o for o in bpy.data.objects if o not in before]


def world_mesh(obj, evaluated=False):
    """A copy of an object's mesh in world space (with its modifiers when `evaluated`)."""
    if evaluated:
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    else:
        me = obj.data.copy()
    me.transform(obj.matrix_world)
    return me


def material_images(obj):
    """(base colour image, metallic-roughness image) of an imported glTF material."""
    base = mr = None
    tree = obj.data.materials[0].node_tree
    for link in tree.links:
        img = getattr(link.from_node, "image", None)
        if img is None:
            continue
        if link.to_socket.name == "Base Color":
            base = img
        elif link.to_node.type == "SEPARATE_COLOR":
            mr = img
    return base, mr


def pixels(img):
    if img is None:
        return None
    img.scale(TEX, TEX)
    arr = np.empty(TEX * TEX * 4, dtype=np.float32)
    img.pixels.foreach_get(arr)
    return arr.reshape(TEX, TEX, 4)


def close_fist(me, idx, wrist, palm, toward, haft_radius):
    """
    Bend the fingers of an open hand (vertices `idx` of `me`) round a haft that runs from the
    fist to `toward`. `palm` is the way the palm faces. Returns the point of the haft's axis
    that the fist holds, and the axis (a unit vector toward `toward`).
    """
    pts = [me.vertices[i].co for i in idx]
    far = sorted(pts, key=lambda p: (p - wrist).length)[-max(1, len(pts) // 10):]
    tips = sum(far, Vector()) / len(far)
    d0 = (tips - wrist).normalized()
    length = max((p - wrist).dot(d0) for p in pts)
    sk = KNUCKLE * length
    r = haft_radius + FINGER                      # the bend's radius, at the middle of a finger
    centre = wrist + d0 * sk
    for _ in range(6):                            # the axis depends on the centre, and the centre on the axis
        c = (toward - centre).normalized()
        n = (palm - c * palm.dot(c)).normalized()
        d = n.cross(c)
        if d.dot(d0) < 0.0:
            d = -d
        ts = sorted((p - wrist).dot(n) for p in pts if (p - wrist).dot(d) > sk)
        t_mid = ts[len(ts) // 2]
        centre = wrist + d * sk + n * (t_mid + r)
    for p in pts:
        s, t = (p - wrist).dot(d), (p - wrist).dot(n)
        if s <= sk:
            continue
        ang = (s - sk) / r
        rho = max(0.006, r - (t - t_mid))
        p += d * (sk + rho * math.sin(ang) - s) + n * (t_mid + r - rho * math.cos(ang) - t)
    return centre, c


def decimated(me, tris, name, keep=()):
    """`keep`: (centre, radius) balls whose triangles are the last to go."""
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)  # weld the UV seams, or they open
    bmesh.ops.triangulate(bm, faces=bm.faces)
    low = bpy.data.meshes.new(name)
    bm.to_mesh(low)
    bm.free()
    obj = bpy.data.objects.new(name, low)
    bpy.context.scene.collection.objects.link(obj)
    mod = obj.modifiers.new("decimate", "DECIMATE")
    mod.ratio = min(1.0, tris / max(1, len(low.polygons)))
    mod.use_collapse_triangulate = True
    if keep:
        group = obj.vertex_groups.new(name="keep")
        # The modifier's weights are how readily a vertex goes: 1 everywhere but in the balls.
        inside = {v.index for v in low.vertices if any((v.co - c).length < r for c, r in keep)}
        group.add([v.index for v in low.vertices if v.index not in inside], 1.0, 'REPLACE')
        group.add(list(inside), KEEP_WEIGHT, 'REPLACE')
        mod.vertex_group = "keep"
        mod.vertex_group_factor = KEEP_FACTOR
    bpy.context.view_layer.update()
    out = world_mesh(obj, evaluated=True)
    bpy.data.objects.remove(obj)
    # A sculpt in many pieces can stop well short of the count asked for: go again while it helps.
    if len(out.polygons) > tris * 1.1 and len(out.polygons) < len(me.polygons) * 0.9:
        return decimated(out, tris, name, keep)
    return out


class Source:
    """A full-detail mesh with its textures, to read colours from."""

    def __init__(self, me, base, mr):
        me.calc_loop_triangles()
        self.co = [v.co.copy() for v in me.vertices]
        self.tris = [tuple(t.vertices) for t in me.loop_triangles]
        uv = me.uv_layers.active.data
        self.uvs = [tuple(uv[l].uv.copy() for l in t.loops) for t in me.loop_triangles]
        self.bvh = BVHTree.FromPolygons(self.co, self.tris)
        self.base = base
        self.mr = mr

    def sample(self, p):
        """(r, g, b, roughness, metalness) nearest a point, colours as stored (sRGB 0..1)."""
        loc, _n, idx, _d = self.bvh.find_nearest(p)
        a, b, c = self.tris[idx]
        w = poly_3d_calc([self.co[a], self.co[b], self.co[c]], loc)
        ua, ub, uc = self.uvs[idx]
        u = ua[0] * w[0] + ub[0] * w[1] + uc[0] * w[2]
        v = ua[1] * w[0] + ub[1] * w[1] + uc[1] * w[2]
        px = int(u * TEX) % TEX
        py = int(v * TEX) % TEX
        r, g, bl = self.base[py, px, :3]
        if self.mr is None:
            return r, g, bl, 0.8, 0.0
        return r, g, bl, self.mr[py, px, 1], self.mr[py, px, 2]


def face_samples(me, source):
    """Per triangle: its area and mean (r, g, b, roughness, metalness)."""
    feats = np.zeros((len(me.polygons), 5), dtype=np.float64)
    areas = np.zeros(len(me.polygons), dtype=np.float64)
    for i, poly in enumerate(me.polygons):
        corners = [me.vertices[v].co for v in poly.vertices]
        centre = (corners[0] + corners[1] + corners[2]) / 3.0
        pts = [centre] + [centre.lerp(c, 0.5) for c in corners]
        feats[i] = np.mean([source.sample(p) for p in pts], axis=0)
        areas[i] = poly.area
    return feats, areas


def palette_of(feats, areas, k):
    """Weighted k-means over colour (and a little metalness): labels and cluster means."""
    x = np.concatenate([feats[:, :3], feats[:, 4:5] * 0.35], axis=1)
    rng = np.random.default_rng(7)
    centres = [x[int(np.argmax(areas))]]
    for _ in range(k - 1):  # farthest-point start: every distinct colour gets a seat
        d = np.min([np.sum((x - c) ** 2, axis=1) for c in centres], axis=0)
        centres.append(x[int(np.argmax(d * (0.5 + rng.random(len(d)) * 0.5)))])
    centres = np.array(centres)
    for _ in range(40):
        d = ((x[:, None, :] - centres[None, :, :]) ** 2).sum(axis=2)
        labels = d.argmin(axis=1)
        for j in range(k):
            m = labels == j
            if m.any():
                centres[j] = np.average(x[m], axis=0, weights=areas[m])
    means = []
    for j in range(k):
        m = labels == j
        means.append(np.average(feats[m], axis=0, weights=areas[m]) if m.any() else np.zeros(5))
    return labels, np.array(means)


def to_everwake(p, scale):
    # Source (faces -Y, Z up) -> Everwake (faces +x, y up): a turn, so the winding holds.
    return (-p.y * scale, p.z * scale, -p.x * scale)


def render_previews(me, labels, means, out_dir, name="ironkeeper"):
    os.makedirs(out_dir, exist_ok=True)
    for j, mean in enumerate(means):
        mat = bpy.data.materials.new(f"p{j}")
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in mean[:3]]
        bsdf.inputs["Base Color"].default_value = (*lin, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.8
        me.materials.append(mat)
    for poly, lab in zip(me.polygons, labels):
        poly.material_index = int(lab)
        poly.use_smooth = False
    obj = bpy.data.objects.new("preview", me)
    bpy.context.scene.collection.objects.link(obj)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = 900
    scene.render.resolution_y = 1000
    world = bpy.data.worlds.new("w")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.25, 0.27, 0.3, 1.0)
    bg.inputs[1].default_value = 1.0
    bpy.ops.object.light_add(type='SUN')
    sun = bpy.context.active_object
    sun.data.energy = 3.0
    sun.rotation_euler = (0.9, 0.0, 0.6)
    bpy.ops.object.camera_add()
    cam = bpy.context.active_object
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 2.5
    scene.camera = cam
    target = Vector((0.0, -0.1, 0.95))
    for view, d in (("front-left", (0.7, -1.0, 0.45)), ("front-right", (-0.8, -1.0, 0.45)), ("side-left", (1.0, 0.05, 0.25)), ("back", (0.3, 1.0, 0.5))):
        cam.location = target + Vector(d).normalized() * 8.0
        cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(out_dir, f"{name}-{view}.png")
        bpy.ops.render.render(write_still=True)


def finish(parts, tris_for, floor, span, height, out_path, source_note, preview_name,
           palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE, glow_of=None, keep=None, tag_of=None):
    """
    Decimate each (name, mesh, Source) part to tris_for[name] triangles, read its faces' colours,
    gather them into a palette, and write the baked file: `span` of source height (up from
    `floor`) becomes `height` Everwake units. Shared with the other bake_*.py scripts.
    `glow_of(rgb)`, when given, returns None, or (glow 0..1, rgb) for a palette colour that glows:
    the colour it is to glow in takes the place of the one read.
    `keep[name]` lists (centre, radius) balls of a part that hold on to their triangles.
    `tag_of(name, rgb, centre)`, when given, returns None, or what to add to the palette entry of
    a face of part `name` with that palette colour and that centre (source space), such as
    {"tag": "cloak"}: the face gets a copy of its colour that carries it (build_models.py build_baked).
    A part may be given a fourth item, for a figure that is baked in more than one pose
    (bake_stair_warden.py): {pose: where the part is in it}, each a Matrix (the part is given in a
    space of its own and set in place by it) or a list of points, one for each vertex of the mesh
    (which is then not decimated here: tris_for[name] is None). "base" is the pose the figure is
    written in; the others are written beside it ("poses") on the same triangles, and become the
    model's shape keys (build_models.py build_baked). A part without a pose is where "base" has it.
    """
    verts, tris, feats, areas, where = [], [], [], [], []
    pose_names = []
    for part in parts:
        for pose in (part[3] if len(part) > 3 else {}):
            if pose != "base" and pose not in pose_names:
                pose_names.append(pose)
    posed = {pose: [] for pose in pose_names}
    for part in parts:
        name, me, source = part[:3]
        placed = part[3] if len(part) > 3 else None
        low_me = me if tris_for.get(name) is None else decimated(me, tris_for[name], f"{name}_low", (keep or {}).get(name, ()))
        f, a = face_samples(low_me, source)
        zmin = min(v.co.z for v in low_me.vertices)
        kept = sum(1 for p in low_me.polygons if any((p.center - c).length < r for c, r in (keep or {}).get(name, ())))
        print(f"  {name:7s} {len(me.polygons):6d} -> {len(low_me.polygons):5d} tris ({kept} kept) | lowest z {zmin:+.3f} | mean rough {np.average(f[:, 3], weights=a):.2f} metal {np.average(f[:, 4], weights=a):.2f}")
        off = len(verts)
        local = [v.co.copy() for v in low_me.vertices]
        at = lambda to: [to @ c for c in local] if isinstance(to, Matrix) else [Vector(c) for c in to]
        base = at(placed["base"]) if placed else local
        verts += base
        for pose in pose_names:
            posed[pose] += at(placed[pose]) if placed and pose in placed else base
        tris += [tuple(off + v for v in p.vertices) for p in low_me.polygons]
        feats.append(f)
        areas.append(a)
        where += [(name, p.center.copy()) for p in low_me.polygons]
    feats = np.concatenate(feats)
    areas = np.concatenate(areas)
    labels, means = palette_of(feats, areas, palette_size)

    lowest = min(v.z for v in verts)
    top = max(v.z for v in verts if True)
    scale = height / span
    print(f"  lowest point {lowest:+.3f} (floor {floor:+.3f}), top {top:.3f}, scale {scale:.4f}")
    palette = []
    for j, mean in enumerate(means):
        share = areas[labels == j].sum() / areas.sum()
        rgb = [int(round(max(0.0, min(1.0, max(0.0, c) ** gamma * gain)) * 255)) for c in mean[:3]]
        lit = glow_of(rgb) if glow_of else None
        glow = 0.0
        if lit:
            glow, rgb = lit[0], list(lit[1])
        entry = {"rgb": rgb, "rough": round(float(mean[3]), 3), "metal": round(float(mean[4]) * metal_scale, 3)}
        if glow > 0.0:
            entry["glow"] = glow
        palette.append(entry)
        print(f"  colour {j:2d}: rgb {rgb} rough {mean[3]:.2f} metal {mean[4]:.2f} share {share * 100:4.1f}%" + (f" glow {glow:.2f}" if glow > 0.0 else ""))

    plain = labels.copy()                         # (the previews are drawn in the colours as read)
    if tag_of:
        tagged = {}
        for i, (name, centre) in enumerate(where):
            more = tag_of(name, palette[int(labels[i])]["rgb"], centre)
            if not more:
                continue
            key = (int(labels[i]), more["tag"])
            if key not in tagged:
                tagged[key] = len(palette)
                palette.append({**palette[key[0]], **more})
            labels[i] = tagged[key]
        for tag in sorted({t for _l, t in tagged}):
            print(f"  tagged {tag}: {sum(1 for i in range(len(where)) if palette[int(labels[i])].get('tag') == tag)} tris")

    out = {
        "source": source_note,
        "palette": palette,
        "verts": [[round(c, 4) for c in to_everwake(Vector((v.x, v.y, v.z - floor)), scale)] for v in verts],
        "tris": [[a, b, c, int(lab)] for (a, b, c), lab in zip(tris, labels)],
    }
    if posed:
        out["poses"] = {pose: [[round(c, 4) for c in to_everwake(Vector((v.x, v.y, v.z - floor)), scale)] for v in at] for pose, at in posed.items()}
        for pose, at in posed.items():
            print(f"  pose {pose:7s} lowest {min(v.z for v in at) - floor:+.3f}  top {max(v.z for v in at) - floor:.3f}  forward to {-min(v.y for v in at):.3f}")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(out, fh, separators=(",", ":"))
    print(f"Wrote {out_path}: {len(verts)} verts, {len(tris)} tris, {os.path.getsize(out_path) / 1024.0:.0f} KB")

    if PREVIEW_DIR:
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o)
        for pose, at in [("", verts)] + list(posed.items()):
            for o in list(bpy.data.objects):
                bpy.data.objects.remove(o)
            me = bpy.data.meshes.new("preview")
            me.from_pydata([(v.x, v.y, v.z - floor) for v in at], [], tris)
            render_previews(me, plain, means, PREVIEW_DIR, f"{preview_name}-{pose}" if pose else preview_name)


def main():
    # (These import this file for what it shares, so they are brought in here and not at the top.)
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import bake_stair_warden as warden
    import bake_wanderer as wanderer

    bpy.ops.wm.read_factory_settings(use_empty=True)
    objs = import_glb(SRC)
    arm = next(o for o in objs if o.type == 'ARMATURE')
    body = next(o for o in objs if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers))
    shield = next(o for o in objs if o.type == 'MESH' and "Shield" in o.name)
    hammer = next(o for o in objs if o.type == 'MESH' and "Hammer" in o.name)
    # The hammer and the shield come on sockets: they are taken off them, and set by hand below.
    for o in (shield, hammer):
        was = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = was
    for o in objs:
        if o not in (arm, body, shield, hammer):
            bpy.data.objects.remove(o)
    bpy.context.view_layer.update()
    assert body.matrix_world.translation.length < 1e-6 and abs(body.matrix_world.to_scale().x - 1.0) < 1e-6, "the body is expected at the origin, unscaled"
    rig = warden.Rig(arm)

    # ---- the hands, at rest: the hammer across the right palm and the fingers round it; the left hand's fingers bent to lie over a rim
    arm.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    hand_rest = rig.world @ arm.data.bones["RightHand"].matrix_local
    left_rest = rig.world @ arm.data.bones["LeftHand"].matrix_local
    palm, _fingers, _thumb = warden.grip(body, hammer, hand_rest, hand_rest.to_3x3(), None, GRIP)
    hammer_in_hand = hand_rest.inverted() @ hammer.matrix_world
    me = body.data
    li = body.vertex_groups["LeftHand"].index
    lidx = [v.index for v in me.vertices if any(g.group == li and g.weight > 0.5 for g in v.groups)]
    lwrist = left_rest.translation
    lfar = sorted((me.vertices[i].co for i in lidx), key=lambda q: (q - lwrist).length)[-max(1, len(lidx) // 10):]
    lfingers = (sum(lfar, Vector()) / len(lfar) - lwrist).normalized()
    lpalm = Vector((-palm.x, palm.y, palm.z))                 # the right palm's way, mirrored
    lpalm = (lpalm - lfingers * lpalm.dot(lfingers)).normalized()
    rim, _axis = close_fist(me, lidx, lwrist, lpalm, lwrist + lfingers * 0.1 + lpalm.cross(lfingers) * 10.0, DRAPE - FINGER)
    me.update()
    print(f"  left hand: {len(lidx)} vertices; its fingers lie along ({lfingers.x:+.2f}, {lfingers.y:+.2f}, {lfingers.z:+.2f}), its palm faces ({lpalm.x:+.2f}, {lpalm.y:+.2f}, {lpalm.z:+.2f}); the rim {(rim - lwrist).length:.3f} from the wrist")

    # ---- the body: made small once, at rest, and its colours read there
    full = world_mesh(body, evaluated=True)
    low_obj = warden.low_body(body, TRIS["body"])
    bpy.context.view_layer.update()
    low = {"body": world_mesh(low_obj, evaluated=True)}
    print(f"  body    {len(full.polygons):6d} -> {len(low['body'].polygons):5d} tris, at rest")
    arm.data.pose_position = 'POSE'
    base_img, mr_img = material_images(body)
    sources = {"body": Source(full, pixels(base_img), pixels(mr_img))}
    # ---- the shield and the hammer: stiff, each made small in its own space
    for name, o in (("shield", shield), ("hammer", hammer)):
        b, m = material_images(o)
        own = o.data.copy()
        sources[name] = Source(own, pixels(b), pixels(m))
        low[name] = decimated(own, TRIS[name], f"{name}_low")
        print(f"  {name:7s} {len(own.polygons):6d} -> {len(low[name].polygons):5d} tris")
    floor = min(v.co.z for v in low["body"].vertices)

    def shield_at(s):
        """The shield's place: its point on the ground at (x, y), its face turned out, its top tipped back."""
        x, y, yaw, tip = s
        return Matrix.Translation((x, y, floor)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(-tip), 4, 'X') @ Matrix.Translation(-Vector(SHIELD_FOOT))

    # The left hand on the shield, in the shield's own space: its fingers forward over the rim, its palm down.
    frame = lambda f, p: Matrix((f, p, f.cross(p))).transposed()
    tip = math.radians(HAND_TIP)
    turn = Matrix.Rotation(math.radians(HAND_TURN), 3, 'Z')
    on = frame(turn @ Vector((0.0, -math.cos(tip), -math.sin(tip))), turn @ Vector((0.0, math.sin(tip), -math.cos(tip)))) @ frame(lfingers, lpalm).inverted()
    hand_on_shield = Matrix.Translation(HAND_ON) @ on.to_4x4() @ Matrix.Translation(-rim) @ left_rest

    rest = rig.basis()
    feet = {side: (rig.head(f"{side}Foot"), rig.matrix(f"{side}Foot").to_3x3()) for side in ("Left", "Right")}
    rel0 = {side: rig.matrix(f"{side}ForeArm").to_3x3().inverted() @ rig.matrix(f"{side}Hand").to_3x3() for side in ("Left", "Right")}

    def wrist(side):
        """How far a hand is turned from the way its forearm carries it at rest, in degrees."""
        rel = rig.matrix(f"{side}ForeArm").to_3x3().inverted() @ rig.matrix(f"{side}Hand").to_3x3()
        return math.degrees((rel @ rel0[side].inverted()).to_quaternion().angle)

    def untwist(side):
        """Turn a forearm about its own length to face the way its hand has been turned, so the wrist bends and is not wrung."""
        fore, hand = f"{side}ForeArm", f"{side}Hand"
        f3 = rig.matrix(fore).to_3x3()
        q = ((f3.inverted() @ rig.matrix(hand).to_3x3()) @ rel0[side].inverted()).to_quaternion()
        angle = 2.0 * math.atan2(q.y, q.w)
        angle = (angle + math.pi) % (2.0 * math.pi) - math.pi
        keep = rig.matrix(hand).copy()
        rig.turn(fore, (f3 @ Vector((0.0, 1.0, 0.0))).normalized(), math.degrees(angle))
        rig.set(hand, keep)

    def figure(d):
        """The figure as a pose's dials have it. Returns where the shield and the hammer are."""
        rig.restore(rest)
        rig.shift("Hips", Vector(d["hips"]))
        for name, lean, twist in zip(("Hips", "Spine02", "Spine01"), d["lean"], d["twist"]):
            rig.turn(name, 'X', lean)
            rig.turn(name, 'Z', twist)
        rig.turn("neck", 'X', d["neck_tip"])
        rig.turn("neck", 'Z', d["neck_turn"])
        for side, sign in (("Left", 1.0), ("Right", -1.0)):
            foot, rot = feet[side]
            rig.reach(f"{side}UpLeg", f"{side}Leg", f"{side}Foot", foot + Vector(d[f"step_{side[0]}"]), (0.25 * sign, -1.0, 0.1))
            rig.hold(f"{side}Foot", rot, d["foot_yaw_R"] if side == "Right" else 0.0)
        # The left hand goes where the shield has it.
        s = shield_at(d["shield"])
        want = s @ hand_on_shield
        rig.reach("LeftArm", "LeftForeArm", "LeftHand", want.translation, Vector(d["elbow_L"]))
        miss = (rig.head("LeftHand") - want.translation).length
        want.translation = rig.head("LeftHand")
        rig.set("LeftHand", want)
        untwist("Left")
        # The hammer hand: set from the shoulder, and turned to hold the haft where the pose has it.
        rig.reach("RightArm", "RightForeArm", "RightHand", rig.head("RightArm") + Vector(d["hand"]), Vector(d["elbow"]))
        p = math.radians(d["pitch"])
        out = Matrix.Rotation(math.radians(-d["out"]), 3, 'Z')
        along = out @ Vector((0.0, -math.cos(p), math.sin(p)))          # the haft, from its end to its head
        face = out @ Vector((0.0, -math.sin(p), -math.cos(p)))          # the head's long axis: in the plane of the swing
        hold = (Matrix((face, along.cross(face), along)).transposed() @ hammer_in_hand.to_3x3().inverted()).to_4x4()
        hold.translation = rig.head("RightHand")
        rig.set("RightHand", hold)
        untwist("Right")
        return s, rig.matrix("RightHand") @ hammer_in_hand, miss

    def mixed(a, b, u):
        """Dials `u` of the way from `a` to `b`: the hammer hand goes round the shoulder (its way and its distance each a share of the two), not straight through it."""
        d = {k: (tuple(x + (y - x) * u for x, y in zip(a[k], b[k])) if isinstance(a[k], tuple) else a[k] + (b[k] - a[k]) * u) for k in a}
        va, vb = Vector(a["hand"]), Vector(b["hand"])
        d["hand"] = tuple(va.normalized().slerp(vb.normalized(), u) * (va.length + (vb.length - va.length) * u))
        return d

    at = {}

    def record(pose, d):
        s, h, miss = figure(d)
        bpy.context.view_layer.update()
        at[pose] = {"body": [v.co.copy() for v in world_mesh(low_obj, evaluated=True).vertices],
                    "shield": [s @ v.co for v in low["shield"].vertices],
                    "hammer": [h @ v.co for v in low["hammer"].vertices]}
        every = [v for pts in at[pose].values() for v in pts]
        head = h @ Vector((0.0, 0.0, 0.53))
        print(f"  pose {pose:8s} feet {min(v.z for v in at[pose]['body']) - floor:+.3f} | lowest {min(v.z for v in every) - floor:+.3f} | top {max(v.z for v in every) - floor:.2f} | forward to {-min(v.y for v in every):.2f}, back to {max(v.y for v in every):.2f}"
              f" | hammer head ({head.x:+.2f}, {head.y:+.2f}, {head.z - floor:.2f}) | wrists L {wrist('Left'):3.0f} R {wrist('Right'):3.0f} | the shield hand misses by {miss:.3f}")

    record("base", IDLE)
    record("sway", {k: (tuple(x + y for x, y in zip(v, SWAY[k])) if isinstance(v, tuple) else v + SWAY[k]) if k in SWAY else v for k, v in IDLE.items()})
    record("block", BLOCK)
    for pose, _place, was, to, u in BLOW:
        record(pose, mixed(was, to, u))
    rig.restore(rest)

    names = ("body", "shield", "hammer")
    order = ["base", "sway", "block", *[b[0] for b in BLOW]]
    top = max(v.z for v in at["base"]["body"])
    if "--sheet" in ARGV:
        for o in (body, low_obj, shield, hammer):
            bpy.data.objects.remove(o)
        wanderer.sheet(ARGV[ARGV.index("--sheet") + 1], low, at, floor, [["base", "sway", "block", "recover"], [b[0] for b in BLOW[:8]]], names, "ironkeeper")
    track = ", ".join(f"[{place:g}, '{pose}']" for pose, place, *_ in BLOW)
    print("  STANCES (render/figureModels.js): ironKeeper: Object.freeze({ track: Object.freeze([[-1, 'block'], [0, null], %s, [3, null]]), wrap: 3, wrapFrom: 1.1, sway: 'sway', swaySeconds: %g, ease: 10 }),"
          % (track, SWAY_SECONDS))

    if "--only" in ARGV:   # (for a quicker look with --preview: the file written is then not the whole figure)
        wanted = ARGV[ARGV.index("--only") + 1].split(",")
        order = ["base"] + [p for p in order if p in wanted]
    parts = [(name, low[name], sources[name], {pose: at[pose][name] for pose in order}) for name in names]
    finish(parts, {}, floor, top - floor, HEIGHT, OUT_PATH,
           "Models/Ironkeeper, baked by tools/blender/bake_iron_keeper.py", "ironkeeper")


if __name__ == "__main__":
    main()
