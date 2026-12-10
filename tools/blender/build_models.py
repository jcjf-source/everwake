"""
Everwake 3D figure & site model generator for Blender 5.3+.

Usage:
  blender --background --python tools/blender/build_models.py -- [--preview path/to/preview.png]

Outputs:
  - assets/models/everwake-figures.glb   (runtime glTF 2.0 binary, all 32 models at origin)
  - assets/models/everwake-figures.blend (editable Blender showcase file arranged in a grid)
  - Optional preview render PNG (3-panel lit turnaround contact sheet)

Coordinate convention:
  Helper functions accept Everwake / Three.js coordinates:
    X = forward (creatures) / right (sites)
    Y = up (feet at Y = 0)
    Z = front (sites face +Z)
  Internally converted to Blender Z-up as (x, -z, y) so glTF export (export_yup=True)
  produces exact Everwake (x, y, z) coordinates.
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

PI = math.pi
TAU = PI * 2.0

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "assets", "models")
GLB_PATH = os.path.join(OUT_DIR, "everwake-figures.glb")
BLEND_PATH = os.path.join(OUT_DIR, "everwake-figures.blend")

# Parse optional CLI args after '--'
ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW_PATH = None
if "--preview" in ARGV:
    idx = ARGV.index("--preview")
    if idx + 1 < len(ARGV):
        PREVIEW_PATH = ARGV[idx + 1]


# ---------------------------------------------------------------- coordinates & colors

def ev(x, y, z):
    """Everwake (x, y_up, z_front) -> Blender (x, -z_front, y_up)."""
    return Vector((x, -z, y))


def srgb_to_lin(v):
    c = max(0.0, min(255.0, float(v))) / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


_MAT_CACHE = {}


def make_mat(name, rgb, glow=0.0, roughness=0.82, metallic=0.0, tag=None):
    """Create or fetch a Blender material carrying baseColor and optional glow tag."""
    key = name
    if key in _MAT_CACHE:
        return _MAT_CACHE[key]
    mat_name = name
    if tag:
        mat_name = f"{mat_name}__{tag}"
    if glow > 0.0:
        mat_name = f"{mat_name}__g{int(round(glow * 100)):03d}"
    mat = bpy.data.materials.new(name=mat_name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    r, g, b = (srgb_to_lin(c) for c in rgb)
    bsdf.inputs["Base Color"].default_value = (r, g, b, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if glow > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (r, g, b, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = glow * 1.5
    _MAT_CACHE[key] = mat
    return mat


def hash3(x, y, z, seed=0):
    """Deterministic pseudo-random float in [-1, 1]."""
    n = math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453
    return (n - math.floor(n)) * 2.0 - 1.0


# ---------------------------------------------------------------- mesh builder

class ModelBuilder:
    """Builds one multi-material bmesh model in Everwake (x, y_up, z_front) space."""

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.mats = []
        self.mat_idx = {}

    def mat_slot(self, mat):
        if mat.name not in self.mat_idx:
            self.mat_idx[mat.name] = len(self.mats)
            self.mats.append(mat)
        return self.mat_idx[mat.name]

    def _assign_mat(self, faces, mat):
        idx = self.mat_slot(mat)
        for f in faces:
            f.material_index = idx
            f.smooth = False

    def _add_verts_faces(self, verts_ev, faces_idx, mat):
        bm_verts = [self.bm.verts.new(ev(x, y, z)) for (x, y, z) in verts_ev]
        new_faces = []
        for f_idx in faces_idx:
            try:
                f = self.bm.faces.new([bm_verts[i] for i in f_idx])
                new_faces.append(f)
            except ValueError:
                pass
        self._assign_mat(new_faces, mat)
        return new_faces

    def loft(self, rings, mat, cap_start=True, cap_end=True, twist=0.0, seg_mats=None, cap_start_mat=None, cap_end_mat=None):
        """
        Loft a closed tube through rings.
        Each ring is a list of (x, y, z) points in Everwake space (all rings same length).
        Optional `seg_mats` assigns one material per ring-to-ring band (`len == len(rings) - 1`).
        """
        n_rings = len(rings)
        segs = len(rings[0])
        bm_rings = [[self.bm.verts.new(ev(x, y, z)) for (x, y, z) in ring] for ring in rings]
        new_faces = []
        for r in range(n_rings - 1):
            r0 = bm_rings[r]
            r1 = bm_rings[r + 1]
            band_mat = seg_mats[r] if seg_mats else mat
            band_faces = []
            for s in range(segs):
                s1 = (s + 1) % segs
                try:
                    f = self.bm.faces.new((r0[s], r0[s1], r1[s1], r1[s]))
                    band_faces.append(f)
                    new_faces.append(f)
                except ValueError:
                    pass
            self._assign_mat(band_faces, band_mat)
        if cap_start and segs >= 3:
            try:
                f = self.bm.faces.new(list(reversed(bm_rings[0])))
                new_faces.append(f)
                self._assign_mat([f], cap_start_mat or (seg_mats[0] if seg_mats else mat))
            except ValueError:
                pass
        if cap_end and segs >= 3:
            try:
                f = self.bm.faces.new(bm_rings[-1])
                new_faces.append(f)
                self._assign_mat([f], cap_end_mat or (seg_mats[-1] if seg_mats else mat))
            except ValueError:
                pass
        bmesh.ops.recalc_face_normals(self.bm, faces=new_faces)
        return new_faces

    def ellipse_ring(self, center, rx, rz, segs=10, tilt_x=0.0, tilt_z=0.0, spin=0.0, profile_fn=None):
        """Build a horizontal ring in Everwake space, optionally tilted and shaped."""
        cx, cy, cz = center
        rot = Euler((tilt_x, spin, tilt_z), 'XYZ').to_matrix()
        pts = []
        for i in range(segs):
            a = (i / segs) * TAU
            ca, sa = math.cos(a), math.sin(a)
            px, py, pz = ca * rx, 0.0, sa * rz
            if profile_fn:
                px, py, pz = profile_fn(a, px, py, pz)
            v = rot @ Vector((px, py, pz))
            pts.append((cx + v.x, cy + v.y, cz + v.z))
        return pts

    def tube(self, spine, segs=8, mat=None, cap_start=True, cap_end=True, up_hint=(0, 1, 0), cap_start_mat=None, cap_end_mat=None):
        """
        Sweep an elliptical cross-section along a 3D spine in Everwake space.
        `spine`: list of (x, y, z, rx, rz) or (x, y, z, r).
        """
        pts = [Vector((p[0], p[1], p[2])) for p in spine]
        radii = [(p[3], p[4]) if len(p) >= 5 else (p[3], p[3]) for p in spine]
        n = len(pts)
        up_v = Vector(up_hint).normalized()
        rings = []
        prev_side = None
        for i in range(n):
            if i == 0:
                tang = (pts[1] - pts[0])
            elif i == n - 1:
                tang = (pts[-1] - pts[-2])
            else:
                tang = (pts[i + 1] - pts[i - 1])
            if tang.length < 1e-6:
                tang = Vector((0, 1, 0))
            tang = tang.normalized()
            side = tang.cross(up_v)
            if side.length < 1e-4:
                alt = Vector((1, 0, 0)) if abs(tang.x) < 0.9 else Vector((0, 0, 1))
                side = tang.cross(alt)
            side.normalize()
            if prev_side is not None and side.dot(prev_side) < 0:
                side = -side
            prev_side = side
            binorm = side.cross(tang).normalized()
            rx, rz = radii[i]
            c = pts[i]
            ring = []
            for s in range(segs):
                a = (s / segs) * TAU
                off = side * (math.cos(a) * rx) + binorm * (math.sin(a) * rz)
                ring.append((c.x + off.x, c.y + off.y, c.z + off.z))
            rings.append(ring)
        return self.loft(rings, mat, cap_start=cap_start, cap_end=cap_end, cap_start_mat=cap_start_mat, cap_end_mat=cap_end_mat)

    def box(self, size, center, mat, rot=(0.0, 0.0, 0.0), bevel=0.0):
        """Add an oriented box (optionally beveled) in Everwake space."""
        sx, sy, sz = size
        cx, cy, cz = center
        tmp = bmesh.new()
        bmesh.ops.create_cube(tmp, size=1.0)
        bmesh.ops.scale(tmp, vec=(sx, sz, sy), verts=tmp.verts)
        if bevel > 0.0:
            bmesh.ops.bevel(tmp, geom=list(tmp.edges), offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
        # Apply Everwake rotation (rx, ry_yaw, rz) converted into Blender space
        rx, ry, rz = rot
        # Build rotation in Everwake space and apply to vertices cleanly
        m_ev = Euler((rx, ry, rz), 'YXZ').to_matrix()
        verts = []
        for v in tmp.verts:
            # tmp is in Blender space (x, -z, y) -> back to ev (x, y, z)
            p = m_ev @ Vector((v.co.x, v.co.z, -v.co.y))
            verts.append(self.bm.verts.new(ev(cx + p.x, cy + p.y, cz + p.z)))
        idx_map = {v: i for i, v in enumerate(tmp.verts)}
        new_faces = []
        for f in tmp.faces:
            try:
                new_faces.append(self.bm.faces.new([verts[idx_map[v]] for v in f.verts]))
            except ValueError:
                pass
        tmp.free()
        bmesh.ops.recalc_face_normals(self.bm, faces=new_faces)
        self._assign_mat(new_faces, mat)
        return new_faces

    def sphere(self, center, radii, mat, subdiv=2, rot=(0.0, 0.0, 0.0), noise=0.0, seed=0, flat_bottom=None):
        """Add a sculpted low-poly icosphere in Everwake space."""
        cx, cy, cz = center
        rx, ry, rz = radii
        tmp = bmesh.new()
        bmesh.ops.create_icosphere(tmp, subdivisions=subdiv, radius=1.0)
        m_ev = Euler(rot, 'YXZ').to_matrix()
        verts = []
        for v in tmp.verts:
            p = Vector((v.co.x, v.co.z, -v.co.y))
            if noise > 0.0:
                n = 1.0 + noise * (0.65 * hash3(p.x * 2.1, p.y * 2.1, p.z * 2.1, seed)
                                   + 0.35 * hash3(p.x * 4.3, p.y * 4.3, p.z * 4.3, seed + 7))
                p *= n
            p = Vector((p.x * rx, p.y * ry, p.z * rz))
            p = m_ev @ p
            px, py, pz = cx + p.x, cy + p.y, cz + p.z
            if flat_bottom is not None and py < flat_bottom:
                py = flat_bottom
            verts.append(self.bm.verts.new(ev(px, py, pz)))
        idx_map = {v: i for i, v in enumerate(tmp.verts)}
        new_faces = []
        for f in tmp.faces:
            try:
                new_faces.append(self.bm.faces.new([verts[idx_map[v]] for v in f.verts]))
            except ValueError:
                pass
        tmp.free()
        bmesh.ops.recalc_face_normals(self.bm, faces=new_faces)
        self._assign_mat(new_faces, mat)
        return new_faces

    def prism(self, base_center, r_bot, r_top, height, segs, mat, rot=(0.0, 0.0, 0.0), spin=0.0, sx=1.0, sz=1.0, cap_top=True):
        """Add a tapered prism/cone/column starting at base_center going +Y."""
        cx, cy, cz = base_center
        m_ev = Euler(rot, 'YXZ').to_matrix()
        r0, r1 = [], []
        for i in range(segs):
            a = spin + (i / segs) * TAU
            ca, sa = math.cos(a), math.sin(a)
            p0 = m_ev @ Vector((ca * r_bot * sx, 0.0, sa * r_bot * sz))
            r0.append((cx + p0.x, cy + p0.y, cz + p0.z))
            if r_top > 1e-5:
                p1 = m_ev @ Vector((ca * r_top * sx, height, sa * r_top * sz))
                r1.append((cx + p1.x, cy + p1.y, cz + p1.z))
        if r_top > 1e-5:
            return self.loft([r0, r1], mat, cap_start=True, cap_end=cap_top)
        # Cone to tip
        tip_p = m_ev @ Vector((0.0, height, 0.0))
        tip = self.bm.verts.new(ev(cx + tip_p.x, cy + tip_p.y, cz + tip_p.z))
        bm_r0 = [self.bm.verts.new(ev(*p)) for p in r0]
        new_faces = []
        for i in range(segs):
            i1 = (i + 1) % segs
            try:
                new_faces.append(self.bm.faces.new((bm_r0[i], bm_r0[i1], tip)))
            except ValueError:
                pass
        try:
            new_faces.append(self.bm.faces.new(list(reversed(bm_r0))))
        except ValueError:
            pass
        bmesh.ops.recalc_face_normals(self.bm, faces=new_faces)
        self._assign_mat(new_faces, mat)
        return new_faces

    def crystal(self, base, direction, length, radius, sides, mat):
        """Double-tapered sharp faceted crystal spire."""
        b = Vector(base)
        d = Vector(direction).normalized()
        up = Vector((0, 1, 0)) if abs(d.y) < 0.95 else Vector((1, 0, 0))
        s1 = d.cross(up).normalized()
        s2 = d.cross(s1).normalized()
        rings_spec = [(0.0, radius * 0.65), (length * 0.25, radius), (length * 0.72, radius * 0.82)]
        rings = []
        for dist, rad in rings_spec:
            c = b + d * dist
            ring = []
            for i in range(sides):
                a = (i / sides) * TAU
                p = c + (s1 * math.cos(a) + s2 * math.sin(a)) * rad
                ring.append((p.x, p.y, p.z))
            rings.append(ring)
        self.loft(rings, mat, cap_start=True, cap_end=False)
        tip_p = b + d * length
        tip = self.bm.verts.new(ev(tip_p.x, tip_p.y, tip_p.z))
        top_verts = [self.bm.verts.new(ev(*p)) for p in rings[-1]]
        new_faces = []
        for i in range(sides):
            i1 = (i + 1) % sides
            try:
                new_faces.append(self.bm.faces.new((top_verts[i], top_verts[i1], tip)))
            except ValueError:
                pass
        bmesh.ops.recalc_face_normals(self.bm, faces=new_faces)
        self._assign_mat(new_faces, mat)

    def build_object(self, collection):
        bmesh.ops.triangulate(self.bm, faces=self.bm.faces)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for mat in self.mats:
            mesh.materials.append(mat)
        for poly in mesh.polygons:
            poly.use_smooth = False
        obj = bpy.data.objects.new(self.name, mesh)
        collection.objects.link(obj)
        return obj


# ---------------------------------------------------------------- model definitions

def build_player(m):
    """
    Hooded Wanderer: pleated travel cloak with flared hem & embroidery trim,
    layered shoulder mantle, deep shadowed cowl hood, strapped leather pack + bedroll,
    gnarled walking staff, extended arm holding a wrought-iron lantern at LANTERN_AT.
    """
    cloak = make_mat("player_cloak", (52, 66, 60), tag="cloak")
    cloak_dark = make_mat("player_cloak_shadow", (34, 44, 40), tag="cloak_dark")
    trim = make_mat("player_trim", (208, 196, 168))
    hood_in = make_mat("player_hood_in", (2, 3, 3), roughness=1.0)
    boots = make_mat("player_boots", (48, 36, 28))
    pack = make_mat("player_pack", (102, 74, 48))
    pack_strap = make_mat("player_strap", (68, 48, 32))
    roll = make_mat("player_roll", (134, 118, 92))
    wood = make_mat("player_staff", (94, 68, 44))
    iron = make_mat("player_iron", (44, 46, 50), roughness=0.55, metallic=0.45)
    skin = make_mat("player_hand", (176, 146, 118))
    lantern = make_mat("player_lantern", (252, 214, 130), glow=1.0, tag="lantern")

    # Boots peeking under the cloak hem
    for z_off in (-0.052, 0.052):
        m.box((0.085, 0.055, 0.052), (0.025, 0.028, z_off), boots, bevel=0.01)

    # Pleated cloak skirt (flared, subtle fold ripples around hem)
    def pleat(a, x, y, z):
        fold = 1.0 + 0.065 * math.cos(a * 5.0)
        return x * fold, y, z * fold

    skirt_rings = [
        m.ellipse_ring((0, 0.032, 0), 0.165, 0.145, 10, profile_fn=pleat),
        m.ellipse_ring((0, 0.14, 0), 0.148, 0.132, 10, profile_fn=pleat),
        m.ellipse_ring((0, 0.28, 0), 0.122, 0.112, 10),
        m.ellipse_ring((0, 0.40, 0), 0.098, 0.105, 10),
    ]
    m.loft(skirt_rings, cloak)

    # Embroidered gold/parchment hem band
    hem_rings = [
        m.ellipse_ring((0, 0.012, 0), 0.172, 0.152, 10, profile_fn=pleat),
        m.ellipse_ring((0, 0.042, 0), 0.168, 0.148, 10, profile_fn=pleat),
    ]
    m.loft(hem_rings, trim)

    # Layered shoulder capelet / mantle
    mantle_rings = [
        m.ellipse_ring((-0.005, 0.35, 0), 0.135, 0.145, 10, tilt_z=0.08),
        m.ellipse_ring((0.0, 0.42, 0), 0.118, 0.132, 10),
        m.ellipse_ring((0.0, 0.47, 0), 0.072, 0.078, 10),
    ]
    m.loft(mantle_rings, cloak_dark)

    # Hollow looming cowl hood (Ghost of Christmas Future silhouette):
    # Lofted back-to-front into a peaked, forward-overhanging gothic arch opening,
    # rolling inward over a thick cloth lip into a deep pitch-black hollow cavity.
    def cowl_ring(x_top, x_bot, cy, wz, h_up, h_dn, peak=0.0, segs=12):
        pts = []
        for i in range(segs):
            # a = 0 at bottom (chin), PI/2 right cheek (+z), PI top crown peak, 3PI/2 left cheek (-z)
            a = (i / segs) * TAU
            ca = math.cos(a)
            sa = math.sin(a)
            # Vertical coordinate: arched peak at top (ca < 0), gently tapered collar at bottom (ca > 0)
            if ca < 0.0:
                t_top = -ca
                y = cy + t_top * h_up + (t_top ** 2.6) * peak
                # Slight gothic pinch near the pointed crown peak
                z = sa * wz * (1.0 - 0.16 * (t_top ** 2.0))
            else:
                y = cy - ca * h_dn
                z = sa * wz * (1.0 - 0.18 * (ca ** 1.6))
            # Forward slant: top brow overhangs further forward (+x) than chin
            u = 0.5 * (1.0 - ca)  # 0 at bottom, 1 at top
            x = x_bot + (x_top - x_bot) * (u ** 0.85)
            pts.append((x, y, z))
        return pts

    r_tail = cowl_ring(-0.132, -0.122, 0.562, 0.016, 0.018, 0.014, peak=0.004)
    r_back = cowl_ring(-0.078, -0.072, 0.558, 0.072, 0.074, 0.062, peak=0.014)
    r_mid  = cowl_ring(-0.005, -0.015, 0.538, 0.110, 0.112, 0.098, peak=0.026)
    r_rim  = cowl_ring( 0.116,  0.074, 0.526, 0.114, 0.120, 0.100, peak=0.036)
    r_lip  = cowl_ring( 0.104,  0.066, 0.524, 0.090, 0.098, 0.084, peak=0.024)
    r_cav1 = cowl_ring( 0.026,  0.012, 0.524, 0.080, 0.088, 0.076, peak=0.012)
    r_cav2 = cowl_ring(-0.048, -0.050, 0.526, 0.048, 0.052, 0.048, peak=0.004)

    # Single watertight manifold cowl: outer draped hood -> thick rolled cloth rim -> deep pitch-black hollow void.
    m.loft(
        [r_tail, r_back, r_mid, r_rim, r_lip, r_cav1, r_cav2],
        cloak,
        cap_start=True,
        cap_end=True,
        seg_mats=[cloak, cloak, cloak, cloak_dark, hood_in, hood_in],
        cap_end_mat=hood_in,
    )

    # Collar clasp tucked under the overhanging hood chin
    m.box((0.022, 0.024, 0.036), (0.088, 0.425, 0.0), trim, bevel=0.004)

    # Travel backpack with flap, straps, and rolled blanket on top
    m.box((0.095, 0.175, 0.155), (-0.132, 0.355, 0.0), pack, rot=(0, 0, 0.08), bevel=0.016)
    m.box((0.105, 0.055, 0.162), (-0.128, 0.415, 0.0), pack_strap, rot=(0, 0, 0.08), bevel=0.01)
    # Bedroll strapped across pack top
    m.tube([(-0.135, 0.475, -0.092, 0.036), (-0.135, 0.478, 0.0, 0.038), (-0.135, 0.475, 0.092, 0.036)], segs=8, mat=roll, up_hint=(1, 0, 0))
    for z_s in (-0.052, 0.052):
        m.tube([(-0.135, 0.476, z_s - 0.008, 0.041), (-0.135, 0.476, z_s + 0.008, 0.041)], segs=8, mat=pack_strap, up_hint=(1, 0, 0))

    # Gnarled walking staff on right (+z) side with slight organic curve
    m.tube([
        (0.068, 0.0, 0.145, 0.013),
        (0.082, 0.24, 0.142, 0.014),
        (0.096, 0.48, 0.136, 0.015),
        (0.118, 0.65, 0.132, 0.016),
        (0.102, 0.70, 0.132, 0.011),
    ], segs=6, mat=wood, up_hint=(0, 0, 1))
    # Right sleeve gripping staff
    m.tube([(0.01, 0.39, 0.095, 0.034), (0.065, 0.35, 0.128, 0.025)], segs=6, mat=cloak, up_hint=(0, 1, 0))
    m.sphere((0.086, 0.34, 0.136), (0.02, 0.02, 0.02), skin, subdiv=1)

    # Left arm extending forward-left (-z) holding lantern at LANTERN_AT = (0.12, 0.25, -0.14)
    m.tube([(0.015, 0.40, -0.09, 0.036), (0.078, 0.34, -0.125, 0.026), (0.112, 0.32, -0.14, 0.022)], segs=6, mat=cloak, up_hint=(0, 1, 0))
    m.sphere((0.118, 0.318, -0.14), (0.022, 0.02, 0.02), skin, subdiv=1)
    # Lantern iron bail, cap, base, corner bars, and glowing core centered at (0.12, 0.25, -0.14)
    lx, ly, lz = 0.12, 0.25, -0.14
    m.prism((lx, ly + 0.036, lz), 0.042, 0.012, 0.034, 6, iron, spin=PI / 6)
    m.prism((lx, ly - 0.044, lz), 0.036, 0.032, 0.012, 6, iron, spin=PI / 6)
    m.prism((lx, ly - 0.034, lz), 0.028, 0.030, 0.070, 6, lantern, spin=PI / 6)
    m.tube([(lx, ly + 0.066, lz, 0.006), (lx, ly + 0.086, lz, 0.006)], segs=5, mat=iron, up_hint=(1, 0, 0))


def build_canine(m, coat_rgb, dark_rgb, belly_rgb, eyes_rgb=None, spines_rgb=None, gaunt=False):
    """
    Sculpted wolf or dread Hound: arched muscular spine, neck ruff, tapered snout,
    pointed alert ears, four articulated legs with bent knees & paws, and curved bushy tail.
    """
    coat = make_mat(f"{m.name}_coat", coat_rgb)
    dark = make_mat(f"{m.name}_dark", dark_rgb)
    belly = make_mat(f"{m.name}_belly", belly_rgb)
    nose = make_mat(f"{m.name}_nose", (22, 20, 22), roughness=0.4)
    eye = make_mat(f"{m.name}_eye", eyes_rgb or (228, 198, 112), glow=1.0 if eyes_rgb else 0.25)

    # Torso & neck loft along curved spine (facing +X)
    chest_r = 0.095 if not gaunt else 0.105
    waist_r = 0.068 if not gaunt else 0.056
    spine = [
        (-0.20, 0.25, 0.0, 0.055, 0.058),   # rump
        (-0.11, 0.265, 0.0, 0.072, 0.078),  # hindquarters
        (-0.01, 0.255, 0.0, waist_r, waist_r * 0.92),  # waist
        (0.10, 0.28, 0.0, chest_r, chest_r * 0.9),     # deep chest
        (0.18, 0.315, 0.0, 0.076, 0.072),   # shoulders/ruff
        (0.23, 0.345, 0.0, 0.060, 0.056),   # neck
    ]
    m.tube(spine, segs=8, mat=coat, up_hint=(0, 1, 0))

    # Fur ruff mane around chest/neck (blended with coat tone for organic silhouette)
    m.sphere((0.14, 0.295, 0.0), (0.092, 0.088, 0.084), coat, subdiv=1, noise=0.14, seed=3)
    # Lighter underbelly strip
    m.sphere((0.03, 0.215, 0.0), (0.12, 0.048, 0.056), belly, subdiv=1)

    # Sculpted head & tapered snout (distinct cranium, muzzle, lower jaw)
    m.sphere((0.235, 0.355, 0.0), (0.072, 0.062, 0.062), coat, subdiv=1)
    m.tube([
        (0.265, 0.352, 0.0, 0.042, 0.038),
        (0.325, 0.336, 0.0, 0.026, 0.024),
        (0.362, 0.332, 0.0, 0.016, 0.015),
    ], segs=6, mat=coat, up_hint=(0, 1, 0))
    # Lower jaw
    m.tube([
        (0.265, 0.318, 0.0, 0.024, 0.022),
        (0.338, 0.312, 0.0, 0.015, 0.013),
    ], segs=5, mat=belly, up_hint=(0, 1, 0))
    # Nose tip
    m.sphere((0.370, 0.334, 0.0), (0.016, 0.015, 0.016), nose, subdiv=1)

    # Pointed triangular ears with dark inner hollows
    for s in (-1, 1):
        m.prism((0.218, 0.395, s * 0.040), 0.026, 0.004, 0.070, 4, coat, rot=(s * 0.18, 0, -0.12), spin=PI / 4, sx=0.75)
        m.sphere((0.275, 0.368, s * 0.034), (0.014, 0.012, 0.011), eye, subdiv=1)

    # Articulated front legs (shoulder -> elbow -> paw)
    for s in (-1, 1):
        m.tube([
            (0.125, 0.25, s * 0.052, 0.034),
            (0.115, 0.13, s * 0.054, 0.024),
            (0.132, 0.025, s * 0.052, 0.020),
        ], segs=6, mat=dark, up_hint=(1, 0, 0))
        m.sphere((0.145, 0.018, s * 0.052), (0.030, 0.018, 0.024), dark, subdiv=1, flat_bottom=0.0)

    # Articulated hind legs (hip -> hock bent back -> paw)
    for s in (-1, 1):
        m.tube([
            (-0.14, 0.25, s * 0.054, 0.040),
            (-0.18, 0.13, s * 0.056, 0.024),
            (-0.145, 0.025, s * 0.054, 0.020),
        ], segs=6, mat=dark, up_hint=(1, 0, 0))
        m.sphere((-0.132, 0.018, s * 0.054), (0.030, 0.018, 0.024), dark, subdiv=1, flat_bottom=0.0)

    # Sweeping bushy tail with expressive low-to-high S-curve
    m.tube([
        (-0.19, 0.255, 0.0, 0.024),
        (-0.25, 0.225, 0.0, 0.040),
        (-0.31, 0.205, 0.0, 0.034),
        (-0.355, 0.245, 0.0, 0.015),
    ], segs=6, mat=coat, up_hint=(0, 1, 0))

    # Optional jagged dorsal spines for the Hound
    if spines_rgb:
        sp_mat = make_mat(f"{m.name}_spines", spines_rgb)
        for x_s, y_s, h_s in [(-0.13, 0.30, 0.085), (-0.04, 0.31, 0.105), (0.05, 0.33, 0.115), (0.14, 0.35, 0.095)]:
            m.prism((x_s, y_s, 0.0), 0.022, 0.003, h_s, 4, sp_mat, rot=(0, 0, 0.42), spin=PI / 4, sz=0.6)


def build_hound(m):
    """
    Bipedal dread werewolf Hound: tall, gaunt, sinewy crimson humanoid-lupine predator
    with hunched shoulders, heavy dark shaggy mane cascading over head and back,
    elongated downward-angled wolf snout, swept pointed ears, glowing ember eyes,
    digitigrade legs with ankle fur tufts, and long spindly arms ending in wicked splayed claws.
    """
    skin = make_mat("hound_skin", (132, 34, 38), roughness=0.45)
    dark = make_mat("hound_dark", (86, 22, 26), roughness=0.52)
    mane = make_mat("hound_mane", (44, 14, 18), roughness=0.92)
    mane_hi = make_mat("hound_mane_hi", (64, 18, 22), roughness=0.88)
    snout_mat = make_mat("hound_snout", (148, 44, 42), roughness=0.5)
    nose = make_mat("hound_nose", (18, 12, 14), roughness=0.35)
    claw = make_mat("hound_claw", (178, 158, 148), roughness=0.5)
    eye = make_mat("hound_eye", (255, 88, 32), glow=1.0)

    # --- Gaunt, hunched bipedal torso (pelvis -> narrow waist -> lean ribbed chest -> hunched shoulders) ---
    torso_rings = [
        m.ellipse_ring((-0.012, 0.285, 0.0), 0.044, 0.056, 8),                       # lower pelvis / groin
        m.ellipse_ring((-0.014, 0.318, 0.0), 0.052, 0.072, 8),                       # hips
        m.ellipse_ring((-0.010, 0.362, 0.0), 0.043, 0.054, 8),                       # gaunt waist
        m.ellipse_ring((0.006, 0.412, 0.0), 0.062, 0.078, 8, tilt_z=-0.08),          # lower ribs
        m.ellipse_ring((0.028, 0.460, 0.0), 0.072, 0.096, 8, tilt_z=-0.16),          # broad lean chest
        m.ellipse_ring((0.048, 0.496, 0.0), 0.062, 0.082, 8, tilt_z=-0.22),          # hunched upper back/neck base
    ]
    m.loft(torso_rings, skin)

    # Subtle pectoral / rib ridges & hunched dorsal spine ridge
    m.sphere((0.046, 0.446, 0.0), (0.052, 0.044, 0.078), dark, subdiv=1)
    m.sphere((-0.005, 0.478, 0.0), (0.064, 0.056, 0.078), mane, subdiv=1, noise=0.18, seed=21)

    # --- Shaggy cascading mane over head, neck, shoulders & upper back ---
    mane_clumps = [
        # Heavy crown & nape mass
        ((0.042, 0.530, 0.0), (0.076, 0.055, 0.080), mane, 22),
        ((0.004, 0.514, 0.0), (0.076, 0.060, 0.086), mane, 23),
        # Draped side hair framing the face/jaw
        ((0.068, 0.494, 0.058), (0.048, 0.058, 0.042), mane_hi, 24),
        ((0.068, 0.494, -0.058), (0.048, 0.058, 0.042), mane_hi, 25),
        # Cascading shoulder & upper-back mane
        ((0.018, 0.472, 0.078), (0.052, 0.050, 0.046), mane, 26),
        ((0.018, 0.472, -0.078), (0.052, 0.050, 0.046), mane, 27),
        ((-0.032, 0.448, 0.0), (0.058, 0.064, 0.076), mane, 28),
    ]
    for pos, rad, mat_c, sd in mane_clumps:
        m.sphere(pos, rad, mat_c, subdiv=1, noise=0.22, seed=sd)

    # Pointed shaggy fur locks hanging down from nape, shoulders & back
    fur_locks = [
        ((-0.048, 0.46, 0.0), 0.032, 0.095, (0.0, 0.0, 2.75), mane),
        ((-0.036, 0.47, 0.052), 0.026, 0.088, (0.25, 0.0, 2.85), mane_hi),
        ((-0.036, 0.47, -0.052), 0.026, 0.088, (-0.25, 0.0, 2.85), mane_hi),
        ((0.025, 0.48, 0.088), 0.024, 0.082, (0.35, 0.0, 2.95), mane),
        ((0.025, 0.48, -0.088), 0.024, 0.082, (-0.35, 0.0, 2.95), mane),
        ((0.068, 0.485, 0.066), 0.022, 0.075, (0.18, 0.0, 3.02), mane_hi),
        ((0.068, 0.485, -0.066), 0.022, 0.075, (-0.18, 0.0, 3.02), mane_hi),
    ]
    for base, r_b, h_l, rot_l, mat_l in fur_locks:
        m.prism(base, r_b, 0.003, h_l, 4, mat_l, rot=rot_l, spin=PI / 4, sz=0.7)

    # --- Sculpted wolf head, elongated downward-angled snout, parted jaw, swept ears & glowing eyes ---
    m.sphere((0.088, 0.514, 0.0), (0.056, 0.048, 0.052), dark, subdiv=1)
    # Heavy furrowed brow ridge overhanging the glowing eyes
    m.box((0.036, 0.016, 0.078), (0.126, 0.530, 0.0), mane, rot=(0.0, 0.0, -0.22), bevel=0.004)
    # Elongated narrow wolf snout angling forward and slightly down
    m.tube([
        (0.112, 0.506, 0.0, 0.036, 0.032),
        (0.168, 0.482, 0.0, 0.024, 0.022),
        (0.218, 0.460, 0.0, 0.014, 0.013),
    ], segs=6, mat=snout_mat, up_hint=(0, 1, 0))
    # Parted snarling lower jaw
    m.tube([
        (0.112, 0.478, 0.0, 0.022, 0.020),
        (0.162, 0.456, 0.0, 0.015, 0.014),
        (0.198, 0.442, 0.0, 0.009, 0.008),
    ], segs=5, mat=dark, up_hint=(0, 1, 0))
    # Wet black nose tip & tiny upper fangs
    m.sphere((0.226, 0.462, 0.0), (0.013, 0.012, 0.013), nose, subdiv=1)
    for s in (-1, 1):
        m.prism((0.184, 0.464, s * 0.012), 0.005, 0.001, 0.018, 4, claw, rot=(0.0, 0.0, PI - 0.15))
        # Prominent swept pointed wolf ears emerging cleanly above the mane (max_y ~ 0.594)
        m.prism((0.068, 0.534, s * 0.048), 0.024, 0.003, 0.070, 4, mane_hi, rot=(s * 0.44, 0.0, 0.42), spin=PI / 4, sx=0.70)
        # Fierce narrowed glowing ember eyes recessed beneath the brow
        m.sphere((0.132, 0.517, s * 0.028), (0.014, 0.009, 0.013), eye, subdiv=1, rot=(s * 0.25, 0.0, -0.15))

    # --- Long, lean, muscular digitigrade legs with smooth hip transition, shaggy ankle tufts & clawed paws ---
    for s in (-1, 1):
        # Smooth hip joint bridging pelvis into thigh
        m.sphere((-0.008, 0.305, s * 0.056), (0.046, 0.044, 0.042), skin, subdiv=1)
        m.tube([
            (-0.008, 0.312, s * 0.052, 0.040, 0.038),   # hip tucked into pelvis
            (0.006, 0.268, s * 0.070, 0.044, 0.042),    # muscular mid-thigh
            (0.018, 0.208, s * 0.078, 0.034, 0.034),    # lean knee forward
            (-0.036, 0.110, s * 0.084, 0.025, 0.025),   # digitigrade hock bent back
            (0.005, 0.022, s * 0.082, 0.021, 0.021),    # ankle/foot
        ], segs=7, mat=skin, up_hint=(1, 0, 0))
        # Darker knee cap highlight
        m.sphere((0.024, 0.208, s * 0.078), (0.030, 0.030, 0.028), dark, subdiv=1)
        # Shaggy ankle fur tufts (like the fuzzy lower shins in the reference)
        m.sphere((-0.024, 0.072, s * 0.084), (0.034, 0.042, 0.032), mane, subdiv=1, noise=0.22, seed=30 + s)
        # Digitigrade clawed wolf paw planted solidly at y = 0
        m.sphere((0.022, 0.018, s * 0.082), (0.044, 0.020, 0.028), dark, subdiv=1, flat_bottom=0.0)
        for c_off in (-0.015, 0.0, 0.015):
            m.prism((0.058, 0.009, s * 0.082 + c_off), 0.006, 0.001, 0.024, 4, claw, rot=(0.0, 0.0, -PI / 2 - 0.12))

    # --- Long, spindly predatory arms splayed wide with huge curved hooking claws ---
    for s in (-1, 1):
        # Sculpted deltoid bridging hunched shoulder into upper arm
        m.sphere((0.030, 0.464, s * 0.096), (0.038, 0.036, 0.038), skin, subdiv=1)
        # Shoulder -> wide elbow -> forward-angled forearm -> gnarled wrist
        m.tube([
            (0.030, 0.466, s * 0.096, 0.034, 0.034),    # shoulder
            (0.012, 0.372, s * 0.168, 0.025, 0.025),    # wide gaunt elbow
            (0.068, 0.280, s * 0.200, 0.020, 0.020),    # lean forearm
            (0.090, 0.248, s * 0.194, 0.018, 0.017),    # wrist/hand
        ], segs=6, mat=skin, up_hint=(1, 0, 0))
        # Bony elbow & gnarled palm
        m.sphere((0.010, 0.372, s * 0.170), (0.026, 0.025, 0.025), dark, subdiv=1)
        m.sphere((0.095, 0.242, s * 0.192), (0.024, 0.022, 0.019), dark, subdiv=1)

        # Wicked hooked claws: 1 long inner thumb + 3 long curved hooking finger claws
        # Inner thumb claw hooking sharply inward toward the body
        m.tube([
            (0.098, 0.244, s * 0.178, 0.008),
            (0.116, 0.232, s * 0.150, 0.005),
            (0.118, 0.208, s * 0.132, 0.0015),
        ], segs=4, mat=claw, up_hint=(0, 1, 0))
        # Three long wicked finger claws arching out then hooking sharply inward/downward
        for dx1, dy1, dz1, dx2, dy2, dz2 in [
            (0.026, -0.024, s * 0.010, 0.036, -0.064, s * -0.006),
            (0.018, -0.030, s * 0.022, 0.022, -0.074, s * 0.008),
            (0.004, -0.026, s * 0.030, 0.004, -0.066, s * 0.016),
        ]:
            bx, by, bz = 0.096, 0.238, s * 0.194
            m.tube([
                (bx, by, bz, 0.0075),
                (bx + dx1, by + dy1, bz + dz1, 0.005),
                (bx + dx2, by + dy2, bz + dz2, 0.0015),
            ], segs=4, mat=claw, up_hint=(0, 1, 0))

    # --- Lean, dark-furred low-hanging lupine tail swept slightly to one side ---
    m.tube([
        (-0.044, 0.298, 0.0, 0.016),
        (-0.096, 0.252, 0.018, 0.020),
        (-0.140, 0.204, 0.042, 0.016),
        (-0.168, 0.180, 0.058, 0.007),
    ], segs=5, mat=mane, up_hint=(0, 1, 0))


def build_boar(m):
    """Heavy barrel-chested wild boar with dorsal bristle ridge, curved ivory tusks, snout disc, and trotters."""
    hide = make_mat("boar_hide", (118, 82, 58))
    dark = make_mat("boar_dark", (74, 50, 36))
    snout = make_mat("boar_snout", (158, 114, 92))
    tusk = make_mat("boar_tusk", (236, 226, 200), roughness=0.45)
    eye = make_mat("boar_eye", (230, 170, 90), glow=0.2)

    # Heavy sloped barrel torso (tall shoulders tapering toward hindquarters)
    m.tube([
        (-0.22, 0.21, 0.0, 0.085, 0.085),
        (-0.10, 0.245, 0.0, 0.125, 0.115),
        (0.04, 0.255, 0.0, 0.140, 0.125),
        (0.16, 0.235, 0.0, 0.112, 0.102),
        (0.24, 0.205, 0.0, 0.074, 0.072),
    ], segs=8, mat=hide, up_hint=(0, 1, 0))
    # Broad flat snout disc
    m.tube([(0.245, 0.195, 0.0, 0.052, 0.054), (0.315, 0.185, 0.0, 0.044, 0.046)], segs=7, mat=snout, up_hint=(0, 1, 0))

    # Swept curved ivory tusks on both sides
    for s in (-1, 1):
        m.tube([
            (0.245, 0.17, s * 0.044, 0.015),
            (0.285, 0.195, s * 0.068, 0.012),
            (0.295, 0.245, s * 0.062, 0.005),
        ], segs=5, mat=tusk, up_hint=(1, 0, 0))
        # Laid-back triangular ears & beady eyes
        m.prism((0.155, 0.305, s * 0.058), 0.030, 0.005, 0.062, 4, dark, rot=(s * 0.35, 0, 0.25), spin=PI / 4)
        m.sphere((0.235, 0.245, s * 0.056), (0.013, 0.013, 0.012), eye, subdiv=1)

    # Jagged bristle crest along the spine
    for x_b, y_b, h_b in [(-0.15, 0.31, 0.06), (-0.06, 0.34, 0.085), (0.03, 0.355, 0.095), (0.11, 0.34, 0.075)]:
        m.prism((x_b, y_b, 0.0), 0.028, 0.004, h_b, 4, dark, rot=(0, 0, 0.3), spin=PI / 4, sz=0.5)

    # Sturdy short legs with hooves
    for x_l in (-0.135, 0.125):
        for s in (-1, 1):
            m.tube([(x_l, 0.165, s * 0.064, 0.032), (x_l, 0.075, s * 0.062, 0.024), (x_l + 0.008, 0.012, s * 0.062, 0.022)], segs=6, mat=dark, up_hint=(1, 0, 0))
            m.box((0.036, 0.024, 0.034), (x_l + 0.01, 0.012, s * 0.062), make_mat("boar_hoof", (36, 28, 24)), bevel=0.004)

    # Tufted curled tail
    m.tube([(-0.22, 0.23, 0.0, 0.014), (-0.27, 0.26, 0.0, 0.012), (-0.29, 0.22, 0.0, 0.018)], segs=5, mat=dark, up_hint=(0, 1, 0))


def build_skeleton(m):
    """Ancient warrior skeleton: sculpted skull & jaw, curved ribcage, tattered shroud, rusted sword & buckler."""
    bone = make_mat("skel_bone", (224, 214, 190))
    bone_old = make_mat("skel_bone_dark", (178, 168, 146))
    socket = make_mat("skel_socket", (24, 22, 20))
    cloth = make_mat("skel_rag", (78, 66, 56))
    steel = make_mat("skel_blade", (156, 152, 142), roughness=0.45, metallic=0.6)
    hilt = make_mat("skel_hilt", (96, 68, 42))

    # Skull cranium, cheekbones, jaw, dark eye sockets
    m.sphere((0.005, 0.625, 0.0), (0.066, 0.068, 0.060), bone, subdiv=2)
    m.box((0.056, 0.032, 0.064), (0.026, 0.562, 0.0), bone, bevel=0.008)
    for s in (-1, 1):
        m.sphere((0.056, 0.625, s * 0.025), (0.018, 0.020, 0.016), socket, subdiv=1)
    m.box((0.018, 0.016, 0.014), (0.065, 0.595, 0.0), socket)

    # Spine & pelvis
    m.tube([(0.0, 0.30, 0.0, 0.015), (-0.012, 0.43, 0.0, 0.016), (0.0, 0.55, 0.0, 0.014)], segs=6, mat=bone_old, up_hint=(1, 0, 0))
    m.box((0.068, 0.048, 0.135), (0.0, 0.305, 0.0), bone, bevel=0.012)
    # Tattered waist cloth hanging down
    m.loft([
        m.ellipse_ring((0, 0.17, 0), 0.068, 0.095, 8),
        m.ellipse_ring((0, 0.30, 0), 0.056, 0.082, 8),
    ], cloth, cap_start=False)

    # Curved ribcage bars & clavicle
    m.tube([(0.0, 0.505, -0.098, 0.013), (0.015, 0.51, 0.0, 0.015), (0.0, 0.505, 0.098, 0.013)], segs=5, mat=bone, up_hint=(0, 1, 0))
    for i, y_r in enumerate([0.39, 0.435, 0.48]):
        w = 0.072 + i * 0.008
        m.tube([(-0.012, y_r, -w, 0.010), (0.038, y_r - 0.008, -w * 0.65, 0.010), (0.048, y_r - 0.01, 0.0, 0.011),
                (0.038, y_r - 0.008, w * 0.65, 0.010), (-0.012, y_r, w, 0.010)], segs=5, mat=bone, up_hint=(0, 1, 0))

    # Articulated legs with knee joints & bony feet
    for s in (-1, 1):
        m.tube([(0.0, 0.29, s * 0.048, 0.016), (0.018, 0.155, s * 0.048, 0.015), (0.0, 0.015, s * 0.048, 0.013)], segs=5, mat=bone, up_hint=(1, 0, 0))
        m.sphere((0.020, 0.155, s * 0.048), (0.020, 0.018, 0.018), bone_old, subdiv=1)
        m.box((0.064, 0.022, 0.034), (0.024, 0.011, s * 0.048), bone_old, bevel=0.004)

    # Right arm raised forward holding broadsword (+Z side)
    m.tube([(0.0, 0.495, 0.105, 0.015), (0.045, 0.40, 0.125, 0.013), (0.11, 0.36, 0.118, 0.012)], segs=5, mat=bone, up_hint=(0, 1, 0))
    # Sword hilt, crossguard, and tapered blade
    m.box((0.024, 0.078, 0.026), (0.115, 0.365, 0.118), hilt, bevel=0.004)
    m.box((0.018, 0.022, 0.088), (0.132, 0.37, 0.118), hilt, rot=(0.2, 0, 0), bevel=0.003)
    m.prism((0.138, 0.372, 0.118), 0.024, 0.004, 0.27, 4, steel, rot=(0, 0, -PI / 2 + 0.12), spin=PI / 4, sx=0.5)

    # Left arm holding a small weathered round buckler (-Z side)
    m.tube([(0.0, 0.495, -0.105, 0.015), (0.055, 0.41, -0.125, 0.013), (0.095, 0.39, -0.105, 0.012)], segs=5, mat=bone, up_hint=(0, 1, 0))
    m.prism((0.105, 0.385, -0.12), 0.095, 0.088, 0.024, 8, hilt, rot=(0, 0, -PI / 2))
    m.sphere((0.125, 0.385, -0.12), (0.024, 0.032, 0.032), steel, subdiv=1)


def build_adder(m):
    """Coiled forest viper with layered organic spiral coils, flared hood neck, diamond head, glowing eyes & forked tongue."""
    scale = make_mat("adder_scale", (118, 138, 82))
    band = make_mat("adder_band", (74, 88, 50))
    belly = make_mat("adder_belly", (158, 166, 114))
    eye = make_mat("adder_eye", (242, 206, 108), glow=0.65)
    tongue = make_mat("adder_tongue", (190, 56, 48))

    # Continuous spiraling coil rising from ground into a poised strike S-neck
    spine = []
    # Base coil (1.35 turns tapering from tail tip to thick mid-body)
    for i in range(18):
        t = i / 17.0
        ang = t * TAU * 1.35 - 0.5
        rad = 0.165 - t * 0.068
        r_body = 0.010 + math.sin(t * PI) * 0.034 + t * 0.018
        y = r_body + t * 0.065
        spine.append((math.cos(ang) * rad - 0.02, y, math.sin(ang) * rad, r_body, r_body * 0.88))
    # Rising strike neck curving back then forward toward +X
    neck = [
        (0.02, 0.145, 0.02, 0.038, 0.034),
        (-0.01, 0.21, 0.0, 0.036, 0.044),   # flared hood
        (0.045, 0.27, 0.0, 0.032, 0.046),   # widest hood
        (0.115, 0.295, 0.0, 0.028, 0.034),
    ]
    spine.extend(neck)
    m.tube(spine, segs=8, mat=scale, up_hint=(0, 1, 0))

    # Darker chevron bands hugging the coil ridge
    for i in [4, 7, 10, 13, 16]:
        p = spine[i]
        m.sphere((p[0], p[1] + p[3] * 0.35, p[2]), (p[3] * 0.85, p[3] * 0.6, p[3] * 0.85), band, subdiv=1)

    # Angular diamond viper head
    m.loft([
        m.ellipse_ring((0.125, 0.295, 0.0), 0.028, 0.042, 6, tilt_z=-PI / 2),
        m.ellipse_ring((0.168, 0.298, 0.0), 0.030, 0.056, 6, tilt_z=-PI / 2),
        m.ellipse_ring((0.228, 0.288, 0.0), 0.016, 0.020, 6, tilt_z=-PI / 2),
    ], scale)
    m.box((0.055, 0.014, 0.032), (0.175, 0.278, 0.0), belly, bevel=0.004)
    for s in (-1, 1):
        m.sphere((0.185, 0.312, s * 0.034), (0.013, 0.012, 0.011), eye, subdiv=1)
    # Forked tongue
    m.box((0.042, 0.005, 0.008), (0.248, 0.285, 0.0), tongue)
    for s in (-1, 1):
        m.box((0.022, 0.004, 0.005), (0.275, 0.284, s * 0.009), tongue, rot=(0, s * 0.45, 0))


def build_crows(m):
    """Murder of three sculpted crows banking in flight with swept arched wings and fanned tails."""
    feather = make_mat("crow_body", (38, 40, 50))
    wing_tip = make_mat("crow_wing", (26, 28, 36))
    beak = make_mat("crow_beak", (154, 140, 108))

    def one_crow(cx, cy, cz, yaw, wing_up):
        rot = Euler((0, yaw, 0), 'YXZ').to_matrix()

        def pt(x, y, z):
            v = rot @ Vector((x, y, z))
            return (cx + v.x, cy + v.y, cz + v.z)

        # Streamlined avian torso & head
        m.tube([
            (*pt(-0.075, -0.008, 0), 0.018, 0.022),
            (*pt(-0.015, 0.0, 0), 0.040, 0.034),
            (*pt(0.042, 0.016, 0), 0.028, 0.026),
            (*pt(0.075, 0.024, 0), 0.022, 0.020),
        ], segs=6, mat=feather, up_hint=(0, 1, 0))
        # Hooked beak
        m.tube([(*pt(0.088, 0.022, 0), 0.011), (*pt(0.125, 0.014, 0), 0.003)], segs=4, mat=beak, up_hint=(0, 1, 0))
        # Fanned tail feathers
        m.loft([
            [pt(-0.072, -0.004, -0.018), pt(-0.072, 0.004, -0.018), pt(-0.072, 0.004, 0.018), pt(-0.072, -0.004, 0.018)],
            [pt(-0.145, -0.012, -0.048), pt(-0.145, -0.004, -0.048), pt(-0.145, -0.004, 0.048), pt(-0.145, -0.012, 0.048)],
        ], wing_tip)
        # Swept arched wings (inner shoulder -> elbow -> swept primary tips)
        for s in (-1, 1):
            y1 = 0.015 + wing_up * 0.055
            y2 = 0.008 + wing_up * 0.095
            m.loft([
                [pt(0.025, 0.006, s * 0.024), pt(-0.035, 0.002, s * 0.024), pt(-0.035, -0.008, s * 0.024), pt(0.025, -0.006, s * 0.024)],
                [pt(0.020, y1 + 0.005, s * 0.105), pt(-0.048, y1, s * 0.105), pt(-0.048, y1 - 0.008, s * 0.105), pt(0.020, y1 - 0.004, s * 0.105)],
                [pt(-0.025, y2 + 0.003, s * 0.195), pt(-0.082, y2, s * 0.195), pt(-0.082, y2 - 0.005, s * 0.195), pt(-0.025, y2 - 0.003, s * 0.195)],
            ], wing_tip)

    one_crow(0.02, 0.54, 0.0, 0.05, 0.6)
    one_crow(-0.13, 0.39, 0.13, 0.45, -0.35)
    one_crow(0.10, 0.45, -0.14, -0.38, 0.25)


def build_bear(m):
    """Massive hunched woodland bear with broad shoulder hump, sculpted muzzle, rounded ears, and heavy clawed paws."""
    fur = make_mat("bear_fur", (86, 62, 46))
    dark = make_mat("bear_dark", (54, 38, 30))
    muzzle = make_mat("bear_muzzle", (134, 102, 76))
    nose = make_mat("bear_nose", (22, 18, 16), roughness=0.4)
    claw = make_mat("bear_claw", (190, 178, 152))

    # Massive lumbering torso with iconic shoulder hump
    fur_hi = make_mat("bear_fur_hi", (100, 74, 56))
    m.tube([
        (-0.25, 0.24, 0.0, 0.115, 0.125),
        (-0.13, 0.295, 0.0, 0.160, 0.155),
        (0.02, 0.34, 0.0, 0.175, 0.172),
        (0.14, 0.365, 0.0, 0.152, 0.155),
        (0.22, 0.365, 0.0, 0.115, 0.110),
    ], segs=8, mat=fur, up_hint=(0, 1, 0))
    # Prominent grizzly shoulder hump blended in fur tone
    m.sphere((0.065, 0.425, 0.0), (0.145, 0.095, 0.132), fur_hi, subdiv=1, noise=0.08, seed=11)

    # Broad bear skull, tapered snout, nose, rounded ears
    m.sphere((0.265, 0.375, 0.0), (0.112, 0.102, 0.105), fur, subdiv=1)
    m.tube([(0.31, 0.362, 0.0, 0.056, 0.052), (0.385, 0.348, 0.0, 0.034, 0.032)], segs=7, mat=muzzle, up_hint=(0, 1, 0))
    m.sphere((0.398, 0.354, 0.0), (0.020, 0.018, 0.022), nose, subdiv=1)
    for s in (-1, 1):
        m.sphere((0.225, 0.462, s * 0.064), (0.028, 0.032, 0.022), dark, subdiv=1)
        m.sphere((0.315, 0.395, s * 0.050), (0.013, 0.013, 0.011), nose, subdiv=1)

    # Thick pillar-like legs with big clawed paws
    for x_l, r_top in [(-0.16, 0.068), (0.135, 0.064)]:
        for s in (-1, 1):
            m.tube([(x_l, 0.25, s * 0.088, r_top), (x_l, 0.11, s * 0.088, 0.050), (x_l + 0.012, 0.025, s * 0.088, 0.044)], segs=7, mat=dark, up_hint=(1, 0, 0))
            m.sphere((x_l + 0.025, 0.025, s * 0.088), (0.058, 0.026, 0.048), dark, subdiv=1, flat_bottom=0.0)
            for c_off in (-0.022, 0.0, 0.022):
                m.prism((x_l + 0.072, 0.012, s * 0.088 + c_off), 0.008, 0.002, 0.024, 4, claw, rot=(0, 0, -PI / 2))
    # Stubby tail
    m.sphere((-0.275, 0.27, 0.0), (0.036, 0.034, 0.032), dark, subdiv=1)


def build_wisp(m):
    """Floating lantern-spirit: luminous crystal core cradled inside swirling ethereal shroud ribbons and orbiting motes."""
    outer = make_mat("wisp_outer", (102, 162, 134), glow=0.45)
    core = make_mat("wisp_core", (236, 250, 212), glow=1.0)
    tail = make_mat("wisp_tail", (78, 128, 108), glow=0.25)
    mote = make_mat("wisp_mote", (196, 232, 188), glow=1.0)

    # Glowing faceted inner heart crystal
    m.crystal((0.0, 0.40, 0.0), (0.0, 1.0, 0.0), 0.23, 0.068, 6, core)
    # Three swirling semi-enclosing shroud ribbons orbiting the core and trailing downward
    for k in range(3):
        phase = (k / 3.0) * TAU + 0.35
        pts = []
        for i in range(10):
            t = i / 9.0
            ang = phase + t * PI * 1.35
            rad = (0.04 + math.sin(t * PI) * 0.095) * (1.0 - t * 0.45)
            y = 0.62 - t * 0.44
            w = 0.012 + math.sin(t * PI) * 0.024
            pts.append((math.cos(ang) * rad, y, math.sin(ang) * rad, w, w * 0.5))
        m.tube(pts, segs=5, mat=outer if k % 2 == 0 else tail, up_hint=(0, 1, 0))
    # Orbiting floating spirit motes
    for mx, my, mz, mr in [(0.15, 0.57, 0.06, 0.022), (-0.13, 0.61, -0.09, 0.020), (-0.06, 0.39, 0.14, 0.017), (0.04, 0.67, -0.03, 0.015)]:
        m.crystal((mx, my - mr, mz), (0, 1, 0), mr * 2.4, mr * 0.85, 4, mote)


def build_husk(m, warden=False):
    """
    Warden Husk (and towering Stair-warden boss when warden=True):
    fluted stone-mail coat, layered pauldrons, hooded iron helm with glowing visor slit,
    engraved tower shield with glowing Warden sigil, and (for Stair-warden) crested helm,
    bronze gorget, and great warhammer.
    """
    stone = make_mat(f"{m.name}_stone", (108, 124, 116) if warden else (118, 128, 124))
    dark = make_mat(f"{m.name}_dark", (58, 68, 66) if warden else (68, 76, 74))
    shield_face = make_mat(f"{m.name}_shield", (98, 112, 108) if warden else (102, 112, 108))
    bronze = make_mat(f"{m.name}_bronze", (96, 144, 116), roughness=0.5, metallic=0.45)
    shine = make_mat(f"{m.name}_shine", (166, 224, 214), glow=1.0)
    iron = make_mat(f"{m.name}_iron", (72, 76, 82), roughness=0.45, metallic=0.6)
    wood = make_mat(f"{m.name}_wood", (88, 66, 46))

    s = 1.08 if warden else 1.0

    # Armored surcoat / robe with crisp vertical flutes
    def flute(a, x, y, z):
        k = 1.0 + 0.045 * math.cos(a * 6.0)
        return x * k, y, z * k

    m.loft([
        m.ellipse_ring((0, 0.02, 0), 0.18 * s, 0.165 * s, 10, profile_fn=flute),
        m.ellipse_ring((0, 0.24 * s, 0), 0.145 * s, 0.14 * s, 10, profile_fn=flute),
        m.ellipse_ring((0, 0.46 * s, 0), 0.125 * s, 0.145 * s, 10),
        m.ellipse_ring((0, 0.55 * s, 0), 0.088 * s, 0.105 * s, 10),
    ], stone)
    # Bronze hem & collar gorget
    m.loft([
        m.ellipse_ring((0, 0.0, 0), 0.186 * s, 0.172 * s, 10, profile_fn=flute),
        m.ellipse_ring((0, 0.038 * s, 0), 0.182 * s, 0.168 * s, 10, profile_fn=flute),
    ], bronze if warden else dark)

    # Layered shoulder pauldrons
    for side in (-1, 1):
        m.sphere((0.0, 0.50 * s, side * 0.125 * s), (0.095 * s, 0.072 * s, 0.082 * s), dark, subdiv=1)
        if warden:
            m.box((0.09 * s, 0.022 * s, 0.085 * s), (0.0, 0.545 * s, side * 0.135 * s), bronze, rot=(side * 0.25, 0, 0), bevel=0.005)

    # Gorget & angular Warden helm with glowing visor slit
    m.prism((0.0, 0.555 * s, 0.0), 0.095 * s, 0.082 * s, 0.04 * s, 8, bronze if warden else dark)
    m.box((0.115 * s, 0.135 * s, 0.108 * s), (0.005, 0.645 * s, 0.0), dark, bevel=0.018)
    m.prism((0.0, 0.705 * s, 0.0), 0.078 * s, 0.032 * s, 0.045 * s, 6, stone)
    # Glowing visor slit
    m.box((0.016, 0.020 * s, 0.078 * s), (0.060 * s, 0.652 * s, 0.0), shine)
    if warden:
        # Swept bronze helm crest
        m.loft([
            [(0.04, 0.72 * s, -0.014), (-0.055, 0.72 * s, -0.014), (-0.055, 0.72 * s, 0.014), (0.04, 0.72 * s, 0.014)],
            [(0.055, 0.81 * s, -0.008), (-0.085, 0.82 * s, -0.008), (-0.085, 0.82 * s, 0.008), (0.055, 0.81 * s, 0.008)],
        ], bronze)

    # Tall beveled Warden Tower Shield held in front (+X)
    sz = -0.03 if warden else 0.0
    sh = 0.48 * s if warden else 0.42
    sw = 0.30 * s if warden else 0.27
    sx = 0.185 * s if warden else 0.172
    m.box((0.042, sh, sw), (sx, 0.32 * s, sz), shield_face, bevel=0.01)
    # Dark iron shield rim frame
    for edge_z in (-sw * 0.48, sw * 0.48):
        m.box((0.048, sh + 0.015, 0.026), (sx, 0.32 * s, sz + edge_z), dark, bevel=0.005)
    for edge_y in (0.32 * s - sh * 0.48, 0.32 * s + sh * 0.48):
        m.box((0.048, 0.026, sw + 0.015), (sx, edge_y, sz), dark, bevel=0.005)
    # Glowing carved Warden diamond-and-pillar sigil on shield front
    m.crystal((sx + 0.022, 0.24 * s, sz), (0, 1, 0), sh * 0.42, 0.028 * s, 4, shine)
    if warden:
        m.box((0.012, 0.024, sw * 0.52), (sx + 0.022, 0.42 * s, sz), shine)
        m.box((0.012, 0.022, sw * 0.34), (sx + 0.022, 0.26 * s, sz), shine)

    # Armored arm bracing shield
    m.tube([(0.02, 0.44 * s, 0.10 * s, 0.034), (0.12 * s, 0.38 * s, 0.11 * s, 0.028)], segs=6, mat=stone, up_hint=(0, 1, 0))

    # Stair-warden's great warhammer resting head-down beside it
    if warden:
        hz = 0.235
        m.tube([(0.06, 0.04, hz, 0.017), (0.06, 0.66, hz, 0.016)], segs=6, mat=wood, up_hint=(1, 0, 0))
        m.box((0.21, 0.105, 0.105), (0.06, 0.068, hz), iron, bevel=0.016)
        m.box((0.218, 0.032, 0.112), (0.06, 0.068, hz), bronze, bevel=0.005)
        m.prism((0.06, 0.66, hz), 0.026, 0.012, 0.045, 6, bronze)


# ---------------------------------------------------------------- sites & sanctuary

def build_pass(m, held=True):
    """Carved stone stair climbing into rocky cliffside between twin runed Warden pillars (+Z front)."""
    rock = make_mat(f"{m.name}_rock", (122, 116, 108))
    worn = make_mat(f"{m.name}_worn", (156, 148, 134))
    cliff = make_mat(f"{m.name}_cliff", (74, 72, 70))
    moss = make_mat(f"{m.name}_moss", (92, 108, 72))
    rune = make_mat(f"{m.name}_rune", (166, 224, 214), glow=1.0 if held else 0.0)

    # Five beveled stone steps climbing away from +Z toward -Z
    for i in range(5):
        w = 0.46 - i * 0.025
        h = 0.072 * (i + 1)
        m.box((w, h, 0.135), (0, h * 0.5, 0.25 - i * 0.13), worn if i % 2 == 0 else rock, bevel=0.012)
    # Flanked sculpted rocky cliff walls
    m.sphere((-0.34, 0.20, -0.08), (0.18, 0.34, 0.28), cliff, subdiv=1, noise=0.18, seed=1, flat_bottom=-0.04)
    m.sphere((0.34, 0.23, -0.10), (0.18, 0.39, 0.28), cliff, subdiv=1, noise=0.18, seed=2, flat_bottom=-0.04)
    m.sphere((0.0, 0.30, -0.38), (0.40, 0.28, 0.13), cliff, subdiv=1, noise=0.16, seed=3, flat_bottom=-0.04)
    m.sphere((-0.30, 0.46, -0.12), (0.11, 0.055, 0.12), moss, subdiv=1, noise=0.12, seed=4)
    # Twin carved Warden obelisk posts at the stair head
    for x in (-0.21, 0.21):
        m.box((0.082, 0.44, 0.082), (x, 0.56, -0.29), worn, bevel=0.01)
        m.prism((x, 0.78, -0.29), 0.062, 0.008, 0.085, 4, worn, spin=PI / 4)
        m.box((0.088, 0.036, 0.088), (x, 0.62, -0.29), rune, bevel=0.004)
    if held:
        # Glowing barrier ward across the gate
        m.box((0.35, 0.016, 0.016), (0, 0.62, -0.29), rune)
        m.box((0.35, 0.010, 0.010), (0, 0.52, -0.29), rune)


def build_ruins(m):
    """Ancient weathered stone ruins: stepped plinth, fluted broken columns with capitals, fallen lintel, mossy rubble."""
    stone = make_mat("ruins_stone", (202, 192, 166))
    worn = make_mat("ruins_worn", (148, 140, 120))
    moss = make_mat("ruins_moss", (98, 118, 76))

    # Stepped weathered temple plinth (beveled)
    m.box((0.58, 0.055, 0.42), (0.0, 0.028, 0.0), worn, bevel=0.012)
    m.box((0.48, 0.040, 0.34), (0.0, 0.072, -0.02), stone, bevel=0.010)
    # Tall fluted column with square base & carved capital
    m.box((0.145, 0.045, 0.145), (-0.18, 0.112, -0.06), worn, bevel=0.008)
    m.prism((-0.18, 0.135, -0.06), 0.058, 0.052, 0.44, 8, stone)
    m.box((0.155, 0.052, 0.155), (-0.18, 0.595, -0.06), stone, bevel=0.01)
    # Mid broken column (jagged snapped top)
    m.box((0.14, 0.042, 0.14), (0.19, 0.11, -0.05), worn, bevel=0.008)
    m.prism((0.19, 0.13, -0.05), 0.058, 0.052, 0.30, 8, stone)
    m.prism((0.19, 0.43, -0.05), 0.052, 0.020, 0.055, 6, worn, rot=(0.2, 0, -0.3))
    # Short column stump in middle
    m.prism((0.01, 0.09, -0.09), 0.056, 0.054, 0.16, 8, stone)
    # Fallen carved lintel leaning across front
    m.box((0.32, 0.072, 0.095), (0.03, 0.105, 0.125), stone, rot=(0.06, 0.28, -0.14), bevel=0.012)
    # Mossy rubble cushions
    m.sphere((-0.18, 0.08, 0.135), (0.068, 0.042, 0.062), moss, subdiv=1, noise=0.18, seed=1)
    m.sphere((0.22, 0.075, 0.11), (0.055, 0.036, 0.052), moss, subdiv=1, noise=0.18, seed=2)
    m.sphere((0.08, 0.08, -0.15), (0.048, 0.034, 0.044), worn, subdiv=1, noise=0.2, seed=3)


def build_ruins_keep(m):
    """A great ruin's keep: a hollow broken tower, one side fallen lower, doorway to +Z, battlements, buttress and fallen blocks."""
    stone = make_mat("ruins_stone", (202, 192, 166))
    worn = make_mat("ruins_worn", (148, 140, 120))
    moss = make_mat("ruins_moss", (98, 118, 76))
    dark = make_mat("ruins_dark", (34, 32, 30))
    m.box((0.44, 0.06, 0.44), (0.0, 0.03, 0.0), worn, bevel=0.012)
    m.box((0.24, 0.02, 0.24), (0.0, 0.07, 0.0), dark)
    m.box((0.36, 1.02, 0.07), (0.0, 0.53, -0.145), stone, bevel=0.008)  # back
    m.box((0.08, 0.08, 0.07), (-0.14, 1.08, -0.145), stone, bevel=0.006)  # battlements
    m.box((0.08, 0.08, 0.07), (0.03, 1.08, -0.145), stone, bevel=0.006)
    m.box((0.07, 0.88, 0.29), (-0.145, 0.47, 0.0), stone, bevel=0.008)  # left
    m.box((0.07, 0.50, 0.29), (0.145, 0.28, 0.0), stone, bevel=0.008)  # right, fallen lower
    m.box((0.07, 0.16, 0.12), (0.145, 0.60, -0.085), stone, rot=(0.0, 0.0, 0.08), bevel=0.006)
    m.box((0.11, 0.74, 0.07), (-0.125, 0.40, 0.145), stone, bevel=0.008)  # front, either side of the doorway
    m.box((0.11, 0.40, 0.07), (0.125, 0.23, 0.145), stone, bevel=0.008)
    m.box((0.03, 0.12, 0.012), (-0.125, 0.58, 0.185), dark)  # arrow slits
    m.box((0.03, 0.12, 0.012), (0.0, 0.78, -0.105), dark)
    m.box((0.06, 0.60, 0.10), (-0.20, 0.33, -0.15), worn, bevel=0.008)  # buttress
    m.box((0.10, 0.07, 0.09), (-0.20, 0.035, 0.20), stone, rot=(0.0, 0.4, 0.0), bevel=0.01)  # fallen blocks
    m.box((0.08, 0.06, 0.08), (-0.08, 0.03, 0.21), worn, rot=(0.0, 1.1, 0.0), bevel=0.01)
    m.sphere((-0.19, 0.08, 0.12), (0.05, 0.035, 0.05), moss, subdiv=1, noise=0.18, seed=11)
    m.sphere((0.17, 0.07, 0.17), (0.04, 0.03, 0.04), moss, subdiv=1, noise=0.18, seed=12)
    m.sphere((-0.16, 0.92, 0.0), (0.035, 0.025, 0.04), moss, subdiv=1, noise=0.18, seed=13)


