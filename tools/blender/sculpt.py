"""
A small sculpting kit for creatures that have no sculpted source: build_models.py's country
creatures (country_creatures.py) are made with it, in the same terms as the baked ones (flat-coloured
triangles in several poses on the same vertices: build_models.py build_baked).

  Clay        soft shapes (ellipsoids, tapered limbs) run together into one skin, roughened, and cut
              down to a few thousand flat triangles: what makes a body read as carved rather than
              as a pile of solids. Each shape carries a colour and the bone it hangs from.
  Creature    the model: clay and hard parts (a ModelBuilder's tubes, boxes, crystals) hung from a
              small skeleton, and the skeleton's poses, each of which becomes a shape key.
  Donor       the same for a creature made from a baked one (the wolf, the bear, the skeleton): its
              triangles and its poses are kept, and hard parts are fixed to places on it and
              carried by them (the best rigid move of the vertices round the place, in each pose).

Everything is in Everwake space: x forward, y up, z to the creature's right, feet at y = 0.

A skeleton is `{ bone: (parent, pivot) }`. A pose is a set of dials:
  '<bone>': (x, y, z)        the bone turned about its pivot, in degrees (z above 0: the nose rises;
                             y above 0: turned to its left; x above 0: rolled to its right);
  'move:<bone>': (x, y, z)   the bone moved;
  'at:<limb>': (x, y, z)     a limb's end moved from where it would be;
  'free:<limb>': 0..1        how far a foot is off the ground (a foot otherwise stays where it stood);
  'pole:<limb>': (x, y, z)   the elbow or knee drawn that way;
  'aim:<bone>', 'edge:<bone>': (x, y, z)
                             the way a thing held points, and its edge (`held`: a sword: it goes where it
                             is told, and the hands go to it).
A station called `base` is how the model is built to stand, if it is not as its parts were laid out:
every other station starts from its dials.
Between two poses every dial goes a share of the way (`Creature.between`), so a limb swings in an arc.
"""
import json
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

TAU = math.pi * 2.0
BAKED_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "baked")


# ---------------------------------------------------------------- sums

def ev(x, y, z):
    """Everwake (x, y up, z front) -> Blender, as build_models.py has it."""
    return Vector((x, -z, y))


def rot(x=0.0, y=0.0, z=0.0):
    """A turn about x, then z, then y (degrees), as a 3x3 array."""
    rx, ry, rz = (math.radians(a) for a in (x, y, z))
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    mx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    my = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    mz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return my @ mz @ mx


def rigid(r, pivot, to):
    """The 4x4 that turns by `r` and takes `pivot` to `to`."""
    m = np.eye(4)
    m[:3, :3] = r
    m[:3, 3] = np.asarray(to, float) - r @ np.asarray(pivot, float)
    return m


def apply(m, p):
    p = np.asarray(p, float)
    return p @ m[:3, :3].T + m[:3, 3]


def unit(v):
    v = np.asarray(v, float)
    n = np.linalg.norm(v)
    return v / n if n > 1e-9 else v


def blend_turn(a, b, t):
    """From one turn to another (3x3), `t` of the way."""
    qa = Matrix(a.tolist()).to_quaternion()
    qb = Matrix(b.tolist()).to_quaternion()
    return np.array(qa.slerp(qb, t).to_matrix())


def basis(d, p):
    """Axes: along `d`, and towards `p` square to it."""
    d, p = unit(d), np.asarray(p, float)
    s = unit(p - d * (p @ d))
    return np.stack([d, s, np.cross(d, s)], axis=1)


def noise3(p, freq, seed=0):
    """Smooth noise about -1..1 at points `p` (n, 3)."""
    q = p * freq + seed * 17.31
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = np.zeros(len(p))
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = (i[:, 0] + dx) * 374761393 + (i[:, 1] + dy) * 668265263 + (i[:, 2] + dz) * 1274126177 + seed * 69069
                h = (h ^ (h >> 13)) * 1103515245
                v = ((h ^ (h >> 16)) & 0xFFFF) / 32767.5 - 1.0
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out += v * w
    return out


class Dice:
    """Repeatable chance, so that the pack is the same every time it is built."""

    def __init__(self, seed):
        self.r = np.random.RandomState(seed)

    def __call__(self, lo=0.0, hi=1.0):
        return float(self.r.uniform(lo, hi))


