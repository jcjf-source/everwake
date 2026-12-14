"""
Bakes the two sets of sculpted ruins (Models/Ashlar Ruins/*.glb: rough ashlar blocks under lichen,
coloured by vertex; Models/Cloister Ruins/*.glb: carved limestone with ivy and ironwork, coloured by
material; twelve pieces each, none textured, none rigged) down to what Everwake's models are: one
small mesh of flat-coloured triangles for each piece.

Each piece plays one part of a ruin (render/figurePlace.js `siteModel`, `ruinPieces`), and its part
says how large it is made and how many triangles it gets (ROLES):

  site      what stands in a ruin's own hex;
  keep      what stands in a great ruin's own hex;
  wall      a length of wall in a hex of the ruin's ring (along x, its front to +z);
  low       a tumbled length of that wall;
  column    what stands at a corner of the ring.

Usage (from the repo root; Blender 5.3+):
  blender --background --python tools/blender/bake_ruins.py -- [--sheet dir] [--only key,key]
(--sheet: a picture of each piece baked, as written, and one of them all side by side;
--only: just those pieces.)

A piece is many loose blocks, which do not thin well: one closed skin is drawn round it (a voxel
remesh), and that is made small. Each face's colour is read from the sculpt nearest it and the
colours are gathered into a small palette (bake_iron_keeper.py `finish`).

It writes tools/blender/baked/<key>.json for each piece, in Everwake coordinates (y up, the ground
at y = 0, the piece's front to +z, its middle over the origin) and in hex sizes (MODEL_SCALE 1);
build_models.py reads those files (its RUIN_PIECES lists the same keys: keep the two in step, and
render/figureModels.js RUIN_SETS with them), so run it afterwards to rebuild the pack.

The sources are large and are not needed to build the pack: only the baked files are.
"""
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_iron_keeper as bake  # noqa: E402

BAKED_DIR = os.path.join(bake.ROOT, "tools", "blender", "baked")
SHEET_DIR = bake.ARGV[bake.ARGV.index("--sheet") + 1] if "--sheet" in bake.ARGV else None
ONLY = bake.ARGV[bake.ARGV.index("--only") + 1].split(",") if "--only" in bake.ARGV else None

# ---- the dials -------------------------------------------------------------
# A part's pieces are made as large as fits both `reach` (how far from its middle it comes, along x
# or z) and `top` (how tall it stands), in hex sizes; `tris`: the triangles it is made of; `voxel`:
# how fine its skin is drawn, as a share of its greatest length.
ROLES = {
    "site": {"reach": 0.40, "top": 1.0, "tris": 1000, "voxel": 1 / 150},
    "keep": {"reach": 0.55, "top": 1.7, "tris": 2400, "voxel": 1 / 190},
    "wall": {"reach": 0.54, "top": 1.0, "tris": 900, "voxel": 1 / 150},
    "low": {"reach": 0.42, "top": 0.6, "tris": 520, "voxel": 1 / 120},
    "column": {"reach": 0.30, "top": 1.1, "tris": 380, "voxel": 1 / 120},
}
# The sets: (folder, flat colours in a piece's palette, gain, [(key, file, part)]). Each colour is multiplied by the
# gain (on the stored 0..1 value): the cloister's limestone is near white, and in the map's sun its faces all burn out.
SETS = {
    "ashlar": ("Ashlar Ruins", 8, 1.0, [
        ("ruinsAshlarArch", "ashlar-broken-arch.glb", "site"),
        ("ruinsAshlarStairs", "ashlar-stairs.glb", "site"),
        ("ruinsAshlarCorner", "ashlar-corner-wall.glb", "site"),
        ("ruinsAshlarTower", "ashlar-round-tower.glb", "keep"),
        ("ruinsAshlarKeep", "ashlar-square-keep.glb", "keep"),
        ("ruinsAshlarCastle", "ashlar-ruined-castle-compound.glb", "keep"),
        ("ruinsAshlarGatehouse", "ashlar-twin-tower-gatehouse.glb", "keep"),
        ("ruinsAshlarWall", "ashlar-low-wall.glb", "wall"),
        ("ruinsAshlarArchWall", "ashlar-partial-arch-wall.glb", "wall"),
        ("ruinsAshlarRubble", "ashlar-rubble-pile.glb", "low"),
        ("ruinsAshlarFallen", "ashlar-fallen-column.glb", "low"),
        ("ruinsAshlarPillar", "ashlar-standing-pillar.glb", "column"),
    ]),
    "cloister": ("Cloister Ruins", 10, 0.86, [
        ("ruinsCloisterArch", "01-gothic-arch.glb", "site"),
        ("ruinsCloisterAltar", "05-candle-altar.glb", "site"),
        ("ruinsCloisterCrypt", "06-gated-crypt.glb", "site"),
        ("ruinsCloisterBellTower", "09-broken-spire-bell-tower.glb", "keep"),
        ("ruinsCloisterGatehouse", "10-crenellated-gatehouse.glb", "keep"),
        ("ruinsCloisterRotunda", "11-roofless-rotunda.glb", "keep"),
        ("ruinsCloisterChapel", "12-ruined-chapel.glb", "keep"),
        ("ruinsCloisterRoseWall", "02-rose-window-wall.glb", "wall"),
        ("ruinsCloisterArcade", "04-cloister-arcade-and-bench.glb", "wall"),
        ("ruinsCloisterIvyArch", "07-broken-ivy-arch.glb", "wall"),
        ("ruinsCloisterPinnacle", "08-fallen-pinnacle.glb", "low"),
        ("ruinsCloisterPier", "03-vault-rib-pier.glb", "column"),
    ]),
}
# A sculpt's front is -Y; `finish` writes -Y as +x (a creature's front), and a site's front is +z:
# the sculpt is turned a quarter first.
TURN = Matrix.Rotation(-math.pi / 2.0, 4, 'Z')