def build_ruins_wall(m, standing=True):
    """A length of a great ruin's curtain wall along X: standing with a pier and stepped broken top, or tumbled low."""
    stone = make_mat("ruins_stone", (202, 192, 166))
    worn = make_mat("ruins_worn", (148, 140, 120))
    moss = make_mat("ruins_moss", (98, 118, 76))
    m.box((0.66, 0.05, 0.16), (0.0, 0.025, 0.0), worn, bevel=0.01)
    if standing:
        m.box((0.58, 0.28, 0.09), (0.02, 0.17, 0.0), stone, bevel=0.008)
        m.box((0.22, 0.16, 0.09), (-0.16, 0.39, 0.0), stone, bevel=0.008)
        m.box((0.10, 0.07, 0.09), (0.0, 0.345, 0.0), stone, bevel=0.006)
        m.box((0.13, 0.56, 0.14), (-0.26, 0.28, 0.0), worn, bevel=0.01)  # a pier
        m.box((0.15, 0.04, 0.16), (-0.26, 0.58, 0.0), stone, bevel=0.006)
    else:
        m.box((0.50, 0.12, 0.09), (-0.04, 0.11, 0.0), stone, bevel=0.008)
        m.box((0.14, 0.10, 0.09), (-0.22, 0.22, 0.0), stone, bevel=0.006)
        m.prism((-0.06, 0.05, 0.13), 0.05, 0.05, 0.36, 8, stone, rot=(0.0, 0.25, -PI / 2))  # a fallen column
    m.box((0.10, 0.07, 0.08), (0.22, 0.035, -0.13), stone, rot=(0.0, 0.5, 0.0), bevel=0.01)
    m.box((0.08, 0.06, 0.08), (-0.12, 0.03, 0.14), worn, rot=(0.0, 1.2, 0.0), bevel=0.01)
    m.sphere((0.28, 0.06, 0.06), (0.05, 0.035, 0.05), moss, subdiv=1, noise=0.18, seed=21)
    m.sphere((-0.20, 0.05, -0.10), (0.04, 0.03, 0.04), moss, subdiv=1, noise=0.18, seed=22)


