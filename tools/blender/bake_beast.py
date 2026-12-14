"""
The bake the four-legged sculpts share (the wolf, the boar and the bear: bake_wolf.py, bake_boar.py
and bake_bear.py hold each one's source, bone names and dials, and call `run`). Each sculpt is one
rigged, textured mesh with no animation in it: it is baked, the Hound's way (bake_hound.py), to one
small mesh of flat-coloured triangles in several poses, all scripted here from the rig's rest pose:

  base            the sculpt as it stands;
  sway            its idle's other pose (the game rocks between the two);
  block1, block   its guard (block1: half way there);
  up*, windup     what it holds while it means to strike;
  swing*, strike  the blow;
  recover         on the way back from it to standing.

Source space is Blender's: the beast faces -Y, its left is +X, Z is up, and it is about 0.95 long.
A pose is a set of dials (what is not given is as the sculpt stands):

  hips            how far the hips go (to its left, back, up): the whole body goes with them;
  pitch           the whole body tipped about the hips, in degrees: above 0 the front rises;
  bend            (waist, chest): each tipped the same way again;
  twist           (waist, chest): each turned about the upright, above 0 towards its left;
  neck, head      (tip, turn): above 0 the nose rises, and turns towards its left;
  ears            both ears laid back, in degrees;
  tail, tail_swing   every tail bone lifted, and swung towards its left, in degrees;
  jaw             the lower jaw opened, in degrees (a sculpt with a `jaw` in its spec: it has no bone
                  for it, so the vertices under the line of the mouth are turned about its corner);
  step_FL, step_FR, step_HL, step_HR
                  a foot that stands: how far it goes from where the sculpt has it (FL: front left);
  paw_FL, ...     a foot that is off the ground, in place of its step: where it is from its own
                  shoulder (or hip), as the body then is;
  curl_FL, ...    such a foot bent at the wrist, in degrees: above 0 the toes rise;
  pole_FL, ...    the way that leg's elbow or knee points (as the sculpt has it, if not given).

Between two poses every dial goes a share of the way; a foot that stands in both stays on the
ground between them, and one that is off the ground in either goes round its shoulder.
A fight is seen from the beast's left (it faces the wanderer, and the camera looks across them):
whatever is to be seen is done with its left legs.

Options (after `--`): `--sheet <dir>` draws every pose side by side, in the sculpt's colours, from
its left and from in front (and the head as it strikes, close to, if it has a jaw); `--preview <dir>`
is bake_iron_keeper.py's four views of each pose.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402
import bake_stair_warden as warden  # noqa: E402

LEGS = ("FL", "FR", "HL", "HR")
PLAIN = {"hips": (0.0, 0.0, 0.0), "pitch": 0.0, "bend": (0.0, 0.0), "twist": (0.0, 0.0), "neck": (0.0, 0.0), "head": (0.0, 0.0),
         "ears": 0.0, "tail": 0.0, "tail_swing": 0.0, "jaw": 0.0}


def lerp(a, b, u):
    return tuple(x + (y - x) * u for x, y in zip(a, b)) if isinstance(a, tuple) else a + (b - a) * u


def round_to(va, vb, u):
    """From one vector to another round their common start: the way and the length each a share of the two."""
    if va.length < 1e-9 or vb.length < 1e-9:
        return va.lerp(vb, u)
    return va.normalized().slerp(vb.normalized(), u) * (va.length + (vb.length - va.length) * u)


class Beast:
    """The rig and the small mesh on it, posed by dials."""

    def __init__(self, arm, low, spec):
        self.rig = warden.Rig(arm)
        self.low = low
        self.spec = spec
        self.names = spec["bones"]
        rig = self.rig
        self.rest = rig.basis()
        self.rest_matrix = {name: rig.matrix(name).copy() for name in (self.names["chest"], self.names["head"])}
        self.feet = {}
        self.poles = {}
        for leg in LEGS:
            upper, lower, foot = self.names[leg]
            self.feet[leg] = (rig.head(foot).copy(), rig.matrix(foot).to_quaternion())
            self.poles[leg] = (rig.head(lower) - (rig.head(upper) + rig.head(foot)) / 2.0).normalized()
        self.jaw = None
        jaw = spec.get("jaw")
        if jaw:
            # The lower jaw: what lies under the line of the mouth, before its corner, within the jaw's depth.
            (hy, hz), (fy, fz) = jaw["corner"], jaw["front"]
            along = Vector((0.0, fy - hy, fz - hz)).normalized()
            down = Vector((0.0, along.z, -along.y))          # square to the line, pointing below it
            if down.z > 0.0:
                down = -down
            hinge = Vector((0.0, hy, hz))
            self.jaw = {"hinge": hinge, "w": {}}
            for v in bake.world_mesh(low, evaluated=True).vertices:
                rel = v.co - hinge
                ahead, under = rel.dot(along), rel.dot(down)
                if ahead <= 0.0 or under <= 0.0 or abs(v.co.x) > jaw["half_width"]:
                    continue
                w = min(1.0, max(0.0, (jaw["depth"] * 2.0 - under) / jaw["depth"]))
                if w > 0.0:
                    self.jaw["w"][v.index] = w
            print(f"  jaw: {len(self.jaw['w'])} vertices under the line of the mouth")

    # ---- the body
    def body(self, d):
        """Stand the body (not yet the legs) as the dials have it."""
        rig, n = self.rig, self.names
        rig.restore(self.rest)
        rig.shift(n["hips"], Vector(d["hips"]))
        rig.turn(n["hips"], 'X', -d["pitch"])
        for name, bend, twist in zip((n["spine"], n["chest"]), d["bend"], d["twist"]):
            rig.turn(name, 'X', -bend)
            rig.turn(name, 'Z', twist)
        for name, (tip, turn) in ((n["neck"], d["neck"]), (n["head"], d["head"])):
            rig.turn(name, 'X', -tip)
            rig.turn(name, 'Z', turn)
        for name in n.get("ears", ()):
            rig.turn(name, 'X', -d["ears"])
        for name in n.get("tail", ()):
            rig.turn(name, 'X', d["tail"])
            rig.turn(name, 'Z', -d["tail_swing"])

    def carried(self, leg):
        """The turn the chest has made since the sculpt's stance (a front leg's elbow goes with it); none for a hind leg."""
        if leg[0] != "F":
            return Matrix.Identity(3)
        chest = self.names["chest"]
        return (self.rig.matrix(chest) @ self.rest_matrix[chest].inverted()).to_3x3()

    def resolve(self, dials):
        """A pose's dials made whole: every dial given, and each leg as {plant, step, vec, curl, pole} (the body is stood for it)."""
        d = {**PLAIN, **{k: v for k, v in dials.items() if k in PLAIN}}
        self.body(d)
        d["legs"] = {}
        for leg in LEGS:
            upper = self.names[leg][0]
            at = self.rig.head(upper)
            pole = Vector(dials[f"pole_{leg}"]).normalized() if f"pole_{leg}" in dials else self.carried(leg) @ self.poles[leg]
            if f"paw_{leg}" in dials:
                d["legs"][leg] = {"plant": 0.0, "step": None, "vec": Vector(dials[f"paw_{leg}"]), "curl": dials.get(f"curl_{leg}", 0.0), "pole": pole}
            else:
                step = Vector(dials.get(f"step_{leg}", (0.0, 0.0, 0.0)))
                d["legs"][leg] = {"plant": 1.0, "step": step, "vec": self.feet[leg][0] + step - at, "curl": 0.0, "pole": pole}
        return d

    @staticmethod
    def mixed(a, b, u):
        """Dials `u` of the way from `a` to `b` (both made whole)."""
        d = {k: lerp(a[k], b[k], u) for k in PLAIN}
        d["legs"] = {}
        for leg in LEGS:
            la, lb = a["legs"][leg], b["legs"][leg]
            both = la["step"] is not None and lb["step"] is not None
            d["legs"][leg] = {
                "plant": lerp(la["plant"], lb["plant"], u),
                "step": la["step"].lerp(lb["step"], u) if both else None,
                "vec": round_to(la["vec"], lb["vec"], u),
                "curl": lerp(la["curl"], lb["curl"], u),
                "pole": la["pole"].lerp(lb["pole"], u).normalized(),
            }
        return d

    def figure(self, d):
        """Stand the beast as the dials (made whole) have it; returns how far the worst leg falls short."""
        rig = self.rig
        self.body(d)
        miss = 0.0
        for leg in LEGS:
            upper, lower, foot = self.names[leg]
            how = d["legs"][leg]
            at, rot = self.feet[leg]
            want = at + how["step"] if how["step"] is not None else rig.head(upper) + how["vec"]
            rig.reach(upper, lower, foot, want, how["pole"])
            miss = max(miss, (rig.head(foot) - want).length)
            # The foot: flat as the sculpt has it when it stands, as the leg carries it (and curled) when it does not.
            rig.turn(foot, 'X', -how["curl"])
            free = rig.matrix(foot).to_quaternion()
            rig.hold(foot, free.slerp(rot, how["plant"]).to_matrix())
        return miss

    def points(self, d):
        """The small mesh's vertices in a pose, and how far the worst leg falls short."""
        miss = self.figure(d)
        bpy.context.view_layer.update()
        pts = [v.co.copy() for v in bake.world_mesh(self.low, evaluated=True).vertices]
        if self.jaw and d["jaw"]:
            head = self.names["head"]
            moved = self.rig.matrix(head) @ self.rest_matrix[head].inverted()
            hinge = moved @ self.jaw["hinge"]
            axis = (moved.to_3x3() @ Vector((1.0, 0.0, 0.0))).normalized()
            for i, w in self.jaw["w"].items():
                pts[i] = hinge + Matrix.Rotation(math.radians(d["jaw"] * w), 3, axis) @ (pts[i] - hinge)
        return pts, miss