def srgb(c):
    return c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1.0 / 2.4) - 0.055


def plain_look(mat):
    """(sRGB colour, roughness, metalness) of a material that is one flat colour."""
    bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if mat and mat.node_tree else None
    if bsdf is None:
        return Vector((0.7, 0.7, 0.7)), 0.85, 0.0
    c = bsdf.inputs["Base Color"].default_value
    return Vector((srgb(c[0]), srgb(c[1]), srgb(c[2]))), bsdf.inputs["Roughness"].default_value, bsdf.inputs["Metallic"].default_value


class ColourSource:
    """The full-detail meshes of a piece, set in place by `to`, to read colours from: by vertex where a mesh has them, else by material."""

    def __init__(self, objs, to):
        self.co, self.tris, self.cols, self.mr = [], [], [], []
        for o in objs:
            me = o.data
            me.calc_loop_triangles()
            at = to @ o.matrix_world
            off = len(self.co)
            self.co += [at @ v.co for v in me.vertices]
            attr = me.color_attributes[0] if len(me.color_attributes) else None
            looks = [plain_look(m) for m in me.materials] or [plain_look(None)]
            for t in me.loop_triangles:
                self.tris.append(tuple(off + v for v in t.vertices))
                rgb, rough, metal = looks[min(t.material_index, len(looks) - 1)]
                if attr is not None:
                    at_corner = t.loops if attr.domain == 'CORNER' else t.vertices
                    self.cols.append(tuple(Vector(attr.data[i].color_srgb[:3]) for i in at_corner))
                    self.mr.append((0.9, 0.0))
                else:
                    self.cols.append((rgb, rgb, rgb))
                    self.mr.append((rough, metal))
        self.bvh = BVHTree.FromPolygons(self.co, self.tris)

    def sample(self, p):
        """(r, g, b, roughness, metalness) nearest a point, colours as stored (sRGB 0..1)."""
        loc, _n, idx, _d = self.bvh.find_nearest(p)
        a, b, c = self.tris[idx]
        w = poly_3d_calc([self.co[a], self.co[b], self.co[c]], loc)
        ca, cb, cc = self.cols[idx]
        rgb = ca * w[0] + cb * w[1] + cc * w[2]
        return rgb.x, rgb.y, rgb.z, self.mr[idx][0], self.mr[idx][1]


def skinned(objs, to, voxel, name):
    """One closed skin round the meshes of a piece (welded, then a voxel remesh), set in place by `to`, as a new mesh."""
    bm = bmesh.new()
    for o in objs:
        me = o.data.copy()
        me.transform(to @ o.matrix_world)
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)   # the blocks come as loose triangles: a skin needs them closed
    whole = bpy.data.meshes.new(name)
    bm.to_mesh(whole)
    bm.free()
    obj = bpy.data.objects.new(name, whole)
    bpy.context.scene.collection.objects.link(obj)
    mod = obj.modifiers.new("skin", "REMESH")
    mod.mode = 'VOXEL'
    mod.voxel_size = voxel
    mod.adaptivity = 0.0
    bpy.context.view_layer.update()
    out = bake.world_mesh(obj, evaluated=True)
    bpy.data.objects.remove(obj)
    return out


