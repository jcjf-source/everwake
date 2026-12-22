"""
The Lantern Skiff, built for Blender 5.3+.

Usage (from the repo root, under a minute):
  blender --background --python tools/blender/build_skiff.py [-- --quick]

Outputs:
  - tools/blender/lantern-skiff.raw.glb   Blender's export (not served)
  - assets/models/lantern-skiff.glb.gz    what the game loads, packed by tools/pack-figures.mjs
  - assets/models/lantern-skiff.blend     the same meshes, to look at or edit by hand

Meshes: `skiff` (seen close to: the deck, the shipyard and battles), `skiffMap` (the overworld: fewer, bolder
pieces) and the fittings `skiffGuns`, `skiffHarpoon`, `skiffPlates`, `skiffSilks`,
`skiffBanner`, `skiffShield`. `skiffFoam` is the strip of broken water round her waterline.

Coordinates are the game's: x to the bow, y up, z to starboard, the waterline at y = 0, one unit a hex radius.
Every piece is a closed solid. Colours are per vertex (COLOR_0, linear) with the shade of what stands round them
baked in. TEXCOORD_0 runs along and across the grain; TEXCOORD_1.x says how freely a point moves in the wind.
A material's name starts with its kind (wood, paint, cloth, rope, metal, glass): src/render/skiffModel.js.
"""
import math
import os
import random
import subprocess
import sys
import bpy
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
RAW = os.path.join(ROOT, "tools", "blender", "lantern-skiff.raw.glb")
PACKED = os.path.join(ROOT, "assets", "models", "lantern-skiff.glb.gz")
BLEND = os.path.join(ROOT, "assets", "models", "lantern-skiff.blend")

QUICK = "--quick" in sys.argv  # (a rough shade, for a look while carving)

PI, TAU = math.pi, math.tau
sin, cos = math.sin, math.cos

# ------------------------------------------------------------------ palette (sRGB) and materials

TAR = (58, 41, 36)
UMBER = (92, 54, 34)
OAK = (136, 80, 44)
HONEY = (172, 110, 60)
PALE = (204, 152, 94)
RUST = (158, 36, 24)
TEAL = (24, 92, 98)
CANVAS = (236, 212, 166)
HEMP = (205, 168, 108)
GOLD = (236, 172, 70)
IRON = (66, 73, 82)
NET = (96, 122, 104)

# name: (roughness, metalness, glow)
MATERIALS = {
    "wood": (0.74, 0.0, 0.0), "paint": (0.46, 0.0, 0.0), "cloth": (0.92, 0.0, 0.0), "rope": (0.95, 0.0, 0.0),
    "metalGold": (0.30, 0.85, 0.0), "metalIron": (0.46, 0.75, 0.0), "glass": (0.3, 0.0, 1.0), "glassPane": (0.3, 0.0, 0.72),
}