def sheet(out_dir, title, tris, colours, poses, rows, floor, close=None):
    """Every pose side by side in the sculpt's colours: from its left (as a fight sees it) and from in front. `close`: (pose, point, width) for one more picture, close to."""
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    world = bpy.data.worlds.new("sheet")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.5, 0.52, 0.55, 1.0)
    bg.inputs[1].default_value = 1.3
    mat = bpy.data.materials.new("sheet")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    attr = nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "Col"
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.85
    mat.node_tree.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    every = [p for pose in poses.values() for p in pose]
    wide = max(max(p.y for p in every) - min(p.y for p in every), max(p.x for p in every) - min(p.x for p in every)) * 1.08
    tall = (max(p.z for p in every) - floor) * 1.12

    def stand(pose, at):
        me = bpy.data.meshes.new(pose)
        me.from_pydata([tuple(p - Vector((0.0, 0.0, floor)) + at) for p in poses[pose]], [], tris)
        layer = me.color_attributes.new("Col", 'FLOAT_COLOR', 'CORNER')
        for poly, (r, g, b) in zip(me.polygons, colours):
            lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in (r, g, b)]
            for li in poly.loop_indices:
                layer.data[li].color = (*lin, 1.0)
        me.materials.append(mat)
        obj = bpy.data.objects.new(pose, me)
        scene.collection.objects.link(obj)
        return obj

    def shoot(name, made, target, look, scale, px):
        bpy.ops.object.light_add(type='SUN')
        sun = bpy.context.active_object
        sun.data.energy = 3.0
        bpy.ops.object.camera_add()
        cam = bpy.context.active_object
        cam.data.type = 'ORTHO'
        cam.data.ortho_scale = scale
        scene.camera = cam
        scene.render.resolution_x, scene.render.resolution_y = px
        cam.location = target - look.normalized() * 30.0
        cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sun.rotation_euler = ((target - cam.location) + Vector((0.0, 0.3, -0.6)) * 20.0).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(out_dir, f"{title}-sheet-{name}.png")
        bpy.ops.render.render(write_still=True)
        for o in (*made, sun, cam):
            bpy.data.objects.remove(o)

    cols = max(len(r) for r in rows)
    for view, look in (("side", Vector((-1.0, 0.0, -0.08))), ("front", Vector((-0.75, 1.0, -0.3)))):
        right = look.cross(Vector((0.0, 0.0, 1.0))).normalized()
        made = [stand(pose, right * (c * wide) - Vector((0.0, 0.0, r * tall))) for r, row in enumerate(rows) for c, pose in enumerate(row)]
        target = right * ((cols - 1) * wide / 2.0) + Vector((0.0, 0.0, tall * 0.45 - (len(rows) - 1) * tall / 2.0))
        shoot(view, made, target, look, cols * wide, (1800, int(1800 * len(rows) * tall / (cols * wide))))
    if close:
        pose, point, width = close
        shoot("close", [stand(pose, Vector((0.0, 0.0, 0.0)))], point - Vector((0.0, 0.0, floor)), Vector((-1.0, 0.25, -0.1)), width, (1100, 900))