def build_ruins_column(m):
    """A column still standing where two lengths of a great ruin's wall met, and a drum fallen from it."""
    stone = make_mat("ruins_stone", (202, 192, 166))
    worn = make_mat("ruins_worn", (148, 140, 120))
    m.box((0.16, 0.06, 0.16), (0.0, 0.03, 0.0), worn, bevel=0.008)
    m.prism((0.0, 0.06, 0.0), 0.062, 0.055, 0.62, 8, stone)
    m.box((0.15, 0.05, 0.15), (0.0, 0.70, 0.0), stone, bevel=0.008)
    m.prism((0.07, 0.055, 0.08), 0.055, 0.055, 0.12, 8, stone, rot=(0.0, 0.7, -PI / 2))


def build_camp(m):
    """Weathered A-frame canvas ridge tent with timber poles, stone fire ring, crossed logs, glowing campfire, and supply crate."""
    canvas = make_mat("camp_canvas", (180, 142, 94))
    canvas_dark = make_mat("camp_canvas_in", (36, 28, 22))
    wood = make_mat("camp_wood", (94, 68, 44))
    stone = make_mat("camp_stone", (122, 118, 110))
    flame_out = make_mat("camp_flame", (252, 146, 62), glow=1.0)
    flame_in = make_mat("camp_flame_core", (255, 224, 140), glow=1.0)

    # A-frame ridge tent (sculpted pitched canvas with slight sag)
    tx, tz = -0.10, -0.06
    m.loft([
        [(tx - 0.18, 0.0, tz - 0.16), (tx - 0.10, 0.20, tz - 0.15), (tx, 0.34, tz - 0.14),
         (tx + 0.10, 0.20, tz - 0.15), (tx + 0.18, 0.0, tz - 0.16)],
        [(tx - 0.19, 0.0, tz + 0.15), (tx - 0.10, 0.19, tz + 0.15), (tx, 0.33, tz + 0.15),
         (tx + 0.10, 0.19, tz + 0.15), (tx + 0.19, 0.0, tz + 0.15)],
    ], canvas)
    # Dark interior doorway triangle on +Z face
    m.prism((tx, 0.0, tz + 0.155), 0.095, 0.004, 0.22, 4, canvas_dark, spin=PI / 4, sz=0.25)
    # Ridge pole & vertical front/back timber posts
    m.tube([(tx, 0.335, tz - 0.165, 0.011), (tx, 0.335, tz + 0.175, 0.011)], segs=5, mat=wood, up_hint=(0, 1, 0))
    for pz in (tz - 0.155, tz + 0.165):
        m.tube([(tx, 0.0, pz, 0.010), (tx, 0.355, pz, 0.010)], segs=5, mat=wood, up_hint=(1, 0, 0))

    # Stone fire ring + crossed logs + layered flame at front-right
    fx, fz = 0.18, 0.12
    for i in range(7):
        a = (i / 7.0) * TAU
        m.sphere((fx + math.cos(a) * 0.088, 0.022, fz + math.sin(a) * 0.088), (0.030, 0.024, 0.028), stone, subdiv=1, noise=0.22, seed=i, flat_bottom=0.0)
    for ang in (0.55, -0.55):
        m.box((0.155, 0.028, 0.028), (fx, 0.025, fz), wood, rot=(0, ang, 0.12), bevel=0.005)
    # Layered tongues of flame
    m.prism((fx, 0.032, fz), 0.048, 0.005, 0.145, 5, flame_out, rot=(0.08, 0.3, -0.06))
    m.prism((fx + 0.012, 0.032, fz - 0.008), 0.028, 0.003, 0.095, 5, flame_in, rot=(-0.08, 0, 0.1))
    # Sitting log beside fire
    m.box((0.17, 0.052, 0.054), (-0.02, 0.026, 0.21), wood, rot=(0, 0.2, 0), bevel=0.012)