def lin(c):
    out = []
    for v in c:
        v = max(0.0, min(255.0, v)) / 255.0
        out.append(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def mix(a, b, k):
    return tuple(x + (y - x) * k for x, y in zip(a, b)) if isinstance(a, tuple) else a + (b - a) * k


def tone(c, k):
    return tuple(v * k for v in c)


def smooth(a, b, v):
    t = max(0.0, min(1.0, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)


def spline(xs, ys, x):
    """A smooth curve through the points (xs, ys)."""
    x = max(xs[0], min(xs[-1], x))
    i = max(0, min(len(xs) - 2, next((j for j in range(len(xs) - 1) if x <= xs[j + 1]), len(xs) - 2)))

    def slope(j):
        if j == 0:
            return (ys[1] - ys[0]) / (xs[1] - xs[0])
        if j == len(xs) - 1:
            return (ys[-1] - ys[-2]) / (xs[-1] - xs[-2])
        return (ys[j + 1] - ys[j - 1]) / (xs[j + 1] - xs[j - 1])
    h = xs[i + 1] - xs[i]
    t = (x - xs[i]) / h
    return ((2 * t**3 - 3 * t**2 + 1) * ys[i] + (t**3 - 2 * t**2 + t) * h * slope(i)
            + (-2 * t**3 + 3 * t**2) * ys[i + 1] + (t**3 - t**2) * h * slope(i + 1))


def curve(points, n):
    """n + 1 points evenly along a smooth curve through `points`."""
    pts = [Vector(p) for p in points]
    if len(pts) == 2:
        return [pts[0].lerp(pts[1], i / n) for i in range(n + 1)]
    fine, at = [], [0.0]
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        ta = (b - pts[i - 1]) / 2 if i else b - a
        tb = (pts[i + 2] - a) / 2 if i + 2 < len(pts) else b - a
        for k in range(24):
            t = k / 24
            fine.append(a * (2*t**3 - 3*t**2 + 1) + ta * (t**3 - 2*t**2 + t) + b * (-2*t**3 + 3*t**2) + tb * (t**3 - t**2))
    fine.append(pts[-1])
    for a, b in zip(fine, fine[1:]):
        at.append(at[-1] + (b - a).length)
    out, j = [], 0
    for i in range(n + 1):
        d = at[-1] * i / n
        while j < len(fine) - 2 and at[j + 1] < d:
            j += 1
        span = at[j + 1] - at[j] or 1
        out.append(fine[j].lerp(fine[j + 1], min(1, (d - at[j]) / span)))
    return out


# ------------------------------------------------------------------ pieces

class Model:
    """Closed solids gathered into one mesh. `fine`: the model seen close to."""

    def __init__(self, name, fine=True):
        self.name, self.fine = name, fine
        self.co, self.col, self.wind = [], [], []
        self.faces = []  # (corner vertices, material, corner uvs)
        self.rng = random.Random(name if name.startswith("skiffS") else "lantern")

    def n(self, fine, coarse):
        return fine if self.fine else coarse

    def add(self, co, faces, mat, col, uvs=None, wind=None):
        co = [Vector(p) for p in co]
        # Out is out: turn the piece the right way round by its volume.
        vol = 0.0
        for f in faces:
            for k in range(1, len(f) - 1):
                vol += co[f[0]].dot(co[f[k]].cross(co[f[k + 1]]))
        base = len(self.co)
        jitter = (self.rng.random() * 5, self.rng.random() * 5)
        for i, f in enumerate(faces):
            uv = uvs[i] if uvs else self.box_uv([co[j] for j in f])
            uv = [(u + jitter[0], v + jitter[1]) for u, v in uv]
            idx = [base + j for j in f]
            if vol < 0:
                idx, uv = idx[::-1], uv[::-1]
            self.faces.append((idx, mat, uv))
        self.co += co
        self.col += [lin(c) for c in col] if isinstance(col, list) else [lin(col)] * len(co)
        self.wind += wind if wind else [0.0] * len(co)

    @staticmethod
    def box_uv(p):
        n = (p[1] - p[0]).cross(p[-1] - p[0])
        a = max(range(3), key=lambda i: abs(n[i]))
        u, v = [(0, 1), (0, 2), (0, 1)][a] if a else (2, 1)
        return [(q[u], q[v]) for q in p]

    def shade(self, c, spread=0.09):
        """A plank's own tone: no two are alike."""
        k = 1 + (self.rng.random() - 0.5) * 2 * spread
        warm = (self.rng.random() - 0.5) * spread
        return (c[0] * k * (1 + warm * 0.4), c[1] * k, c[2] * k * (1 - warm))

    def slab(self, P, nu, nv, thick, mat, col, wind=None, normal=None, us=None, grain=(1, 1)):
        """A thin solid whose outer face is P(u, v), u and v from 0 to 1. `col` and `wind` may depend on (u, v)."""
        us = us or [i / nu for i in range(nu + 1)]
        nu = len(us) - 1
        vs = [j / nv for j in range(nv + 1)]
        e = 1e-3

        def nor(u, v):
            if normal:
                return normal(u, v) if callable(normal) else Vector(normal)
            a, b = max(0, u - e), min(1, u + e)
            c, d = max(0, v - e), min(1, v + e)
            w = (Vector(P(b, v)) - Vector(P(a, v))).cross(Vector(P(u, d)) - Vector(P(u, c)))
            return w.normalized() if w.length > 1e-12 else Vector((0, 1, 0))
        outer, inner, cols, winds, uvp = [], [], [], [], []
        for u in us:
            for v in vs:
                p = Vector(P(u, v))
                outer.append(p)
                inner.append(p - nor(u, v) * thick)
                cols.append(col(u, v) if callable(col) else col)
                winds.append(wind(u, v) if wind else 0.0)
        length = sum((outer[(i + 1) * (nv + 1)] - outer[i * (nv + 1)]).length for i in range(nu))
        height = sum((outer[j + 1] - outer[j]).length for j in range(nv)) or 0.05
        for u in us:
            for v in vs:
                uvp.append((u * length * grain[0], v * height * grain[1]))
        m = len(outer)
        at = lambda i, j: i * (nv + 1) + j
        faces = []
        for i in range(nu):
            for j in range(nv):
                q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
                faces += [q, [m + k for k in q[::-1]]]
        for i in range(nu):
            faces.append([at(i + 1, 0), at(i, 0), m + at(i, 0), m + at(i + 1, 0)])
            faces.append([at(i, nv), at(i + 1, nv), m + at(i + 1, nv), m + at(i, nv)])
        for j in range(nv):
            faces.append([at(0, j), at(0, j + 1), m + at(0, j + 1), m + at(0, j)])
            faces.append([at(nu, j + 1), at(nu, j), m + at(nu, j), m + at(nu, j + 1)])
        self.add(outer + inner, faces, mat, cols * 2, [[uvp[k % m] for k in f] for f in faces], winds * 2)

    def sweep(self, points, radius, mat, col, seg=8, steps=None, square=None, up=(0, 0, 1), wind=None, close=False):
        """A tube along a curve. `radius(t)` or a number; `square(t)` → (half-width, half-height): a chamfered bar."""
        steps = steps or max(1, (len(points) - 1) * self.n(4, 2))
        path = curve(points, steps)
        if close:
            path = path[:-1]
        n = len(path)
        side, rings, cols, winds, uvs = Vector(up), [], [], [], []
        dist = 0.0
        for i, p in enumerate(path):
            a = path[i - 1] if i or close else path[0]
            b = path[(i + 1) % n] if i < n - 1 or close else path[-1]
            way = (b - a).normalized()
            side = side - way * side.dot(way)
            if side.length < 1e-4:
                side = Vector((way.y, way.z, way.x))
                side = side - way * side.dot(way)
            side.normalize()
            other = way.cross(side)
            t = i / max(1, n - 1)
            if square:
                w, h = square(t)
                c = min(w, h) * 0.34
                ring = [(w, h - c), (w - c, h), (c - w, h), (-w, h - c), (-w, c - h), (c - w, -h), (w - c, -h), (w, c - h)]
            else:
                r = radius(t) if callable(radius) else radius
                ring = [(cos(TAU * k / seg) * r, sin(TAU * k / seg) * r) for k in range(seg)]
            rings.append([p + side * x + other * y for x, y in ring])
            cols.append(col(t) if callable(col) else col)
            winds.append(wind(t) if wind else 0.0)
            uvs.append(dist)
            if i < n - 1:
                dist += (path[i + 1] - p).length
        m = len(rings[0])
        round_ = sum((rings[0][(k + 1) % m] - rings[0][k]).length for k in range(m))
        faces, fuv = [], []
        for i in range(n if close else n - 1):
            j = (i + 1) % n
            for k in range(m):
                l = (k + 1) % m
                faces.append([i * m + k, i * m + l, j * m + l, j * m + k])
                u1 = uvs[j] if j else dist
                fuv.append([(uvs[i], k / m * round_), (uvs[i], (k + 1) / m * round_), (u1, (k + 1) / m * round_), (u1, k / m * round_)])
        if not close:
            faces += [list(range(m))[::-1], [(n - 1) * m + k for k in range(m)]]
            fuv += [[(0, 0)] * m, [(0, 0)] * m]
        flat = lambda rows: [v for v in rows for _ in range(m)]
        self.add([p for r in rings for p in r], faces, mat, flat(cols), fuv, flat(winds))

    def bar(self, a, b, w, h, mat, col, up=(0, 0, 1)):
        """A straight chamfered beam from a to b, `w` and `h` its half-width and half-height."""
        self.sweep([a, b], 0, mat, col, steps=1, square=lambda t: (w, h), up=up)

    def box(self, at, size, mat, col, turn=0.0, bevel=0.12, taper=1.0):
        """A box with its edges taken off, its middle at `at`, turned about y."""
        w, h, d = (s / 2 for s in size)
        c = min(w, h, d) * bevel * 2
        co, cs, sn = [], cos(turn), sin(turn)
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    k = taper if sy > 0 else 1
                    for (x, y, z) in ((w, h - c, d - c), (w - c, h, d - c), (w - c, h - c, d)):
                        x, y, z = x * sx * k, y * sy, z * sz * k
                        co.append((at[0] + x * cs + z * sn, at[1] + y, at[2] - x * sn + z * cs))
        ix = lambda sx, sy, sz, a: ((sx > 0) * 4 + (sy > 0) * 2 + (sz > 0)) * 3 + a
        faces = []

        def put(f):
            p = [Vector(co[i]) - Vector(at) for i in f]
            n = (p[1] - p[0]).cross(p[2] - p[0])
            faces.append(f if n.dot(sum(p, Vector())) > 0 else f[::-1])
        S = (-1, 1)
        for s in S:
            put([ix(s, a, b, 0) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            put([ix(a, s, b, 1) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            put([ix(a, b, s, 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            for q in S:
                put([ix(s, q, -1, 0), ix(s, q, 1, 0), ix(s, q, 1, 1), ix(s, q, -1, 1)])
                put([ix(s, -1, q, 0), ix(s, 1, q, 0), ix(s, 1, q, 2), ix(s, -1, q, 2)])
                put([ix(-1, s, q, 1), ix(1, s, q, 1), ix(1, s, q, 2), ix(-1, s, q, 2)])
                for r in S:
                    put([ix(s, q, r, 0), ix(s, q, r, 1), ix(s, q, r, 2)])
        # The grain follows the longest side.
        long = max(range(3), key=lambda i: size[i])
        uvs = []
        for f in faces:
            p = [Vector(co[i]) - Vector(at) for i in f]
            p = [Vector((q.x * cs - q.z * sn, q.y, q.x * sn + q.z * cs)) for q in p]
            others = [i for i in range(3) if i != long]
            uvs.append([(q[long], q[others[0]] + q[others[1]]) for q in p])
        self.add(co, faces, mat, col, uvs)

    def lathe(self, at, profile, mat, col, seg=12, axis=(0, 1, 0), spin=0.0):
        """Turned about `axis` through `at`: profile [(radius, height)], closed at both ends."""
        ax = Vector(axis).normalized()
        sx = Vector((1, 0, 0)) if abs(ax.x) < 0.8 else Vector((0, 0, 1))
        sx = (sx - ax * sx.dot(ax)).normalized()
        sz = ax.cross(sx)
        co, m = [], len(profile)
        for r, h in profile:
            for k in range(seg):
                a = TAU * k / seg + spin
                co.append(Vector(at) + ax * h + (sx * cos(a) + sz * sin(a)) * max(r, 1e-4))
        faces, uvs = [], []
        for i in range(m - 1):
            for k in range(seg):
                l = (k + 1) % seg
                faces.append([i * seg + k, i * seg + l, (i + 1) * seg + l, (i + 1) * seg + k])
                h0, h1, c = profile[i][1], profile[i + 1][1], profile[i][0] * TAU / seg
                uvs.append([(h0, k * c), (h0, (k + 1) * c), (h1, (k + 1) * c), (h1, k * c)])
        faces += [list(range(seg))[::-1], [(m - 1) * seg + k for k in range(seg)]]
        uvs += [[(0, 0)] * seg] * 2
        self.add(co, faces, mat, [c for c in col for _ in range(seg)] if isinstance(col, list) else col, uvs)

    def plate(self, outline, lay, thick, mat, col, wind=None):
        """A flat shape [(x, y)] star-shaped about its middle, laid on a surface by lay(x, y, height)."""
        cx = sum(p[0] for p in outline) / len(outline)
        cy = sum(p[1] for p in outline) / len(outline)
        rings, n = self.n(5, 2), len(outline)
        co, fl = [], []
        for h in (thick, -thick * 0.2):
            co.append(lay(cx, cy, h)); fl.append((cx, cy))
            for r in range(1, rings + 1):
                for x, y in outline:
                    q = (cx + (x - cx) * r / rings, cy + (y - cy) * r / rings)
                    co.append(lay(*q, h)); fl.append(q)
        half = 1 + rings * n
        ix = lambda r, k: 1 + (r - 1) * n + k % n
        faces = []
        for o, turn in ((0, 1), (half, -1)):
            for k in range(n):
                faces.append([o, o + ix(1, k), o + ix(1, k + 1)][::turn])
                for r in range(1, rings):
                    faces.append([o + ix(r, k), o + ix(r + 1, k), o + ix(r + 1, k + 1), o + ix(r, k + 1)][::turn])
        for k in range(n):
            a, b = ix(rings, k), ix(rings, k + 1)
            faces.append([b, a, half + a, half + b])
        self.add(co, faces, mat, col, [[fl[i] for i in f] for f in faces], [wind(*q) for q in fl] if wind else None)

    def rope(self, points, r=0.0055, steps=None, col=HEMP, wind=None):
        self.sweep(points, r * self.n(.86, 1.75), "rope", col, seg=self.n(7, 4), steps=steps, wind=wind)

    def ring(self, at, radius, tube, mat, col, axis=(0, 1, 0), seg=None):
        ax = Vector(axis).normalized()
        a = Vector((1, 0, 0)) if abs(ax.x) < 0.8 else Vector((0, 1, 0))
        a = (a - ax * a.dot(ax)).normalized()
        b = ax.cross(a)
        n = seg or self.n(16, 8)
        pts = [Vector(at) + (a * cos(TAU * i / n) + b * sin(TAU * i / n)) * radius for i in range(n + 1)]
        self.sweep(pts, tube, mat, col, seg=self.n(7, 4), steps=n, close=True, up=ax)

    def coil(self, at, radius, turns, r=0.009, col=HEMP):
        n = self.n(18, 8)
        pts = []
        for i in range(turns * n + 1):
            a = TAU * i / n
            layer = i / n
            q = radius * (1 - 0.13 * (layer % 3)) + self.rng.random() * 0.002
            pts.append((at[0] + cos(a) * q, at[1] + r + (layer // 3) * r * 1.8, at[2] + sin(a) * q))
        self.sweep(pts, r, "rope", col, seg=self.n(6, 4), steps=turns * n)


# ------------------------------------------------------------------ the lines of the hull

T = [0, .2, .45, .7, .88, 1]


def half_beam(t):
    return spline(T, [.235, .335, .378, .312, .165, .016], t)


def sheer(t):
    return spline(T, [.455, .345, .295, .335, .46, .615], t)


def keel_y(t):
    return spline(T, [-.05, -.13, -.16, -.155, -.115, -.02], t)


def hull(t, s, side=1, out=0.0):
    """The planking at t from stern to bow and s from keel to rail; `out`: that far outside it."""
    def p(t, s):
        ends = abs(2 * t - .95) ** 2.2
        z = half_beam(t) * sin(max(0, s) * PI / 2) ** (.78 + .5 * ends) * (.93 + .07 * s)
        y = keel_y(t) + (sheer(t) - keel_y(t)) * (1 - cos(min(1, max(0, s)) * PI / 2) ** 1.06)
        x0, x1 = -.79 - .15 * s, .775 + .268 * max(0, s) ** .8
        return Vector((x0 + (x1 - x0) * t, y, z))
    a = p(t, s)
    if out:
        e = .004
        w = (p(min(1, t + e), s) - p(max(0, t - e), s)).cross(p(t, min(1, s + e)) - p(t, max(0, s - e)))
        w.normalize()
        if w.z < 0:
            w = -w
        a = a + w * out
    a.z *= side
    return a


def out_of(t, s, side):
    """Straight out of the planking there."""
    return (hull(t, s, side, .01) - hull(t, s, side)).normalized()


def rail(x, side=1, up=0.0, out=0.0):
    """A point on the rail at a given x."""
    t = max(0, min(1, (x + .94) / (1.043 + .94)))
    p = hull(t, 1, side)
    return Vector((x, p.y + up, p.z + side * out))


def width_at(x, y):
    """How far out the inside of the planking is at (x, y)."""
    t = max(0, min(1, (x + .87) / 1.8))
    s = 0.0
    while s < 1 and hull(t, s).y < y:
        s += .02
    return max(0.0, hull(t, s).z - .024)


# ------------------------------------------------------------------ the sail

MAST = (.10, 0.0)
TRIM = math.radians(31)  # the sail's angle off the keel
ALONG = Vector((cos(TRIM), 0, sin(TRIM)))
LEE = Vector((sin(TRIM), 0, -cos(TRIM)))
# (how far forward along the chord, height): tack, throat, peak, clew
TACK, THROAT, PEAK, CLEW = (.50, .60), (.40, 1.42), (-.66, 1.83), (-.76, .69)


def sail(u, v, lift=0.0):
    """u from the luff aft to the leech, v from the foot to the head."""
    foot = [TACK[i] + (CLEW[i] - TACK[i]) * u for i in (0, 1)]
    head = [THROAT[i] + (PEAK[i] - THROAT[i]) * u for i in (0, 1)]
    a = foot[0] + (head[0] - foot[0]) * v
    y = foot[1] + (head[1] - foot[1]) * v
    y += .075 * sin(PI * u) * (1 - v) ** 2  # the foot is cut in an arch
    a += .035 * sin(PI * v) * (u - .5) * -2  # luff and leech drawn in
    belly = .175 * sin(PI * min(1, u * .93 + .05)) ** .85 * sin(PI * (v * .86 + .09)) ** .9
    ripple = .006 * sin(u * 23 + v * 3) * (1 - v) ** 1.5 + .005 * sin(v * 31) * u ** 6
    q = Vector((MAST[0], y, 0)) + ALONG * a + LEE * (.036 + belly + ripple)
    if lift:
        e = .01
        n = (sail(min(1, u + e), v) - sail(max(0, u - e), v)).cross(sail(u, min(1, v + e)) - sail(u, max(0, v - e))).normalized()
        q = q + (n if n.dot(LEE) > 0 else -n) * lift
    return q


# ------------------------------------------------------------------ building

def build_hull(m):
    strakes = 10
    nt = m.n(34, 15)
    laid = [i / strakes for i in range(strakes + 1)]
    paints = [TAR, TAR, TAR, TAR, UMBER, OAK, HONEY, OAK, HONEY, RUST]
    for side in (-1, 1):
        for i in range(strakes):
            s0, s1 = laid[i] - (.024 if i else 0), laid[i + 1]
            painted = i == strakes - 1
            # Each strake is scarfed together from planks whose joints are staggered.
            joints = [0, .36 + .09 * (i % 3), .72 + .07 * ((i + 1) % 3), 1] if m.fine else [0, 1]
            for a, b in zip(joints, joints[1:]):
                hue = m.shade(paints[i], .045 if painted else .12)
                gap = .0011 if m.fine else 0

                def P(u, v, a=a, b=b):
                    t = a + gap * (a > 0) + (b - a - gap * ((a > 0) + (b < 1))) * u
                    return hull(t, s0 + (s1 - s0) * v, side, .023 * (1 - v) * smooth(1, .90, t) * smooth(0, .05, t) + .002)

                def C(u, v, a=a, b=b):
                    p = P(u, v)
                    # Salt and weed at the waterline, sun on the upper planks, wear along each plank's edge.
                    grime = smooth(.10, -.02, p.y) * .45
                    worn = .10 * noise.noise(p * 9) + (.07 if v > .9 else 0)
                    c = mix(hue, (66, 74, 58), grime) if not painted else hue
                    return tone(c, 1 + worn)
                m.slab(P, max(2, round(nt * (b - a))), m.n(2, 1), .020, "paint" if painted else "wood", C,
                       normal=lambda u, v, a=a, b=b: out_of(a + (b - a) * u, s0 + (s1 - s0) * v, side))
        # A gilded moulding under the painted strake, and the rubbing strake below the rail.
        for s, r, mat, c in ((laid[-2] + .006, .0085, "metalGold", GOLD), (.985, .013, "wood", UMBER)):
            m.sweep([hull(t / 12, s, side, .020) for t in range(13)], r * m.n(1, 1.25), mat, c, seg=m.n(8, 5), steps=nt)
        # The rail: a broad cap, gently rounded, worn pale where hands and ropes pass.
        cap = [hull(t / 14, 1, side) + Vector((0, .012, -side * .010)) for t in range(15)]
        m.sweep(cap, 0, "wood", lambda t: tone((184, 132, 80), .95 + .1 * noise.noise(Vector((t * 9, side, 0)))), steps=nt,
                square=lambda t: (.030 * (1 - .45 * smooth(.8, 1, t)), .0125))
        # Ribs, inside.
        ribs = m.n(13, 6)
        for k in range(ribs):
            t = .09 + .76 * k / (ribs - 1)
            m.sweep([hull(t, .10 + .87 * j / 6, side, -.024) for j in range(7)], 0, "wood", m.shade(OAK), steps=m.n(8, 4),
                    square=lambda _: (.012, .011), up=(1, 0, 0))
            # Copper rivets hold each lap to the rib behind.
            if m.fine:
                for i in range(4, strakes):
                    p, q = hull(t, laid[i] + .012, side, .0195), hull(t, laid[i] + .012, side, .05)
                    m.lathe(p, [(.0052, -.002), (.0046, .0022), (.0018, .0042)], "metalGold", (206, 128, 74), seg=6, axis=q - p)
    # Keel, sternpost and the great stem, drawn up into a shepherd's crook for the lantern.
    m.sweep([(-.86, -.075, 0), (-.6, -.148, 0), (-.1, -.170, 0), (.4, -.168, 0), (.66, -.142, 0)], 0, "wood", TAR,
            steps=m.n(14, 7), square=lambda t: (.022, .020))
    m.sweep([(-.80, -.10, 0), (-.85, .10, 0), (-.905, .30, 0), (-.955, .50, 0)], 0, "wood", UMBER, steps=m.n(8, 4),
            square=lambda t: (.020, .024))
    stem = [(.60, -.140, 0), (.74, -.108, 0), (.845, -.01, 0), (.935, .16, 0), (1.01, .38, 0), (1.062, .62, 0),
            (1.125, .83, 0), (1.235, .968, 0), (1.375, .975, 0), (1.458, .885, 0), (1.44, .79, 0), (1.375, .775, 0)]
    m.sweep(stem, 0, "wood", lambda t: tone(mix(UMBER, OAK, smooth(.2, .7, t)), 1 + .1 * noise.noise(Vector((t * 14, 3, 1)))),
            steps=m.n(48, 20), square=lambda t: (.030 - .012 * smooth(.5, 1, t), .040 - .021 * smooth(.45, 1, t)))
    for k in ((.590, .625, .655) if m.fine else (.6,)):
        p, q = curve(stem, 100)[int(k * 100)], curve(stem, 100)[int(k * 100) + 2]
        m.sweep([p, p + (q - p).normalized() * m.n(.014, .03)], .041, "metalGold", GOLD, seg=m.n(12, 6), steps=1)
    # Knees either side of the stem.
    for side in (-1, 1):
        m.sweep([rail(.86, side, .012), rail(.955, side, .035), (1.062, .70, side * .018)], 0, "wood", HONEY,
                square=lambda t: (.013, .014))

    # The transom: broad planks, a gilded edge and a carved star.
    for j in range(5):
        a, b = j / 5, (j + 1) / 5 - .006
        hue = m.shade([UMBER, UMBER, OAK, HONEY, RUST][j], .05)

        def P(u, v):
            p = hull(0, .12 + .88 * (a + (b - a) * v))
            return Vector((p.x - .012, p.y, (2 * u - 1) * p.z))
        m.slab(P, m.n(8, 4), 1, .022, "paint" if j == 4 else "wood", hue)
    m.sweep([hull(0, 1 - .9 * k / 8, 1, .006) - Vector((.014, 0, 0)) for k in range(9)], .0095, "metalGold", GOLD, seg=m.n(7, 4))
    m.sweep([hull(0, 1 - .9 * k / 8, -1, .006) - Vector((.014, 0, 0)) for k in range(9)], .0095, "metalGold", GOLD, seg=m.n(7, 4))
    top = hull(0, 1)
    m.sweep([(top.x - .012, top.y + .012, -top.z), (top.x - .012, top.y + .050, 0), (top.x - .012, top.y + .012, top.z)], 0,
            "wood", PALE, steps=m.n(12, 4), square=lambda t: (.026, .014), up=(1, 0, 0))

    # Rudder on iron pintles, turned by lines from its yoke.
    def R(u, v):
        x = -.875 - .105 * v - u * (.115 - .055 * v)
        return Vector((x, -.115 + .56 * v, .016))
    m.slab(R, 3, m.n(8, 3), .032, "wood", lambda u, v: tone(mix(TAR, OAK, smooth(.1, .4, v)), 1 + .12 * noise.noise(Vector((u * 9, v * 4, 5)))), normal=(0, 0, 1))
    for y in (.06, .28):
        x = -.875 - .105 * (y + .115) / .56
        m.box((x - .02, y, 0), (.10, .024, .052), "metalIron", IRON)
    m.box((-1.005, .455, 0), (.05, .035, .26), "wood", HONEY)
    for side in (-1, 1):
        m.rope([(-1.0, .46, side * .115), (-.955, .505, side * .175), (-.72, .425, side * .325)], .0048)

    # Fenders of knotted rope along the sides.
    for x, side in ((-.36, 1), (-.36, -1), (.36, -1)):
        if side:
            p = rail(x, side, -.02, .034)
            m.rope([rail(x, side, .03), p, p - Vector((0, .055, 0))], .0052, steps=3)
            m.lathe(p - Vector((0, .150, -side * .008)), [(.006, 0), (.024, .010), (.030, .035), (.030, .065), (.022, .09), (.006, .104)],
                    "rope", (176, 138, 88), seg=m.n(12, 6))


def build_inside(m):
    # Floorboards between the ribs.
    floor = .035
    for k in range(-3, 4):
        z = k * .066
        x1 = .60 - abs(k) * .055
        m.box(((x1 - .52) / 2, floor + .002 * (k % 2), z), (x1 + .52, .016, .062), "wood", m.shade(HONEY, .12))
    # Thwarts: the mast is stepped through the forward one.
    for x, y in ((.10, .225), (.42, .245)):
        w = width_at(x, y)
        for dx in (-.031, .031):
            m.box((x + dx, y, 0), (.056, .022, 2 * w), "wood", m.shade(PALE, .08))
        for side in (-1, 1):
            m.sweep([(x, y - .012, side * (w - .06)), (x, y - .035, side * (w - .012)), (x, y - .10, side * (w - .018))], 0,
                    "wood", OAK, square=lambda t: (.012, .013), up=(1, 0, 0))
    # A little foredeck, planked, with a coaming.
    boards = m.n(9, 5)
    for k in range(boards):
        a, b = 2 * k / boards - 1, 2 * (k + 1) / boards - 1 - m.n(.02, 0)

        def D(u, v):
            x = .585 + .405 * v
            z = rail(x).z - .018
            y = rail(x).y - .036 + .018 * (1 - (a + (b - a) * u) ** 2)
            return Vector((x, y, z * (a + (b - a) * u)))
        m.slab(D, 1, m.n(8, 3), .018, "wood", m.shade(HONEY, .1), grain=(1, 1))
    w = rail(.585).z - .02
    m.sweep([(.58, rail(.58).y - .052, -w), (.58, rail(.58).y - .022, 0), (.58, rail(.58).y - .052, w)], 0, "wood", UMBER,
            steps=m.n(10, 4), square=lambda t: (.026, .014), up=(0, 1, 0))
    # Samson post, a coil of line and the anchor, ready on the bow.
    m.box((.80, .475, 0), (.034, .13, .034), "wood", UMBER, bevel=.2)
    m.bar((.80, .505, -.05), (.80, .505, .05), .009, .009, "wood", PALE)
    m.coil((.675, rail(.675).y - .018, -.075), .058, m.n(8, 4), m.n(.0085, .014))
    ax, az = .70, rail(.70).z + .040
    ay = rail(.70).y
    before = len(m.faces), len(m.co)
    m.sweep([(ax + .045, ay + .05, az - .008), (ax + .01, ay - .145, az - .020)], m.n(.0085, .012), "metalIron", IRON, seg=m.n(8, 5), steps=2)
    m.sweep([(ax - .085, ay - .085, az - .018), (ax - .055, ay - .138, az - .020), (ax + .01, ay - .150, az - .020), (ax + .065, ay - .125, az - .020), (ax + .085, ay - .065, az - .018)],
            lambda t: .012 - .007 * abs(2 * t - 1), "metalIron", IRON, seg=m.n(8, 5))
    m.bar((ax + .035, ay + .02, az - .055), (ax + .035, ay + .02, az + .045), .010, .010, "wood", UMBER)
    m.ring((ax + .050, ay + .069, az - .008), .018, .0045, "metalIron", IRON, axis=(0, 0, 1))
    m.rope([(ax + .05, ay + .085, az - .012), (ax + .06, ay + .05, az - .075), (.80, .49, .02)], .006)
    if m.fine:
        for x in (ax - .085, ax + .085):
            m.box((x, ay - .072, az - .018), (.030, .034, .008), "metalIron", IRON)
    # (Built to starboard and hung to port, the side she shows.)
    for i in range(before[1], len(m.co)):
        m.co[i].z *= -1
    for i in range(before[0], len(m.faces)):
        idx, mat, uv = m.faces[i]
        m.faces[i] = (idx[::-1], mat, uv[::-1])

    # Cargo: a barrel, a chest and a sack, lashed abaft the mast.
    def barrel(at, r, h, lean=(0, 1, 0)):
        prof = [(r * .80, 0), (r * .84, h * .02), (r * .97, h * .3), (r, h * .5), (r * .97, h * .7), (r * .84, h * .98), (r * .80, h), (r * .74, h), (r * .74, h * .965)]
        m.lathe(at, prof, "wood", m.shade(OAK, .05), seg=m.n(18, 8), axis=lean)
        for k in ((.10, .855), (.32, .985), (.68, .985), (.90, .855)) if m.fine else ((.22, .95), (.78, .95)):
            up = Vector(lean).normalized()
            m.lathe(Vector(at) + up * (h * k[0] - .008), [(r * k[1], 0), (r * k[1] + .0055, .001), (r * k[1] + .0055, .015), (r * k[1], .016)],
                    "metalIron", IRON, seg=m.n(18, 8), axis=lean)
    barrel((-.13, .045, -.17), .074, .185)
    barrel((-.30, .045, -.185), .066, .165)
    c = (-.17, .115, .135)
    m.box(c, (.20, .125, .15), "wood", m.shade(HONEY), turn=.16, bevel=.07)
    m.box((c[0], c[1] + .078, c[2]), (.212, .034, .162), "wood", UMBER, turn=.16, bevel=.25)
    for dx in (-.065, .065):
        m.box((c[0] + dx * cos(.16), c[1] + .012, c[2] - dx * sin(.16)), (.020, .172, .170), "metalIron", IRON, turn=.16, bevel=.1)
    m.box((c[0] + .072 * sin(.16) + .004, c[1] + .045, c[2] + .082), (.034, .036, .014), "metalGold", GOLD, turn=.16)
    m.lathe((-.36, .045, .15), [(.052, 0), (.070, .018), (.074, .06), (.055, .105), (.026, .125), (.020, .135), (.036, .155), (.020, .160)],
            "cloth", (204, 176, 124), seg=m.n(14, 7))
    m.ring((-.36, .178, .15), .022, .006, "rope", UMBER)
    # Oars, lashed along the port side with their blades aft.
    for k in range(2):
        z, y = -(.262 - .034 * k), .285 + .012 * k
        m.sweep([(-.36, y + .02, z), (.52, y + .04, z + .06)], .0095, "wood", PALE, seg=m.n(8, 4), steps=2)
        m.slab(lambda u, v: Vector((-.36 - .19 * v, y + .02 - .004 * v, z - .003 + (u - .5) * (.022 + .038 * smooth(0, .5, v)))),
               1, m.n(5, 2), .009, "wood", lambda u, v: RUST if v > .62 else PALE, normal=(0, 1, 0))
    # A net over the port rail, with its cork floats.
    cols_, rows = m.n(13, 6), m.n(8, 4)

    def net(i, j):
        x = -.19 + .33 * i / cols_
        d = j / rows
        base = rail(x, -1)
        sag = .5 + .5 * abs(sin(PI * i / cols_ * 2.5))
        if d < .3:
            return base + Vector((0, .030 - .03 * (1 - d / .3) ** 1.5, .035 * (1 - d / .3)))
        k = (d - .3) / .7
        t = max(0, min(1, (x + .94) / 1.983))
        p = hull(t, 1 - .36 * k * sag, -1, .036 + .004 * sin(i * 2.1 + j))
        return Vector((x + .012 * sin(j * 1.7), p.y + .02 * (1 - k), p.z))
    for i in range(cols_ + 1):
        m.sweep([net(i + (.5 if j % 2 and i < cols_ else 0), j) for j in range(rows + 1)], m.n(.0024, .005), "rope", m.shade(NET, .1), seg=m.n(4, 3), steps=rows * m.n(2, 1))
    for j in range(rows + 1):
        m.sweep([net(i, j) for i in range(cols_ + 1)], m.n(.0024, .005), "rope", NET, seg=m.n(4, 3), steps=cols_)
    for i in range(0, cols_ + 1, m.n(3, 3)):
        p = net(i, rows)
        m.lathe(p - Vector((0, .014, .006)), [(.007, 0), (.015, .006), (.015, .020), (.007, .026)], "paint", (214, 112, 48), seg=m.n(10, 5))


def build_cabin(m):
    """A low cuddy at the stern, its windows lit."""
    x0, x1, top = -.865, -.475, .19
    floor = lambda x: rail(x).y - .02

    def wall(x):
        return rail(x).z * .80
    eave = floor(x0) + top - .02
    boards = m.n(4, 2)
    for side in (-1, 1):
        for j in range(boards):
            a, b = j / boards, (j + 1) / boards - m.n(.02, 0)

            def P(u, v):
                x = x0 + (x1 - x0) * u
                k = a + (b - a) * v
                low = floor(x) - .035
                return Vector((x, low + (eave - low) * k, side * (wall(x) - .022 * k)))
            m.slab(P, m.n(8, 3), 1, .016, "wood", m.shade(OAK, .1))
        for x in (x0 + .012, (x0 + x1) / 2, x1 - .012):
            m.bar((x, floor(x) - .035, side * (wall(x) + .004)), (x, eave, side * (wall(x) - .018)), .013, .010, "wood", UMBER, up=(1, 0, 0))
        # Lit panes, each in a frame with a cross.
        for k in (.27, .73):
            x = x0 + (x1 - x0) * k
            y, z = eave - .078, side * (wall(x) - .006)
            slope = -math.atan2(wall(x + .05) - wall(x - .05), .1) * side
            m.box((x, y, z), (.092, .078, .016), "glassPane", (255, 186, 84), turn=slope)
            for dy in (-.043, .043):
                m.box((x, y + dy, z + side * .006), (.120, .015, .022), "wood", PALE, turn=slope)
            for dx in (-.052, .052):
                m.box((x + dx, y, z + side * .006 - dx * sin(slope)), (.015, .090, .022), "wood", PALE, turn=slope)
            if m.fine:
                m.box((x, y, z + side * .005), (.008, .080, .014), "wood", UMBER, turn=slope)
                m.box((x, y, z + side * .005), (.094, .008, .014), "wood", UMBER, turn=slope)
    # Ends: a bulkhead with a door forward, and a pair of stern lights.
    for x, low in ((x1 - .004, .04), (x0 + .004, floor(x0) - .03)):
        n = m.n(8, 4)
        for k in range(n):
            a, b = 2 * k / n - 1, 2 * (k + 1) / n - 1 - m.n(.012, 0)

            def E(u, v):
                z = (a + (b - a) * u) * (wall(x) - .014)
                hi = eave + .062 * (1 - (z / wall(x)) ** 2)
                return Vector((x, low + (hi - low) * v, z))
            m.slab(E, m.n(2, 1), 1, .014, "wood", m.shade(OAK, .1), normal=(1, 0, 0))
    dx = x1 + .010
    m.box((dx, .235, .0), (.018, .35, .145), "paint", TEAL, bevel=.2)
    for y in (.13, .34):
        m.box((dx + .010, y, .018), (.008, .018, .115), "metalIron", IRON)
    m.lathe((dx + .010, .235, -.05), [(.004, 0), (.004, .012), (.011, .016), (.011, .026), (.005, .030)], "metalGold", GOLD, seg=8, axis=(1, 0, 0))
    m.box((dx + .004, .362, 0), (.014, .040, .052), "glass", (255, 196, 96))
    for side in (-1, 1):
        m.box((x0 - .010, eave - .052, side * .072), (.016, .070, .072), "glassPane", (255, 186, 84))
        for q in (-.041, .041):
            m.box((x0 - .014, eave - .052, side * .072 + q), (.020, .086, .013), "wood", PALE)
            m.box((x0 - .014, eave - .052 + q, side * .072), (.020, .013, .094), "wood", PALE)
    # The roof: cambered planks, felted, with gilded eaves.
    planks = m.n(10, 6)
    for k in range(planks):
        a, b = 2 * k / planks - 1, 2 * (k + 1) / planks - 1 - m.n(.010, 0)

        def P(u, v):
            x = x0 - .045 + (x1 - x0 + .095) * v
            q = a + (b - a) * u
            z = q * (wall(max(x0, min(x1, x))) + .030)
            return Vector((x, eave + .012 + .070 * (1 - q * q) + .012 * (2 * v - 1) ** 2, z))
        m.slab(P, m.n(2, 1), m.n(6, 2), .018, "paint", lambda u, v, h=m.shade(TEAL, .1): tone(h, 1 + .16 * noise.noise(P(u, v) * 13)))
    for x in (x0 - .047, x1 + .052):
        z = wall(max(x0, min(x1, x))) + .032
        m.sweep([(x, eave + .016 + .070 * (1 - (q / 4) ** 2), z * q / 4) for q in range(-4, 5)], 0, "wood", PALE,
                steps=m.n(14, 6), square=lambda t: (.010, .015), up=(1, 0, 0))
    for side in (-1, 1):
        m.sweep([(x, eave + .010 + .012 * ((x - x0) / (x1 - x0) * 2 - 1) ** 2, side * (wall(max(x0, min(x1, x))) + .032)) for x in (x0 - .045, x0 + .1, x1 - .1, x1 + .05)],
                .0075, "metalGold", GOLD, seg=m.n(7, 4))
    # A stovepipe, and a hatch.
    m.lathe((-.60, eave + .055, .10), [(.022, 0), (.022, .008), (.015, .012), (.015, .125), (.019, .128), (.019, .136)], "metalIron", IRON, seg=m.n(12, 6))
    m.lathe((-.60, eave + .200, .10), [(.034, 0), (.030, .008), (.004, .026)], "metalIron", IRON, seg=m.n(12, 6))
    for a in range(3):
        m.box((-.60 + .014 * cos(a * 2.1), eave + .194, .10 + .014 * sin(a * 2.1)), (.004, .022, .004), "metalIron", IRON)
    m.box((-.70, eave + .088, -.055), (.13, .026, .11), "wood", HONEY)
    # The stern lamp on its iron.
    m.sweep([(-.93, .46, .0), (-.965, .66, 0), (-.985, .80, 0), (-1.02, .845, 0), (-1.055, .805, 0)], .0085, "metalIron", IRON, seg=m.n(8, 5), steps=m.n(30, 8))
    lantern(m, (-1.055, .800, 0), .62)


def lantern(m, hook, k=1.0):
    """Hung by its ring at `hook`: a gilded six-sided cage about a flame."""
    x, y, z = hook
    at = lambda h: (x, y - h * k, z)
    m.ring(at(.018), .018 * k, .0046 * k, "metalIron", IRON, axis=(0, 0, 1))
    m.lathe(at(.103), [(.106 * k, 0), (.108 * k, .008 * k), (.072 * k, .034 * k), (.040 * k, .054 * k), (.022 * k, .060 * k), (.020 * k, .073 * k), (.008 * k, .078 * k)],
            "metalGold", GOLD, seg=6)
    m.lathe(at(.262), [(.050 * k, 0), (.084 * k, .010 * k), (.090 * k, .022 * k), (.076 * k, .032 * k), (.074 * k, .036 * k)], "metalGold", GOLD, seg=6)
    m.lathe(at(.285), [(.006 * k, 0), (.016 * k, .008 * k), (.020 * k, .016 * k), (.012 * k, .026 * k)], "metalGold", GOLD, seg=8)
    m.lathe(at(.228), [(.058 * k, 0), (.066 * k, .060 * k), (.070 * k, .124 * k)], "glass", (255, 188, 82), seg=6)
    for i in range(6):
        a = TAU * i / 6
        d = Vector((cos(a), 0, sin(a)))
        m.sweep([Vector(at(.232)) + d * .070 * k, Vector(at(.165)) + d * .078 * k, Vector(at(.098)) + d * .084 * k], .0062 * k * m.n(1, 1.3), "metalGold", GOLD,
                seg=m.n(6, 4), steps=2)
    if m.fine:
        for h, r in ((.140, .080), (.190, .075)):
            m.ring(at(h), r * k, .0030 * k, "metalGold", GOLD, seg=6)


def build_rig(m):
    mx = MAST[0]
    head = 2.02
    m.sweep([(mx, .03, 0), (mx - .004, 1.0, 0), (mx - .014, head, 0)], lambda t: .034 - .018 * t, "wood",
            lambda t: tone(mix(OAK, HONEY, t), 1 + .1 * noise.noise(Vector((t * 11, 0, 7)))), seg=m.n(14, 7), steps=m.n(14, 5))
    for y in (.27, .62, 1.50, 1.64) if m.fine else (.27, 1.58):
        r = .037 - .018 * y / head
        m.lathe((mx - .006 * y, y, 0), [(r, 0), (r + .004, .003), (r + .004, .030), (r, .033)], "metalIron" if y < 1 else "rope", IRON if y < 1 else HEMP, seg=m.n(14, 7))
    m.lathe((mx - .014, head - .012, 0), [(.018, 0), (.030, .010), (.030, .020), (.014, .030), (.022, .046), (.026, .062), (.014, .082), (.003, .108)],
            "metalGold", GOLD, seg=m.n(12, 6))

    # Canvas in seven cloths, sun-bleached at the head and stained at the foot; the hems are red.
    cloths = 7
    hues = [m.shade(CANVAS, .035) for _ in range(cloths)]
    us = sorted({round(c / cloths + d, 5) for c in range(cloths) for d in (([-.0035, .0035] if c else [0]) + [(k + 1) / 5 / cloths for k in range(4)] if m.fine else [0, .5 / cloths])} | {1.0})

    def C(u, v):
        p = sail(u, v)
        c = hues[min(cloths - 1, int(u * cloths))]
        c = mix(c, (198, 158, 104), .42 * smooth(.45, 0, v) + .14 * noise.noise(p * 4))
        if m.fine:
            near = abs(u * cloths - round(u * cloths))
            if near < .03 and 0 < round(u * cloths) < cloths:
                c = tone(c, .72)
        if v < .045 or v > .965:
            c = mix(c, RUST, .92)
        return c
    vs = m.n(30, 11)
    m.slab(lambda u, v: sail(u, v), 0, vs, .005, "cloth", C, us=us,
           wind=lambda u, v: .10 * sin(PI * u) * sin(PI * v) + .12 * u ** 4 * (1 - v))
    # Bolt rope all round, and the spar the sail hangs from.
    edge = [(k / 8, 0) for k in range(8)] + [(1, k / 6) for k in range(6)] + [(1 - k / 8, 1) for k in range(8)] + [(0, 1 - k / 6) for k in range(7)]
    m.sweep([sail(u, v, -.002) for u, v in edge], m.n(.0062, .010), "rope", HEMP, seg=m.n(6, 4), steps=m.n(96, 34),
            wind=lambda t: 0)
    a, b = sail(0, 1), sail(1, 1)
    way = (b - a).normalized()
    m.sweep([a - way * .075 - LEE * .004 + Vector((0, .014, 0)), a.lerp(b, .5) + Vector((0, .024, 0)) - LEE * .008, b + way * .085 + Vector((0, .014, 0)) - LEE * .004],
            lambda t: .021 - .011 * abs(2 * t - .8) ** 1.6, "wood", HONEY, seg=m.n(12, 6), steps=m.n(12, 5))
    for k in range(m.n(15, 6)):  # robands
        u = (k + .5) / m.n(15, 6)
        p = sail(u, .985) + Vector((0, .020, 0))
        m.ring(p, .0215 - .008 * abs(2 * u - .8) ** 1.6, m.n(.0036, .006), "rope", (232, 206, 150), axis=way, seg=m.n(10, 5))
    # The star, sewn on in red with a pale border, on either face.
    middle = (.50, .52)
    w, h = .235, .30

    def star(scale, pinch=.27, many=m.n(5, 2)):
        tips = []
        for i in range(8):
            r = scale * (1 if i % 2 == 0 else pinch)
            tips.append((cos(TAU * i / 8) * r, sin(TAU * i / 8) * r))
        out = []
        for i in range(8):
            for k in range(many):
                p, q = tips[i], tips[(i + 1) % 8]
                out.append((p[0] + (q[0] - p[0]) * k / many, p[1] + (q[1] - p[1]) * k / many))
        return out

    def lay(sign, high):
        base = 0.0 if sign > 0 else -.005
        return lambda x, y, d: sail(middle[0] - x * w, middle[1] + y * h, 0 + base * 1 + sign * (high + d))
    for sign in (1, -1):
        swell = lambda x, y: .10 * sin(PI * (middle[0] - x * w)) * sin(PI * (middle[1] + y * h))
        m.plate(star(1.13, .31), lay(sign, .0028), .0016, "cloth", (238, 196, 116), swell)
        m.plate(star(1), lay(sign, .0048), .0018, "cloth", RUST, swell)
        disc = [(cos(TAU * k / m.n(24, 10)) * .17, sin(TAU * k / m.n(24, 10)) * .17 * w / h * 1.32) for k in range(m.n(24, 10))]
        m.plate(disc, lay(sign, .0070), .0018, "cloth", (246, 206, 116), swell)
        # Two honest patches.
        for px, py, s, tint in ((.235, .30, .052, (214, 172, 116)), (.80, .72, .044, (150, 150, 128))) if m.fine else ():
            square = [(-1, -1), (0, -1.05), (1, -.9), (1.05, 0), (.95, 1), (0, .96), (-1.03, 1.02), (-.97, 0)]
            m.plate(square, lambda x, y, d: sail(px + x * s, py + y * s * 1.25, (0 if sign > 0 else -.005) + sign * (.0022 + d)), .0015, "cloth", tint)
            for k in range(20):
                e = k / 20 * 4
                q = [(-1 + 2 * (e % 1), -1), (1, -1 + 2 * (e % 1)), (1 - 2 * (e % 1), 1), (-1, 1 - 2 * (e % 1))][int(e)]
                p1 = sail(px + q[0] * s * .88, py + q[1] * s * 1.1, (0 if sign > 0 else -.005) + sign * .0045)
                p2 = sail(px + q[0] * s * 1.10, py + q[1] * s * 1.38, (0 if sign > 0 else -.005) + sign * .0032)
                m.sweep([p1, p2], .0016, "rope", UMBER, seg=4, steps=1)
    # Reef points in two rows.
    if m.fine:
        for v in (.17, .30):
            for sign in (1, -1):
                m.sweep([sail(u / 14, v, (0 if sign > 0 else -.005) + sign * .0035) for u in range(15)], .0026, "rope", (214, 182, 126), seg=5, steps=70)
            for k in range(13):
                u = (k + .8) / 13.6
                for sign in (1, -1):
                    p = sail(u, v, (0 if sign > 0 else -.005) + sign * .004)
                    m.sweep([p, p + LEE * sign * .008 + Vector((.004, -.030, 0)), p + LEE * sign * .004 + Vector((-.004, -.062, 0))], .0028, "rope", HEMP, seg=5, steps=4)

    # The jib, running down to the stem.
    stay = Vector((mx, 1.66, 0)), Vector((1.17, .905, 0))
    jh, jt, jc = stay[0].lerp(stay[1], .27) - Vector((0, .012, 0)), stay[0].lerp(stay[1], .965) - Vector((.012, .02, 0)), Vector((.60, .70, -.16))

    def jib(u, v):
        a = jt.lerp(jh, v)
        b = jc.lerp(jh, v)
        p = a.lerp(b, u)
        return p + Vector((.012 * sin(PI * u), .03 * sin(PI * u) * (1 - v), -.095 * sin(PI * u) * (1 - v) ** .8 * min(1, v * 4 + .35)))

    def JC(u, v):
        c = mix(m_jib, (198, 158, 104), .35 * smooth(.4, 0, v) + .12 * noise.noise(jib(u, v) * 5))
        return mix(c, RUST, .92) if v < .07 else mix(c, TEAL, .85) if .16 < v < .235 else c
    m_jib = tone(CANVAS, .98)
    m.slab(jib, m.n(12, 5), m.n(32, 14), .005, "cloth", JC, wind=lambda u, v: .10 * u * (1 - v))
    m.rope([jib(0, v / 6) for v in range(7)], .006, steps=m.n(12, 5))
    m.rope([jib(1, v / 6) for v in range(7)], .0045, steps=m.n(12, 5))
    for k in range(m.n(9, 4)):  # hanks
        f = .28 + .67 * k / m.n(8, 3)
        m.ring(stay[0].lerp(stay[1], f) - Vector((0, .003, 0)), .011, m.n(.0028, .005), "metalGold", GOLD, axis=stay[1] - stay[0], seg=m.n(10, 5))
    m.rope([jc, (.52, .54, -.24), rail(.42, -1, .02)], .0048)

    # Standing rigging: shrouds and ratlines to windward, a backstay to leeward, clear of the sail.
    hounds = Vector((mx - .008, 1.63, 0))
    feet = [rail(x, 1, .02, .020) for x in (.07, -.04, -.15)]
    for p in feet:
        q = p + (hounds - p) * .085
        m.rope([hounds, q], .0052, steps=2)
        for d in (p + Vector((0, .008, 0)), q):  # deadeyes
            m.lathe(d - Vector((0, 0, .008)), [(.010, 0), (.0185, .003), (.0185, .013), (.010, .016)], "wood", TAR, seg=m.n(12, 6), axis=(0, 0, 1))
        for dx in (-.007, 0, .007) if m.fine else (0,):
            m.rope([p + Vector((dx, .008, 0)), q + Vector((dx, 0, 0))], .0022, steps=1)
        m.bar(p + Vector((0, .006, .004)), p + Vector((0, -.095, .002)), .0055, .0035, "metalIron", IRON, up=(1, 0, 0))
    for k in range(m.n(13, 5)):
        f = .15 + .68 * k / m.n(12, 4)
        a, b, c = (p.lerp(hounds, f) for p in feet)
        m.rope([a, a.lerp(b, .5) - Vector((0, .003, 0)), b, b.lerp(c, .5) - Vector((0, .003, 0)), c], .0034, steps=m.n(8, 2))
    aft = rail(-.60, -1, .02)
    m.rope([hounds, aft], .0052, steps=2)
    m.rope([hounds + Vector((0, .02, 0)), (-.935, .52, .045)], .0052, steps=2)
    m.rope(list(stay), .0062, steps=2)  # forestay
    # Running rigging: halyard, tack, and the sheet with its block.
    yard = sail(.40, 1)
    m.rope([yard, (mx - .008, 1.86, 0)], .0062, steps=2)
    m.rope([(mx - .03, 1.86, .01), (mx - .035, 1.0, .026), (mx - .03, .32, .032)], .0048)
    m.rope([sail(0, 0), rail(.55, 1, .02, -.03)], .0055, steps=2)
    clew = sail(1, 0)
    block = clew.lerp(rail(-.38, -1, .03), .36)
    m.rope([clew, block], .0055, steps=1)
    m.lathe(block - Vector((0, .024, .011)), [(.010, 0), (.020, .004), (.020, .018), (.010, .022)], "wood", UMBER, seg=m.n(12, 6), axis=(0, 0, 1))
    m.rope([block - Vector((.004, .03, 0)), rail(-.40, -1, .03)], .0042, steps=2)
    m.rope([block - Vector((-.012, .03, 0)), rail(-.34, -1, .03)], .0042, steps=2)

    # A long swallow-tailed pennant.
    def flag(u, v):
        tail = .52 + .10 * abs(2 * v - 1) if u > .5 else .52
        x = mx - .022 - u * tail
        half = .074 * (1 - .52 * u)
        y = 1.955 - .075 * u ** 1.5 + (2 * v - 1) * half
        return Vector((x, y, .055 * sin(u * 6.6) * u ** .6 - .06 * u))
    for face in (0,):
        m.slab(flag, m.n(26, 9), m.n(8, 4), .004, "cloth",
               lambda u, v: GOLD if abs(2 * v - 1) > .80 or u < .035 else tone((206, 46, 28), 1 - .12 * u), wind=lambda u, v: u)
    if m.fine:
        # Cleats and pins along the rail.
        for side in (-1, 1):
            for x in (-.44, -.02, .50):
                p = rail(x, side, .034, -.012)
                m.bar(p - Vector((.026, 0, 0)), p + Vector((.026, 0, 0)), .0055, .0055, "metalIron", IRON)
                m.box(p - Vector((0, .008, 0)), (.018, .014, .012), "metalIron", IRON)
    # The great lantern.
    m.ring((1.41, .764, 0), .016, .0042, "metalIron", IRON, axis=(1, 0, 0))
    lantern(m, (1.41, .752, 0), m.n(1.12, 1.4))


def whole(name, fine):
    m = Model(name, fine)
    build_hull(m)
    build_inside(m)
    build_cabin(m)
    build_rig(m)
    return m


def fittings():
    """What the shipyard adds to her, each its own mesh."""
    guns = Model("skiffGuns")
    for x in (-.30, .02, .33):
        for side in (-1, 1):
            p = rail(x, side, .03)
            guns.bar(p, p + Vector((0, .045, 0)), .010, .010, "metalIron", IRON)
            guns.lathe(p + Vector((0, .066, -side * .075)), [(.008, -.012), (.013, -.006), (.010, 0), (.026, .006), (.028, .030), (.023, .038), (.020, .13), (.026, .140), (.026, .155), (.013, .156), (.013, .12)],
                       "metalIron", tone(IRON, .9), seg=14, axis=(0, .06, side))
            for h in (.034, .084):
                guns.ring(p + Vector((0, .066 + .06 * h, side * (h - .075))), .0255, .0032, "metalGold", GOLD, axis=(0, .06, side))
    harpoon = Model("skiffHarpoon")
    b = Vector((.90, .53, 0))
    harpoon.lathe(b - Vector((0, .05, 0)), [(.040, 0), (.034, .012), (.018, .022), (.016, .085), (.026, .09), (.026, .10)], "metalIron", IRON, seg=14)
    harpoon.bar(b + Vector((-.15, .058, 0)), b + Vector((.13, .092, 0)), .017, .015, "wood", UMBER)
    harpoon.sweep([b + Vector((.035, .083, -.17)), b + Vector((.095, .093, -.09)), b + Vector((.115, .096, 0)), b + Vector((.095, .093, .09)), b + Vector((.035, .083, .17))],
                  lambda t: .006 + .008 * (1 - abs(2 * t - 1)), "metalIron", IRON, seg=8)
    for side in (-1, 1):
        harpoon.rope([b + Vector((.035, .083, side * .17)), b + Vector((-.10, .080, 0))], .003, steps=1)
    harpoon.sweep([b + Vector((-.12, .082, 0)), b + Vector((.22, .124, 0))], .006, "wood", PALE, seg=8, steps=1)
    harpoon.lathe(b + Vector((.215, .1235, 0)), [(.007, 0), (.024, -.012), (.018, .012), (.001, .075)], "metalIron", (170, 182, 190), seg=4, axis=(1, .123, 0))
    plates = Model("skiffPlates")
    for side in (-1, 1):
        for k in range(6):
            a, z = .17 + .105 * k, .17 + .105 * (k + 1) - .006
            plates.slab(lambda u, v: hull(a + (z - a) * u, .625 + .175 * v, side, .038), 4, 4, .010, "metalIron", plates.shade((150, 162, 168), .08),
                        normal=lambda u, v: out_of(a + (z - a) * u, .7, side))
            for t in (a + .010, z - .010):
                for s in (.640, .712, .785):
                    p, q = hull(t, s, side, .037), hull(t, s, side, .06)
                    plates.lathe(p, [(.0085, 0), (.0070, .005), (.0025, .008)], "metalGold", GOLD, seg=6, axis=q - p)
    banner = Model("skiffBanner")
    foot, tip = Vector((-.86, .50, -.13)), Vector((-1.02, 1.12, -.15))
    banner.sweep([foot, tip], .0085, "wood", HONEY, seg=8, steps=2)
    banner.lathe(tip, [(.009, 0), (.016, .008), (.016, .018), (.002, .042)], "metalGold", GOLD, seg=8, axis=tip - foot)

    def B(u, v):
        p = tip.lerp(foot, .03 + .36 * v)
        return p + Vector((-.36 * u + .05 * u * (1 - abs(2 * v - 1)) * smooth(.6, 1, u), -.05 * u * u, .04 * sin(u * 5.8 + v) * u))
    # (White: the page gives it the banner's own colour.)
    banner.slab(B, 18, 6, .004, "clothBanner", lambda u, v: (255, 255, 255) if .1 < v < .9 else (150, 150, 150), wind=lambda u, v: u)
    silks = Model("skiffSilks")

    def S(u, v):
        return Vector((MAST[0] - .024 - .74 * u, 1.845 - .10 * u ** 1.4 + (2 * v - 1) * .030 * (1 - .7 * u), .07 * sin(u * 8.5) * u ** .6 + .05 * u))
    silks.slab(S, 30, 4, .004, "cloth", lambda u, v: GOLD if abs(2 * v - 1) > .8 else (86, 178, 176), wind=lambda u, v: u)
    shield = Model("skiffShield")
    shield.lathe((0, 0, 0), [(.052, 0), (.054, .004), (.050, .010), (.030, .016), (.018, .018)], "paint", (255, 255, 255), seg=20, axis=(0, 0, 1))
    shield.ring((0, 0, .006), .052, .0055, "metalGold", GOLD, axis=(0, 0, 1))
    shield.lathe((0, 0, .014), [(.018, 0), (.016, .008), (.008, .014), (.002, .016)], "metalGold", GOLD, seg=12, axis=(0, 0, 1))
    foam = Model("skiffFoam")
    # Her outline at the waterline, and outward from it. The colour's red channel says how far out, the wind how far aft.
    line = []
    for k in range(49):
        t = k / 48
        s = 0.0
        while s < 1 and hull(t, s).y < 0:
            s += .01
        line.append(hull(t, s))
    loop = line + [Vector((p.x, p.y, -p.z)) for p in line[::-1]]
    n = len(loop)
    co, faces, uvs = [], [], []
    for k, p in enumerate(loop):
        way = loop[(k + 1) % n] - loop[k - 1]
        out = Vector((-way.z, 0, way.x))
        if out.dot(p - Vector((.0, 0, 0))) < 0:
            out = -out
        out = (out.normalized() + Vector((-.25, 0, 0))).normalized()
        for r in range(4):
            co.append(Vector((p.x, .004, p.z)) + out * (-.03 + .33 * r / 3))
    for k in range(n):
        for r in range(3):
            j = (k + 1) % n
            faces.append([k * 4 + r, j * 4 + r, j * 4 + r + 1, k * 4 + r + 1])
            uvs.append([(k / 9, r / 3), ((k + 1) / 9, r / 3), ((k + 1) / 9, (r + 1) / 3), (k / 9, (r + 1) / 3)])
    foam.rng = type("still", (), {"random": staticmethod(lambda: 0.0)})
    foam.add(co, faces, "cloth", (255, 255, 255), uvs)
    return [guns, harpoon, plates, silks, banner, shield, foam]


# ------------------------------------------------------------------ into Blender

_mats = {}


def material(name):
    if name not in _mats:
        rough, metal, glow = MATERIALS[name.replace("Banner", "")]
        full = name + (f"__g{round(glow * 100):03d}" if glow else "")
        mat = bpy.data.materials.new(full)
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        bsdf = nodes.get("Principled BSDF")
        paint = nodes.new("ShaderNodeVertexColor")
        paint.layer_name = "Color"
        links.new(paint.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        if glow:
            links.new(paint.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = glow * 3
        _mats[name] = mat
    return _mats[name]


def directions(n):
    """n directions over a hemisphere about +z, more of them near its top."""
    out = []
    for i in range(n):
        z = math.sqrt(1 - (i + .5) / n)
        r = math.sqrt(1 - z * z)
        a = i * 2.399963
        out.append((cos(a) * r, sin(a) * r, z))
    return out


def shut_in(mesh, cloth, rays=8 if QUICK else 40, reach=.34):
    """How open each corner is to the sky and sea about it, 0 to 1. Cloth lets some light through."""
    co = [v.co.copy() for v in mesh.vertices]
    tree = BVHTree.FromPolygons(co, [tuple(p.vertices) for p in mesh.polygons], epsilon=0.0)
    dirs = directions(rays)
    done, out = {}, []
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            n = mesh.corner_normals[li].vector
            key = (vi, round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if key not in done:
                a = Vector((1, 0, 0)) if abs(n.x) < .7 else Vector((0, 1, 0))
                s = n.cross(a).normalized()
                t = n.cross(s)
                # From just inside the face, so a plank's own edge is not lost in its neighbour.
                start = co[vi].lerp(poly.center, .04) + n * .0035
                shut = 0.0
                for x, y, z in dirs:
                    _, _, face, d = tree.ray_cast(start, s * x + t * y + n * z, reach)
                    if face is not None:
                        shut += (1 - d / reach) ** .7 * (.4 if cloth[face] else 1)
                done[key] = 1 - shut / rays
            out.append(done[key])
    return out


def measure(m):
    lo = [min(p[i] for p in m.co) for i in range(3)]
    hi = [max(p[i] for p in m.co) for i in range(3)]
    tris = sum(len(f[0]) - 2 for f in m.faces)
    print(f"{m.name}: {tris} triangles, x {lo[0]:.2f}..{hi[0]:.2f}, y {lo[1]:.3f}..{hi[1]:.2f}, z {lo[2]:.2f}..{hi[2]:.2f}")
    # (tests/figures.test.js holds the map's model to these.)
    assert lo[1] > -.2 and hi[1] < 2.4 and lo[0] > -1.6 and hi[0] < 1.9 and max(-lo[2], hi[2]) < .87, m.name


def finish(m):
    mesh = bpy.data.meshes.new(m.name)
    mesh.from_pydata([(p.x, -p.z, p.y) for p in m.co], [], [f[0] for f in m.faces])
    names = sorted({f[1] for f in m.faces})
    for n in names:
        mesh.materials.append(material(n))
    mesh.polygons.foreach_set("material_index", [names.index(f[1]) for f in m.faces])
    mesh.polygons.foreach_set("use_smooth", [True] * len(m.faces))
    mesh.update()
    mesh.set_sharp_from_angle(angle=math.radians(38))
    open_ = shut_in(mesh, [f[1].startswith("cloth") for f in m.faces])
    colour = mesh.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
    grain = mesh.uv_layers.new(name="Grain")
    wind = mesh.uv_layers.new(name="Wind")
    li = 0
    for idx, mat, uv in m.faces:
        glow = mat.startswith("glass")
        for k, vi in enumerate(idx):
            o = 1 if glow else .20 + .80 * open_[li] ** 1.25
            r, g, b = m.col[vi]
            # Shade is warm: light that reaches a corner has come off wood.
            colour.data[li].color = (r * o ** .88, g * o, b * o ** 1.08, 1)
            grain.data[li].uv = uv[k]
            wind.data[li].uv = (m.wind[vi], open_[li])
            li += 1
    mesh.color_attributes.active_color = colour
    obj = bpy.data.objects.new(m.name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    models = [whole("skiff", True), whole("skiffMap", False), *fittings()]
    for m in models:
        measure(m)
    for m in models:
        finish(m)
    bpy.ops.export_scene.gltf(filepath=RAW, export_format="GLB", export_yup=True, export_normals=True, export_texcoords=True,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_animations=False, export_apply=False)
    for i, obj in enumerate(bpy.context.scene.objects):
        obj.location.y = i * 2.4
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)
    subprocess.run(["node", os.path.join(ROOT, "tools", "pack-figures.mjs"), RAW, PACKED], check=True)


main()
