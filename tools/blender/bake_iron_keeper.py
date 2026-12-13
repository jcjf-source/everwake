"""
Bakes the sculpted Iron-keeper (Models/Ironkeeper: a rigged, textured body with a
separate hammer and shield) down to what Everwake's figures are: one small static
mesh of flat-coloured triangles.

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_iron_keeper.py -- [--preview dir]

It poses the rig (the shield planted before the left arm; the right forearm held
out, its open hand closed into a fist round the haft of the hammer, which rests
head-down), decimates each part, reads every face's colour,
roughness and metalness from the source textures, gathers the colours into a
small palette, and writes tools/blender/baked/ironKeeper.json in Everwake
coordinates (x forward, y up, feet at y = 0). build_models.py reads that file in
place of its scripted Iron-keeper, so run it afterwards to rebuild the pack.

The sources are large and are not needed to build the pack: only the baked file is.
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
OUT_PATH = os.path.join(ROOT, "tools", "blender", "baked", "ironKeeper.json")

ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW_DIR = ARGV[ARGV.index("--preview") + 1] if "--preview" in ARGV else None

# ---- the dials -------------------------------------------------------------
HEIGHT = 0.84          # the top of the hood, in Everwake model units (before MODEL_SCALE)
TRIS = {"body": 2700, "shield": 420, "hammer": 520}
PALETTE = 28           # flat colours (one material each in the pack)
# The sculpt's textures are near black in the game's light, and full metal has no sky to mirror:
# each colour is raised (c ** GAMMA * GAIN, on the stored 0..1 value) and the metalness scaled down.
COLOUR_GAMMA = 0.85
COLOUR_GAIN = 1.25
METAL_SCALE = 0.6
TEX = 1024             # the textures are read at this size, which also smooths them
HAMMER_SCALE = 1.15
# Source space is Blender's: the figure faces -Y, its left is +X, Z is up, about 1.9 tall.
LEFT_ARM_AIM = (0.10, -0.14, -0.25)       # the upper arm swung a little forward
LEFT_FOREARM_AIM = (-0.12, -0.95, -0.22)  # the forearm held out behind the shield
SHIELD_AT = (0.37, -0.47, None)           # None: its foot on the ground
SHIELD_YAW = math.radians(22)             # its face turned out to the left
RIGHT_FOREARM_AIM = (-0.25, -0.95, -0.15) # the forearm held out forward, to grip the haft
PALM = (1.0, 0.0, 0.0)                    # the way the right palm faces before the arm is posed
KNUCKLE = 0.45                            # how far down the hand (wrist to fingertips) the fingers bend
FINGER = 0.016                            # half a finger's thickness
HAMMER_HEAD = (-0.58, -0.40)              # where the head rests on the ground (x, y)
HAMMER_GRIP_FROM_END = 0.13               # how far down the haft the fist holds it
# The sculpt has no finger bones and the fist is small: these keep triangles when the part is decimated.
HAND_KEEP = 0.14                          # the radius about the fist that is kept
KEEP_WEIGHT = 0.7                         # how readily a kept vertex goes (1: as any other)
KEEP_FACTOR = 1.0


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


def aim(pb, child, target):
    """Turn a pose bone about its head so that its child's head lies along `target`."""
    cur = (child.head - pb.head).normalized()
    q = cur.rotation_difference(Vector(target).normalized())
    pb.matrix = Matrix.Translation(pb.head) @ q.to_matrix().to_4x4() @ Matrix.Translation(-pb.head) @ pb.matrix
    bpy.context.view_layer.update()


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
    bpy.ops.wm.read_factory_settings(use_empty=True)

    # ---- the body: posed, then frozen
    objs = import_glb("iron-keeper-rigged.glb")
    arm = next(o for o in objs if o.type == 'ARMATURE')
    body = next(o for o in objs if o.type == 'MESH' and o.parent == arm)
    for o in objs:
        if o is not arm and o is not body:
            bpy.data.objects.remove(o)
    arm.animation_data_clear()
    bones = arm.pose.bones
    hand_before = bones["RightHand"].matrix.copy()
    aim(bones["LeftArm"], bones["LeftForeArm"], LEFT_ARM_AIM)
    aim(bones["LeftForeArm"], bones["LeftHand"], LEFT_FOREARM_AIM)
    aim(bones["RightForeArm"], bones["RightHand"], RIGHT_FOREARM_AIM)
    body_me = world_mesh(body, evaluated=True)
    floor = min(v.co.z for v in body_me.vertices)

    # ---- the hammer, upright at the origin with its head up: measured before the fist is closed on it
    hammer = next(o for o in import_glb("iron-keeper-hammer.glb") if o.type == 'MESH')
    hammer_me = world_mesh(hammer)
    hammer_me.transform(Matrix.Scale(HAMMER_SCALE, 4))
    zs = [v.co.z for v in hammer_me.vertices]
    # The head is the wide end: find which end of the haft it is on.
    top_w = max(abs(v.co.x) for v in hammer_me.vertices if v.co.z > max(zs) * 0.6)
    bot_w = max(abs(v.co.x) for v in hammer_me.vertices if v.co.z < min(zs) * 0.6)
    if top_w < bot_w:
        hammer_me.transform(Matrix.Rotation(math.pi, 4, 'X'))
    zs = [v.co.z for v in hammer_me.vertices]
    wide = max(abs(v.co.x) for v in hammer_me.vertices)
    head_low = min(v.co.z for v in hammer_me.vertices if abs(v.co.x) > wide * 0.5)
    haft_mid = (min(zs) + head_low) / 2.0                     # the haft is stretched from here up
    haft_radius = max(abs(v.co.x) for v in hammer_me.vertices if v.co.z < head_low - 0.01)
    head_centre = (head_low + max(zs)) / 2.0
    grip_local = min(zs) + HAMMER_GRIP_FROM_END

    # ---- the right hand: the sculpt's is open and has no finger bones, so it is closed here
    world = arm.matrix_world
    turned = (world @ bones["RightHand"].matrix @ hand_before.inverted() @ world.inverted()).to_3x3()
    gi = body.vertex_groups["RightHand"].index
    hand = [v.index for v in body.data.vertices if any(g.group == gi and g.weight > 0.5 for g in v.groups)]
    rest_at = Vector((HAMMER_HEAD[0], HAMMER_HEAD[1], floor + head_centre - head_low))
    grip, along = close_fist(body_me, hand, world @ bones["RightHand"].head, turned @ Vector(PALM), rest_at, haft_radius)
    print(f"  fist at ({grip.x:+.3f}, {grip.y:+.3f}, {grip.z:+.3f}), haft along ({along.x:+.2f}, {along.y:+.2f}, {along.z:+.2f}), radius {haft_radius:.3f}")
    base, mr = material_images(body)
    parts = [("body", body_me, Source(body_me, pixels(base), pixels(mr)))]

    # ---- the shield: upright, its foot on the ground, before the left forearm
    shield = next(o for o in import_glb("iron-keeper-shield.glb") if o.type == 'MESH')
    me = world_mesh(shield)
    me.transform(Matrix.Rotation(SHIELD_YAW, 4, 'Z'))
    low = min(v.co.z for v in me.vertices)
    me.transform(Matrix.Translation((SHIELD_AT[0], SHIELD_AT[1], floor - low if SHIELD_AT[2] is None else SHIELD_AT[2])))
    base, mr = material_images(shield)
    parts.append(("shield", me, Source(me, pixels(base), pixels(mr))))

    # ---- the hammer: its haft through the fist, lengthened until the head rests on the ground
    zl = -along                                               # the hammer's own +z: up the haft from the head
    xl = Vector((0.0, 1.0, 0.0))
    xl = (xl - zl * xl.dot(zl)).normalized()
    yl = zl.cross(xl)
    # The hammer's own +z points from pommel to head, so it is turned over: the head goes down `along`.
    place = Matrix.Translation(grip) @ Matrix((xl, yl, zl)).transposed().to_4x4() @ Matrix.Rotation(math.pi, 4, 'X') @ Matrix.Translation((0.0, 0.0, -grip_local))
    stretch = (rest_at - grip).length - (head_centre - grip_local)
    for _ in range(2):                                        # the second pass sets the head down exactly
        me = hammer_me.copy()
        for v in me.vertices:
            if v.co.z > haft_mid:
                v.co.z += stretch
        me.transform(place)
        stretch += (min(v.co.z for v in me.vertices) - floor) / -along.z
    print(f"  haft lengthened by {stretch:+.3f}")
    base, mr = material_images(hammer)
    parts.append(("hammer", me, Source(me, pixels(base), pixels(mr))))

    finish(parts, TRIS, floor, max(v.co.z for v in body_me.vertices) - floor, HEIGHT, OUT_PATH,
           "Models/Ironkeeper, baked by tools/blender/bake_iron_keeper.py", "ironkeeper",
           keep={"body": [(grip, HAND_KEEP)]})


if __name__ == "__main__":
    main()