def build_chest(m, opened=False):
    """Arched-lid banded oak treasure chest with brass straps, corner brackets, and clasp."""
    wood = make_mat(f"{m.name}_wood", (114, 76, 44))
    wood_dark = make_mat(f"{m.name}_in", (26, 20, 14))
    brass = make_mat(f"{m.name}_brass", (218, 178, 94), roughness=0.4, metallic=0.65)
    clasp = make_mat(f"{m.name}_clasp", (236, 198, 110), glow=0.2 if not opened else 0.0, roughness=0.35, metallic=0.7)

    # Lower oak box + brass bands
    m.box((0.25, 0.13, 0.165), (0, 0.065, 0), wood, bevel=0.010)
    for x in (-0.082, 0.082):
        m.box((0.026, 0.136, 0.172), (x, 0.066, 0), brass, bevel=0.004)
    m.box((0.258, 0.020, 0.172), (0, 0.012, 0), brass, bevel=0.003)

    if opened:
        # Recessed dark interior + hinged arched lid tipped open behind
        m.box((0.215, 0.016, 0.135), (0, 0.128, 0), wood_dark)
        m.box((0.252, 0.145, 0.055), (0, 0.195, -0.095), wood, rot=(-0.22, 0, 0), bevel=0.012)
        for x in (-0.082, 0.082):
            m.box((0.028, 0.150, 0.062), (x, 0.195, -0.095), brass, rot=(-0.22, 0, 0), bevel=0.004)
    else:
        # Sculpted barrel-arched lid (5-point arch profile lofted along X)
        def arch(x):
            return [
                (x, 0.128, -0.086),
                (x, 0.172, -0.072),
                (x, 0.198, 0.0),
                (x, 0.172, 0.072),
                (x, 0.128, 0.086),
            ]
        m.loft([arch(-0.128), arch(0.128)], wood)
        for x in (-0.082, 0.082):
            def arch_b(xx):
                return [(xx, 0.126, -0.090), (xx, 0.176, -0.075), (xx, 0.203, 0.0), (xx, 0.176, 0.075), (xx, 0.126, 0.090)]
            m.loft([arch_b(x - 0.014), arch_b(x + 0.014)], brass)
        # Keyhole lockplate & clasp on front (+Z)
        m.box((0.044, 0.056, 0.016), (0, 0.122, 0.088), clasp, bevel=0.004)


