"""
Bakes the sculpted Stone-keeper (Models/stoneKeeper/stone-keeper-shield-rig.glb: one rigged,
textured mesh, a hooded stone figure on a pillar that holds a rune slab, its shield, before it by
both sides; only its arms and the slab have bones, and its one action, a small lift, is not used)
down to what Everwake's figures are: one small mesh of flat-coloured triangles. As the Hound
(bake_hound.py) it is written in more than one pose on the same triangles, so the game can move
it between them (render/glFigures.js). The figure itself never moves: every pose is where the
slab is, and the arms go with it.

  base              as sculpted: the slab stood on the plinth before it, leaning, a hand on each side;
  block1, block     the guard: the slab lifted off the plinth and held out in front at arm's length,
                    upright and square;
  up1 .. up4,
  windup            the slab heaved up: its foot swung forward and on up as the hands rise, until it
                    is above the head, leaning back over it (the hands are as high as the arms reach);
  swing1 .. swing3,
  strike            the blow: the slab swung down in front, its far edge to the ground;
  recover           on the way back from it to standing.
                    (A straight line from one pose to the next shortens whatever turns, so the keys
                    of the slab's turn are no more than about 45 degrees apart.)

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_stone_keeper.py -- [--preview dir] [--sheet dir] [--only pose,pose]
(--preview: four views of every pose, in colour; --sheet: every pose side by side in two pictures,
the quickest look; --only: with --preview, just those poses: the file written is then not the whole figure.)

The sculpt is taken off its dark display base (its own stone plinth stays). It is stone, so nothing
bends: it is cut into blocks (the still figure, the slab with the hands on it, each upper arm and
each forearm: a face goes with the bone its corners are most weighted to), each block is made
small by itself, and each moves whole with its bone. The slab turns
about the line through the two hands, and each arm is bent to keep its hand where the slab has it.
Each face's colour, roughness and metalness is read from the source textures and the colours are
gathered into a small palette (bake_iron_keeper.py `finish`).

It prints the line for render/figureModels.js STANCES: copy it there. It writes
tools/blender/baked/stoneKeeper.json in Everwake coordinates (x forward, y up, feet at y = 0);
build_models.py reads that file in place of its scripted Stone-keeper, so run it afterwards to
rebuild the pack.

The source is large and is not needed to build the pack: only the baked file is.
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402
import bake_stair_warden as warden  # noqa: E402
import bake_wanderer as wanderer  # noqa: E402  (its `sheet`)

SRC_DIR = os.path.join(bake.ROOT, "Models", "stoneKeeper")
SRC = "stone-keeper-shield-rig.glb"
OUT_PATH = os.path.join(bake.ROOT, "tools", "blender", "baked", "stoneKeeper.json")

# ---- the dials -------------------------------------------------------------
HEIGHT = 0.84          # the top of the figure as it stands, in Everwake model units (before MODEL_SCALE)
THIN = 240000          # the sculpt is thinned to this many triangles before it is cut into blocks
# The figure's blocks, by the bone each goes with, and the triangles each is made of.
TRIS = {"Keeper_Static": 1960, "Shield_Lift": 700, "UpperArm.R": 140, "Forearm.R": 130, "UpperArm.L": 140, "Forearm.L": 130}
CLOSED = ("UpperArm.R", "Forearm.R", "UpperArm.L", "Forearm.L")   # blocks whose cut ends are closed
BLOCKS = {"PedestalRoot": "Keeper_Static", "Grip.R": "Shield_Lift", "Grip.L": "Shield_Lift"}   # bones whose faces go with another's
PALETTE = 24           # flat colours (one material each in the pack)
# Each colour is raised (c ** GAMMA * GAIN, on the stored 0..1 value) and the metalness scaled.
COLOUR_GAMMA = 1.0
COLOUR_GAIN = 1.0
METAL_SCALE = 0.6
# The sculpt stands on a dark hexagonal display base this tall (source units, about 1.9 in all):
# everything up to its top face is left out, and the figure's own plinth stands on the ground.
BASE = 0.163
SHIELD = "Shield_Lift"  # the slab's bone

# ---- the poses ---------------------------------------------------------------
# Source space is Blender's: the figure faces -Y, its left is +X, Z is up, and it is about 1.9 tall
# with its display base. A pose's dials (what is not given is as the sculpt stands):
#   lift            how far the hands, and the slab with them, go (to the left, back, up);
#   swing           the slab turned about the line through the two hands, in degrees: its foot
#                   forward (90: the slab level, out in front; 180: upside down, straight up
#                   from the hands; past that: back over the head);
#   level           how much of the slab's lean to one side is taken out (1: the hands at one height);
#   elbow_R, elbow_L  the way each elbow points.
# The arms are short: a hand can be no more than its arm's length from its shoulder, and "a hand
# misses by" in what this prints says how far a pose asks for more.
BLOCK = {"lift": (-0.06, -0.25, 0.26), "swing": -8.0, "level": 1.0, "elbow_R": (-1.0, 0.2, -0.6), "elbow_L": (1.0, 0.2, -0.6)}
WINDUP = {"lift": (-0.19, 0.06, 0.66), "swing": 212.0, "level": 1.0, "elbow_R": (-1.0, -0.4, 0.0), "elbow_L": (1.0, -0.4, 0.0)}
STRIKE = {"lift": (-0.04, -0.12, 0.04), "swing": 24.0, "level": 0.5, "elbow_R": (-1.0, 0.3, -0.4), "elbow_L": (1.0, 0.3, -0.4)}
# The blow's poses: (name, where on the track, which two stations it lies between and how far).
BLOW = (
    ("up1", 0.2, "IDLE", "WINDUP", 0.2), ("up2", 0.4, "IDLE", "WINDUP", 0.4), ("up3", 0.6, "IDLE", "WINDUP", 0.6), ("up4", 0.8, "IDLE", "WINDUP", 0.8), ("windup", 1.0, "IDLE", "WINDUP", 1.0),
    ("swing1", 1.25, "WINDUP", "STRIKE", 0.25), ("swing2", 1.5, "WINDUP", "STRIKE", 0.5), ("swing3", 1.75, "WINDUP", "STRIKE", 0.75), ("strike", 2.0, "WINDUP", "STRIKE", 1.0),
    ("recover", 2.5, "STRIKE", "IDLE", 0.5),
)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objs = bake.import_glb(SRC, SRC_DIR)
    arm = next(o for o in objs if o.type == 'ARMATURE')
    body = next(o for o in objs if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers))
    for o in objs:
        if o not in (arm, body):
            bpy.data.objects.remove(o)
    assert body.matrix_world.translation.length < 1e-6 and abs(body.matrix_world.to_scale().x - 1.0) < 1e-6, "the body is expected at the origin, unscaled"
    arm.animation_data_clear()
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    rig = warden.Rig(arm)

    # ---- its colours are read from the sculpt itself
    base_img, mr_img = bake.material_images(body)
    source = bake.Source(body.data.copy(), bake.pixels(base_img), bake.pixels(mr_img))

    # ---- off the display base: every face that lies wholly at or under its top (before it is thinned: thinning
    # joins the base to the plinth); and its triangles joined up (the sculpt's do not share their corners, and
    # nothing can be thinned or cut cleanly until they do)
    zs = [v.co.z for v in body.data.vertices]
    floor = min(zs) + BASE
    bm = bmesh.new()
    bm.from_mesh(body.data)
    under = [f for f in bm.faces if all(v.co.z <= floor for v in f.verts)]
    bmesh.ops.delete(bm, geom=under, context='FACES')
    was = len(bm.verts)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    print(f"  display base: {len(under)} faces left out, up to z {floor:+.3f}; {was} corners joined into {len(bm.verts)}")
    bm.to_mesh(body.data)
    bm.free()

    # ---- the sculpt thinned, keeping its weights, and cut into its blocks: the figure is stone, so each face goes
    # whole with one bone (the one its corners are most weighted to), and each block is made small by itself
    mod = body.modifiers.new("thin", "DECIMATE")
    mod.ratio = min(1.0, THIN / max(1, len(body.data.polygons)))
    with bpy.context.temp_override(object=body, active_object=body, selected_objects=[body], selected_editable_objects=[body]):
        bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)  # before the armature
        bpy.ops.object.modifier_apply(modifier=mod.name)
    thin = body.data
    block_of = {body.vertex_groups[name].index: BLOCKS.get(name, name) for name in (g.name for g in body.vertex_groups)}
    names = list(TRIS)
    share = np.zeros((len(thin.vertices), len(names)))
    for v in thin.vertices:
        for g in v.groups:
            share[v.index, names.index(block_of[g.group])] += g.weight
    face_block = [int(np.argmax(share[list(p.vertices)].sum(axis=0))) for p in thin.polygons]
    low, rest_pts = {}, {}
    for i, name in enumerate(names):
        bm = bmesh.new()
        bm.from_mesh(thin)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if face_block[f.index] != i], context='FACES')
        # An arm's cut ends are closed. (The still figure's and the slab's are left open: they lie against the arms and
        # the hands, and closing them bridges across the figure.)
        if name in CLOSED:
            bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
            bmesh.ops.triangulate(bm, faces=bm.faces)
        piece = bpy.data.meshes.new(name)
        bm.to_mesh(piece)
        bm.free()
        low[name] = bake.decimated(piece, TRIS[name], f"{name}_low")
        rest_pts[name] = np.array([v.co[:] for v in low[name].vertices], dtype=np.float64)
        print(f"  {name:14s} {face_block.count(i):6d} -> {len(low[name].polygons):5d} tris")
    # The figure is stood on the hex's centre: the middle of all that is above the display base.
    every = np.concatenate(list(rest_pts.values()))
    centre = np.array([(every[:, 0].min() + every[:, 0].max()) / 2.0, (every[:, 1].min() + every[:, 1].max()) / 2.0, 0.0])
    world = arm.matrix_world.copy()
    rest_inv = {b.name: (world @ b.matrix_local).inverted() for b in arm.data.bones}

    def now():
        """Every block where its bone has it, over the hex's centre."""
        bpy.context.view_layer.update()
        out = {}
        for name, pts in rest_pts.items():
            m = np.array(world @ arm.pose.bones[name].matrix @ rest_inv[name])
            out[name] = pts @ m[:3, :3].T + m[:3, 3] - centre
        return out

    # ---- the slab and the hands on it, as sculpted
    rest = rig.basis()
    slab0 = rig.matrix(SHIELD).copy()
    tail = lambda name: rig.world @ rig.bones[name].tail
    hands0 = {s: tail(f"Forearm.{s}") for s in "LR"}
    mid = (hands0["L"] + hands0["R"]) / 2.0
    across = (hands0["L"] - hands0["R"]).normalized()               # the line through the hands, towards the figure's left
    lean = math.degrees(math.asin(max(-1.0, min(1.0, across.z))))   # how far that line is from level
    slab_pts = [Vector(p) for p in rest_pts[SHIELD]]
    below = [(p - mid) - across * (p - mid).dot(across) for p in slab_pts]
    foot = max(below, key=lambda d: d.length)                        # the slab's far end from the hands' line: its foot
    head = max(below, key=lambda d: -d.dot(foot))
    reach = {s: (rig.head(f"Forearm.{s}") - rig.head(f"UpperArm.{s}")).length + (tail(f"Forearm.{s}") - rig.head(f"Forearm.{s}")).length for s in "LR"}
    bend = lambda s: (rig.head(f"Forearm.{s}") - (rig.head(f"UpperArm.{s}") + hands0[s]) / 2.0).normalized()
    print(f"  slab: {len(slab_pts)} vertices; the hands' line leans {lean:+.0f} degrees; its foot is {foot.length:.2f} from that line, towards ({foot.x:+.2f}, {foot.y:+.2f}, {foot.z:+.2f}), and its head {max(0.0, -head.dot(foot.normalized())):.2f} the other way")
    for s in "LR":
        print(f"  arm {s}: {reach[s]:.3f} long; its hand is {(hands0[s] - rig.head(f'UpperArm.{s}')).length:.3f} from its shoulder as sculpted")
    stations = {"IDLE": {"lift": (0.0, 0.0, 0.0), "swing": 0.0, "level": 0.0, "elbow_R": tuple(bend("R")), "elbow_L": tuple(bend("L"))},
                "BLOCK": BLOCK, "WINDUP": WINDUP, "STRIKE": STRIKE}

    def mixed(a, b, u):
        return {k: (tuple(x + (y - x) * u for x, y in zip(a[k], b[k])) if isinstance(a[k], tuple) else a[k] + (b[k] - a[k]) * u) for k in a}

    def figure(d):
        """The figure as a pose's dials have it. Returns (how the slab has moved, how far a hand misses it)."""
        rig.restore(rest)
        moved = (Matrix.Translation(mid + Vector(d["lift"]))
                 @ Matrix.Rotation(math.radians(lean * d["level"]), 4, 'Y')
                 @ Matrix.Rotation(math.radians(-d["swing"]), 4, across)
                 @ Matrix.Translation(-mid))
        rig.set(SHIELD, moved @ slab0)
        miss = 0.0
        for s in "LR":
            upper, fore = f"UpperArm.{s}", f"Forearm.{s}"
            want = moved @ hands0[s]
            a = rig.head(upper)
            l1, l2 = (rig.head(fore) - a).length, (tail(fore) - rig.head(fore)).length
            to = want - a
            dist = min(to.length, (l1 + l2) * 0.998)
            dn = to.normalized()
            x = (l1 * l1 - l2 * l2 + dist * dist) / (2.0 * dist)
            h = math.sqrt(max(0.0, l1 * l1 - x * x))
            out = Vector(d[f"elbow_{s}"]) - dn * Vector(d[f"elbow_{s}"]).dot(dn)
            out.normalize()
            rig.aim(upper, rig.head(fore), a + dn * x + out * h)
            rig.aim(fore, tail(fore), a + dn * dist)
            miss = max(miss, (tail(fore) - want).length)
        return moved, miss

    at = {}

    def record(pose, d):
        moved, miss = figure(d)
        at[pose] = now()
        pts = np.concatenate(list(at[pose].values()))
        end = moved @ (mid + foot) - Vector(centre)
        print(f"  pose {pose:8s} lowest {pts[:, 2].min() - floor:+.3f} | top {pts[:, 2].max() - floor:.2f} | forward to {-pts[:, 1].min():.2f}, back to {pts[:, 1].max():.2f}"
              f" | the slab's foot ({end.x:+.2f}, {end.y:+.2f}, {end.z - floor:.2f}) | a hand misses by {miss:.3f}")

    asis = now()
    record("base", stations["IDLE"])
    print(f"  standing, posed from its own dials, is within {max(np.abs(at['base'][n] - asis[n]).max() for n in names):.4f} of the sculpt as it stands")
    record("block1", mixed(stations["IDLE"], stations["BLOCK"], 0.5))
    record("block", stations["BLOCK"])
    for pose, _place, was, to, u in BLOW:
        record(pose, mixed(stations[was], stations[to], u))
    rig.restore(rest)

    blow = [b[0] for b in BLOW]
    order = ["base", "block1", "block", *blow]
    top = max(pts[:, 2].max() for pts in at["base"].values())
    track = ", ".join(f"[{place:g}, '{pose}']" for pose, place, *_ in BLOW)
    print(f"  STANCES (render/figureModels.js): stoneKeeper: Object.freeze({{ track: Object.freeze([[-1, 'block'], [-0.5, 'block1'], [0, null], {track}, [3, null]]), wrap: 3, wrapFrom: 1.1, ease: 9 }}),")
    if "--sheet" in bake.ARGV:
        bpy.data.objects.remove(body)
        wanderer.sheet(bake.ARGV[bake.ARGV.index("--sheet") + 1], low, at, floor,
                            [["base", "block1", "block", "recover", "strike"], blow[:5], blow[5:8]], names, "stonekeeper")

    if "--only" in bake.ARGV:   # (for a quicker look with --preview: the file written is then not the whole figure)
        wanted = bake.ARGV[bake.ARGV.index("--only") + 1].split(",")
        order = ["base"] + [p for p in order if p in wanted]
    parts = [(name, low[name], source, {pose: [Vector(p) for p in at[pose][name]] for pose in order}) for name in names]
    bake.finish(parts, {}, floor, top - floor, HEIGHT, OUT_PATH,
                "Models/stoneKeeper, baked by tools/blender/bake_stone_keeper.py", "stonekeeper",
                palette_size=PALETTE, gamma=COLOUR_GAMMA, gain=COLOUR_GAIN, metal_scale=METAL_SCALE)


if __name__ == "__main__":
    main()