def spots(skin, want, apart, where):
    """Places on a skin (a Clay's or a Donor's), about `apart` from each other, at most `want`: (place, the way the skin faces), of the faces `where(mid, normal)` picks."""
    dice = np.random.RandomState(7)
    pick = np.nonzero(where(skin.mid, skin.normal))[0]
    dice.shuffle(pick)
    out = []
    for i in pick:
        if len(out) >= want:
            break
        if all(np.linalg.norm(skin.mid[i] - p) > apart for p, _n in out):
            out.append((skin.mid[i], skin.normal[i]))
    return out


# ---------------------------------------------------------------- clay

class Clay:
    """Soft shapes run together into one skin."""

    def __init__(self, creature, soft=0.03):
        self.creature = creature
        self.soft = soft
        self.shapes = []

    def _add(self, fn, lo, hi, colour, bone, soft, cut):
        self.shapes.append({"fn": fn, "lo": np.asarray(lo, float), "hi": np.asarray(hi, float), "colour": colour, "bone": bone, "soft": self.soft if soft is None else soft, "cut": cut})
        return self

    def ball(self, at, radii, colour, bone, turn=(0, 0, 0), soft=None, cut=False):
        """An ellipsoid."""
        c = np.asarray(at, float)
        r = np.asarray(radii if hasattr(radii, "__len__") else (radii,) * 3, float)
        back = rot(*turn)      # (points times the turn: the turn undone)

        def fn(p):
            q = (p - c) @ back
            k0 = np.linalg.norm(q / r, axis=1)
            k1 = np.linalg.norm(q / (r * r), axis=1)
            return np.where(k1 > 1e-9, k0 * (k0 - 1.0) / np.maximum(k1, 1e-9), -r.min())
        big = r.max()
        return self._add(fn, c - big, c + big, colour, bone, soft, cut)

    def limb(self, a, b, ra, rb, colour, bone, soft=None, cut=False):
        """A tapered limb with round ends."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        ab = b - a
        n = float(ab @ ab)

        def fn(p):
            t = np.clip((p - a) @ ab / n, 0, 1)
            return np.linalg.norm(p - a - t[:, None] * ab, axis=1) - (ra + (rb - ra) * t)
        big = max(ra, rb)
        return self._add(fn, np.minimum(a, b) - big, np.maximum(a, b) + big, colour, bone, soft, cut)

    def chain(self, points, colour, bones, soft=None):
        """Limbs end to end: points (x, y, z, radius); `bones` one name, or one for each limb."""
        for i in range(len(points) - 1):
            p, q = points[i], points[i + 1]
            self.limb(p[:3], q[:3], p[3], q[3], colour, bones if isinstance(bones, str) else bones[i], soft)
        return self

    def block(self, at, size, colour, bone, turn=(0, 0, 0), round_=0.01, soft=None, cut=False):
        """A box with rounded edges (full sizes)."""
        c = np.asarray(at, float)
        h = np.asarray(size, float) / 2 - round_
        back = rot(*turn)

        def fn(p):
            q = np.abs((p - c) @ back) - h
            return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(axis=1), 0) - round_
        big = np.linalg.norm(h) + round_
        return self._add(fn, c - big, c + big, colour, bone, soft, cut)

    def field(self, p):
        """How far each point is from the skin (below 0: inside), before it is roughened."""
        d = np.full(len(p), 1e3)
        for s in self.shapes:
            e = s["fn"](p)
            k = max(s["soft"], 1e-6)
            if s["cut"]:
                h = np.maximum(k - np.abs(d + e), 0) / k
                d = np.maximum(d, -e) + h * h * k / 4
            else:
                h = np.maximum(k - np.abs(d - e), 0) / k
                d = np.minimum(d, e) - h * h * k / 4
        return d

    def set(self, tris, step=0.011, rough=(), paint=None, fine=None, floor=None, blend=0.018):
        """
        Make the skin and give it to the creature. `tris`: about how many; `rough`: (how deep, how close,
        stretch of y) noises; `paint(points, normals, colours)`: the faces' colours put right, as a list of names;
        `fine(points)`: 0..1, where the triangles are kept (a face); `floor`: nothing below this height;
        `blend`: how gradually one bone's hold gives way to the next.
        """
        import openvdb as vdb
        solid = [s for s in self.shapes if not s["cut"]]
        lo = np.min([s["lo"] for s in solid], axis=0) - step * 4
        hi = np.max([s["hi"] for s in solid], axis=0) + step * 4
        n = np.ceil((hi - lo) / step).astype(int) + 1
        axes = [lo[i] + np.arange(n[i]) * step for i in range(3)]
        p = np.stack(np.meshgrid(*axes, indexing="ij"), axis=-1).reshape(-1, 3)
        d = self.field(p)
        near = np.abs(d) < step * 4 + sum(r[0] for r in rough)
        for j, r in enumerate(rough):
            q = p[near] * np.array([1.0, r[2] if len(r) > 2 else 1.0, 1.0])
            d[near] += r[0] * noise3(q, r[1], 3 + j)
        if floor is not None:
            d = np.maximum(d, floor - p[:, 1])
        grid = vdb.FloatGrid(1.0)
        grid.copyFromArray(np.clip(d, -step * 3, step * 3).reshape(n).astype(np.float32))
        pts, tri, quad = grid.convertToPolygons(isovalue=0.0)
        pts = pts * step + lo
        me = bpy.data.meshes.new("clay")
        me.from_pydata([tuple(v) for v in pts], [], [tuple(int(i) for i in f) for f in (*tri, *quad)])
        obj = bpy.data.objects.new("clay", me)
        bpy.context.scene.collection.objects.link(obj)
        obj.modifiers.new("t", "TRIANGULATE")
        mod = obj.modifiers.new("d", "DECIMATE")
        have = len(tri) + 2 * len(quad)
        mod.ratio = min(1.0, tris / max(1, have))
        if fine is not None:
            group = obj.vertex_groups.new(name="fine")
            for i, w in enumerate(fine(np.asarray(pts, float))):
                group.add([i], float(1.0 - 0.85 * w), "REPLACE")
            mod.vertex_group = "fine"
            mod.vertex_group_factor = 1.0
        got = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        verts = np.array([v.co[:] for v in got.vertices])
        faces = [tuple(f.vertices) for f in got.polygons]
        bpy.data.objects.remove(obj)
        bpy.data.meshes.remove(me)
        bpy.data.meshes.remove(got)

        # The way round of the faces: outward, as the field has it.
        a, b, c = (verts[[f[i] for f in faces]] for i in range(3))
        normal = np.cross(b - a, c - a)
        normal /= np.maximum(np.linalg.norm(normal, axis=1), 1e-12)[:, None]
        mid = (a + b + c) / 3
        out = self.field(mid + normal * step) - self.field(mid - normal * step)
        if np.median(out) < 0:
            faces = [f[::-1] for f in faces]
            normal = -normal

        # Each face the colour of the shape nearest it; each vertex held by the bones of the shapes near it.
        face_d = np.stack([s["fn"](mid) for s in solid])
        colours = [solid[i]["colour"] for i in np.argmin(face_d, axis=0)]
        if paint:
            colours = paint(mid, normal, colours)
        vert_d = np.stack([s["fn"](verts) for s in solid])
        near = np.exp(-(vert_d - vert_d.min(axis=0)) / blend)
        weights = []
        for i in range(len(verts)):
            w = {}
            for s, k in zip(solid, near[:, i]):
                if k > 0.03:
                    w[s["bone"]] = w.get(s["bone"], 0.0) + float(k) ** 2
            weights.append(w)
        self.creature.mesh(verts, faces, colours, weights)
        # What `spots` finds places on: the skin, and who holds it there.
        self.mid, self.normal, self.verts, self.weights = mid, normal, verts, weights
        return self

    def holds(self, at):
        """Who holds the skin nearest `at` (`{ bone: share }`), for a part fixed there."""
        near = self.weights[int(np.argmin(np.linalg.norm(self.verts - np.asarray(at, float), axis=1)))]
        return lambda _p: near


# ---------------------------------------------------------------- the creature

class Creature:
    """`m`: the ModelBuilder it goes into; `colours`: `{ name: material }`; `bones`: `{ bone: (parent, pivot) }`, parents first."""

    def __init__(self, m, colours, bones=None):
        self.m = m
        self.colours = colours
        self.bones = bones or {"root": (None, (0, 0, 0))}
        self.limbs = {}
        self.grips = {}        # limb: (the thing held, where on it, whether the hand turns with it)
        self.aims = {}         # thing held: its (way, edge) as laid out
        self.weights = []      # for each vertex of the model, { bone: share }
        self.frames = {}       # for each pose, { bone: 4x4 }
        self.stations = {}
        self.m.bm.verts.ensure_lookup_table()

    # ---- shapes
    def clay(self, soft=0.03):
        return Clay(self, soft)

    def mesh(self, verts, faces, colours, weights):
        """Triangles of one's own: `colours` a name for each face, `weights` one for each vertex."""
        self.hold("root")
        made = [self.m.bm.verts.new(ev(*v)) for v in verts]
        for f, c in zip(faces, colours):
            try:
                face = self.m.bm.faces.new([made[i] for i in f])
            except ValueError:
                continue
            face.material_index = self.m.mat_slot(self.colours[c])
            face.smooth = False
        self.weights.extend(weights)

    def hold(self, bone):
        """Hang every part added to the model since the last call from `bone` (a name, or a function of a vertex's place giving `{ bone: share }`)."""
        verts = self.m.bm.verts
        verts.ensure_lookup_table()
        for i in range(len(self.weights), len(verts)):
            co = verts[i].co
            self.weights.append({bone: 1.0} if isinstance(bone, str) else bone(np.array((co.x, co.z, -co.y))))

    def lock(self, at, way, length, width, colour, out=(0, 1, 0), curl=0.25, thick=0.45):
        """A lock of fur, a leaf or a blade of grass: flat, pointed, set at `at`, lying along `way` and curling towards `out`."""
        at, way = np.asarray(at, float), unit(way)
        side = unit(np.cross(way, np.asarray(out, float) + 1e-5))
        face = np.cross(side, way)
        rings = []
        for t, w in ((0.0, 0.55), (0.45, 1.0)):
            c = at + way * length * t + face * curl * length * t * t
            rings.append([tuple(c + side * width / 2 * w), tuple(c + face * width / 2 * w * thick), tuple(c - side * width / 2 * w), tuple(c - face * width / 2 * w * thick)])
        tip = at + way * length + face * curl * length
        verts = [self.m.bm.verts.new(ev(*p)) for r in rings for p in r] + [self.m.bm.verts.new(ev(*tip))]
        faces = [self.m.bm.faces.new((verts[i], verts[(i + 1) % 4], verts[4 + (i + 1) % 4], verts[4 + i])) for i in range(4)]
        faces += [self.m.bm.faces.new((verts[4 + i], verts[4 + (i + 1) % 4], verts[8])) for i in range(4)]
        faces.append(self.m.bm.faces.new(verts[3::-1]))
        bmesh.ops.recalc_face_normals(self.m.bm, faces=faces)
        self.m._assign_mat(faces, self.colours[colour])

    def leaf(self, at, way, length, width, colour, face=(0, 1, 0)):
        """A small flat leaf or mote: eight triangles."""
        at, way = np.asarray(at, float), unit(way)
        side = unit(np.cross(way, np.asarray(face, float) + 1e-5))
        up = np.cross(side, way)
        mid = at + way * length * 0.45
        p = [at, mid + side * width / 2, mid + up * width * 0.14, mid - side * width / 2, mid - up * width * 0.14, at + way * length]
        v = [self.m.bm.verts.new(ev(*q)) for q in p]
        faces = []
        for i in range(4):
            a, b = v[1 + i], v[1 + (i + 1) % 4]
            faces += [self.m.bm.faces.new((v[0], b, a)), self.m.bm.faces.new((v[5], a, b))]
        bmesh.ops.recalc_face_normals(self.m.bm, faces=faces)
        self.m._assign_mat(faces, self.colours[colour])

    def shard(self, at, way, length, radius, colour, sides=5):
        """A crystal of ice or stone."""
        self.m.crystal(tuple(at), tuple(way), length, radius, sides, self.colours[colour])

    # ---- poses
    def limb(self, name, upper, lower, end, pole, plant=True):
        """A limb of three bones that reaches: `pole` is the way its knee or elbow points; `plant`: a foot, which stays where it stands."""
        self.limbs[name] = (upper, lower, end, unit(pole), plant)

    def held(self, bone, way, edge):
        """A bone that is a thing held: aimed (`aim:`, `edge:`) rather than turned."""
        self.aims[bone] = (unit(way), unit(edge))

    def grip(self, limb, bone, at, turns=False):
        """A hand that keeps hold of `bone` at `at` (as laid out), whatever the pose."""
        self.grips[limb] = (bone, np.asarray(at, float), turns)

    def pivot(self, bone):
        return np.asarray(self.bones[bone][1], float)

    def stand(self, dials):
        """Every bone's place, as the dials have it."""
        at = {}
        limb_of = {b: name for name, (u, l, e, _p, _pl) in self.limbs.items() for b in (u, l, e)}
        done = set()
        for bone, (parent, pivot) in self.bones.items():
            if bone in at:
                continue
            base = at[parent] if parent else np.eye(4)
            if bone in limb_of and limb_of[bone] not in done:
                name = limb_of[bone]
                done.add(name)
                self._reach(name, base, at, dials)
                continue
            turn = rot(*dials.get(bone, (0, 0, 0)))
            if f"aim:{bone}" in dials:
                way, edge = self.aims[bone]
                turn = basis(dials[f"aim:{bone}"], dials.get(f"edge:{bone}", edge)) @ basis(way, edge).T
            move = np.asarray(dials.get(f"move:{bone}", (0, 0, 0)), float)
            here = np.eye(4)
            here[:3, :3] = turn
            here[:3, 3] = np.asarray(pivot, float) - turn @ np.asarray(pivot, float) + move
            at[bone] = base @ here
        return at

    def _reach(self, name, base, at, dials):
        upper, lower, end, pole, plant = self.limbs[name]
        hip0, knee0, foot0 = self.pivot(upper), self.pivot(lower), self.pivot(end)
        hip = apply(base, hip0)
        carried = apply(base, foot0)
        free = dials.get(f"free:{name}", 0.0) if plant else 1.0
        want = foot0 + (carried - foot0) * free + np.asarray(dials.get(f"at:{name}", (0, 0, 0)), float)
        hold = self.grips.get(name)
        if hold:
            want = want + (apply(at[hold[0]], hold[1]) - want) * dials.get(f"grip:{name}", 1.0)
        l1, l2 = np.linalg.norm(knee0 - hip0), np.linalg.norm(foot0 - knee0)
        way = want - hip
        self.short = max(getattr(self, "short", 0.0), np.linalg.norm(way) - l1 - l2)
        far = min(np.linalg.norm(way), (l1 + l2) * 0.9985)
        far = max(far, abs(l1 - l2) * 1.02 + 1e-4)
        way = unit(way)
        foot = hip + way * far
        bend = unit(base[:3, :3] @ pole + np.asarray(dials.get(f"pole:{name}", (0, 0, 0)), float))
        side = unit(bend - way * (bend @ way))
        along = (l1 * l1 - l2 * l2 + far * far) / (2 * far)
        knee = hip + way * along + side * math.sqrt(max(0.0, l1 * l1 - along * along))

        r1 = basis(knee - hip, bend) @ basis(knee0 - hip0, pole).T
        r2 = basis(foot - knee, bend) @ basis(foot0 - knee0, pole).T
        at[upper] = rigid(r1, hip0, hip)
        at[lower] = rigid(r2, knee0, knee)
        own = rot(*dials.get(end, (0, 0, 0)))
        turn = blend_turn(np.eye(3), r2, free) @ own if plant else r2 @ own
        if hold and hold[2]:
            turn = blend_turn(turn, at[hold[0]][:3, :3] @ own, dials.get(f"grip:{name}", 1.0))
        at[end] = rigid(turn, foot0, foot)

    def station(self, name, dials):
        self.stations[name] = dials
        return self

    @staticmethod
    def between(a, b, t):
        out = {}
        for k in {**a, **b}:
            x, y = a.get(k), b.get(k)
            zero = 0.0 if not hasattr(x if x is not None else y, "__len__") else (0.0,) * 3
            x, y = zero if x is None else x, zero if y is None else y
            out[k] = x + (y - x) * t if not hasattr(x, "__len__") else tuple(i + (j - i) * t for i, j in zip(x, y))
        return out

    def poses(self, names):
        """`names`: (pose, from which station, to which, how far); `idle` is the model as it stands."""
        base = self.stations.get("base", {})
        at = {name: {**base, **dials} for name, dials in self.stations.items()}
        at["idle"] = base
        for pose, a, b, t in names:
            self.short = 0.0
            self.frames[pose] = self.stand(self.between(at[a], at[b], t))
            if self.short > 0.012:
                print(f"    {self.m.name} {pose}: a limb falls short by {self.short:.3f}")
        if base:
            self.frames["base"] = self.stand(base)

    def finish(self):
        """Give the model its poses (ModelBuilder.build_object makes them its shape keys)."""
        self.hold("root")
        rest = np.array([(v.co.x, v.co.z, -v.co.y) for v in self.m.bm.verts])
        self.m.poses = {}
        names = {b for w in self.weights for b in w}
        share = {b: np.array([w.get(b, 0.0) for w in self.weights]) for b in names}
        for pose, at in self.frames.items():
            out = np.zeros_like(rest)
            total = np.zeros(len(rest))
            for bone, mat in at.items():
                if bone in share:
                    w = share[bone]
                    on = w > 0
                    out[on] += apply(mat, rest[on]) * w[on, None]
                    total += w
            out /= np.maximum(total, 1e-9)[:, None]
            # Nothing goes under the ground: the game draws what is hidden there as a pale shape over it. What would
            # sink in (a claw brought down, the mud the Mirelurk sits in) is laid on it instead, what stood higher still a little higher.
            if out[:, 1].min() < -0.03:
                print(f"    {self.m.name} {pose}: {-out[:, 1].min():.3f} under the ground, laid flat")
            out[:, 1] = np.maximum(out[:, 1], np.minimum(rest[:, 1], 0.012 + 0.25 * np.clip(rest[:, 1], 0, 0.08)))
            self.m.poses[pose] = [ev(*v) for v in out]
        base = self.m.poses.pop("base", None)
        if base:
            for v, co in zip(self.m.bm.verts, base):
                v.co = co