def build_shrine(m):
    """Stepped mossy stone altar with sculpted arched stele, carved glowing Warden sigil, and offering basin."""
    stone = make_mat("shrine_stone", (156, 158, 146))
    base = make_mat("shrine_base", (102, 106, 98))
    moss = make_mat("shrine_moss", (94, 114, 76))
    rune = make_mat("shrine_rune", (166, 224, 214), glow=1.0)

    # Stepped altar dais
    m.box((0.36, 0.048, 0.28), (0, 0.024, 0), base, bevel=0.01)
    m.box((0.26, 0.046, 0.20), (0, 0.070, -0.01), base, bevel=0.008)
    # Sculpted arched stone stele (tapered & arched top)
    m.loft([
        [(-0.082, 0.09, -0.042), (0.082, 0.09, -0.042), (0.082, 0.09, 0.036), (-0.082, 0.09, 0.036)],
        [(-0.074, 0.50, -0.038), (0.074, 0.50, -0.038), (0.074, 0.50, 0.034), (-0.074, 0.50, 0.034)],
        [(-0.046, 0.59, -0.030), (0.046, 0.59, -0.030), (0.046, 0.59, 0.028), (-0.046, 0.59, 0.028)],
        [(-0.014, 0.635, -0.018), (0.014, 0.635, -0.018), (0.014, 0.635, 0.018), (-0.014, 0.635, 0.018)],
    ], stone)
    # Glowing Warden rune mark & crown dot
    m.box((0.048, 0.165, 0.078), (0, 0.365, -0.002), rune, bevel=0.004)
    m.box((0.096, 0.032, 0.078), (0, 0.415, -0.002), rune, bevel=0.004)
    m.sphere((0, 0.515, 0.036), (0.022, 0.022, 0.014), rune, subdiv=1)
    # Carved stone offering basin in front (+Z) + moss accent
    m.prism((0, 0.092, 0.095), 0.042, 0.062, 0.048, 7, stone)
    m.sphere((-0.14, 0.055, 0.09), (0.048, 0.028, 0.044), moss, subdiv=1, noise=0.18, seed=7)