def run(spec):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objs = bake.import_glb(spec["src"], spec["src_dir"])
    arm = next(o for o in objs if o.type == 'ARMATURE')
    body = next(o for o in objs if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers))
    for o in objs:
        if o not in (arm, body):
            bpy.data.objects.remove(o)      # (the sculpts come with a stray `Icosphere`)
    print(f"  actions: {[a.name for a in bpy.data.actions]}; bones: {[b.name for b in arm.data.bones]}")
    arm.animation_data_clear()

    # ---- the body: made small once, at rest, and its colours read there
    arm.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    full = bake.world_mesh(body, evaluated=True)
    low = warden.low_body(body, spec["tris"], spec.get("keep", ()))
    bpy.context.view_layer.update()
    low_rest = bake.world_mesh(low, evaluated=True)
    print(f"  body    {len(full.polygons):6d} -> {len(low_rest.polygons):5d} tris, at rest")
    arm.data.pose_position = 'POSE'
    bpy.context.view_layer.update()
    base_img, mr_img = bake.material_images(body)
    source = bake.Source(full, bake.pixels(base_img), bake.pixels(mr_img))

    beast = Beast(arm, low, spec)
    stations = {name: beast.resolve(dials) for name, dials in {"IDLE": {}, **spec["stations"]}.items()}
    poses, heads = {}, {}

    def record(pose, d):
        poses[pose], miss = beast.points(d)
        heads[pose] = beast.rig.head(beast.names["head"]).copy()
        return miss

    record("base", stations["IDLE"])
    off = max((a.co - b).length for a, b in zip(low_rest.vertices, poses["base"]))
    xs = [v.x for v in poses["base"]]
    ys = [v.y for v in poses["base"]]
    zs = [v.z for v in poses["base"]]
    floor, top = min(zs), max(zs)
    print(f"  base: x {min(xs):+.3f}..{max(xs):+.3f}  y {min(ys):+.3f}..{max(ys):+.3f}  z {floor:+.3f}..{top:+.3f}; posed from its own dials it is within {off:.4f} of the sculpt at rest")
    for pose, _place, was, to, u in spec["poses"]:
        miss = record(pose, Beast.mixed(stations[was], stations[to], u))
        at = poses[pose]
        print(f"  pose {pose:8s} lowest {min(v.z for v in at) - floor:+.3f} | top {max(v.z for v in at) - floor:.2f} | forward to {-min(v.y for v in at):.2f}, back to {max(v.y for v in at):.2f}"
              f" | x {min(v.x for v in at):+.2f}..{max(v.x for v in at):+.2f} | a leg misses by {miss:.3f}")
    beast.rig.restore(beast.rest)

    # Stand it on the hex's centre (where the sculpt stands, in every pose).
    centre = Vector(((min(xs) + max(xs)) / 2.0, (min(ys) + max(ys)) / 2.0, 0.0))
    poses = {pose: [p - centre for p in at] for pose, at in poses.items()}
    low_rest.transform(Matrix.Translation(-centre))
    full.transform(Matrix.Translation(-centre))
    source = bake.Source(full, source.base, source.mr)

    fight = sorted((p for p in spec["poses"] if p[1] is not None), key=lambda p: p[1])
    places = [f"[{place:g}, '{pose}']" for pose, place, *_ in fight if place < 0] + ["[0, null]"] + [f"[{place:g}, '{pose}']" for pose, place, *_ in fight if place > 0]
    wrap = spec["wrap"]
    print(f"  STANCES (render/figureModels.js): {spec['name']}: {{ track: [{', '.join(places)}, [{wrap:g}, null]], wrap: {wrap:g}, wrapFrom: {spec['wrap_from']:g}, sway: 'sway', swaySeconds: {spec['sway_seconds']:g}, ease: {spec['ease']:g} }}")

    if "--sheet" in bake.ARGV:
        tris = [tuple(p.vertices) for p in low_rest.polygons]
        colours = [source.sample(p.center)[:3] for p in low_rest.polygons]
        for o in (body, low):
            bpy.data.objects.remove(o)
        close = ("strike", heads["strike"] - centre + Vector((0.0, -0.06, -0.02)), 0.36) if spec.get("jaw") else None
        sheet(bake.ARGV[bake.ARGV.index("--sheet") + 1], spec["name"], tris, colours, poses, spec["sheet"], floor, close)

    parts = [("body", low_rest, source, poses)]
    bake.finish(parts, {"body": None}, floor, top - floor, spec["height"], spec["out"],
                f"{spec['note']}, baked by tools/blender/{spec['script']}", spec["name"],
                palette_size=spec["palette"], gamma=spec.get("gamma", 1.0), gain=spec.get("gain", 1.0), metal_scale=0.0,
                glow_of=spec.get("glow_of"))