def baked(name):
    """A baked model's (places, poses, triangles, each triangle's colour)."""
    with open(os.path.join(BAKED_DIR, f"{name}.json"), encoding="utf-8") as fh:
        data = json.load(fh)
    tris = np.array([t[:3] for t in data["tris"]])
    rgb = np.array([data["palette"][t[3]]["rgb"] for t in data["tris"]], float)
    return np.array(data["verts"], float), {k: np.array(v, float) for k, v in data["poses"].items()}, tris, rgb


def faces_of(verts, tris):
    """Each triangle's middle and the way it faces."""
    a, b, c = (verts[tris[:, i]] for i in range(3))
    normal = np.cross(b - a, c - a)
    return (a + b + c) / 3, normal / np.maximum(np.linalg.norm(normal, axis=1), 1e-12)[:, None]


class Donor(Creature):
    """A creature made from a baked one: `name` its file; `recolour(points, normals, rgbs)` names a colour for each face; `keep(points)`: which faces to keep; `leave`: poses it has no use for."""

    def __init__(self, m, colours, name, recolour, keep=None, leave=()):
        super().__init__(m, colours)
        self.base, poses, tris, rgb = baked(name)
        self.base_poses = {pose: at for pose, at in poses.items() if pose not in leave}
        mid, normal = faces_of(self.base, tris)
        names = recolour(mid, normal, rgb)
        kept = np.ones(len(tris), bool) if keep is None else keep(mid, rgb)
        used = sorted({int(i) for t in tris[kept] for i in t})
        self.taken = np.array(used)
        made = {i: m.bm.verts.new(ev(*self.base[i])) for i in used}
        for t, n, k in zip(tris, names, kept):
            if not k:
                continue
            try:
                face = m.bm.faces.new([made[int(i)] for i in t])
            except ValueError:
                continue
            face.material_index = m.mat_slot(colours[n])
            face.smooth = False
        self.weights = [{"donor": 1.0} for _ in used]
        self.frames = {pose: {} for pose in self.base_poses}
        self.places = {}
        self.mid, self.normal = mid[kept], normal[kept]

    def place(self, name, at, radius):
        """A bone: the skin round `at`, and the way it moves in each pose."""
        at = np.asarray(at, float)
        d = np.linalg.norm(self.base - at, axis=1)
        pick = d < radius
        if pick.sum() < 6:
            pick = np.argsort(d)[:8]
        p = self.base[pick]
        for pose, verts in self.base_poses.items():
            q = verts[pick]
            cp, cq = p.mean(axis=0), q.mean(axis=0)
            u, _s, vt = np.linalg.svd((p - cp).T @ (q - cq))
            sign = np.diag([1, 1, np.sign(np.linalg.det(vt.T @ u.T))])
            r = vt.T @ sign @ u.T
            self.frames[pose][name] = rigid(r, cp, cq)
        return self

    def on(self, at, radius=0.05):
        """A bone of its own for one part fixed to the skin at `at`."""
        name = f"on{len(self.places)}"
        self.places[name] = at
        self.place(name, at, radius)
        return name

    def spots(self, want, apart, where):
        return spots(self, want, apart, where)

    def finish(self):
        n = len(self.taken)
        super().finish()
        for pose, verts in self.base_poses.items():
            self.m.poses[pose][:n] = [ev(*verts[i]) for i in self.taken]