def build_cave(m):
    """Layered rocky crag with stepped stone overhang, deep dark cavern arch facing +Z, and mossy entrance boulders."""
    rock = make_mat("cave_rock", (118, 112, 102))
    dark = make_mat("cave_dark", (82, 78, 72))
    moss = make_mat("cave_moss", (94, 112, 76))
    mouth = make_mat("cave_mouth", (12, 10, 10))

    # Main rocky hill mass behind (-Z)
    m.sphere((0.0, 0.16, -0.10), (0.34, 0.28, 0.24), rock, subdiv=1, noise=0.18, seed=21, flat_bottom=-0.06)
    m.sphere((0.15, 0.31, -0.14), (0.17, 0.14, 0.15), dark, subdiv=1, noise=0.16, seed=22)
    m.sphere((-0.12, 0.37, -0.11), (0.14, 0.055, 0.12), moss, subdiv=1, noise=0.15, seed=23)
    # Framing rocky buttress pillars on left & right of cave mouth
    m.sphere((-0.21, 0.14, 0.08), (0.14, 0.19, 0.15), rock, subdiv=1, noise=0.18, seed=24, flat_bottom=-0.04)
    m.sphere((0.21, 0.13, 0.08), (0.14, 0.18, 0.15), dark, subdiv=1, noise=0.18, seed=25, flat_bottom=-0.04)
    # Beveled rock lintel overhang & moss cap
    m.box((0.34, 0.082, 0.14), (0, 0.305, 0.12), dark, rot=(0.06, 0.05, 0.03), bevel=0.022)
    m.sphere((0.02, 0.355, 0.11), (0.15, 0.042, 0.095), moss, subdiv=1, noise=0.16, seed=26)
    # Deep recessed dark arched cavern opening facing +Z
    m.loft([
        [(-0.125, 0.0, 0.18), (-0.115, 0.16, 0.18), (-0.06, 0.245, 0.18), (0.06, 0.245, 0.18), (0.115, 0.16, 0.18), (0.125, 0.0, 0.18)],
        [(-0.115, 0.0, 0.04), (-0.105, 0.15, 0.04), (-0.05, 0.23, 0.04), (0.05, 0.23, 0.04), (0.105, 0.15, 0.04), (0.115, 0.0, 0.04)],
    ], mouth)
    # Scattered entrance stones
    m.sphere((0.17, 0.032, 0.25), (0.062, 0.042, 0.058), rock, subdiv=1, noise=0.22, seed=27, flat_bottom=0.0)
    m.sphere((-0.14, 0.026, 0.27), (0.046, 0.032, 0.044), dark, subdiv=1, noise=0.22, seed=28, flat_bottom=0.0)


def build_waystone(m):
    """Faceted standing obelisk on a carved hex plinth with chipped bevels and three recessed glowing rune bands."""
    base = make_mat("waystone_base", (94, 98, 108))
    stone = make_mat("waystone_stone", (134, 140, 156))
    shine = make_mat("waystone_rune", (156, 182, 232), glow=1.0)

    # Carved stepped hex dais
    m.prism((0, 0.0, 0), 0.24, 0.22, 0.042, 6, base)
    m.prism((0, 0.042, 0), 0.175, 0.16, 0.036, 6, stone)
    # Tapered beveled octagonal/4-chamfered obelisk shaft
    m.loft([
        m.ellipse_ring((0, 0.075, 0), 0.112, 0.112, 8, spin=PI / 8),
        m.ellipse_ring((0, 0.44, 0), 0.095, 0.095, 8, spin=PI / 8),
        m.ellipse_ring((0, 0.78, 0), 0.072, 0.072, 8, spin=PI / 8),
        m.ellipse_ring((0, 0.89, 0), 0.012, 0.012, 8, spin=PI / 8),
    ], stone)
    # Three glowing recessed rune collars
    for y_r, rad in [(0.34, 0.104), (0.48, 0.098), (0.62, 0.088)]:
        m.prism((0, y_r, 0), rad, rad * 0.98, 0.032, 8, shine, spin=PI / 8)


def build_anomaly(m):
    """Fractured obsidian crater ring with sharp faceted prismatic crystal spires radiating at dramatic angles."""
    crater = make_mat("anom_crater", (58, 54, 72))
    crystal = make_mat("anom_crystal", (206, 194, 246), glow=0.85, roughness=0.25)
    crystal_hi = make_mat("anom_crystal_hi", (236, 228, 255), glow=1.0, roughness=0.2)

    # Fractured dark crater mound
    m.sphere((0, 0.025, 0), (0.21, 0.055, 0.21), crater, subdiv=2, noise=0.22, seed=41, flat_bottom=0.0)
    # Central tall crystal spire + surrounding angled shards
    m.crystal((0.0, 0.03, 0.0), (0.04, 1.0, -0.02), 0.44, 0.058, 6, crystal_hi)
    m.crystal((0.09, 0.02, 0.05), (0.38, 0.92, 0.22), 0.30, 0.044, 5, crystal)
    m.crystal((-0.09, 0.02, -0.03), (-0.42, 0.88, -0.15), 0.26, 0.040, 5, crystal)
    m.crystal((0.02, 0.02, -0.10), (0.10, 0.85, -0.48), 0.22, 0.036, 5, crystal)
    m.crystal((-0.05, 0.02, 0.10), (-0.25, 0.86, 0.44), 0.20, 0.034, 5, crystal_hi)


def build_sanctuary(m):
    """Circle of 7 carved weathered standing stones (menhirs) around the hex rim + hearth fire ring."""
    stone = make_mat("sanc_stone", (176, 170, 150))
    stone_dark = make_mat("sanc_dark", (116, 110, 100))
    wood = make_mat("sanc_wood", (90, 66, 44))
    flame = make_mat("sanc_flame", (240, 168, 86), glow=1.0)
    flame_core = make_mat("sanc_flame_hi", (255, 228, 152), glow=1.0)

    # 7 sculpted tapered standing stones around radius 0.64
    for i in range(7):
        a = (i / 7.0) * TAU + PI / 2
        h = 0.21 + 0.075 * ((i * 5) % 3) / 2.0
        cx, cz = math.cos(a) * 0.64, math.sin(a) * 0.64
        m.box((0.084, h, 0.052), (cx, h * 0.5, cz), stone if i % 2 == 0 else stone_dark, rot=(0.04 * ((i % 3) - 1), -a + PI / 2, 0), bevel=0.014)
        # Beveled crown cap
        m.prism((cx, h - 0.01, cz), 0.042, 0.014, 0.036, 4, stone, rot=(0, -a + PI / 2, 0), spin=PI / 4, sz=0.65)

    # Sanctuary hearth ring at (0, 0, -0.34)
    hz = -0.34
    for i in range(7):
        a = (i / 7.0) * TAU
        m.sphere((math.cos(a) * 0.095, 0.020, hz + math.sin(a) * 0.095), (0.032, 0.024, 0.030), stone_dark, subdiv=1, noise=0.22, seed=50 + i, flat_bottom=0.0)
    for ang in (0.6, -0.6):
        m.box((0.15, 0.026, 0.026), (0, 0.022, hz), wood, rot=(0, ang, 0.1), bevel=0.005)
    m.prism((0, 0.03, hz), 0.055, 0.006, 0.16, 5, flame, rot=(0.06, 0.2, 0))
    m.prism((0.01, 0.03, hz + 0.005), 0.032, 0.004, 0.105, 5, flame_core, rot=(-0.05, 0, 0.08))