def bake_piece(key, folder, file, role, palette, gain):
    dial = ROLES[role]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objs = [o for o in bake.import_glb(file, os.path.join(bake.ROOT, "Models", folder)) if o.type == 'MESH']
    # Its middle over the origin, and its size from how far it reaches and how tall it stands.
    pts = [TURN @ (o.matrix_world @ v.co) for o in objs for v in o.data.vertices]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    to = Matrix.Translation((-(lo.x + hi.x) / 2.0, -(lo.y + hi.y) / 2.0, 0.0)) @ TURN
    reach = max(hi.x - lo.x, hi.y - lo.y) / 2.0
    scale = min(dial["reach"] / reach, dial["top"] / hi.z)
    length = max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z)
    print(f"{key}: {file} as {role}: reach {reach:.2f}, top {hi.z:.2f} -> scale {scale:.4f} (reach {reach * scale:.2f}, top {hi.z * scale:.2f})")
    source = ColourSource(objs, to)
    skin = skinned(objs, to, length * dial["voxel"], f"{key}_skin")
    low = bake.decimated(skin, dial["tris"], f"{key}_low")
    print(f"  {len(source.tris)} tris -> skin {len(skin.polygons)} -> {len(low.polygons)}")
    out_path = os.path.join(BAKED_DIR, f"{key}.json")
    bake.finish([(key, low, source)], {key: None}, 0.0, 1.0, scale, out_path, f"Models/{folder}/{file}", key,
                palette_size=palette, gamma=1.0, gain=gain, metal_scale=1.0)
    return out_path


def picture(key, path, out_dir, size=420):
    """A picture of a baked piece as written (from its front right, the way the map is seen), with its front marked by the light."""
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new(key)
    me.from_pydata([(x, -z, y) for x, y, z in data["verts"]], [], [t[:3] for t in data["tris"]])
    for j, c in enumerate(data["palette"]):
        mat = bpy.data.materials.new(f"p{j}")
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        lin = [v / 255.0 for v in c["rgb"]]
        lin = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in lin]
        bsdf.inputs["Base Color"].default_value = (*lin, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.85
        me.materials.append(mat)
    for poly, t in zip(me.polygons, data["tris"]):
        poly.material_index = t[3]
        poly.use_smooth = False
    obj = bpy.data.objects.new(key, me)
    scene = bpy.context.scene
    scene.collection.objects.link(obj)
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    world = bpy.data.worlds.new("w")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.2, 0.26, 0.2, 1.0)
    bg.inputs[1].default_value = 1.0
    bpy.ops.object.light_add(type='SUN')
    sun = bpy.context.active_object
    sun.data.energy = 3.0
    sun.rotation_euler = (0.9, 0.0, 0.5)
    bpy.ops.object.camera_add()
    cam = bpy.context.active_object
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 1.9
    scene.camera = cam
    target = Vector((0.0, 0.0, 0.55))
    cam.location = target + Vector((0.45, -1.0, 0.75)).normalized() * 8.0
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(out_dir, f"{key}.png")
    bpy.ops.render.render(write_still=True)
    return scene.render.filepath


def sheet(pictures, out_dir, size=420, cols=6):
    rows = (len(pictures) + cols - 1) // cols
    grid = np.zeros((rows * size, cols * size, 4), dtype=np.float32)
    for i, path in enumerate(pictures):
        img = bpy.data.images.load(path)
        px = np.empty(size * size * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        r, c = rows - 1 - i // cols, i % cols
        grid[r * size:(r + 1) * size, c * size:(c + 1) * size] = px.reshape(size, size, 4)
    out = bpy.data.images.new("sheet", cols * size, rows * size)
    out.pixels.foreach_set(grid.ravel())
    out.filepath_raw = os.path.join(out_dir, "ruins-sheet.png")
    out.file_format = 'PNG'
    out.save()
    print(f"Sheet: {out.filepath_raw}")


def main():
    pictures = []
    for _set, (folder, palette, gain, pieces) in SETS.items():
        for key, file, role in pieces:
            if ONLY and key not in ONLY:
                continue
            path = bake_piece(key, folder, file, role, palette, gain)
            if SHEET_DIR:
                os.makedirs(SHEET_DIR, exist_ok=True)
                pictures.append(picture(key, path, SHEET_DIR))
    if pictures:
        sheet(pictures, SHEET_DIR)


if __name__ == "__main__":
    main()