# ---------------------------------------------------------------- gathering nodes

def build_loose_stone(m, taken=False, variant=0):
    """Faceted angular boulder cluster (3 live variants, or scraped earth with chips when taken)."""
    hi = make_mat(f"{m.name}_hi", (184, 186, 178))
    mid = make_mat(f"{m.name}_mid", (150, 152, 144))
    lo = make_mat(f"{m.name}_lo", (118, 120, 114))
    moss = make_mat(f"{m.name}_moss", (102, 134, 78))
    earth = make_mat(f"{m.name}_earth", (92, 70, 48))

    if taken:
        m.prism((0, 0.0, 0), 0.15, 0.135, 0.008, 9, earth, sz=0.82)
        m.sphere((-0.05, 0.018, 0.03), (0.034, 0.020, 0.030), lo, subdiv=1, noise=0.24, seed=61, flat_bottom=0.0)
        m.sphere((0.06, 0.016, -0.02), (0.026, 0.016, 0.024), mid, subdiv=1, noise=0.24, seed=62, flat_bottom=0.0)
        m.sphere((0.01, 0.014, 0.07), (0.020, 0.013, 0.020), lo, subdiv=1, noise=0.24, seed=63, flat_bottom=0.0)
        return

    if variant == 1:
        # Variant B: tall angled slate outcrop / leaning slab with scree around its base
        rocks = [
            ((-0.02, 0.088, -0.01), (0.095, 0.125, 0.068), hi, 171),
            ((0.085, 0.058, 0.045), (0.068, 0.082, 0.058), mid, 172),
            ((-0.095, 0.038, 0.055), (0.062, 0.044, 0.054), lo, 173),
            ((0.02, 0.026, 0.105), (0.048, 0.030, 0.042), mid, 174),
            ((-0.07, 0.022, -0.095), (0.046, 0.028, 0.040), lo, 175),
        ]
    elif variant == 2:
        # Variant C: wide low spread of rounded river stones with a touch of lichen/moss
        rocks = [
            ((-0.075, 0.046, 0.02), (0.105, 0.058, 0.092), mid, 271),
            ((0.075, 0.052, -0.035), (0.102, 0.064, 0.088), hi, 272),
            ((0.015, 0.034, 0.095), (0.072, 0.042, 0.064), lo, 273),
            ((-0.02, 0.028, -0.105), (0.064, 0.036, 0.056), mid, 274),
            ((0.125, 0.022, 0.065), (0.042, 0.026, 0.038), hi, 275),
        ]
        m.sphere((-0.085, 0.074, 0.015), (0.040, 0.018, 0.032), moss, subdiv=1, noise=0.18, seed=276)
    else:
        # Variant A: classic clustered boulder heap
        rocks = [
            ((-0.03, 0.062, -0.01), (0.125, 0.088, 0.105), hi, 71),
            ((0.10, 0.044, 0.06), (0.082, 0.062, 0.076), mid, 72),
            ((-0.02, 0.036, 0.115), (0.068, 0.050, 0.062), lo, 73),
            ((-0.125, 0.026, 0.075), (0.044, 0.032, 0.042), mid, 74),
            ((0.12, 0.022, -0.065), (0.038, 0.028, 0.036), lo, 75),
            ((0.045, 0.018, -0.115), (0.030, 0.022, 0.028), hi, 76),
        ]
    for pos, rad, mat, sd in rocks:
        m.sphere(pos, rad, mat, subdiv=1, noise=0.25, seed=sd, flat_bottom=0.0)


def build_herb_patch(m, cut=False, variant=0):
    """Curved botanical herb rosettes with slender stalks and blossoms (3 live variants, or cut stubs)."""
    leaves = [
        make_mat(f"{m.name}_l0", (148, 196, 108)),
        make_mat(f"{m.name}_l1", (108, 158, 78)),
        make_mat(f"{m.name}_l2", (174, 214, 126)),
    ]
    stalk = make_mat(f"{m.name}_stalk", (104, 144, 72))
    earth = make_mat(f"{m.name}_earth", (92, 70, 48))
    fl_cream = make_mat(f"{m.name}_fl0", (240, 236, 218), glow=0.14)
    fl_lilac = make_mat(f"{m.name}_fl1", (214, 196, 242), glow=0.14)
    fl_gold = make_mat(f"{m.name}_fl2", (242, 216, 134), glow=0.14)

    if cut:
        m.prism((0, 0.0, 0), 0.135, 0.12, 0.008, 9, earth, sz=0.78)
        for i, (sx, sz) in enumerate([(0, 0), (0.04, 0.03), (-0.04, 0.02), (0.02, -0.04), (-0.03, -0.03), (0.11, 0.06), (0.09, 0.09)]):
            m.prism((sx, 0.004, sz), 0.010, 0.008, 0.042, 4, leaves[i % 2])
        return

    def add_leaf(ox, oz, angle, length, arch_h, mat):
        ca, sa = math.cos(angle), math.sin(angle)
        m.tube([
            (ox, 0.005, oz, 0.012, 0.005),
            (ox + ca * length * 0.45, arch_h * 0.78, oz + sa * length * 0.45, 0.028, 0.007),
            (ox + ca * length * 0.85, arch_h, oz + sa * length * 0.85, 0.020, 0.005),
            (ox + ca * length, arch_h * 0.84, oz + sa * length, 0.004, 0.003),
        ], segs=4, mat=mat, up_hint=(0, 1, 0))

    if variant == 1:
        # Variant B: tall upright flowering stalks with narrower base foliage and warm gold/lilac blooms
        for i in range(7):
            ang = (i / 7.0) * TAU + 0.15
            add_leaf(-0.02, 0.01, ang, 0.115 + (i % 2) * 0.025, 0.105 + (i % 3) * 0.020, leaves[(i + 1) % 3])
        for bx, bz, bh, bmat in [
            (-0.03, 0.0, 0.255, fl_lilac),
            (0.05, -0.03, 0.235, fl_gold),
            (0.02, 0.06, 0.215, fl_cream),
            (-0.08, -0.05, 0.195, fl_gold),
            (0.09, 0.04, 0.180, fl_lilac),
        ]:
            m.tube([(bx, 0.01, bz, 0.005), (bx + 0.010, bh * 0.55, bz - 0.005, 0.004), (bx + 0.004, bh, bz, 0.004)], segs=4, mat=stalk, up_hint=(1, 0, 0))
            m.sphere((bx + 0.004, bh + 0.012, bz), (0.024, 0.022, 0.024), bmat, subdiv=1)
    elif variant == 2:
        # Variant C: three low spreading woodland fern/herb tufts with tight cream bud clusters
        tufts = [(-0.075, -0.035, 6, 0.105, 0.075), (0.085, -0.02, 6, 0.100, 0.070), (0.0, 0.075, 5, 0.095, 0.068)]
        for ti, (ox, oz, cnt, ln, ah) in enumerate(tufts):
            for i in range(cnt):
                ang = (i / float(cnt)) * TAU + ti * 0.45
                add_leaf(ox, oz, ang, ln + (i % 2) * 0.016, ah + (i % 2) * 0.014, leaves[(i + ti) % 3])
            m.tube([(ox, 0.01, oz, 0.005), (ox, ah + 0.06, oz, 0.004)], segs=4, mat=stalk, up_hint=(1, 0, 0))
            m.sphere((ox, ah + 0.072, oz), (0.022, 0.016, 0.022), fl_cream if ti != 1 else fl_lilac, subdiv=1)
    else:
        # Variant A: classic main rosette + smaller side clump with cream & lilac blossoms
        for i in range(9):
            ang = (i / 9.0) * TAU + (i % 2) * 0.22
            add_leaf(0.0, 0.0, ang, 0.135 + (i % 3) * 0.022, 0.095 + (i % 3) * 0.022, leaves[i % 3])
        for i in range(5):
            ang = (i / 5.0) * TAU + 0.3
            add_leaf(0.11, 0.065, ang, 0.092, 0.068, leaves[(i + 1) % 3])
        for bx, bz, bh, bmat in [(0.0, 0.0, 0.21, fl_cream), (0.045, -0.04, 0.19, fl_lilac), (-0.04, 0.04, 0.185, fl_cream), (0.11, 0.065, 0.165, fl_lilac)]:
            m.tube([(bx, 0.01, bz, 0.005), (bx + 0.008, bh * 0.55, bz, 0.004), (bx, bh, bz, 0.004)], segs=4, mat=stalk, up_hint=(1, 0, 0))
            m.sphere((bx, bh + 0.012, bz), (0.024, 0.018, 0.024), bmat, subdiv=1)


def build_berry_bushes(m, berries=True, variant=0):
    """Sculpted multi-lobed woodland berry shrub with woody stems and crimson berries (3 live variants)."""
    leaf0 = make_mat(f"{m.name}_l0", (64, 110, 58))
    leaf1 = make_mat(f"{m.name}_l1", (48, 88, 46))
    leaf2 = make_mat(f"{m.name}_l2", (78, 122, 66))
    stem = make_mat(f"{m.name}_stem", (82, 58, 38))
    red = make_mat(f"{m.name}_b0", (212, 54, 66), glow=0.10, roughness=0.4)
    dark_red = make_mat(f"{m.name}_b1", (152, 28, 46), glow=0.06, roughness=0.45)

    if variant == 1:
        # Variant B: taller twin-crowned hedge bush
        stems = [(-0.05, 0.0), (0.07, 0.03)]
        lobes = [
            ((-0.055, 0.125, -0.01), 0.115, leaf0, 181),
            ((0.075, 0.110, 0.035), 0.102, leaf2, 182),
            ((-0.035, 0.195, -0.02), 0.078, leaf1, 183),
            ((0.065, 0.175, 0.025), 0.068, leaf0, 184),
            ((0.01, 0.065, 0.085), 0.072, leaf1, 185),
        ]
    elif variant == 2:
        # Variant C: low, wide three-clump sprawling bramble thicket
        stems = [(-0.10, 0.02), (0.10, -0.03), (0.0, 0.09)]
        lobes = [
            ((-0.095, 0.078, 0.02), 0.102, leaf1, 281),
            ((0.095, 0.082, -0.03), 0.098, leaf0, 282),
            ((0.0, 0.074, 0.085), 0.092, leaf2, 283),
            ((-0.01, 0.115, -0.02), 0.082, leaf0, 284),
        ]
    else:
        # Variant A: classic 4-lobe mounded woodland shrub
        stems = [(-0.04, 0.0), (0.09, 0.05), (-0.09, 0.07)]
        lobes = [
            ((-0.035, 0.105, 0.0), 0.125, leaf0, 81),
            ((0.095, 0.080, 0.05), 0.095, leaf1, 82),
            ((-0.095, 0.068, 0.075), 0.082, leaf0, 83),
            ((0.015, 0.155, -0.025), 0.078, leaf1, 84),
        ]

    for sx, sz in stems:
        m.prism((sx, 0.0, sz), 0.018, 0.012, 0.06, 5, stem)
    for pos, r, mat, sd in lobes:
        m.sphere(pos, (r, r * 0.88, r), mat, subdiv=1, noise=0.14, seed=sd, flat_bottom=0.012)

    if not berries:
        return
    dirs = [(0.2, 0.45, 0.86), (-0.5, 0.3, 0.8), (0.7, 0.25, 0.68), (-0.1, 0.88, 0.45), (0.5, 0.72, 0.45), (-0.72, 0.55, 0.38), (0.1, 0.18, 0.96)]
    for li, (pos, r, _, _) in enumerate(lobes[:3]):
        px, py, pz = pos
        for i, (dx, dy, dz) in enumerate(dirs[:7 if li == 0 else 4]):
            k = math.sqrt(dx * dx + dy * dy + dz * dz)
            m.sphere((px + (dx / k) * r * 0.94, py + (dy / k) * r * 0.84, pz + (dz / k) * r * 0.94),
                     (0.021, 0.021, 0.021), red if (i + li) % 3 else dark_red, subdiv=1)


def build_deadfall(m, cleared=False, variant=0):
    """Stacked fallen woodland logs with pale cut timber ends and moss (3 live variants, or cleared chips)."""
    bark_hi = make_mat(f"{m.name}_bark_hi", (158, 110, 68))
    bark_mid = make_mat(f"{m.name}_bark_mid", (124, 82, 48))
    bark_lo = make_mat(f"{m.name}_bark_lo", (94, 60, 34))
    cut = make_mat(f"{m.name}_cut", (226, 198, 148))
    moss = make_mat(f"{m.name}_moss", (96, 136, 72))
    earth = make_mat(f"{m.name}_earth", (92, 70, 48))

    if cleared:
        # Scraped earth with leftover splinters, wood chips and a small mossy stub
        m.prism((0, 0.0, 0), 0.145, 0.13, 0.008, 9, earth, sz=0.80)
        m.box((0.068, 0.011, 0.020), (-0.04, 0.010, 0.03), cut, rot=(0.05, 0.45, 0.04))
        m.box((0.052, 0.010, 0.016), (0.05, 0.009, -0.02), bark_mid, rot=(-0.04, -0.65, 0.03))
        m.box((0.040, 0.008, 0.014), (0.01, 0.008, 0.06), cut, rot=(0.02, 1.1, -0.05))
        m.tube([
            (-0.08, 0.014, -0.04, 0.014),
            (-0.04, 0.017, -0.05, 0.012),
            (-0.01, 0.015, -0.04, 0.010),
        ], segs=5, mat=bark_lo, cap_start_mat=cut, cap_end_mat=cut)
        return

    def add_log(p0, p1, r0, r1, mat, bow=0.008, segs=7):
        x0, y0, z0 = p0
        x1, y1, z1 = p1
        mx, my, mz = (x0 + x1) * 0.5, (y0 + y1) * 0.5 + bow, (z0 + z1) * 0.5
        q1 = (x0 * 0.72 + x1 * 0.28, y0 * 0.72 + y1 * 0.28 + bow * 0.7, z0 * 0.72 + z1 * 0.28)
        q2 = (x0 * 0.28 + x1 * 0.72, y0 * 0.28 + y1 * 0.72 + bow * 0.7, z0 * 0.28 + z1 * 0.72)
        rm = (r0 + r1) * 0.5
        m.tube([
            (x0, y0, z0, r0),
            (q1[0], q1[1], q1[2], r0 * 0.96 + rm * 0.04),
            (mx, my, mz, rm * 1.04),
            (q2[0], q2[1], q2[2], r1 * 0.96 + rm * 0.04),
            (x1, y1, z1, r1),
        ], segs=segs, mat=mat, cap_start_mat=cut, cap_end_mat=cut)

    if variant == 1:
        # Variant B: single heavy mossy fallen trunk with forked limbs and a low cut stump beside it
        add_log((-0.155, 0.050, 0.025), (0.145, 0.044, -0.030), 0.054, 0.044, bark_mid, bow=0.008, segs=8)
        add_log((0.035, 0.055, -0.010), (0.135, 0.115, 0.075), 0.024, 0.015, bark_hi, bow=0.005, segs=6)
        add_log((-0.045, 0.078, 0.010), (-0.110, 0.135, -0.065), 0.020, 0.012, bark_lo, bow=0.003, segs=6)
        # Low cut stump beside the trunk
        m.prism((-0.075, 0.0, -0.095), 0.044, 0.038, 0.056, 7, bark_lo)
        m.prism((-0.075, 0.054, -0.095), 0.036, 0.036, 0.004, 7, cut)
        m.sphere((-0.02, 0.094, 0.008), (0.050, 0.020, 0.032), moss, subdiv=1, noise=0.18, seed=191)
        m.sphere((0.075, 0.080, -0.022), (0.038, 0.018, 0.026), moss, subdiv=1, noise=0.18, seed=192)
    elif variant == 2:
        # Variant C: criss-crossed pile of four leaner split logs / firewood boughs
        add_log((-0.145, 0.028, -0.035), (0.135, 0.030, 0.055), 0.030, 0.027, bark_lo, bow=0.004, segs=6)
        add_log((-0.120, 0.032, 0.085), (0.125, 0.028, -0.075), 0.029, 0.026, bark_mid, bow=0.005, segs=6)
        add_log((-0.085, 0.068, -0.085), (0.095, 0.064, 0.095), 0.027, 0.024, bark_hi, bow=0.006, segs=6)
        add_log((-0.125, 0.072, 0.020), (0.115, 0.096, -0.020), 0.024, 0.020, bark_hi, bow=0.006, segs=6)
        m.sphere((0.01, 0.088, 0.01), (0.030, 0.014, 0.024), moss, subdiv=1, noise=0.18, seed=291)
    else:
        # Variant A: classic 3-log stacked bundle + propped limb + moss
        add_log((-0.145, 0.038, 0.055), (0.145, 0.036, -0.025), 0.040, 0.036, bark_mid, bow=0.006, segs=7)
        add_log((-0.130, 0.034, -0.070), (0.135, 0.032, 0.040), 0.035, 0.033, bark_lo, bow=-0.004, segs=7)
        add_log((-0.115, 0.090, 0.015), (0.125, 0.084, -0.035), 0.035, 0.031, bark_hi, bow=0.008, segs=7)
        add_log((0.015, 0.020, 0.105), (0.135, 0.056, 0.055), 0.020, 0.017, bark_hi, bow=0.004, segs=6)
        add_log((-0.035, 0.105, -0.005), (-0.070, 0.145, -0.035), 0.014, 0.009, bark_mid, bow=0.0, segs=5)
        m.sphere((-0.065, 0.066, 0.045), (0.036, 0.016, 0.024), moss, subdiv=1, noise=0.18, seed=91)
        m.sphere((0.035, 0.112, -0.016), (0.030, 0.014, 0.022), moss, subdiv=1, noise=0.18, seed=92)
        m.sphere((-0.095, 0.055, -0.055), (0.028, 0.014, 0.020), moss, subdiv=1, noise=0.18, seed=93)


# ---------------------------------------------------------------- registry & bounds

MODEL_SPECS = [
    ("player", "Creatures", lambda m: build_player(m)),
    ("wolf", "Creatures", lambda m: build_canine(m, (104, 112, 118), (68, 74, 82), (144, 146, 142))),
    ("hound", "Creatures", build_hound),
    ("boar", "Creatures", build_boar),
    ("skeleton", "Creatures", build_skeleton),
    ("adder", "Creatures", build_adder),
    ("crows", "Creatures", build_crows),
    ("bear", "Creatures", build_bear),
    ("wisp", "Creatures", build_wisp),
    ("husk", "Creatures", lambda m: build_husk(m, warden=False)),
    ("stairWarden", "Creatures", lambda m: build_husk(m, warden=True)),
    ("pass", "Sites", lambda m: build_pass(m, held=True)),
    ("passOpen", "Sites", lambda m: build_pass(m, held=False)),
    ("ruins", "Sites", build_ruins),
    ("ruinsKeep", "Sites", build_ruins_keep),
    ("ruinsWall", "Sites", lambda m: build_ruins_wall(m, standing=True)),
    ("ruinsWallLow", "Sites", lambda m: build_ruins_wall(m, standing=False)),
    ("ruinsColumn", "Sites", build_ruins_column),
    ("camp", "Sites", build_camp),
    ("chest", "Sites", lambda m: build_chest(m, opened=False)),
    ("chestOpen", "Sites", lambda m: build_chest(m, opened=True)),
    ("shrine", "Sites", build_shrine),
    ("cave", "Sites", build_cave),
    ("waystone", "Sites", build_waystone),
    ("anomaly", "Sites", build_anomaly),
    ("sanctuary", "Sites", build_sanctuary),
    ("looseStone", "Nodes", lambda m: build_loose_stone(m, taken=False, variant=0)),
    ("looseStoneB", "Nodes", lambda m: build_loose_stone(m, taken=False, variant=1)),
    ("looseStoneC", "Nodes", lambda m: build_loose_stone(m, taken=False, variant=2)),
    ("looseStoneTaken", "Nodes", lambda m: build_loose_stone(m, taken=True)),
    ("herbPatch", "Nodes", lambda m: build_herb_patch(m, cut=False, variant=0)),
    ("herbPatchB", "Nodes", lambda m: build_herb_patch(m, cut=False, variant=1)),
    ("herbPatchC", "Nodes", lambda m: build_herb_patch(m, cut=False, variant=2)),
    ("herbPatchCut", "Nodes", lambda m: build_herb_patch(m, cut=True)),
    ("berryBushes", "Nodes", lambda m: build_berry_bushes(m, berries=True, variant=0)),
    ("berryBushesB", "Nodes", lambda m: build_berry_bushes(m, berries=True, variant=1)),
    ("berryBushesC", "Nodes", lambda m: build_berry_bushes(m, berries=True, variant=2)),
    ("berryBushesBare", "Nodes", lambda m: build_berry_bushes(m, berries=False)),
    ("deadfall", "Nodes", lambda m: build_deadfall(m, cleared=False, variant=0)),
    ("deadfallB", "Nodes", lambda m: build_deadfall(m, cleared=False, variant=1)),
    ("deadfallC", "Nodes", lambda m: build_deadfall(m, cleared=False, variant=2)),
    ("deadfallCleared", "Nodes", lambda m: build_deadfall(m, cleared=True)),
]

CREATURE = 1.6
SITE = 1.25
NODE = 1.75
MODEL_SCALE = {
    "player": CREATURE, "wolf": CREATURE, "hound": CREATURE * 1.35, "boar": CREATURE, "skeleton": CREATURE,
    "adder": CREATURE, "crows": CREATURE, "bear": CREATURE, "wisp": CREATURE, "husk": CREATURE, "stairWarden": CREATURE * 1.3,
    "pass": SITE * 1.2, "passOpen": SITE * 1.2,
    "ruins": SITE, "ruinsKeep": SITE * 1.3, "ruinsWall": SITE * 1.3, "ruinsWallLow": SITE * 1.3, "ruinsColumn": SITE * 1.15, "camp": SITE, "chest": SITE * 1.3, "chestOpen": SITE * 1.3, "shrine": SITE, "cave": SITE, "waystone": SITE, "anomaly": SITE,
    "sanctuary": 1.0,
    "looseStone": NODE, "looseStoneB": NODE, "looseStoneC": NODE, "looseStoneTaken": NODE,
    "herbPatch": NODE, "herbPatchB": NODE, "herbPatchC": NODE, "herbPatchCut": NODE,
    "berryBushes": NODE, "berryBushesB": NODE, "berryBushesC": NODE, "berryBushesBare": NODE,
    "deadfall": NODE, "deadfallB": NODE, "deadfallC": NODE, "deadfallCleared": NODE,
}
CREATURES = {"player", "wolf", "hound", "boar", "skeleton", "adder", "crows", "bear", "wisp", "husk", "stairWarden"}


def ev_bounds(obj):
    """Return Everwake-space (min_x, max_x, min_y, max_y, min_z, max_z)."""
    xs, ys, zs = [], [], []
    for v in obj.data.vertices:
        # Blender (x, y, z) -> Everwake (x, z, -y)
        xs.append(v.co.x)
        ys.append(v.co.z)
        zs.append(-v.co.y)
    return min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def render_preview(objs, path):
    """Render a clean, well-lit studio showcase grid of all 32 models in Blender EEVEE."""
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1100
    scene.render.filepath = path
    scene.view_settings.view_transform = 'AgX'

    # Moody Everwake twilight world background
    world = bpy.data.worlds.new("EverwakeStudio")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.04, 0.06, 0.065, 1.0)
        bg.inputs[1].default_value = 0.85

    # Ground plinth slabs under each model
    cols = 7
    spacing = 1.45
    plinth_mat = make_mat("studio_plinth", (46, 56, 50), roughness=0.9)
    for idx, (name, _, obj) in enumerate(objs):
        r = idx // cols
        c = idx % cols
        gx = (c - (cols - 1) / 2.0) * spacing
        gy = -((r - 1.5) * spacing)
        obj.location = (gx, gy, 0.0)
        # Rotate creatures slightly 3/4 toward camera so both side and front silhouettes read cleanly
        if name in CREATURES:
            obj.rotation_euler = (0.0, 0.0, -0.52)
        else:
            obj.rotation_euler = (0.0, 0.0, 0.25)
        k = MODEL_SCALE.get(name, 1.0) * 0.65
        obj.scale = (k, k, k)
        # Hex tile pedestal
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.58, depth=0.06, location=(gx, gy, -0.032))
        tile = bpy.context.active_object
        tile.data.materials.append(plinth_mat)

    # Studio 3-point lighting matching Everwake's warm west sun + cool sky fill
    bpy.ops.object.light_add(type='SUN', location=(-6, -6, 8))
    sun = bpy.context.active_object
    sun.data.energy = 3.2
    sun.data.color = (1.0, 0.88, 0.72)
    sun.rotation_euler = (0.75, -0.35, -0.7)

    bpy.ops.object.light_add(type='SUN', location=(6, 4, 6))
    fill = bpy.context.active_object
    fill.data.energy = 1.1
    fill.data.color = (0.62, 0.75, 0.92)
    fill.rotation_euler = (0.85, 0.45, 2.3)

    # Orthographic 3/4 camera framing the full 7x4 grid tightly
    bpy.ops.object.camera_add(location=(0.0, -11.0, 7.2))
    cam = bpy.context.active_object
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 9.4
    direction = Vector((0.0, 0.0, 0.15)) - cam.location
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam

    bpy.ops.render.render(write_still=True)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    clear_scene()

    colls = {}
    built = []
    enemy_tops = {}
    problems = []

    for name, cat, fn in MODEL_SPECS:
        if cat not in colls:
            col = bpy.data.collections.new(cat)
            bpy.context.scene.collection.children.link(col)
            colls[cat] = col
        mb = ModelBuilder(name)
        fn(mb)
        obj = mb.build_object(colls[cat])
        built.append((name, cat, obj))

        min_x, max_x, min_y, max_y, min_z, max_z = ev_bounds(obj)
        k = MODEL_SCALE[name]
        tris = len(obj.data.polygons)
        reach = max(-min_x, max_x, -min_z, max_z) * k
        top = max_y * k
        if name in CREATURES and name != "player":
            enemy_tops[name] = round(top, 2)

        # Validate exact tests/figures.test.js constraints
        min_y_limit = -0.02 if name in CREATURES else -0.2
        great = name.startswith("ruins") and name != "ruins"  # a great ruin's pieces, placed apart over seven hexes
        max_y_limit = 1.9 if (name == "stairWarden" or name.startswith("pass") or great) else 1.3
        reach_limit = 0.9 if (name == "sanctuary" or name.startswith("pass")) else (0.87 if name in CREATURES else (0.6 if great else 0.5))
        ok = (min_y > min_y_limit) and (top < max_y_limit) and (reach < reach_limit)
        flag = "OK" if ok else "FAIL"
        if not ok:
            problems.append(f"{name}: min_y={min_y:.3f} (>{min_y_limit}), top={top:.3f} (<{max_y_limit}), reach={reach:.3f} (<{reach_limit})")
        print(f"  {name:16s} | tris={tris:4d} | y=[{min_y:+.3f}, {max_y:.3f}] | top={top:.2f} | reach={reach:.2f}/{reach_limit:.2f} | {flag}")

    print("\nENEMY_MODEL_TOP:", enemy_tops)
    if problems:
        print("BOUNDARY PROBLEMS:")
        for p in problems:
            print("  !", p)
        sys.exit(1)

    # 1. Export runtime GLB (all 32 meshes at origin, Y-up, materials included)
    bpy.ops.export_scene.gltf(
        filepath=GLB_PATH,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
        export_normals=True,
        export_texcoords=False,
    )
    size_kb = os.path.getsize(GLB_PATH) / 1024.0
    print(f"\nExported GLB: {GLB_PATH} ({size_kb:.1f} KB)")

    # 2. Arrange in a neat showcase grid and save editable .blend (and optional preview PNG)
    if PREVIEW_PATH:
        render_preview(built, PREVIEW_PATH)
        print(f"Rendered preview: {PREVIEW_PATH}")
    else:
        cols = 7
        for idx, (name, _, obj) in enumerate(built):
            obj.location = ((idx % cols - 3) * 1.4, -(idx // cols) * 1.4, 0.0)

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    print(f"Saved BLEND:  {BLEND_PATH}")


if __name__ == "__main__":
    main()
