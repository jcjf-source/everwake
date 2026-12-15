"""
The creatures of the countries (src/data/enemies/countryTypes.js): the six beasts and the seven
lords. None has a sculpted source. Each is made here, by build_models.py as it builds the pack:
the wolves, the white bear and the dead from the sculpts already baked (sculpt.py `Donor`: their
triangles and poses kept, recoloured and dressed), the others carved in clay on a skeleton of
their own (sculpt.py `Creature`).

Every one has the poses a fight asks for (src/render/countryModels.js COUNTRY_STANCES):
  sway                its idle's other pose;
  block1, block       its guard;
  up1, windup         what it holds while it means to strike;
  swing1.., strike    the blow;
  recover             on the way back from it.
A fight is seen from the creature's left and a little from in front.
"""
import math

import numpy as np

from sculpt import Creature, Dice, Donor, TAU, baked, faces_of, noise3, rot, spots, unit


def palette(make_mat, prefix, colours):
    """`{ name: material }` from `{ name: (rgb, glow, roughness, metal) }` (all but the colour may be left out)."""
    out = {}
    for name, c in colours.items():
        rgb, glow, rough, metal = (*c, *(0.0, 0.82, 0.0)[len(c) - 1:])
        out[name] = make_mat(f"{prefix}_{name}", rgb, glow=glow, roughness=rough, metallic=metal)
    return out


def ramp(values, names, spread):
    """A name for each value: evenly from the lowest of `spread` to the highest."""
    lo, hi = spread
    i = np.clip(((values - lo) / (hi - lo) * len(names)).astype(int), 0, len(names) - 1)
    return [names[k] for k in i]


# ---------------------------------------------------------------- wolves

def wolf_eye(mid, rgb):
    """The wolf's eyes: the amber faces of its head."""
    return (rgb[:, 0] - rgb[:, 2] > 38) & (mid[:, 0] > 0.22) & (mid[:, 1] > 0.36)


def rimewolf(m, make_mat):
    """The Rime-wolf: a wolf whose coat has frozen: white on the back, blue in the shade, ridged with ice from the brow to the tail."""
    c = palette(make_mat, "rw", {
        "dark": ((70, 92, 116),), "mid": ((112, 138, 160),), "light": ((164, 188, 204),), "frost": ((216, 230, 238),),
        "black": ((22, 28, 38),), "eye": ((120, 226, 255), 1.0), "ice": ((150, 208, 236), 0.28, 0.3), "ice_hi": ((206, 238, 252), 0.4, 0.3),
    })

    def coat(mid, normal, rgb):
        lum = rgb.mean(axis=1)
        v = lum * 0.55 + normal[:, 1] * 42 + (mid[:, 1] - 0.2) * 120 + noise3(mid, 30, 2) * 14
        names = ramp(v, ["dark", "mid", "light", "frost"], (5, 112))
        for i in np.nonzero(lum < 32)[0]:
            names[i] = "black"
        for i in np.nonzero(wolf_eye(mid, rgb))[0]:
            names[i] = "eye"
        return names
    w = Donor(m, c, "wolf", coat)
    dice = Dice(4)
    # The ridge: shards from the crown to the root of the tail, tallest over the shoulders, leaning back.
    for x, y, h in ((0.205, 0.425, 0.05), (0.17, 0.405, 0.085), (0.125, 0.372, 0.125), (0.08, 0.345, 0.15), (0.03, 0.325, 0.12), (-0.02, 0.30, 0.10), (-0.07, 0.312, 0.10), (-0.12, 0.312, 0.08), (-0.165, 0.295, 0.06)):
        hold = w.on((x, y, 0), 0.055)
        for side in (-1, 0, 1):
            k = 1.0 if side == 0 else dice(0.45, 0.7)
            w.shard((x + dice(-0.012, 0.012), y - 0.03 - abs(side) * 0.012, side * 0.028), (-0.62 + dice(-0.2, 0.2), 1.0, side * 0.75), h * k + 0.03, 0.012 + h * 0.085, "ice_hi" if side == 0 else "ice", 5)
        w.hold(hold)
    # Ice on the shoulders and haunches, and hanging from the jaw, the belly and the tail.
    for p, n in w.spots(12, 0.05, lambda q, n: (np.abs(n[:, 2]) > 0.6) & (q[:, 1] > 0.23) & (q[:, 0] < 0.17) & (np.abs(q[:, 2]) > 0.035)):
        w.shard(p - n * 0.01, n + np.array((-0.9, 0.35, 0)), dice(0.035, 0.065), dice(0.009, 0.014), "ice", 4)
        w.hold(w.on(p))
    for x, y, h in ((0.10, 0.17, 0.05), (0.04, 0.18, 0.06), (-0.02, 0.19, 0.045), (-0.08, 0.195, 0.05), (0.262, 0.335, 0.035), (0.245, 0.33, 0.028), (0.285, 0.335, 0.026)):
        w.shard((x, y + 0.012, dice(-0.02, 0.02)), (0.05, -1, 0), h, 0.008, "ice_hi", 4)
        w.hold(w.on((x, y, 0), 0.045))
    for x, y in ((-0.23, 0.215), (-0.262, 0.175), (-0.295, 0.135)):
        for s in (-1, 1):
            w.shard((x, y, s * 0.012), (-0.8, 0.1, s * 0.7), dice(0.05, 0.07), 0.011, "ice", 4)
        w.hold(w.on((x, y, 0), 0.04))
    w.finish()


def greymane(m, make_mat):
    """Greymane: the old she-wolf: huge, dark behind, with a great pale mane to the shoulder, a torn ear and one blind eye."""
    c = palette(make_mat, "gm", {
        "black": ((20, 20, 24),), "dark": ((52, 53, 59),), "mid": ((86, 88, 94),), "grey": ((126, 129, 133),), "pale": ((172, 173, 170),), "white": ((214, 212, 202),),
        "eye": ((255, 186, 66), 1.0), "blind": ((206, 216, 222), 0.35), "scar": ((128, 66, 60),),
    })

    def coat(mid, normal, rgb):
        lum = rgb.mean(axis=1)
        v = (lum - 90) * 0.5 + mid[:, 0] * 230 + 40 + noise3(mid, 26, 5) * 16 - np.clip(0.16 - mid[:, 1], 0, 1) * 160
        names = ramp(v, ["dark", "mid", "grey", "pale"], (0, 118))
        for i in np.nonzero((mid[:, 0] > 0.26) & (lum > 120))[0]:
            names[i] = "white"
        for i in np.nonzero(lum < 32)[0]:
            names[i] = "black"
        for i in np.nonzero(wolf_eye(mid, rgb))[0]:
            names[i] = "eye" if mid[i, 2] < 0 else "blind"
        return names
    w = Donor(m, c, "wolf", coat)
    dice = Dice(11)
    # The mane: locks in rows round the neck and over the shoulders, lying back and down, longest at the throat and the nape.
    def mane(q, n):
        return (q[:, 0] > 0.055) & (q[:, 0] < 0.235) & (q[:, 1] > 0.19 + (q[:, 0] - 0.05) * 0.35)
    for p, n in w.spots(130, 0.0235, mane):
        t = (p[0] - 0.05) / 0.19
        way = n * 0.75 + np.array((-0.95, -0.35 - 0.2 * t, 0)) + np.array((dice(-0.2, 0.2), dice(-0.2, 0.2), dice(-0.25, 0.25)))
        long = dice(0.065, 0.095) * (1.0 + 0.35 * max(0.0, n[1])) * (1.3 if p[1] < 0.3 and p[0] > 0.12 else 1.0)
        shade = t * 0.8 + n[1] * 0.25 + dice(-0.25, 0.25)
        w.lock(p - n * 0.012, way, long, dice(0.034, 0.05), "white" if shade > 0.75 else "pale" if shade > 0.38 else "grey", out=-n, curl=0.12)
        w.hold(w.on(p, 0.045))
    # Hackles down the spine, and a ragged brush.
    for x, y in ((0.05, 0.345), (0.015, 0.33), (-0.02, 0.305), (-0.055, 0.315), (-0.09, 0.32), (-0.125, 0.318), (-0.16, 0.30)):
        for s in (-1, 1):
            w.lock((x, y - 0.015, s * 0.012), (-1.0, 0.62, s * 0.3), dice(0.065, 0.085), 0.034, "grey" if dice() > 0.5 else "mid", out=(0, -1, 0), curl=0.1)
        w.hold(w.on((x, y, 0), 0.05))
    for p, n in w.spots(26, 0.024, lambda q, n: q[:, 0] < -0.205):
        w.lock(p - n * 0.008, n * 0.55 + np.array((-0.7, -0.75, 0)), dice(0.05, 0.075), 0.032, ("dark", "mid", "grey")[int(dice(0, 2.99))], out=-n, curl=0.1)
        w.hold(w.on(p, 0.035))
    # Elbows and hocks.
    for p, n in w.spots(18, 0.03, lambda q, n: (q[:, 1] > 0.13) & (q[:, 1] < 0.25) & (q[:, 0] < 0.06) & (n[:, 0] < -0.1) & (q[:, 0] > -0.2)):
        w.lock(p - n * 0.008, n * 0.4 + np.array((-0.7, -0.8, 0)), dice(0.04, 0.06), 0.028, "dark", out=-n, curl=0.1)
        w.hold(w.on(p, 0.035))
    w.finish()


def old_winter(m, make_mat):
    """Old Winter: the white bear, snow drifted on its back, ice standing in it, icicles under its belly and jaw."""
    c = palette(make_mat, "ow", {
        "shade": ((116, 138, 164),), "dun": ((172, 188, 204),), "fur": ((214, 224, 232),), "white": ((240, 245, 248),), "black": ((26, 28, 34),), "claw": ((62, 68, 78), 0.0, 0.4),
        "snow": ((246, 250, 252), 0.08), "ice": ((140, 200, 232), 0.28, 0.3), "ice_hi": ((204, 238, 252), 0.42, 0.3), "eye": ((128, 220, 255), 1.0), "scar": ((120, 78, 80),),
    })

    def coat(mid, normal, rgb):
        lum = rgb.mean(axis=1)
        v = normal[:, 1] * 30 + (mid[:, 1] - 0.1) * 130 + lum * 0.35 + noise3(mid, 18, 3) * 12
        names = ramp(v, ["shade", "dun", "fur", "white"], (-6, 88))
        for i in np.nonzero((lum < 24) & (mid[:, 0] > 0.3))[0]:
            names[i] = "black"
        for i in np.nonzero((lum > 90) & (mid[:, 1] < 0.06))[0]:
            names[i] = "claw"
        return names
    w = Donor(m, c, "bear", coat, leave=("up3", "windup", "swing1", "swing2"))      # (it rears only half way: `up2`)
    dice = Dice(21)
    # Eyes that give their own light.
    for s in (-1, 1):
        w.m.sphere((0.3535, 0.389, s * 0.0355), (0.0165, 0.0135, 0.0145), c["eye"], subdiv=1)
    w.hold(w.on((0.34, 0.40, 0), 0.07))
    # Snow lying along the back, in drifts.
    for x, y, rx, ry, rz in ((0.10, 0.512, 0.10, 0.034, 0.105), (0.02, 0.518, 0.095, 0.04, 0.10), (-0.07, 0.478, 0.095, 0.034, 0.095), (-0.16, 0.482, 0.095, 0.034, 0.10), (-0.25, 0.474, 0.09, 0.032, 0.085), (-0.325, 0.44, 0.06, 0.028, 0.07)):
        w.m.sphere((x, y - 0.004, 0), (rx, ry, rz), c["snow"], subdiv=2, noise=0.22, seed=int(x * 100))
        w.hold(w.on((x, y - 0.02, 0), 0.09))
    w.m.sphere((0.262, 0.492, 0), (0.05, 0.016, 0.05), c["snow"], subdiv=1, noise=0.2, seed=3)
    w.hold(w.on((0.27, 0.48, 0), 0.06))
    # Ice standing in it: a crown of spires over the hump, fewer towards the tail.
    for x, y, h, n in ((0.13, 0.50, 0.12, 4), (0.075, 0.52, 0.18, 5), (0.02, 0.52, 0.22, 5), (-0.035, 0.50, 0.19, 4), (-0.09, 0.48, 0.15, 4), (-0.15, 0.48, 0.13, 3), (-0.21, 0.47, 0.11, 3), (-0.28, 0.45, 0.08, 2)):
        for i in range(n):
            side = (i - (n - 1) / 2) / max(1, n - 1) * 2
            w.shard((x + dice(-0.025, 0.025), y - 0.03 - abs(side) * 0.03, side * 0.075), (-0.45 + dice(-0.25, 0.2), 1.0, side * 0.7), h * (1 - 0.4 * abs(side)) * dice(1.0, 1.35), 0.011 + h * 0.058, "ice_hi" if i % 2 else "ice", 5)
        w.hold(w.on((x, y - 0.02, 0), 0.08))
    # Icicles along the flanks, the belly and the jaw.
    for i in range(10):
        x = -0.235 + i * 0.026
        for s in (-1, 1):
            near = np.argmin(np.linalg.norm(w.base - np.array((x, 0.20, s * (0.10 if i % 2 else 0.07))), axis=1))
            p = w.base[near]
            w.shard(p + np.array((0, 0.015, -s * 0.004)), (0, -1, s * 0.06), dice(0.05, 0.115), 0.012, "ice_hi" if dice() > 0.5 else "ice", 4)
            w.hold(w.on(p, 0.05))
    for x in (0.30, 0.325, 0.35):
        for s in (-1, 1):
            w.shard((x, 0.305, s * 0.025), (0, -1, 0), dice(0.04, 0.075), 0.009, "ice_hi", 4)
    w.hold(w.on((0.33, 0.31, 0), 0.06))
    w.finish()


# ---------------------------------------------------------------- the dead

HAND = np.array((0.0, 0.305, 0.152))              # where the skeleton's right fist closes
BLADE = unit((0.25, -0.135, 0.185))               # the way the sword in it pointed
EDGE = unit(np.cross(BLADE, np.cross((0, 1, 0), BLADE)))


def dead(m, colours, coat, wide=1.0):
    """
    The baked skeleton without its sword and its shield, on a skeleton of its own, so that it can be given
    another weapon and other poses. `coat(mid, normal, rgb)` names its faces' colours.
    """
    bones = {
        "root": (None, (0, 0, 0)), "hips": ("root", (-0.01, 0.31, 0)), "chest": ("hips", (-0.015, 0.40, 0)), "head": ("chest", (-0.015, 0.57, 0)),
        "cloak": ("hips", (-0.05, 0.40, 0)), "sword": ("root", tuple(HAND)),
    }
    for s, z in (("R", 1), ("L", -1)):
        bones.update({
            f"arm{s}": ("chest", (-0.025, 0.54, z * 0.085)), f"fore{s}": (f"arm{s}", (-0.028, 0.425, z * 0.131)), f"hand{s}": (f"fore{s}", (-0.010, 0.333, z * 0.160)),
            f"thigh{s}": ("hips", (-0.012, 0.305, z * 0.052)), f"shin{s}": (f"thigh{s}", (0.0, 0.20, z * 0.070)), f"foot{s}": (f"shin{s}", (-0.025, 0.055, z * 0.080)),
        })
    c = Creature(m, colours, bones)
    for s, z in (("R", 1), ("L", -1)):
        c.limb(f"A{s}", f"arm{s}", f"fore{s}", f"hand{s}", (-0.8, -0.25, z * 0.5), plant=False)
        c.limb(f"L{s}", f"thigh{s}", f"shin{s}", f"foot{s}", (1.0, 0, z * 0.2))
    c.held("sword", BLADE, EDGE)
    c.grip("AR", "sword", (-0.010, 0.333, 0.160), turns=True)

    verts, _poses, tris, rgb = baked("skeleton")
    mid, normal = faces_of(verts, tris)
    z, y = mid[:, 2], mid[:, 1]
    bone = (rgb[:, 0] > 145) & (rgb[:, 0] - rgb[:, 2] > 14)
    arms = ~bone & (((z > 0.105) & (y < 0.36)) | ((z < -0.102) & (y > 0.2) & (y < 0.47)) | ((z > 0.1) & (mid[:, 0] > 0.03) & (y < 0.4)))
    tris, names = tris[~arms], [n for n, a in zip(coat(mid, normal, rgb), arms) if not a]
    used = sorted({int(i) for t in tris for i in t})
    at = {i: k for k, i in enumerate(used)}
    verts = verts[used]
    # Which bone holds what: the nearest, by the line each lies along.
    lines = {"hips": ((-0.015, 0.22, 0), (-0.015, 0.37, 0)), "chest": ((-0.015, 0.40, 0), (-0.015, 0.53, 0)), "head": ((-0.01, 0.575, 0), (-0.01, 0.66, 0))}
    for s, k in (("R", 1), ("L", -1)):
        lines.update({
            f"arm{s}": ((-0.025, 0.54, k * 0.095), (-0.028, 0.425, k * 0.131)), f"fore{s}": ((-0.028, 0.42, k * 0.131), (-0.010, 0.335, k * 0.160)), f"hand{s}": ((-0.008, 0.325, k * 0.158), (0.0, 0.29, k * 0.15)),
            f"thigh{s}": ((-0.012, 0.27, k * 0.06), (0.0, 0.20, k * 0.070)), f"shin{s}": ((0.0, 0.195, k * 0.070), (-0.025, 0.06, k * 0.080)), f"foot{s}": ((-0.03, 0.03, k * 0.08), (0.04, 0.015, k * 0.085)),
        })
    wide_of = {"hips": 0.055, "chest": 0.055, "head": 0.045}
    d = []
    for name, (a, b) in lines.items():
        a, b = np.asarray(a, float), np.asarray(b, float)
        t = np.clip((verts - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
        d.append(np.linalg.norm(verts - a - t[:, None] * (b - a), axis=1) - wide_of.get(name, 0.012))
    d = np.stack(d)
    near = np.exp(-(d - d.min(axis=0)) / 0.005)
    weights = [{n: float(k) for n, k in zip(lines, near[:, i]) if k > 0.05} for i in range(len(verts))]
    if wide != 1.0:
        verts = verts * np.array((1.0, 1.0, wide))
    c.mesh(verts, [tuple(at[int(i)] for i in t) for t in tris], names, weights)
    return c


def sword(c, guard, length, width, steel, hilt, rune=None, grip=0.05, thick=0.008, pommel=0.012):
    """A straight sword in the right hand as the skeleton's was held: `guard` the half-length of its cross, `grip` how far the hilt runs back from the fist."""
    side = np.cross(BLADE, EDGE)
    col = c.colours

    def ring(d, w, t):
        o = HAND + BLADE * d
        return [tuple(o + EDGE * w), tuple(o + side * t), tuple(o - EDGE * w), tuple(o - side * t)]
    g = 0.032
    c.m.loft([ring(g, width, thick), ring(g + length * 0.5, width * 0.86, thick * 0.9), ring(g + length * 0.88, width * 0.66, thick * 0.7), ring(g + length, 0.001, 0.001)], col[steel])
    if rune:
        c.m.loft([ring(g + 0.01, width * 0.2, thick * 1.12), ring(g + length * 0.45, width * 0.17, thick * 1.05), ring(g + length * 0.7, width * 0.04, thick * 0.9)], col[rune])
    for s in (-1, 1):
        a, b = HAND + BLADE * g, HAND + BLADE * (g + 0.012) + EDGE * s * guard
        c.m.tube([(*a, 0.011, 0.011), (*(a + (b - a) * 0.7), 0.009, 0.009), (*b, 0.012, 0.012)], segs=5, mat=col[hilt])
    a, b = HAND + BLADE * g, HAND - BLADE * grip
    c.m.tube([(*a, 0.0085), (*b, 0.0085)], segs=6, mat=col["leather"])
    c.m.sphere(tuple(b - BLADE * 0.006), (pommel,) * 3, col[hilt], subdiv=1)
    c.hold("sword")


def cape(c, dice, top, hem, half, colours, trail=0.04, rows=8, cols=11, tear=0.09, fold=0.012, trim=None, shoulder=0.095):
    """A cloak hung from the shoulders down the back: `top`, `hem` its heights, `half` how far round it goes (degrees each way from the back)."""
    front, back = [], []
    for r in range(rows + 1):
        t = r / rows
        for k in range(cols + 1):
            u = k / cols * 2 - 1
            a = math.radians(half * (1 - 0.12 * t)) * u
            y = top + (hem - top) * t
            if r == rows:
                y += dice(0, tear) + (tear * 0.5 if k % 2 else 0)
            rx = 0.066 + trail * t + fold * t * math.cos(k * math.pi)
            rz = shoulder + 0.045 * t + fold * t * math.cos(k * math.pi)
            sag = 0.02 * (1 - t) ** 3
            p = np.array((-math.cos(a) * rx - 0.012 - trail * t * 0.6, y - sag * abs(u), math.sin(a) * rz))
            front.append(p)
            back.append(p - np.array((-math.cos(a), 0.0, math.sin(a))) * 0.006)
    n = cols + 1
    faces, names = [], []

    def quad(i, j, k, l, name):
        faces.extend([(i, j, k), (i, k, l)])
        names.extend([name, name])
    off = len(front)
    for r in range(rows):
        for k in range(cols):
            i = r * n + k
            name = trim if trim and (r == rows - 1) else colours[(k + (r // 3)) % len(colours)]
            quad(i, i + 1, i + n + 1, i + n, name)
            quad(off + i, off + i + n, off + i + n + 1, off + i + 1, colours[-1])
    for r in range(rows):
        for k in (0, cols):
            i = r * n + k
            quad(i, i + n, off + i + n, off + i, colours[-1])
    for k in range(cols):
        i = rows * n + k
        quad(i, i + 1, off + i + 1, off + i, colours[-1])

    def weight(p):
        t = min(1.0, max(0.0, (top - 0.03 - p[1]) / (top - hem) * 1.5))
        return {"chest": 1 - t, "cloak": t}
    pts = np.array(front + back)
    c.mesh(pts, faces, names, [weight(p) for p in pts])


def plates(c, steel, dark, trim=None, big=1.0):
    """Armour on the dead: a mail coat, shoulder plates, sleeves, vambraces and cuisses."""
    col, m = c.colours, c.m

    def flute(a, x, y, z):
        k = 1.0 + 0.03 * math.cos(a * 5)
        return x * k, y, z * k
    m.loft([m.ellipse_ring((-0.010, y, 0), rx * big, rz * big, 12, profile_fn=flute) for y, rx, rz in ((0.372, 0.060, 0.074), (0.42, 0.064, 0.078), (0.48, 0.071, 0.088), (0.53, 0.068, 0.092), (0.558, 0.048, 0.066))], col[dark], seg_mats=[col[dark], col[steel], col[steel], col[steel]])
    if trim:
        m.loft([m.ellipse_ring((-0.010, y, 0), rx * big, rz * big, 12) for y, rx, rz in ((0.548, 0.062, 0.08), (0.566, 0.052, 0.066))], col[trim])
    c.hold("chest")
    for s, k in (("R", 1), ("L", -1)):
        for i, (dy, r) in enumerate(((0.004, 1.0), (-0.024, 0.86))):
            m.sphere((-0.022, 0.552 + dy, k * (0.105 + i * 0.012) * big), (0.048 * r * big, 0.030 * r * big, 0.042 * r * big), col[steel if i == 0 else dark], subdiv=1, rot=(k * 0.5, 0, 0))
        if trim:
            m.tube([(-0.066 * big, 0.540, k * 0.118 * big, 0.006), (-0.022, 0.552, k * 0.150 * big, 0.007), (0.022 * big, 0.540, k * 0.118 * big, 0.006)], segs=4, mat=col[trim])
        c.hold(lambda p, s=s: {f"arm{s}": 0.55, "chest": 0.45})
        m.tube([(-0.026, 0.53, k * 0.092, 0.026 * big), (-0.028, 0.445, k * 0.124, 0.021 * big)], segs=7, mat=col[dark])
        c.hold(f"arm{s}")
        m.tube([(-0.026, 0.418, k * 0.134, 0.020 * big), (-0.018, 0.38, k * 0.147, 0.021 * big), (-0.011, 0.343, k * 0.157, 0.016 * big)], segs=7, mat=col[steel])
        c.hold(f"fore{s}")
        m.tube([(-0.010, 0.285, k * 0.056, 0.036 * big), (-0.002, 0.215, k * 0.068, 0.029 * big)], segs=7, mat=col[dark])
        c.hold(f"thigh{s}")


# The poses between the stations. Each costs the pack as much as the model's own shape, so there are only as many
# as the moves need: ARM_POSES for what swings an arm through a wide arc, BODY_POSES for what moves all of a piece.
BODY_POSES = (
    ("sway", "idle", "SWAY", 1.0), ("block", "idle", "BLOCK", 1.0),
    ("up1", "idle", "WINDUP", 0.55), ("windup", "idle", "WINDUP", 1.0),
    ("swing1", "WINDUP", "OVER", 1.0), ("strike", "OVER", "STRIKE", 1.0),
)
ARM_POSES = (*BODY_POSES, ("block1", "idle", "BLOCK", 0.5), ("recover", "STRIKE", "idle", 0.5))


def wight(m, make_mat):
    """The Barrow-wight: dead, grave-pale, in a warrior's rotted mail, its long cloak in ribbons and a cold light in its eyes."""
    c = palette(make_mat, "wt", {
        "bone": ((164, 182, 178),), "bone_hi": ((206, 218, 208),), "bone_dark": ((104, 122, 122),), "hollow": ((20, 28, 32),),
        "steel": ((136, 152, 152), 0.0, 0.5, 0.3), "mail": ((78, 92, 98), 0.0, 0.6, 0.3), "rust": ((104, 78, 58), 0.0, 0.8, 0.2), "bronze": ((92, 138, 118), 0.0, 0.6, 0.3),
        "cloth": ((166, 178, 170),), "cloth_dark": ((108, 124, 124),), "leather": ((54, 44, 38),), "eye": ((150, 255, 226), 1.0), "blade": ((150, 168, 172), 0.0, 0.35, 0.6), "rune": ((120, 240, 214), 0.8),
    })

    def coat(mid, normal, rgb):
        lum = rgb.mean(axis=1)
        warm = rgb[:, 0] - rgb[:, 2]
        out = []
        for p, l, w in zip(mid, lum, warm):
            if p[1] > 0.55 and l < 90 and p[0] > 0.015 and 0.598 < p[1] < 0.642 and abs(p[2]) < 0.034:
                out.append("hollow")
            elif l > 205:
                out.append("bone_hi")
            elif l > 130 and w > 14:
                out.append("bone")
            elif l > 100 and w > 14:
                out.append("bone_dark")
            elif 0.15 < p[1] < 0.37 and l < 100:
                out.append("cloth_dark" if l < 60 else "cloth")
            else:
                out.append("mail" if l < 80 else "steel" if w < 22 else "rust")
        return out
    w = dead(m, c, coat)
    dice = Dice(5)
    plates(w, "steel", "mail")
    # The helm: a ridge over the crown, a nasal, brow bronze and mail hanging from it to the shoulders.
    m.tube([(0.050, 0.640, 0, 0.008, 0.006), (0.036, 0.688, 0, 0.011, 0.007), (-0.008, 0.712, 0, 0.013, 0.008), (-0.05, 0.69, 0, 0.011, 0.007), (-0.066, 0.64, 0, 0.007, 0.006)], segs=5, mat=c["bronze"])
    m.tube([(0.054, 0.652, 0, 0.007, 0.006), (0.060, 0.606, 0, 0.004, 0.007)], segs=4, mat=c["bronze"])
    for s in (-1, 1):
        m.tube([(0.052, 0.648, 0, 0.006), (0.034, 0.642, s * 0.040, 0.007), (-0.01, 0.634, s * 0.053, 0.006), (-0.055, 0.63, s * 0.03, 0.006)], segs=4, mat=c["bronze"])
        m.sphere((0.041, 0.621, s * 0.0185), (0.010, 0.0085, 0.0095), c["eye"], subdiv=1)
        # A swept wing of iron on each side of the helm: the silhouette that is not the skeleton's.
        for i, (h, b) in enumerate(((0.135, 0.05), (0.105, 0.075), (0.07, 0.095))):
            w.lock((-0.012 - i * 0.014, 0.640 - i * 0.006, s * 0.052), (-b * 4.2, h * 5.5, s * 0.16), h, 0.030, "steel" if i else "bronze", out=(-1, 0, 0), curl=0.16, thick=0.35)
    w.hold("head")
    m.loft([m.ellipse_ring((-0.016, y, 0), rx, rz, 11) for y, rx, rz in ((0.545, 0.074, 0.084), (0.585, 0.058, 0.060), (0.618, 0.050, 0.052))], c["mail"], cap_start=False, cap_end=False)
    w.hold(lambda p: {"head": 0.5, "chest": 0.5} if p[1] < 0.57 else {"head": 1.0})
    cape(w, dice, 0.555, 0.045, 98, ["cloth", "cloth_dark", "cloth"], trail=0.085, tear=0.13, fold=0.012)
    # Ribbons of the cloak torn loose, and a belt with a bronze clasp.
    for i in range(9):
        u = -0.11 + i * 0.0275
        w.lock((-0.115 - 0.03 * math.cos(u * 12), 0.20 + dice(-0.03, 0.05), u), (-0.35 + dice(-0.1, 0.1), -1, u * 1.2), dice(0.13, 0.19), 0.026, "cloth" if i % 2 else "cloth_dark", out=(-1, 0, 0), curl=0.1, thick=0.2)
    w.hold("cloak")
    m.box((0.02, 0.034, 0.04), (0.056, 0.335, 0), c["bronze"], bevel=0.006)
    w.hold("hips")
    sword(w, 0.048, 0.37, 0.017, "blade", "bronze", rune="rune")
    w.station("base", {
        "move:hips": (0, -0.008, 0), "hips": (0, -8, 0), "chest": (0, 6, -9), "head": (0, 6, 4), "cloak": (0, 0, -2),
        "move:sword": (0.035, 0.0, 0.005), "aim:sword": (0.80, -0.50, -0.10), "edge:sword": (0.5, 0.8, 0.1),
        "at:LR": (0.045, 0, 0.01), "at:LL": (-0.04, 0, -0.005), "at:AL": (0.03, 0.02, -0.005),
    })
    w.station("SWAY", {"move:hips": (0, -0.013, 0.004), "chest": (0, 8, -11), "head": (0, 12, 5), "cloak": (2, 0, -6), "move:sword": (0.035, -0.008, 0.004), "at:AL": (0.034, 0.012, -0.009)})
    # Its parry: the blade upright before it, the other hand laid along the flat.
    w.station("BLOCK", {
        "move:hips": (-0.035, -0.04, 0), "hips": (0, -14, 0), "chest": (0, -6, -8), "head": (0, 14, 6), "cloak": (0, 0, 6),
        "move:sword": (0.095, 0.075, -0.085), "aim:sword": (0.12, 1.0, -0.30), "edge:sword": (1, 0, 0.3),
        "at:LR": (0.07, 0, 0.01), "at:LL": (-0.085, 0, -0.01), "at:AL": (0.125, 0.205, 0.085),
    })
    w.station("WINDUP", {
        "move:hips": (-0.03, -0.012, 0), "hips": (0, -22, 2), "chest": (0, -22, 6), "head": (0, 36, -6), "cloak": (0, 0, -10),
        "move:sword": (-0.035, 0.345, -0.03), "aim:sword": (-0.78, 0.62, 0.12), "edge:sword": (-0.6, -0.7, 0),
        "at:LR": (-0.06, 0, 0.02), "at:LL": (0.06, 0, -0.01), "at:AL": (0.12, 0.14, 0.0), "free:LR": 0.0,
    })
    w.station("OVER", {
        "move:hips": (0.04, -0.015, 0), "hips": (0, -4, -3), "chest": (0, 4, -4), "head": (0, 4, 0), "cloak": (0, 0, -24),
        "move:sword": (0.12, 0.35, -0.08), "aim:sword": (0.40, 0.92, 0.05), "edge:sword": (0.9, -0.4, 0),
        "at:LR": (0.06, 0.03, 0.01), "at:LL": (0.03, 0, -0.01), "at:AL": (0.03, 0.05, -0.02),
    })
    w.station("STRIKE", {
        "move:hips": (0.095, -0.055, 0), "hips": (0, 14, -6), "chest": (0, 22, -20), "head": (0, -20, 14), "cloak": (0, 0, -34),
        "move:sword": (0.25, 0.065, -0.125), "aim:sword": (0.86, -0.50, -0.12), "edge:sword": (0.5, 0.86, 0),
        "at:LR": (0.20, 0, 0.0), "at:LL": (-0.03, 0, -0.01), "at:AL": (-0.10, 0.07, -0.04),
    })
    w.poses(ARM_POSES)
    w.finish()


def barrow_king(m, make_mat):
    """The Barrow King: crowned, bearded, wrapped in a king's furs and a mantle gone the colour of old blood, both hands on a greatsword that stands as high as his breast."""
    c = palette(make_mat, "bk", {
        "bone": ((176, 180, 162),), "bone_hi": ((218, 216, 194),), "bone_dark": ((112, 114, 104),), "hollow": ((16, 18, 20),),
        "steel": ((78, 82, 92), 0.0, 0.42, 0.5), "mail": ((46, 48, 58), 0.0, 0.5, 0.45), "gold": ((214, 166, 72), 0.0, 0.35, 0.6), "gold_dark": ((142, 104, 48), 0.0, 0.5, 0.5),
        "cloth": ((112, 28, 36),), "cloth_dark": ((62, 16, 26),), "leather": ((58, 42, 34),), "fur": ((58, 54, 56),), "fur_hi": ((132, 126, 120),), "beard": ((206, 208, 200),), "beard_dark": ((158, 162, 158),),
        "eye": ((120, 255, 206), 1.0), "gem": ((96, 255, 196), 0.9), "blade": ((138, 150, 160), 0.0, 0.32, 0.6), "rune": ((104, 255, 200), 1.0),
    })

    def coat(mid, normal, rgb):
        lum = rgb.mean(axis=1)
        warm = rgb[:, 0] - rgb[:, 2]
        out = []
        for p, l, w in zip(mid, lum, warm):
            if p[1] > 0.55 and l < 90 and p[0] > 0.015 and 0.598 < p[1] < 0.642 and abs(p[2]) < 0.034:
                out.append("hollow")
            elif l > 205:
                out.append("bone_hi")
            elif l > 130 and w > 14:
                out.append("bone")
            elif l > 100 and w > 14:
                out.append("bone_dark")
            elif 0.15 < p[1] < 0.37 and l < 100:
                out.append("cloth_dark" if l < 60 else "cloth")
            elif p[1] > 0.6:
                out.append("mail")
            else:
                out.append("steel" if l > 70 else "mail")
        return out
    w = dead(m, c, coat)
    dice = Dice(9)
    plates(w, "steel", "mail", trim="gold", big=1.16)
    # The crown: a band with tall points, the front one tallest, and a stone that still burns.
    m.loft([m.ellipse_ring((-0.006, y, 0), rx, rz, 14) for y, rx, rz in ((0.642, 0.062, 0.056), (0.668, 0.064, 0.058))], c["gold_dark"])
    for i in range(9):
        a = i / 9 * TAU
        h = 0.115 if i == 0 else 0.085 if i % 2 == 0 else 0.062
        p = np.array((-0.006 + math.cos(a) * 0.062, 0.655, math.sin(a) * 0.056))
        w.lock(p, (math.cos(a) * 0.22, 1, math.sin(a) * 0.22), h, 0.030 if i % 2 == 0 else 0.022, "gold", out=(-math.cos(a), 0, -math.sin(a)), curl=0.02, thick=0.4)
    m.sphere((0.058, 0.662, 0), (0.010, 0.016, 0.012), c["gem"], subdiv=1)
    for s in (-1, 1):
        m.sphere((0.041, 0.621, s * 0.0185), (0.011, 0.0085, 0.010), c["eye"], subdiv=1)
    # The beard, and hair falling from under the crown.
    for i in range(15):
        u = (i % 5 - 2) / 2
        row = i // 5
        w.lock((0.052 - abs(u) * 0.014 - row * 0.008, 0.588 - row * 0.012, u * 0.030), (0.32 - row * 0.1, -1, u * 0.28), dice(0.12, 0.16) * (1.35 - 0.4 * abs(u)), 0.026, "beard" if (i + row) % 2 else "beard_dark", out=(-1, 0, 0), curl=0.22, thick=0.5)
    for i in range(10):
        a = math.radians(95 + i * 19)
        w.lock((-0.01 + math.cos(a) * 0.052, 0.60, math.sin(a) * 0.050), (math.cos(a) * 0.35, -1, math.sin(a) * 0.45), dice(0.09, 0.13), 0.030, "beard_dark" if i % 2 else "beard", out=(0, 0, 0.01), curl=0.05, thick=0.4)
    w.hold("head")
    # Furs about the shoulders.
    for r in range(3):
        for i in range(19 - r):
            a = math.radians(42 + i * (276 / (18 - r)))
            rx, rz = 0.072 + r * 0.013, 0.102 + r * 0.021
            w.lock((-0.016 + math.cos(a) * rx, 0.580 - r * 0.018, math.sin(a) * rz), (math.cos(a) * 0.9, -0.72 - 0.1 * r, math.sin(a) * 0.9), dice(0.052, 0.074), 0.038, "fur_hi" if (r == 0 and dice() > 0.35) or dice() > 0.75 else "fur", out=(-math.cos(a), 1, -math.sin(a)), curl=-0.1, thick=0.6)
    w.hold("chest")
    cape(w, dice, 0.565, 0.02, 112, ["cloth", "cloth_dark", "cloth"], trail=0.12, rows=9, cols=13, tear=0.05, fold=0.016, trim="gold_dark", shoulder=0.112)
    # A long tabard before and behind, and a belt of gold plates.
    for i in range(5):
        u = (i - 2) * 0.026
        w.lock((0.058 - abs(u) * 0.2, 0.345, u), (0.10, -1, u * 1.2), 0.22 - abs(i - 2) * 0.018, 0.036, "cloth" if i % 2 == 0 else "cloth_dark", out=(1, 0, 0), curl=0.04, thick=0.3)
    for i in range(12):
        a = i / 12 * TAU
        m.box((0.012, 0.030, 0.034), (-0.012 + math.cos(a) * 0.072, 0.350, math.sin(a) * 0.088), c["gold" if i % 2 == 0 else "gold_dark"], rot=(0, -a, 0), bevel=0.004)
    w.hold("hips")
    for s, k in (("R", 1), ("L", -1)):
        m.tube([(-0.02, 0.165, k * 0.074, 0.037), (-0.026, 0.095, k * 0.08, 0.030)], segs=7, mat=c["steel"])
        m.sphere((0.016, 0.200, k * 0.071), (0.022, 0.026, 0.024), c["gold_dark"], subdiv=1)
        w.hold(f"shin{s}")
    sword(w, 0.082, 0.475, 0.027, "blade", "gold", rune="rune", grip=0.105, thick=0.010, pommel=0.019)
    w.grip("AL", "sword", HAND - BLADE * 0.062 + np.array((0.0, 0.02, 0.0)))
    # He stands with the point of it on the ground before him and both hands on the hilt.
    w.station("base", {
        "move:hips": (-0.01, -0.004, 0), "chest": (0, 0, -3), "head": (0, 0, 2), "cloak": (0, 0, -1),
        "move:sword": (0.150, 0.202, -0.145), "aim:sword": (0.03, -1.0, 0.0), "edge:sword": (0, 0, 1),
        "at:LR": (0.01, 0, 0.018), "at:LL": (-0.01, 0, -0.018), "pole:AR": (0.3, 0, 0.9), "pole:AL": (0.3, 0, -0.9),
    })
    w.station("SWAY", {"move:hips": (-0.01, -0.008, 0), "chest": (0, 2, -5), "head": (0, 9, 3), "cloak": (1, 0, -4)})
    w.station("BLOCK", {
        "move:hips": (-0.03, -0.035, 0), "hips": (0, -10, 0), "chest": (0, -4, -7), "head": (0, 10, 4), "cloak": (0, 0, 5),
        "move:sword": (0.070, 0.080, -0.085), "aim:sword": (0.16, 1.0, -0.42), "edge:sword": (1, 0, 0.3),
        "at:LR": (0.06, 0, 0.02), "at:LL": (-0.08, 0, -0.02), "pole:AR": (0, -0.4, 0.8), "pole:AL": (0, -0.4, -0.8),
    })
    w.station("WINDUP", {
        "move:hips": (-0.03, 0.0, 0), "hips": (0, -10, 4), "chest": (0, -10, 10), "head": (0, 18, -10), "cloak": (0, 0, -10),
        "move:sword": (0.02, 0.39, -0.145), "aim:sword": (-0.85, 0.50, 0.12), "edge:sword": (-0.5, -0.85, 0),
        "at:LR": (-0.07, 0, 0.02), "at:LL": (0.06, 0, -0.015), "pole:AR": (0.8, 0.2, 0.9), "pole:AL": (0.8, 0.2, -0.9),
    })
    w.station("OVER", {
        "move:hips": (0.03, -0.01, 0), "hips": (0, 0, -2), "chest": (0, 0, -2), "head": (0, 2, 0), "cloak": (0, 0, -22),
        "move:sword": (0.13, 0.36, -0.145), "aim:sword": (0.42, 0.92, 0.0), "edge:sword": (0.9, -0.4, 0),
        "at:LR": (0.06, 0.03, 0.01), "at:LL": (0.03, 0, -0.015), "pole:AR": (0, -0.2, 0.9), "pole:AL": (0, -0.2, -0.9),
    })
    w.station("STRIKE", {
        "move:hips": (0.08, -0.05, 0), "hips": (0, 4, -8), "chest": (0, 6, -20), "head": (0, -4, 14), "cloak": (0, 0, -32),
        "move:sword": (0.26, 0.055, -0.145), "aim:sword": (0.84, -0.54, 0.0), "edge:sword": (0.54, 0.84, 0),
        "at:LR": (0.19, 0, 0.01), "at:LL": (-0.04, 0, -0.015), "pole:AR": (0, -0.5, 0.9), "pole:AL": (0, -0.5, -0.9),
    })
    w.poses(ARM_POSES)
    w.finish()


# ---------------------------------------------------------------- stags

STAG_BONES = {
    "root": (None, (0, 0, 0)), "hips": ("root", (-0.17, 0.42, 0)), "chest": ("hips", (0.02, 0.43, 0)), "neck": ("chest", (0.145, 0.45, 0)), "head": ("neck", (0.262, 0.665, 0)), "tail": ("hips", (-0.27, 0.46, 0)),
    "foreR": ("chest", (0.115, 0.37, 0.055)), "cannonR": ("foreR", (0.128, 0.205, 0.062)), "hoofR": ("cannonR", (0.118, 0.045, 0.064)),
    "foreL": ("chest", (0.115, 0.37, -0.055)), "cannonL": ("foreL", (0.128, 0.205, -0.062)), "hoofL": ("cannonL", (0.118, 0.045, -0.064)),
    "thighR": ("hips", (-0.185, 0.40, 0.055)), "hockR": ("thighR", (-0.255, 0.205, 0.062)), "toeR": ("hockR", (-0.222, 0.045, 0.064)),
    "thighL": ("hips", (-0.185, 0.40, -0.055)), "hockL": ("thighL", (-0.255, 0.205, -0.062)), "toeL": ("hockL", (-0.222, 0.045, -0.064)),
}


def stag(m, colours, heavy=1.0, tris=2100, rough=0.006):
    """A stag's body in clay on its skeleton (fur colours `back`, `coat`, `pale`, `dark`, `mane`; `hoof`, `nose`)."""
    c = Creature(m, colours, STAG_BONES)
    for s, k in (("R", 1), ("L", -1)):
        c.limb(f"F{s}", f"fore{s}", f"cannon{s}", f"hoof{s}", (1, 0, k * 0.1))
        c.limb(f"H{s}", f"thigh{s}", f"hock{s}", f"toe{s}", (-1, 0, k * 0.1))
    h = heavy
    b = c.clay(soft=0.035)
    b.ball((0.095, 0.425, 0), (0.125, 0.118 * h, 0.085 * h), "coat", "chest")
    b.ball((-0.04, 0.425, 0), (0.16, 0.088, 0.073 * h), "coat", "chest")
    b.ball((-0.185, 0.435, 0), (0.105, 0.098, 0.076 * h), "coat", "hips")
    b.ball((0.075, 0.515, 0), (0.085, 0.045 * h, 0.04 * h), "back", "chest")
    b.limb((0.155, 0.455, 0), (0.225, 0.57, 0), 0.085 * h, 0.062 * h, "mane", "neck")
    b.limb((0.225, 0.57, 0), (0.268, 0.672, 0), 0.062 * h, 0.044, "mane", "neck")
    b.ball((0.19, 0.44, 0), (0.07, 0.10 * h, 0.055 * h), "mane", "neck")
    b.ball((0.288, 0.688, 0), (0.054, 0.043, 0.038), "coat", "head", soft=0.02)
    b.limb((0.31, 0.680, 0), (0.395, 0.640, 0), 0.031, 0.020, "coat", "head", soft=0.02)
    b.ball((0.404, 0.638, 0), (0.016, 0.015, 0.016), "nose", "head", soft=0.008)
    b.ball((-0.285, 0.455, 0), (0.032, 0.05, 0.022), "pale", "tail", soft=0.02)
    for s, k in (("R", 1), ("L", -1)):
        b.limb((0.105, 0.42, k * 0.052), (0.108, 0.31, k * 0.062), 0.062 * h, 0.036, "coat", f"fore{s}")
        b.limb((0.108, 0.31, k * 0.062), (0.128, 0.205, k * 0.062), 0.032, 0.021, "dark", f"fore{s}", soft=0.015)
        b.limb((0.128, 0.205, k * 0.062), (0.118, 0.060, k * 0.064), 0.0205, 0.0145, "dark", f"cannon{s}", soft=0.012)
        b.limb((0.118, 0.060, k * 0.064), (0.130, 0.030, k * 0.065), 0.017, 0.016, "dark", f"hoof{s}", soft=0.008)
        b.block((0.139, 0.017, k * 0.065), (0.046, 0.034, 0.036), "hoof", f"hoof{s}", round_=0.008, soft=0.004)
        b.limb((-0.185, 0.43, k * 0.045), (-0.150, 0.315, k * 0.062), 0.080 * h, 0.050, "coat", f"thigh{s}")
        b.limb((-0.150, 0.315, k * 0.062), (-0.255, 0.205, k * 0.062), 0.044, 0.022, "coat", f"thigh{s}", soft=0.02)
        b.limb((-0.255, 0.205, k * 0.062), (-0.222, 0.060, k * 0.064), 0.0215, 0.0155, "dark", f"hock{s}", soft=0.012)
        b.limb((-0.222, 0.060, k * 0.064), (-0.210, 0.030, k * 0.065), 0.017, 0.016, "dark", f"toe{s}", soft=0.008)
        b.block((-0.201, 0.017, k * 0.065), (0.046, 0.034, 0.036), "hoof", f"toe{s}", round_=0.008, soft=0.004)

    def paint(mid, normal, names):
        n = noise3(mid, 22, 4) * 0.25
        out = []
        for p, up, name, j in zip(mid, normal[:, 1], names, n):
            if name == "coat":
                if up + j > 0.45 and p[1] > 0.44:
                    name = "back"
                elif up + j < -0.45 and p[1] > 0.3:
                    name = "pale"
                elif p[0] < -0.262 and p[1] > 0.36:
                    name = "pale"
                elif p[0] > 0.33 and up < 0:
                    name = "pale"
            elif name == "mane" and up + j > 0.35:
                name = "back"
            out.append(name)
        return out
    b.set(tris, step=0.0085, rough=((rough, 26), (rough * 0.5, 60)), paint=paint, floor=0.0, fine=lambda p: np.clip((p[:, 1] - 0.58) * 8, 0, 1) + np.clip((0.1 - p[:, 1]) * 5, 0, 0.5))
    for s in (-1, 1):
        c.lock((0.262, 0.708, s * 0.034), (-0.35, 0.30, s * 1.0), 0.085, 0.040, "coat", out=(1, 0.2, 0), curl=-0.15, thick=0.4)
    c.hold("head")
    return c, b


def antlers(c, beam, tip, root, spread, tall, tines, thick, lean=-0.1):
    """
    A pair of antlers from the brow: each beam sweeps back and out, then up and in again; `tines`:
    (how far along, length, (forward, up, out)) off it. Returns the points things can hang from: (place, way).
    """
    col, m = c.colours, c.m
    hang = []
    for s in (-1, 1):
        x, y, z = root
        line = [(x, y, z * s), (x - 0.035 + lean * 0.1, y + tall * 0.20, s * (z + spread * 0.34)), (x - 0.070 + lean * 0.35, y + tall * 0.48, s * (z + spread * 0.80)), (x - 0.045 + lean * 0.5, y + tall * 0.76, s * (z + spread)), (x + 0.015 + lean * 0.5, y + tall, s * (z + spread * 0.90))]
        pts = np.array(line)

        def along(t):
            u = t * (len(pts) - 1)
            i = min(len(pts) - 2, int(u))
            return pts[i] + (pts[i + 1] - pts[i]) * (u - i)
        fine = [along(t) for t in np.linspace(0, 1, 9)]
        m.tube([(*p, thick * (1.0 - 0.62 * (i / 8))) for i, p in enumerate(fine)], segs=6, mat=col[beam])
        m.sphere(tuple(fine[0]), (thick * 1.35, thick * 0.8, thick * 1.35), col[beam], subdiv=1)
        hang += [(p, unit(fine[min(8, i + 1)] - fine[i - 1])) for i, p in enumerate(fine) if i > 2]
        for t, long, (fx, fy, fz) in tines:
            a = along(t)
            way = unit((fx, fy, fz * s))
            r = thick * (0.80 - 0.42 * t)
            mid_p = a + way * long * 0.55 + np.array((0, long * 0.05, 0))
            end = a + way * long + np.array((0, long * 0.22, 0))
            m.tube([(*a, r), (*mid_p, r * 0.72), (*(mid_p + (end - mid_p) * 0.55), r * 0.46)], segs=5, mat=col[beam], cap_end=True)
            m.tube([(*(mid_p + (end - mid_p) * 0.5), r * 0.48), (*end, 0.0012)], segs=5, mat=col[tip])
            hang += [(mid_p, way), (a + way * long * 0.85, way)]
        p, q = fine[-1], fine[-1] + unit(fine[-1] - fine[-2]) * thick * 4
        m.tube([(*p, thick * 0.40), (*q, 0.0012)], segs=5, mat=col[tip])
    return hang


def stag_fight(c):
    """Its idle and its fight: the antlers put down as a guard; down and pawing before a charge; the charge, and the toss."""
    c.station("base", {"neck": (0, -4, 0), "head": (0, -4, 0)})
    c.station("SWAY", {"move:hips": (0, -0.004, 0), "neck": (0, 8, -3), "head": (0, 9, 3), "tail": (14, 0, 16), "chest": (0, 0, 1)})
    c.station("BLOCK", {"move:hips": (-0.05, -0.035, 0), "hips": (0, 0, -3), "chest": (0, -5, -4), "neck": (0, 8, -40), "head": (0, 6, -16), "tail": (0, 0, -10), "at:FR": (0.03, 0, 0.012), "at:FL": (0.03, 0, -0.012), "at:HR": (-0.03, 0, 0.01), "at:HL": (-0.03, 0, -0.01)})
    c.station("WINDUP", {"move:hips": (-0.085, -0.02, 0), "hips": (0, 0, -5), "chest": (0, 2, -5), "neck": (0, 2, -50), "head": (0, 0, -24), "tail": (0, 0, 34), "free:FL": 1.0, "at:FL": (0.055, 0.115, 0), "at:FR": (0.02, 0, 0), "at:HR": (-0.02, 0, 0), "at:HL": (-0.04, 0, 0)})
    c.station("OVER", {"move:hips": (0.07, -0.03, 0), "hips": (0, 0, -3), "chest": (0, 0, -4), "neck": (0, 0, -48), "head": (0, 0, -24), "tail": (0, 0, 40), "at:FL": (0.10, 0, 0), "at:FR": (0.03, 0, 0)})
    c.station("STRIKE", {"move:hips": (0.135, -0.035, 0), "hips": (0, 0, 11), "chest": (0, -5, 7), "neck": (0, -12, -22), "head": (0, -16, 6), "tail": (0, 0, 40), "free:FL": 1.0, "at:FL": (0.05, 0.05, 0), "free:FR": 1.0, "at:FR": (-0.01, 0.02, 0), "at:HR": (0.05, 0, 0), "at:HL": (0.0, 0, 0)})
    c.poses(BODY_POSES)


def rustantler(m, make_mat):
    """The Rustantler: a stag the red of old iron, its antlers like something dug up, flaking rust, the points worn bright."""
    col = palette(make_mat, "ra", {
        "back": ((176, 78, 40),), "coat": ((142, 56, 32),), "pale": ((206, 148, 104),), "dark": ((66, 34, 28),), "mane": ((96, 38, 26),), "hoof": ((34, 28, 28), 0.0, 0.5), "nose": ((24, 18, 18), 0.0, 0.4),
        "iron": ((104, 66, 50), 0.0, 0.6, 0.45), "bright": ((226, 178, 128), 0.0, 0.35, 0.55), "eye": ((255, 170, 70), 0.8),
    })
    c, b = stag(m, col)
    dice = Dice(31)
    antlers(c, "iron", "bright", (0.272, 0.722, 0.022), 0.205, 0.262, (
        (0.06, 0.125, (1.0, 0.25, 0.25)), (0.28, 0.12, (0.95, 0.5, 0.35)), (0.52, 0.125, (0.75, 0.8, 0.2)), (0.66, 0.10, (-0.5, 0.8, 0.5)), (0.80, 0.11, (0.5, 0.9, 0.35)),
    ), 0.0165)
    for s in (-1, 1):
        m.sphere((0.318, 0.697, s * 0.033), (0.009, 0.009, 0.007), col["eye"], subdiv=1)
    c.hold("head")
    for p, n in spots(b, 60, 0.026, lambda q, n: (q[:, 0] > 0.12) & (q[:, 0] < 0.265) & (q[:, 1] > 0.36) & (q[:, 1] < 0.62) & (n[:, 0] > -0.55)):
        c.lock(p - n * 0.008, n * 0.5 + np.array((-0.15, -1.0, 0)), dice(0.055, 0.085), 0.030, "mane" if dice() > 0.35 else "dark" if dice() > 0.5 else "coat", out=-n, curl=0.08)
        c.hold(b.holds(p))
    stag_fight(c)
    c.finish()


def red_hart(m, make_mat):
    """The Red Hart: a giant of a stag, near black below and ember above, its antlers a great tree hung with leaves that burn and are not used up."""
    col = palette(make_mat, "rh", {
        "back": ((172, 40, 26),), "coat": ((122, 24, 22),), "pale": ((196, 92, 44),), "dark": ((34, 18, 20),), "mane": ((72, 16, 20),), "hoof": ((20, 16, 18), 0.0, 0.4), "nose": ((16, 12, 14), 0.0, 0.4),
        "beam": ((66, 42, 36), 0.0, 0.7), "tip": ((224, 176, 120), 0.0, 0.5), "eye": ((255, 226, 120), 1.0),
        "gold": ((255, 190, 62), 0.95), "flame": ((255, 122, 34), 0.95), "ember": ((226, 58, 24), 0.8), "leaf": ((158, 40, 26), 0.25),
    })
    c, b = stag(m, col, heavy=1.13, tris=1900)
    dice = Dice(33)
    hang = antlers(c, "beam", "tip", (0.272, 0.722, 0.024), 0.31, 0.325, (
        (0.05, 0.15, (1.0, 0.2, 0.3)), (0.22, 0.14, (0.9, 0.55, 0.45)), (0.40, 0.15, (0.7, 0.75, 0.15)), (0.46, 0.15, (-0.75, 0.55, 0.45)), (0.60, 0.14, (0.35, 1.0, -0.35)), (0.70, 0.15, (-0.35, 0.75, 0.6)), (0.82, 0.13, (0.65, 0.8, 0.2)), (0.90, 0.12, (-0.5, 1.0, -0.2)),
    ), 0.0205)
    for s in (-1, 1):
        m.sphere((0.318, 0.697, s * 0.034), (0.011, 0.010, 0.008), col["eye"], subdiv=1)
    for i in range(124):
        p, way = hang[i % len(hang)]
        at = p + np.array((dice(-0.022, 0.022), dice(-0.012, 0.012), dice(-0.022, 0.022)))
        heat = dice()
        c.leaf(at, (dice(-0.6, 0.6), -1.0 + dice(0, 0.75), dice(-0.6, 0.6)), dice(0.036, 0.058), dice(0.024, 0.034), "gold" if heat > 0.72 else "flame" if heat > 0.36 else "ember" if heat > 0.12 else "leaf", face=(dice(-1, 1), dice(-1, 1), dice(-1, 1)))
    c.hold("head")
    # A mane of leaves down the throat and over the shoulders, burning at its edge.
    for p, n in spots(b, 105, 0.0235, lambda q, n: (q[:, 0] > 0.03) & (q[:, 1] > 0.36) & (q[:, 1] < 0.645) & (q[:, 0] < 0.275) & (q[:, 1] > 0.42 - (q[:, 0] - 0.03) * 0.6)):
        low = p[0] < 0.10 or dice() > 0.80
        c.lock(p - n * 0.008, n * 0.55 + np.array((-0.55, -0.85, 0)), dice(0.065, 0.10), 0.038, ("flame" if dice() > 0.6 else "ember") if low else "mane" if dice() > 0.4 else "coat", out=-n, curl=0.08)
        c.hold(b.holds(p))
    # Embers that rise from the tracks it leaves and the line of its back.
    for x in (-0.25, -0.19, -0.13, -0.07, -0.01, 0.05):
        near = b.verts[np.argmin(np.linalg.norm(b.verts - np.array((x, 0.56, 0)), axis=1))]
        c.lock(near - np.array((0, 0.01, 0)), (-0.9, 0.75, dice(-0.2, 0.2)), dice(0.05, 0.075), 0.026, "ember" if dice() > 0.4 else "flame", out=(0, 1, 0), curl=0.2)
        c.hold(b.holds(near))
    for s, bones in (("R", 1), ("L", -1)):
        for x, bone in ((0.122, f"hoof{s}"), (-0.218, f"toe{s}")):
            for i in range(5):
                a = i / 5 * TAU + 0.4
                c.leaf((x + math.cos(a) * 0.014, 0.052, bones * 0.065 + math.sin(a) * 0.014), (math.cos(a) * 0.6 - 0.5, 0.9, math.sin(a) * 0.6), 0.045, 0.020, "flame" if i % 2 else "ember", face=(1, 0, 0.3))
            c.hold(bone)
    stag_fight(c)
    c.finish()


# ---------------------------------------------------------------- the bog

def arms(c, shoulder, elbow, wrist, pole, parent="chest"):
    """Two arms that reach (`AR`, `AL`): places for the right one."""
    for s, k in (("R", 1), ("L", -1)):
        flip = np.array((1, 1, k))
        c.bones.update({f"arm{s}": (parent, tuple(shoulder * flip)), f"fore{s}": (f"arm{s}", tuple(elbow * flip)), f"hand{s}": (f"fore{s}", tuple(wrist * flip))})
        c.limb(f"A{s}", f"arm{s}", f"fore{s}", f"hand{s}", np.array(pole) * flip, plant=False)


def legs(c, hip, knee, ankle, pole=(1, 0, 0.3)):
    for s, k in (("R", 1), ("L", -1)):
        flip = np.array((1, 1, k))
        c.bones.update({f"thigh{s}": ("hips", tuple(hip * flip)), f"shin{s}": (f"thigh{s}", tuple(knee * flip)), f"foot{s}": (f"shin{s}", tuple(ankle * flip))})
        c.limb(f"L{s}", f"thigh{s}", f"shin{s}", f"foot{s}", np.array(pole) * flip)


def both(name, value):
    """The same dial for the right and the left of a pair, the way across turned round."""
    x, y, z = value
    return {f"{name}R": (x, y, z), f"{name}L": (x, y, -z)}


def mire_paint(mid, normal, names, seed=1, damp=0.10):
    """Moss above, mud below and at the water's edge."""
    n = noise3(mid, 15, seed) * 0.35
    out = []
    for p, up, name, j in zip(mid, normal[:, 1], names, n):
        if name == "body":
            v = up + j
            name = "moss_hi" if v > 0.82 else "moss" if v > 0.30 else "moss_dark" if v > -0.10 else "mud"
            if p[1] < damp + j * 0.1:
                name = "wet" if up < 0.4 else "mud"
        out.append(name)
    return out


def mirelurk(m, make_mat):
    """The Mirelurk: a hump of moss and reeds that opens its eyes, with arms too long for it."""
    col = palette(make_mat, "ml", {
        "moss_hi": ((146, 160, 66),), "moss": ((98, 122, 52),), "moss_dark": ((64, 84, 44),), "mud": ((76, 62, 44),), "wet": ((44, 38, 32), 0.0, 0.35), "maw": ((18, 14, 14), 0.0, 0.6),
        "eye": ((236, 240, 96), 1.0), "eye_low": ((190, 206, 70), 0.8), "slit": ((20, 22, 12),), "tooth": ((176, 164, 120),), "reed": ((152, 144, 78),), "cat": ((94, 58, 36),), "cap": ((176, 206, 150), 0.45), "claw": ((32, 30, 28), 0.0, 0.5),
    })
    c = Creature(m, col, {"root": (None, (0, 0, 0)), "hips": ("root", (-0.06, 0.06, 0)), "chest": ("hips", (-0.03, 0.18, 0)), "head": ("chest", (0.10, 0.26, 0))})
    arms(c, np.array((0.03, 0.29, 0.17)), np.array((0.11, 0.27, 0.33)), np.array((0.30, 0.075, 0.275)), (0.1, 0.9, 0.5))
    b = c.clay(soft=0.07)
    b.ball((-0.06, 0.19, 0), (0.245, 0.21, 0.225), "body", "chest")
    b.ball((-0.12, 0.33, 0.02), (0.165, 0.135, 0.15), "body", "chest")
    b.ball((-0.22, 0.18, -0.03), (0.13, 0.13, 0.15), "body", "hips")
    b.ball((-0.04, 0.02, 0), (0.33, 0.055, 0.30), "body", "hips", soft=0.05)
    b.ball((0.145, 0.265, 0), (0.125, 0.10, 0.145), "body", "head", soft=0.05)
    b.ball((0.20, 0.335, 0), (0.075, 0.032, 0.125), "body", "head", soft=0.03)     # the brow
    b.ball((0.205, 0.165, 0), (0.085, 0.045, 0.105), "body", "head", soft=0.04)     # the jaw
    b.ball((0.275, 0.222, 0), (0.085, 0.021, 0.098), "maw", "head", soft=0.012, cut=True)
    for s, k in (("R", 1), ("L", -1)):
        b.limb((0.0, 0.27, k * 0.15), (0.11, 0.27, k * 0.33), 0.080, 0.052, "body", f"arm{s}", soft=0.05)
        b.limb((0.11, 0.27, k * 0.33), (0.29, 0.085, k * 0.275), 0.050, 0.047, "body", f"fore{s}", soft=0.03)
        b.ball((0.315, 0.060, k * 0.272), (0.062, 0.042, 0.060), "body", f"hand{s}", soft=0.03)
        for i in (-1, 0, 1):
            b.limb((0.33, 0.058, k * 0.272 + i * 0.032), (0.400, 0.028, k * 0.272 + i * 0.050), 0.025, 0.018, "body", f"hand{s}", soft=0.012)
    b.set(1900, step=0.012, rough=((0.016, 13), (0.006, 36)), floor=0.0, paint=lambda p, n, names: ["maw" if abs(q[1] - 0.222) < 0.022 and q[0] > 0.17 and abs(q[2]) < 0.095 and nn[0] < 0.75 else name for q, nn, name in zip(p, n, mire_paint(p, n, names))], fine=lambda p: ((p[:, 0] > 0.12) & (p[:, 1] > 0.12)) * 0.7)
    dice = Dice(41)
    # Eyes: two great ones under the brow, and lesser ones that should not be there.
    for s in (-1, 1):
        m.sphere((0.252, 0.292, s * 0.056), (0.022, 0.025, 0.027), col["eye"], subdiv=2)
        m.box((0.008, 0.040, 0.008), (0.273, 0.292, s * 0.057), col["slit"])
        m.sphere((0.232, 0.318, s * 0.106), (0.013, 0.013, 0.014), col["eye_low"], subdiv=1)
    m.sphere((0.262, 0.330, 0.016), (0.011, 0.011, 0.012), col["eye_low"], subdiv=1)
    for i in range(9):
        z = -0.08 + i * 0.02
        c.leaf((0.272 - abs(z) * 0.45, 0.246, z), (0.1, -1, dice(-0.2, 0.2)), dice(0.030, 0.046), 0.014, "tooth", face=(1, 0, 0))
        c.leaf((0.268 - abs(z) * 0.45, 0.192, z + 0.01), (0.15, 1, dice(-0.2, 0.2)), dice(0.022, 0.034), 0.013, "tooth", face=(1, 0, 0))
    c.hold("head")
    for s, k in (("R", 1), ("L", -1)):
        for i in (-1, 0, 1):
            c.lock((0.392, 0.030, k * 0.272 + i * 0.049), (1, -0.18, i * 0.25), 0.066, 0.024, "claw", out=(0, -1, 0), curl=0.1, thick=0.7)
        c.hold(f"hand{s}")
    # Moss that hangs: from the brow, the arms and the flanks.
    for p, n in spots(b, 64, 0.04, lambda q, n: (q[:, 1] > 0.10) & (n[:, 1] < 0.45) & (n[:, 1] > -0.75) & ~((q[:, 0] > 0.2) & (np.abs(q[:, 2]) < 0.15))):
        c.lock(p - n * 0.006, n * 0.25 + np.array((0, -1, 0)), dice(0.055, 0.115), 0.034, ("moss", "moss_dark", "moss_hi")[int(dice(0, 2.99))], out=-n, curl=0.05, thick=0.3)
        c.hold(b.holds(p))
    for i in range(7):
        z = -0.105 + i * 0.035
        c.lock((0.262 - abs(z) * 0.5, 0.345, z), (0.35, -0.55, z * 2), dice(0.035, 0.06), 0.032, "moss_hi" if i % 2 else "moss", out=(1, 0, 0), curl=0.1, thick=0.3)
    c.hold("head")
    # What grows on it: rushes, a few pale caps.
    for x, z, h in ((-0.16, 0.05, 0.24), (-0.10, -0.06, 0.20), (-0.21, -0.03, 0.18), (-0.06, 0.07, 0.15), (-0.13, 0.0, 0.27)):
        for i in range(4):
            c.lock((x + dice(-0.02, 0.02), 0.43 - abs(x + 0.12) * 0.5, z + dice(-0.02, 0.02)), (dice(-0.5, 0.2), 1, dice(-0.35, 0.35)), h * dice(0.55, 0.9), 0.013, "reed" if i % 2 else "moss_hi", out=(dice(-1, 1), 0, dice(-1, 1)), curl=0.16, thick=0.3)
        a = np.array((x, 0.42 - abs(x + 0.12) * 0.4, z))
        e = a + np.array((-0.16, 1, z * 1.2)) * h
        m.tube([(*a, 0.0045), (*e, 0.003)], segs=4, mat=col["reed"])
        m.tube([(*(a + (e - a) * 0.72), 0.004), (*(a + (e - a) * 0.76), 0.0115), (*(a + (e - a) * 0.92), 0.0115), (*(a + (e - a) * 0.95), 0.003)], segs=6, mat=col["cat"])
    c.hold("chest")
    for p, n in spots(b, 9, 0.06, lambda q, n: (q[:, 1] > 0.26) & (q[:, 0] < -0.02) & (n[:, 1] > 0.1)):
        q = p + n * 0.02
        m.prism(tuple(p - n * 0.008), 0.006, 0.005, 0.03, 5, col["tooth"])
        m.prism((p[0], p[1] + 0.020, p[2]), dice(0.018, 0.028), 0.004, 0.018, 7, col["cap"])
        c.hold(b.holds(q))
    c.station("SWAY", {"chest": (0, 0, 1.5), "move:chest": (0, 0.008, 0), "head": (0, 8, 2)})
    c.station("BLOCK", {"move:hips": (-0.04, -0.135, 0), "chest": (0, 0, -3), "head": (0, 4, 8), **both("at:A", (0.02, 0.135, -0.135)), **both("pole:A", (0.2, 0.6, 0.6))})
    c.station("WINDUP", {"move:hips": (-0.03, 0.02, 0), "chest": (0, 0, 17), "head": (0, 0, -8), "at:AL": (-0.20, 0.48, -0.06), "at:AR": (-0.13, 0.34, 0.04), "pole:AL": (-1, 0.2, -0.8), "pole:AR": (-1, 0.2, 0.8), "handL": (0, 0, 40), "handR": (0, 0, 40)})
    c.station("OVER", {"move:hips": (0.03, 0.02, 0), "chest": (0, 0, 2), "head": (0, 0, 2), "at:AL": (0.06, 0.40, 0.06), "at:AR": (0.04, 0.30, -0.02), "pole:AL": (-0.4, 0.6, -0.6), "pole:AR": (-0.4, 0.6, 0.6), "handL": (0, 0, 20), "handR": (0, 0, 20)})
    c.station("STRIKE", {"move:hips": (0.07, -0.01, 0), "chest": (0, 4, -13), "head": (0, -3, 15), "at:AL": (0.125, 0.095, 0.12), "at:AR": (0.10, 0.09, -0.09), "handL": (0, 0, 4), "handR": (0, 0, 4)})
    c.poses(BODY_POSES)
    c.finish()


def old_sallow(m, make_mat):
    """Old Sallow: what the bog grew round when the tree went down: a giant of mud and moss, bent under a willow rooted in its back."""
    col = palette(make_mat, "os", {
        "moss_hi": ((128, 140, 66),), "moss": ((84, 102, 50),), "moss_dark": ((54, 70, 42),), "mud": ((72, 58, 44),), "wet": ((42, 36, 32), 0.0, 0.35), "maw": ((16, 12, 12),),
        "bark": ((104, 88, 68),), "bark_dark": ((66, 54, 44),), "root": ((90, 74, 56),),
        "leaf_hi": ((190, 196, 96),), "leaf": ((142, 160, 74),), "leaf_dark": ((92, 116, 60),), "eye": ((255, 208, 92), 1.0), "ember": ((198, 232, 120), 0.7), "stone": ((112, 116, 108),),
    })
    c = Creature(m, col, {"root": (None, (0, 0, 0)), "hips": ("root", (-0.04, 0.19, 0)), "chest": ("hips", (-0.03, 0.29, 0)), "head": ("chest", (0.10, 0.44, 0)), "tree": ("chest", (-0.12, 0.46, 0)), "fronds": ("tree", (-0.14, 0.76, 0))})
    arms(c, np.array((0.015, 0.435, 0.185)), np.array((0.035, 0.275, 0.275)), np.array((0.145, 0.10, 0.245)), (-0.6, 0.1, 0.7))
    legs(c, np.array((-0.03, 0.20, 0.09)), np.array((0.015, 0.11, 0.115)), np.array((-0.01, 0.035, 0.12)))
    b = c.clay(soft=0.06)
    b.ball((-0.03, 0.37, 0), (0.155, 0.145, 0.175), "body", "chest")
    b.ball((-0.10, 0.45, 0), (0.13, 0.095, 0.15), "body", "chest")
    b.ball((0.0, 0.245, 0), (0.135, 0.115, 0.145), "body", "hips")
    b.ball((0.145, 0.425, 0), (0.072, 0.066, 0.072), "body", "head", soft=0.035)
    b.ball((0.180, 0.462, 0), (0.044, 0.021, 0.066), "body", "head", soft=0.02)
    b.ball((0.172, 0.370, 0), (0.048, 0.030, 0.054), "body", "head", soft=0.025)
    b.ball((0.220, 0.396, 0), (0.045, 0.011, 0.044), "maw", "head", soft=0.008, cut=True)
    for s, k in (("R", 1), ("L", -1)):
        b.ball((-0.01, 0.452, k * 0.165), (0.088, 0.078, 0.078), "body", f"arm{s}", soft=0.05)
        b.limb((0.015, 0.435, k * 0.185), (0.035, 0.275, k * 0.275), 0.062, 0.050, "body", f"arm{s}", soft=0.03)
        b.limb((0.035, 0.275, k * 0.275), (0.140, 0.115, k * 0.246), 0.052, 0.058, "body", f"fore{s}", soft=0.03)
        b.ball((0.155, 0.085, k * 0.243), (0.058, 0.052, 0.056), "body", f"hand{s}", soft=0.03)
        for i in (-1.2, -0.4, 0.4, 1.2):
            b.limb((0.17, 0.072, k * 0.243 + i * 0.024), (0.215, 0.026, k * 0.243 + i * 0.034), 0.018, 0.010, "root", f"hand{s}", soft=0.012)
        b.limb((-0.03, 0.20, k * 0.085), (0.015, 0.11, k * 0.115), 0.088, 0.070, "body", f"thigh{s}", soft=0.04)
        b.limb((0.015, 0.11, k * 0.115), (-0.01, 0.03, k * 0.12), 0.068, 0.072, "body", f"shin{s}", soft=0.03)
        for i in (-1, 0, 1):
            b.limb((0.02, 0.03, k * 0.12 + i * 0.03), (0.085, 0.014, k * 0.12 + i * 0.048), 0.028, 0.014, "root", f"foot{s}", soft=0.015)
    b.set(2200, step=0.011, rough=((0.013, 15), (0.005, 42)), floor=0.0, paint=lambda p, n, names: ["maw" if abs(q[1] - 0.396) < 0.012 and q[0] > 0.17 and abs(q[2]) < 0.042 and nn[0] < 0.75 else name for q, nn, name in zip(p, n, mire_paint(p, n, names, 6, 0.07))], fine=lambda p: ((p[:, 0] > 0.10) & (p[:, 1] > 0.34) & (np.abs(p[:, 2]) < 0.09)) * 0.9)
    dice = Dice(43)
    for s in (-1, 1):
        m.sphere((0.206, 0.436, s * 0.029), (0.012, 0.0125, 0.0135), col["eye"], subdiv=1)
    for i in range(9):      # a beard of hanging moss
        z = (i - 4) * 0.013
        c.lock((0.200 - abs(z) * 0.5, 0.362, z), (0.12, -1, z * 4), dice(0.08, 0.135) * (1.2 - abs(z) * 8), 0.022, ("moss", "moss_hi", "leaf_dark")[i % 3], out=(-1, 0, 0), curl=0.12, thick=0.35)
    c.hold("head")
    for p, n in spots(b, 74, 0.036, lambda q, n: (q[:, 1] > 0.12) & (n[:, 1] < 0.4) & (n[:, 1] > -0.8) & ~((q[:, 0] > 0.11) & (np.abs(q[:, 2]) < 0.10) & (q[:, 1] > 0.33))):
        c.lock(p - n * 0.006, n * 0.22 + np.array((0, -1, 0)), dice(0.05, 0.10), 0.028, ("moss", "moss_dark", "moss_hi")[int(dice(0, 2.99))], out=-n, curl=0.05, thick=0.3)
        c.hold(b.holds(p))
    # The willow: roots gripping the shoulders, a leaning bole, limbs, and the long leaves hanging all round.
    for a, r in ((20, 0.16), (75, 0.17), (130, 0.14), (200, 0.13), (255, 0.15), (310, 0.17), (345, 0.15)):
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        out = np.array((-0.12 + ca * r * 0.95, 0.43 - 0.05 * abs(sa) - (0.04 if ca < 0 else 0.0), sa * r * 1.1))
        mid_p = np.array((-0.12 + ca * r * 0.52, 0.532, sa * r * 0.55))
        m.tube([(-0.125 + ca * 0.02, 0.60, sa * 0.02, 0.030), (*mid_p, 0.020), (*(out + np.array((0, 0.035, 0))), 0.013), (*(out - np.array((0, 0.05, 0))), 0.005)], segs=5, mat=col["root" if a % 2 else "bark"])
    c.hold("chest")
    m.tube([(-0.115, 0.48, 0.0, 0.052), (-0.135, 0.57, 0.008, 0.044), (-0.165, 0.65, 0.004, 0.038), (-0.155, 0.725, -0.012, 0.032), (-0.125, 0.785, -0.004, 0.022)], segs=7, mat=col["bark"])
    m.sphere((-0.118, 0.625, -0.028), (0.016, 0.022, 0.016), col["bark_dark"], subdiv=1)
    ends = []
    for a, r, y, w in ((15, 0.145, 0.775, 0.017), (70, 0.195, 0.735, 0.017), (125, 0.165, 0.765, 0.016), (180, 0.185, 0.72, 0.016), (235, 0.17, 0.755, 0.016), (290, 0.20, 0.74, 0.017), (335, 0.14, 0.79, 0.015)):
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        o = np.array((-0.145, 0.70, 0))
        e = np.array((-0.145 + ca * r, y - 0.025, sa * r))
        k = np.array((-0.145 + ca * r * 0.55, y + 0.005, sa * r * 0.55))
        m.tube([(*o, w), (*k, w * 0.7), (*e, w * 0.3)], segs=5, mat=col["bark"])
        ends += [(k, a), (e, a), ((k + e) / 2, a)]
    c.hold("tree")
    crown = c.clay(soft=0.06)
    crown.ball((-0.145, 0.782, 0), (0.135, 0.078, 0.15), "leaf", "tree")
    for e, a in ends[1::3]:
        crown.ball((e[0], e[1] - 0.012, e[2]), (0.062, 0.050, 0.066), "leaf", "tree")
    crown.set(420, step=0.014, rough=((0.022, 17), (0.010, 40)), paint=lambda p, n, names: ["leaf_hi" if v > 0.62 else "leaf" if v > 0.0 else "leaf_dark" for v in n[:, 1] + noise3(p, 20, 8) * 0.3])
    for i in range(50):
        a = i / 50 * TAU * 2 + dice(-0.1, 0.1)
        r = 0.215 if i < 25 else dice(0.12, 0.18)
        r *= dice(0.9, 1.08)
        ca, sa = math.cos(a), math.sin(a)
        top = np.array((-0.145 + ca * r * 0.92, 0.765 - (r - 0.12) * 0.42, sa * r * 1.02))
        front = max(0.0, ca) ** 2      # shorter before its face
        long = dice(0.27, 0.46) * (1 - 0.52 * front)
        out = np.array((ca, 0, sa))
        hang = [top, top + out * 0.024 + np.array((0, -long * 0.5, 0)), top + out * 0.006 + np.array((0, -long, 0))]
        side = np.cross(out, (0, 1, 0))
        name = ("leaf", "leaf_hi", "leaf_dark")[i % 3]
        for q, p in zip(hang[:-1], hang[1:]):
            c.lock(q + np.array((0, 0.02, 0)), p - q + np.array((0, -0.02, 0)), np.linalg.norm(p - q) * 1.18, 0.027, name, out=out, curl=0.02, thick=0.3)
            c.leaf(q + (p - q) * 0.4, (p - q) + side * 0.07, 0.08, 0.020, "leaf_hi" if name != "leaf_hi" else "leaf", face=out)
            c.leaf(q + (p - q) * 0.7, (p - q) - side * 0.07, 0.08, 0.020, name, face=out)

    def hung(p):
        t = min(1.0, max(0.0, (0.78 - p[1]) / 0.35))
        return {"tree": 1 - t, "fronds": t}
    c.hold(hung)
    # Lights that have settled in it.
    for i in range(9):
        a = dice(0, TAU)
        c.leaf((-0.145 + math.cos(a) * 0.19, dice(0.45, 0.72), math.sin(a) * 0.2), (0, 1, 0), 0.022, 0.018, "ember")
    c.hold(hung)
    c.station("SWAY", {"chest": (0, 2, -2), "head": (0, 8, 2), "tree": (1.5, 0, 1.5), "fronds": (4, 0, 5), **both("at:A", (0.0, 0.006, 0))})
    c.station("BLOCK", {"move:hips": (-0.03, -0.055, 0), "chest": (0, 0, -9), "head": (0, 0, 4), "tree": (0, 0, 3), "fronds": (0, 0, 8), "at:AL": (0.10, 0.20, 0.14), "at:AR": (0.09, 0.14, -0.13), **both("pole:A", (0.3, 0.4, 0.5))})
    c.station("WINDUP", {"move:hips": (-0.035, 0.005, 0), "chest": (0, 14, 14), "head": (0, -10, -6), "tree": (0, 0, 4), "fronds": (0, 0, -16), "at:AL": (-0.10, 0.50, -0.06), "at:AR": (-0.02, 0.05, 0.03), "pole:AL": (-1, 0.1, -0.7), "handL": (0, 0, 50), "at:LL": (-0.05, 0, 0)})
    c.station("OVER", {"move:hips": (0.02, 0.0, 0), "chest": (0, 2, 0), "head": (0, 0, 2), "tree": (0, 0, 4), "fronds": (0, 0, 14), "at:AL": (0.10, 0.44, 0.04), "at:AR": (0.0, 0.04, 0.02), "pole:AL": (-0.5, 0.4, -0.7), "handL": (0, 0, 20), "at:LL": (0.03, 0.03, 0)})
    c.station("STRIKE", {"move:hips": (0.075, -0.05, 0), "hips": (0, -6, -3), "chest": (0, -14, -17), "head": (0, 14, 16), "tree": (0, 0, -5), "fronds": (0, 0, 26), "at:AL": (0.21, 0.055, 0.11), "at:AR": (-0.03, 0.085, 0.03), "handL": (0, 0, 4), "at:LL": (0.14, 0, 0), "at:LR": (-0.02, 0, 0)})
    c.poses(ARM_POSES)
    c.finish()


# ---------------------------------------------------------------- the glowing wood

def gloamcap(m, make_mat):
    """The Gloamcap: a great mushroom that has got up: a pale stalk on two root legs, lit from under by its own gills."""
    col = palette(make_mat, "gc", {
        "cap": ((78, 52, 128),), "cap_hi": ((118, 78, 170),), "cap_dark": ((46, 32, 84),), "spot": ((150, 255, 224), 0.9), "rim": ((110, 226, 220), 0.55),
        "gill": ((96, 240, 212), 1.0), "gill_dark": ((40, 132, 138), 0.55), "stalk": ((196, 186, 204),), "stalk_hi": ((226, 220, 226),), "stalk_dark": ((126, 112, 150),), "root": ((92, 76, 108),), "eye": ((16, 12, 24), 0.0, 0.3), "glint": ((190, 255, 236), 1.0), "mote": ((170, 255, 228), 1.0),
    })
    c = Creature(m, col, {"root": (None, (0, 0, 0)), "hips": ("root", (-0.01, 0.15, 0)), "chest": ("hips", (-0.015, 0.26, 0)), "cap": ("chest", (0.0, 0.46, 0))})
    arms(c, np.array((0.01, 0.345, 0.075)), np.array((0.0, 0.245, 0.150)), np.array((0.085, 0.165, 0.150)), (-0.7, -0.2, 0.6))
    legs(c, np.array((-0.01, 0.17, 0.055)), np.array((0.025, 0.095, 0.085)), np.array((0.0, 0.03, 0.095)))
    b = c.clay(soft=0.035)
    b.limb((-0.015, 0.205, 0), (-0.005, 0.36, 0), 0.098, 0.070, "stalk", "chest")
    b.limb((-0.005, 0.36, 0), (0.0, 0.48, 0), 0.068, 0.062, "stalk", "cap")
    b.ball((-0.015, 0.19, 0), (0.105, 0.08, 0.105), "stalk", "hips")
    for s, k in (("R", 1), ("L", -1)):
        b.limb((-0.01, 0.17, k * 0.055), (0.025, 0.095, k * 0.085), 0.056, 0.042, "stalk", f"thigh{s}")
        b.limb((0.025, 0.095, k * 0.085), (0.0, 0.035, k * 0.095), 0.042, 0.044, "root", f"shin{s}", soft=0.02)
        for a in (-50, -8, 34, 150):
            ca, sa = math.cos(math.radians(a * k)), math.sin(math.radians(a * k))
            b.limb((ca * 0.015, 0.032, k * 0.095 + sa * 0.015), (ca * 0.088, 0.010, k * 0.095 + sa * 0.075), 0.026, 0.009, "root", f"foot{s}", soft=0.015)
        b.limb((0.01, 0.345, k * 0.070), (0.0, 0.245, k * 0.150), 0.030, 0.021, "stalk", f"arm{s}", soft=0.02)
        b.limb((0.0, 0.245, k * 0.150), (0.080, 0.172, k * 0.150), 0.021, 0.021, "stalk", f"fore{s}", soft=0.012)
        for i in (-1, 0, 1):
            b.limb((0.085, 0.165, k * 0.150 + i * 0.010), (0.135, 0.125 + abs(i) * 0.006, k * 0.150 + i * 0.032), 0.013, 0.007, "root", f"hand{s}", soft=0.01)

    def paint(mid, normal, names):
        n = noise3(mid * np.array((1, 0.25, 1)), 46, 3) * 0.4
        out = []
        for p, up, name, j in zip(mid, normal[:, 1], names, n):
            if name == "stalk":
                name = "stalk_hi" if j > 0.17 else "stalk_dark" if j < -0.20 or p[1] < 0.15 or up < -0.55 else "stalk"
            out.append(name)
        return out
    b.set(1500, step=0.0095, rough=((0.006, 24),), floor=0.0, paint=paint)
    dice = Dice(51)
    # A face: two dark hollows with a light a long way in.
    for s in (-1, 1):
        m.sphere((0.064, 0.352, s * 0.031), (0.018, 0.028, 0.0185), col["eye"], subdiv=1, rot=(0, 0, 0.12))
        m.sphere((0.077, 0.348, s * 0.031), (0.009, 0.014, 0.009), col["glint"], subdiv=1)
    m.sphere((0.075, 0.298, 0), (0.012, 0.011, 0.022), col["eye"], subdiv=1)
    c.hold("cap")
    # The frill round its neck.
    for i in range(18):
        a = i / 18 * TAU
        c.lock((math.cos(a) * 0.064, 0.425, math.sin(a) * 0.064), (math.cos(a) * 0.8, -0.9, math.sin(a) * 0.8), dice(0.045, 0.065), 0.036, "stalk_hi" if i % 2 else "stalk", out=(-math.cos(a), 0, -math.sin(a)), curl=0.1, thick=0.3)
    c.hold("cap")
    # The cap: a bell with a lip, lumpy; gills under it, every other one burning.
    segs = 22
    spec = ((0.302, 0.442), (0.312, 0.462), (0.292, 0.515), (0.245, 0.575), (0.175, 0.632), (0.095, 0.668), (0.03, 0.680))
    rings = []
    for j, (r, y) in enumerate(spec):
        ring = []
        for i in range(segs):
            a = i / segs * TAU
            w = 1 + 0.035 * math.sin(a * 3 + 1) + dice(-0.018, 0.018)
            ring.append((math.cos(a) * r * w, y + (0.014 * math.sin(a * 5) if j < 2 else dice(-0.007, 0.007)) - 0.02 * math.cos(a) * (1 - j / 7), math.sin(a) * r * w))
        rings.append(ring)
    m.loft(rings, col["cap"], cap_start=False, seg_mats=[col[n] for n in ("rim", "cap_dark", "cap", "cap", "cap_hi", "cap_hi")])
    under = [[(math.cos(i / segs * TAU) * r, y, math.sin(i / segs * TAU) * r) for i in range(segs)] for r, y in ((0.302, 0.440), (0.19, 0.487), (0.06, 0.492))]
    m.loft(under, col["gill_dark"], cap_start=False)
    for i in range(30):
        a = i / 30 * TAU
        ca, sa = math.cos(a), math.sin(a)
        t = 0.0045
        nx, nz = -sa * t, ca * t
        pts = [(0.062, 0.492), (0.062, 0.452), (0.19, 0.442), (0.292, 0.432), (0.296, 0.446), (0.19, 0.488)]
        one = [(ca * r + nx, y, sa * r + nz) for r, y in pts]
        two = [(ca * r - nx, y, sa * r - nz) for r, y in pts]
        m.loft([one, two], col["gill"])
    for p_r, a, size in ((0.10, 20, 0.034), (0.19, 75, 0.040), (0.24, 10, 0.036), (0.21, 140, 0.032), (0.255, 200, 0.036), (0.15, 235, 0.036), (0.235, 285, 0.042), (0.265, 325, 0.026), (0.275, 105, 0.026), (0.17, 330, 0.028), (0.285, 48, 0.022), (0.285, 250, 0.022), (0.06, 180, 0.026)):
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        y = float(np.interp(p_r, [0.03, 0.095, 0.175, 0.245, 0.292, 0.312], [0.680, 0.668, 0.632, 0.575, 0.515, 0.462]))
        steep = min(1.2, (p_r / 0.30) ** 2 * 1.25)
        n = unit((ca * math.sin(steep), math.cos(steep), sa * math.sin(steep)))
        m.sphere((ca * p_r + n[0] * 0.003, y + n[1] * 0.003 - 0.012 * ca, sa * p_r + n[2] * 0.003), (size, 0.012, size), col["spot"], subdiv=1, rot=(math.asin(max(-1, min(1, n[2]))), 0, -math.atan2(n[0], n[1])))
    for i in range(14):
        a = dice(0, TAU)
        r = dice(0.13, 0.34)
        c.leaf((math.cos(a) * r, dice(0.28, 0.42), math.sin(a) * r), (0, 1, 0), dice(0.014, 0.024), 0.014, "mote")
    c.hold("cap")
    for x, z, h, bone in ((-0.085, 0.045, 0.07, "chest"), (-0.092, -0.03, 0.05, "chest"), (-0.07, -0.075, 0.045, "hips")):      # its young
        m.tube([(x, 0.21, z, 0.008), (x - 0.02, 0.21 + h, z * 1.15, 0.006)], segs=5, mat=col["stalk_hi"])
        m.prism((x - 0.02, 0.20 + h, z * 1.15), 0.030, 0.006, 0.026, 8, col["cap_hi"])
        m.prism((x - 0.02, 0.197 + h, z * 1.15), 0.024, 0.029, 0.004, 8, col["gill"])
        c.hold(bone)
    c.station("SWAY", {"chest": (2, 0, -1), "cap": (2.5, 5, 2), "move:hips": (0, -0.006, 0), **both("at:A", (0, 0.008, 0.004))})
    c.station("BLOCK", {"move:hips": (-0.03, -0.05, 0), "chest": (0, 0, -8), "cap": (0, 0, -44), "move:cap": (0.04, -0.035, 0), **both("at:A", (-0.05, 0.05, -0.05)), **both("at:L", (-0.005, 0, 0.012))})
    c.station("WINDUP", {"move:hips": (-0.04, -0.005, 0), "chest": (0, 0, 13), "cap": (0, 0, 24), "at:AL": (-0.06, 0.22, -0.07), "at:AR": (-0.06, 0.20, 0.07), "pole:AL": (-1, 0, -0.8), "pole:AR": (-1, 0, 0.8), "at:LL": (-0.04, 0, 0), "at:LR": (0.02, 0, 0)})
    c.station("OVER", {"move:hips": (0.03, 0.01, 0), "chest": (0, 0, 0), "cap": (0, 0, 2), "at:AL": (0.06, 0.18, -0.03), "at:AR": (0.06, 0.17, 0.03), "pole:AL": (-0.6, 0, -0.8), "pole:AR": (-0.6, 0, 0.8), "at:LL": (0.02, 0.02, 0)})
    c.station("STRIKE", {"move:hips": (0.085, -0.035, 0), "chest": (0, 0, -28), "cap": (0, 0, 2), "move:cap": (0.01, 0.0, 0), "at:AL": (0.15, 0.06, 0.02), "at:AR": (0.15, 0.06, -0.02), "at:LL": (0.11, 0, 0), "at:LR": (-0.01, 0, 0)})
    c.poses(BODY_POSES)
    c.finish()


# ---------------------------------------------------------------- fire

def clinker(c, at, normal, size, thick, dice, colour, step=0.0):
    """A flat lump of slag lying on a skin: an uneven five- or six-sided plate, its edges broken back."""
    n = unit(normal)
    u = unit(np.cross(n, (0.31, 0.9, 0.23)))
    v = np.cross(n, u)
    sides = 5 if dice() > 0.5 else 6
    spin = dice(0, TAU)
    rim = [(spin + (i + dice(-0.22, 0.22)) / sides * TAU, dice(0.82, 1.1)) for i in range(sides)]
    at = np.asarray(at, float) + n * step

    def ring(r, h):
        return [tuple(at + (u * math.cos(a) + v * math.sin(a)) * size * r * k + n * h) for a, k in rim]
    c.m.loft([ring(0.80, -thick * 0.5), ring(1.0, thick * 0.35), ring(0.62, thick * 1.0)], c.colours[colour])


def cinderling(m, make_mat):
    """The Cinderling: knee high, all fire inside and slag outside, the one showing through the cracks of the other."""
    col = palette(make_mat, "cd", {
        "white": ((255, 232, 150), 1.0), "gold": ((255, 138, 34), 0.95), "fire": ((222, 66, 16), 0.9), "red": ((150, 28, 14), 0.65),
        "slag": ((74, 66, 66), 0.0, 0.7), "slag_hi": ((104, 94, 90), 0.0, 0.6), "slag_dark": ((46, 40, 44), 0.0, 0.8), "ash": ((138, 128, 122),), "claw": ((26, 22, 24), 0.0, 0.4, 0.3),
    })
    c = Creature(m, col, {"root": (None, (0, 0, 0)), "hips": ("root", (-0.03, 0.16, 0)), "chest": ("hips", (-0.01, 0.22, 0)), "head": ("chest", (0.06, 0.30, 0)), "jaw": ("head", (0.07, 0.265, 0)), "flame": ("chest", (-0.06, 0.34, 0))})
    arms(c, np.array((0.015, 0.275, 0.115)), np.array((-0.005, 0.175, 0.195)), np.array((0.095, 0.095, 0.190)), (-0.8, 0.1, 0.5))
    legs(c, np.array((-0.03, 0.155, 0.065)), np.array((0.02, 0.095, 0.095)), np.array((-0.02, 0.035, 0.10)))
    b = c.clay(soft=0.03)
    b.ball((-0.015, 0.235, 0), (0.115, 0.100, 0.115), "fire", "chest")
    b.ball((-0.03, 0.165, 0), (0.085, 0.065, 0.085), "fire", "hips")
    b.ball((0.095, 0.315, 0), (0.095, 0.072, 0.092), "fire", "head", soft=0.02)
    b.ball((0.105, 0.245, 0), (0.080, 0.028, 0.072), "fire", "jaw", soft=0.006)
    b.ball((0.185, 0.272, 0), (0.095, 0.018, 0.068), "white", "head", soft=0.004, cut=True)
    for s, k in (("R", 1), ("L", -1)):
        b.limb((0.0, 0.275, k * 0.100), (-0.005, 0.175, k * 0.190), 0.040, 0.030, "fire", f"arm{s}", soft=0.02)
        b.limb((-0.005, 0.175, k * 0.190), (0.095, 0.095, k * 0.190), 0.030, 0.040, "fire", f"fore{s}", soft=0.012)
        b.ball((0.108, 0.080, k * 0.190), (0.045, 0.040, 0.045), "fire", f"hand{s}", soft=0.012)
        b.limb((-0.03, 0.155, k * 0.062), (0.02, 0.095, k * 0.095), 0.045, 0.034, "fire", f"thigh{s}", soft=0.02)
        b.limb((0.02, 0.095, k * 0.095), (-0.02, 0.035, k * 0.10), 0.033, 0.034, "fire", f"shin{s}", soft=0.012)
        b.ball((0.012, 0.024, k * 0.10), (0.055, 0.028, 0.042), "fire", f"foot{s}", soft=0.015)

    def heat(mid, normal, names):
        n = noise3(mid, 24, 5)
        core = 1.0 - np.linalg.norm((mid - np.array((0.06, 0.26, 0))) / np.array((0.20, 0.20, 0.22)), axis=1)
        v = n * 0.5 + core * 0.8
        out = ["gold" if a > 0.56 else "fire" if a > 0.0 else "red" for a in v]
        for i in np.nonzero((np.abs(mid[:, 1] - 0.272) < 0.02) & (mid[:, 0] > 0.10))[0]:
            out[i] = "white" if n[i] > -0.2 else "gold"
        return out
    b.set(760, step=0.010, rough=((0.006, 28),), floor=0.0, paint=heat)
    dice = Dice(61)

    # Slag over all of it, plate by plate, with the fire left showing between.
    def mouth(q):
        return (q[:, 0] > 0.085) & (np.abs(q[:, 1] - 0.272) < 0.030) & (np.abs(q[:, 2]) < 0.085)
    trunk = lambda q: (np.abs(q[:, 2]) < 0.125) & (q[:, 1] > 0.15)
    laid = [(p, n, 0.046) for p, n in spots(b, 60, 0.058, lambda q, n: ~mouth(q) & trunk(q))] + [(p, n, 0.037) for p, n in spots(b, 90, 0.043, lambda q, n: ~trunk(q) & (q[:, 1] > 0.015))]
    for p, n, big in laid:
        shade = n[1] * 0.5 + dice(-0.5, 0.5)
        clinker(c, p, n, big * dice(0.92, 1.15), 0.020, dice, "ash" if shade > 0.80 else "slag_hi" if shade > 0.32 else "slag" if shade > -0.3 else "slag_dark", step=0.003)
        c.hold(b.holds(p))
    # Eyes, set in under a heavy brow.
    for s in (-1, 1):
        m.sphere((0.186, 0.326, s * 0.042), (0.017, 0.015, 0.022), col["white"], subdiv=1, rot=(s * 0.4, 0, 0))
        clinker(c, (0.172, 0.356, s * 0.042), (0.55, 0.8, s * 0.25), 0.040, 0.020, dice, "slag_dark")
    for i in range(7):
        z = (i - 3) * 0.022
        c.lock((0.176 - abs(z) * 0.5, 0.296, z), (0.25, -1, 0), 0.036, 0.018, "slag_dark", out=(1, 0, 0), curl=0.1, thick=0.7)
    c.hold("head")
    for i in range(6):
        z = (i - 2.5) * 0.022
        c.lock((0.172 - abs(z) * 0.5, 0.246, z), (0.25, 1, 0), 0.034, 0.018, "slag_dark", out=(1, 0, 0), curl=0.1, thick=0.7)
    c.hold("jaw")
    # Clinker standing up along its back, hot at the root, and the flame that rises between.
    for x, y, z, h in ((0.055, 0.375, 0.0, 0.085), (0.0, 0.335, 0.050, 0.10), (0.0, 0.335, -0.050, 0.10), (-0.045, 0.335, 0.0, 0.135), (-0.095, 0.275, 0.042, 0.095), (-0.095, 0.275, -0.042, 0.095), (-0.125, 0.225, 0.0, 0.085)):
        c.shard((x, y - 0.03, z), (-0.75, 1.0, z * 6), h, 0.024, "slag_dark" if z else "slag", 5)
        m.tube([(x + 0.008, y - 0.012, z, 0.026), (x - 0.010, y + 0.016, z * 1.1, 0.021)], segs=5, mat=col["fire"])
        c.hold("chest" if x < 0.05 else "head")
    for i in range(11):
        x, z = dice(-0.10, 0.03), dice(-0.065, 0.065)
        c.lock((x, 0.315 + x * 0.35, z), (-0.35 + dice(-0.2, 0.2), 1, z * 2), dice(0.07, 0.15), 0.034, ("gold", "fire", "fire", "white")[int(dice(0, 3.99))], out=(-1, 0, 0), curl=0.3, thick=0.6)
    for i in range(9):
        c.leaf((dice(-0.20, 0.04), dice(0.40, 0.56), dice(-0.11, 0.11)), (0, 1, 0), dice(0.012, 0.022), 0.013, "gold" if i % 2 else "fire")
    c.hold("flame")
    for s, k in (("R", 1), ("L", -1)):
        for i in (-1, 0, 1):
            c.lock((0.135, 0.070, k * 0.190 + i * 0.024), (1, -0.45, i * 0.3), 0.058, 0.022, "claw", out=(0, -1, 0), curl=0.2, thick=0.7)
        c.hold(f"hand{s}")
        for i in (-1, 1):
            c.lock((0.048, 0.020, k * 0.10 + i * 0.016), (1, -0.15, i * 0.3), 0.036, 0.018, "claw", out=(0, -1, 0), curl=0.1, thick=0.7)
        c.hold(f"foot{s}")
    c.station("SWAY", {"move:hips": (0, -0.008, 0), "chest": (0, 3, -2), "head": (0, 6, 3), "jaw": (0, 0, -6), "flame": (6, 0, 8), **both("at:A", (0.0, -0.006, 0.004))})
    c.station("BLOCK", {"move:hips": (-0.035, -0.035, 0), "chest": (0, 0, -20), "head": (0, 0, -8), "jaw": (0, 0, 7), "at:AL": (0.075, 0.125, 0.10), "at:AR": (0.060, 0.155, -0.12), "pole:AL": (0, -0.5, -0.8), "pole:AR": (0, -0.5, 0.8), "flame": (0, 0, 14)})
    c.station("WINDUP", {"move:hips": (-0.035, 0.0, 0), "chest": (0, 12, 15), "head": (0, -10, 6), "jaw": (0, 0, -26), "at:AL": (-0.13, 0.24, -0.04), "at:AR": (-0.06, 0.14, 0.05), "pole:AL": (-1, 0, -0.6), "flame": (0, 0, -16), "at:LL": (-0.03, 0, 0)})
    c.station("OVER", {"move:hips": (0.04, 0.02, 0), "chest": (0, 0, 2), "head": (0, 0, 4), "jaw": (0, 0, -30), "at:AL": (0.04, 0.25, 0.02), "at:AR": (0.02, 0.18, 0.0), "pole:AL": (-0.6, 0, -0.8), "flame": (0, 0, 20), "at:LL": (0.04, 0.04, 0)})
    c.station("STRIKE", {"move:hips": (0.10, -0.015, 0), "chest": (0, -16, -18), "head": (0, 12, 16), "jaw": (0, 0, -22), "at:AL": (0.21, 0.075, 0.09), "at:AR": (0.06, 0.10, 0.0), "flame": (0, 0, 34), "at:LL": (0.15, 0, 0), "at:LR": (-0.01, 0, 0)})
    c.poses(ARM_POSES)
    c.finish()


def kilnheart(m, make_mat):
    """The Kilnheart: a furnace the wardens made to walk: a round of brick bound in iron, a barred mouth with the fire behind it, two flues for shoulders and fists like anvils."""
    col = palette(make_mat, "kh", {
        "white": ((255, 236, 160), 1.0), "gold": ((255, 176, 56), 1.0), "fire": ((250, 98, 26), 1.0), "red": ((176, 38, 18), 0.8), "glow": ((214, 84, 34), 0.5),
        "brick": ((128, 66, 48),), "brick_hi": ((160, 90, 62),), "brick_dark": ((84, 44, 38),), "soot": ((38, 32, 32),), "mortar": ((62, 50, 46),),
        "iron": ((66, 68, 76), 0.0, 0.5, 0.45), "iron_hi": ((112, 114, 120), 0.0, 0.42, 0.5), "iron_dark": ((36, 36, 42), 0.0, 0.6, 0.4), "bronze": ((150, 112, 62), 0.0, 0.45, 0.5),
    })
    c = Creature(m, col, {"root": (None, (0, 0, 0)), "hips": ("root", (-0.02, 0.19, 0)), "chest": ("hips", (-0.02, 0.24, 0)), "fire": ("chest", (0.17, 0.26, 0)), "flues": ("chest", (-0.08, 0.56, 0))})
    arms(c, np.array((-0.005, 0.50, 0.245)), np.array((-0.02, 0.335, 0.325)), np.array((0.085, 0.185, 0.305)), (-0.8, 0.1, 0.5))
    legs(c, np.array((-0.02, 0.20, 0.105)), np.array((0.02, 0.12, 0.125)), np.array((-0.015, 0.05, 0.13)))
    dice = Dice(71)
    # ---- the barrel: courses of brick, each brick its own shade and a little proud or sunk
    segs, shape = 20, ((0.165, 0.170), (0.200, 0.215), (0.245, 0.238), (0.290, 0.250), (0.335, 0.256), (0.380, 0.254), (0.425, 0.246), (0.470, 0.230), (0.515, 0.204), (0.555, 0.166), (0.585, 0.118))
    cx = -0.02

    def on(a, y, out=0.0):
        r = float(np.interp(y, [q[0] for q in shape], [q[1] for q in shape])) + out
        return np.array((cx + math.cos(a) * r * 0.95, y, math.sin(a) * r))
    m.loft([[tuple(on(i / segs * TAU, y, -0.006)) for i in range(segs)] for y, _r in shape], col["mortar"])
    for j in range(len(shape) - 1):
        y0, y1 = shape[j][0] + 0.0035, shape[j + 1][0] - 0.0035
        for i in range(segs):
            a0, a1 = (i + (j % 2) * 0.5 + 0.045) / segs * TAU, (i + (j % 2) * 0.5 + 0.955) / segs * TAU
            mid = (a0 + a1) / 2
            turn = abs((mid + math.pi) % TAU - math.pi)
            if turn < 0.52 and 0.235 < (y0 + y1) / 2 < 0.46:
                continue      # the mouth
            o = dice(0.002, 0.012)
            pts = [on(a0, y0, o), on(a1, y0, o), on(a1, y1, o), on(a0, y1, o)]
            inner = [on(a0, y0, -0.012), on(a1, y0, -0.012), on(a1, y1, -0.012), on(a0, y1, -0.012)]
            shade = dice()
            near = turn < 0.85 and y0 < 0.5
            name = "glow" if near and shade > 0.80 else "soot" if (y0 > 0.5 and shade > 0.45) or shade < 0.07 else "brick_hi" if shade > 0.74 else "brick_dark" if shade < 0.34 else "brick"
            m.loft([[tuple(p) for p in inner], [tuple(p) for p in pts]], col[name], cap_start=False)
    # Iron: two bands with rivets, a foot ring and a cap with a vent glowing under it.
    for y, w, r in ((0.205, 0.030, 0.014), (0.490, 0.030, 0.014)):
        m.loft([[tuple(on(i / segs * TAU, yy, o)) for i in range(segs)] for yy, o in ((y - w / 2, -0.004), (y - w / 2, r), (y + w / 2, r), (y + w / 2, -0.004))], col["iron"], cap_start=False, cap_end=False)
        for i in range(14):
            a = (i + 0.5) / 14 * TAU
            m.sphere(tuple(on(a, y, r)), (0.009, 0.009, 0.009), col["iron_hi"], subdiv=1)
    m.loft([m.ellipse_ring((cx, y, 0), r, r, 14) for y, r in ((0.575, 0.128), (0.600, 0.138), (0.612, 0.120))], col["iron_dark"])
    m.loft([m.ellipse_ring((cx, y, 0), r, r, 14) for y, r in ((0.610, 0.100), (0.632, 0.100))], col["gold"])
    m.loft([m.ellipse_ring((cx, y, 0), r, r, 14) for y, r in ((0.630, 0.124), (0.646, 0.128), (0.682, 0.078), (0.704, 0.030))], col["iron"])
    for i in range(7):
        a = i / 7 * TAU
        m.box((0.016, 0.036, 0.018), (cx + math.cos(a) * 0.108, 0.621, math.sin(a) * 0.108), col["iron_dark"], rot=(0, -a, 0))
    # Its eyes: two slots cut in a brow plate over the mouth, burning.
    m.box((0.050, 0.070, 0.225), (0.205, 0.500, 0), col["iron_dark"], rot=(0, 0, 0.22), bevel=0.012)
    for s in (-1, 1):
        m.box((0.020, 0.018, 0.062), (0.232, 0.502, s * 0.052), col["white"], rot=(s * -0.28, 0, 0.22))
    # ---- the mouth: an arch of iron, the bed of the fire, and bars
    for s in (-1, 1):
        m.box((0.075, 0.185, 0.034), (0.222, 0.325, s * 0.122), col["iron"], bevel=0.008)
        for y in (0.265, 0.325, 0.385):
            m.sphere((0.262, y, s * 0.122), (0.008, 0.009, 0.009), col["iron_hi"], subdiv=1)
    m.box((0.095, 0.036, 0.290), (0.224, 0.228, 0), col["iron"], bevel=0.009)
    arch = [(0.222, 0.405, -0.122), (0.222, 0.442, -0.082), (0.222, 0.457, 0.0), (0.222, 0.442, 0.082), (0.222, 0.405, 0.122)]
    m.tube([(*p, 0.037, 0.019) for p in arch], segs=6, mat=col["iron"], up_hint=(1, 0, 0))
    c.hold("chest")
    # (The bed of the fire stands clear of the barrel's mortar, which closes the mouth behind it.)
    m.box((0.020, 0.200, 0.225), (0.214, 0.335, 0), col["red"])
    m.box((0.020, 0.140, 0.190), (0.220, 0.312, 0), col["fire"])
    for i in range(15):
        z = dice(-0.098, 0.098)
        h = dice(0.07, 0.175) * (1.1 - abs(z) * 4)
        c.lock((0.228 + dice(-0.004, 0.010), 0.246, z), (dice(-0.05, 0.05), 1, dice(-0.2, 0.2)), h, 0.046, ("white", "gold", "gold", "fire")[int(dice(0, 3.99))], out=(0, 0, dice(-1, 1)), curl=0.14, thick=0.4)
    for i in range(9):
        m.sphere((0.236 + dice(-0.006, 0.012), 0.252, -0.095 + i * 0.024), (0.018, 0.015, 0.016), col["gold" if i % 3 else "white"], subdiv=1, noise=0.3, seed=i)
    c.hold("fire")
    for i in range(5):
        z = (i - 2) * 0.044
        m.tube([(0.254, 0.236, z, 0.0085), (0.260, 0.34, z, 0.0085), (0.254, 0.452 - abs(z) * 0.28, z, 0.0085)], segs=5, mat=col["iron_dark"])
    m.tube([(0.258, 0.345, -0.118, 0.009), (0.266, 0.345, 0, 0.009), (0.258, 0.345, 0.118, 0.009)], segs=5, mat=col["iron_dark"])
    c.hold("chest")
    # ---- the flues, leaning back from the shoulders, alight down inside
    for s, h in ((1, 0.175), (-1, 0.215)):
        a = np.array((-0.105, 0.505, s * 0.115))
        way = unit((-0.30, 1.0, s * 0.18))
        e = a + way * (h + 0.09)
        m.tube([(*a, 0.052), (*(a + way * h * 0.9), 0.043), (*e, 0.047)], segs=9, mat=col["iron"], cap_end_mat=col["gold"])
        for t in (0.45, 0.98):
            q = a + way * (h + 0.09) * t
            m.tube([(*(q - way * 0.011), 0.056), (*(q + way * 0.011), 0.056)], segs=9, mat=col["iron_dark"], cap_end_mat=col["fire"] if t > 0.9 else None)
        for i in range(6):
            q = e + np.array((dice(-0.022, 0.022), -0.008, dice(-0.022, 0.022)))
            c.lock(q, way + np.array((dice(-0.35, 0.1), 0, dice(-0.25, 0.25))), dice(0.045, 0.085), 0.032, ("gold", "fire", "white")[i % 3], out=(-1, 0, 0), curl=0.25, thick=0.6)
    for i in range(10):
        c.leaf((dice(-0.30, -0.08), dice(0.74, 0.80), dice(-0.17, 0.17)), (0, 1, 0), dice(0.013, 0.02), 0.013, "gold" if i % 2 else "fire")
    c.hold("flues")
    # ---- arms: a pauldron, an iron bar of an arm hot at the joints, and an anvil of a fist
    for s, k in (("R", 1), ("L", -1)):
        m.sphere((-0.005, 0.525, k * 0.250), (0.098, 0.074, 0.084), col["iron"], subdiv=2, rot=(k * 0.35, 0, 0), flat_bottom=0.485)
        m.tube([(-0.092, 0.494, k * 0.262, 0.013), (-0.005, 0.487, k * 0.336, 0.013), (0.084, 0.494, k * 0.262, 0.013)], segs=5, mat=col["bronze"])
        for x in (-0.055, 0.0, 0.055):
            c.lock((x, 0.578 - abs(x) * 0.35, k * 0.262), (x * 3, 1, k * 0.55), 0.062, 0.032, "iron_dark", out=(0, 0, k), curl=0.0, thick=0.9)
        c.hold(lambda p, s=s: {f"arm{s}": 0.7, "chest": 0.3})
        m.tube([(-0.008, 0.49, k * 0.255, 0.050), (-0.020, 0.345, k * 0.323, 0.042)], segs=7, mat=col["iron_dark"])
        m.sphere((-0.020, 0.335, k * 0.326), (0.050, 0.050, 0.050), col["fire"], subdiv=1)
        c.hold(f"arm{s}")
        m.tube([(-0.012, 0.318, k * 0.323, 0.046), (0.030, 0.262, k * 0.315, 0.062), (0.074, 0.200, k * 0.307, 0.058)], segs=8, mat=col["brick"])
        m.tube([(-0.004, 0.308, k * 0.321, 0.062), (0.012, 0.286, k * 0.318, 0.064)], segs=8, mat=col["iron"])
        m.tube([(0.056, 0.224, k * 0.310, 0.066), (0.074, 0.200, k * 0.307, 0.066)], segs=8, mat=col["iron"])
        c.hold(f"fore{s}")
        tilt = (0, 0, -0.95)
        m.box((0.135, 0.125, 0.130), (0.120, 0.140, k * 0.302), col["iron"], rot=tilt, bevel=0.022)
        m.box((0.050, 0.140, 0.144), (0.104, 0.160, k * 0.302), col["iron_dark"], rot=tilt, bevel=0.010)
        for i in (-1, 0, 1):
            m.box((0.034, 0.050, 0.036), (0.163, 0.092, k * 0.302 + i * 0.043), col["iron_hi"], rot=tilt, bevel=0.008)
        for i in (-0.5, 0.5):
            m.box((0.024, 0.085, 0.009), (0.150, 0.110, k * 0.302 + i * 0.043), col["fire"], rot=tilt)
        c.hold(f"hand{s}")
        m.tube([(-0.02, 0.215, k * 0.100, 0.070), (0.016, 0.125, k * 0.124, 0.062)], segs=8, mat=col["iron_dark"])
        c.hold(f"thigh{s}")
        m.sphere((0.030, 0.128, k * 0.125), (0.052, 0.046, 0.054), col["iron"], subdiv=1)
        m.tube([(0.014, 0.112, k * 0.125, 0.056), (-0.012, 0.050, k * 0.13, 0.070)], segs=8, mat=col["brick_dark"])
        m.tube([(-0.006, 0.072, k * 0.129, 0.076), (-0.012, 0.050, k * 0.13, 0.078)], segs=8, mat=col["iron"])
        c.hold(f"shin{s}")
        m.box((0.185, 0.052, 0.150), (0.016, 0.027, k * 0.132), col["iron_dark"], bevel=0.016)
        for i in (-1, 0, 1):
            m.box((0.050, 0.042, 0.040), (0.106, 0.024, k * 0.132 + i * 0.046), col["iron"], bevel=0.010)
        c.hold(f"foot{s}")
    c.station("base", {"chest": (0, 0, -3)})
    c.station("SWAY", {"move:hips": (0, -0.006, 0), "chest": (0, 2, -5), "fire": (0, 0, 3), "move:fire": (0, 0.010, 0.004), "flues": (1, 0, 2), **both("at:A", (0.0, -0.008, 0.004))})
    c.station("BLOCK", {"move:hips": (-0.035, -0.045, 0), "chest": (0, 0, -9), "at:AL": (0.135, 0.165, 0.175), "at:AR": (0.120, 0.135, -0.19), "pole:AL": (0, -0.4, -0.9), "pole:AR": (0, -0.4, 0.9), **both("at:L", (-0.005, 0, 0.012))})
    c.station("WINDUP", {"move:hips": (-0.045, 0.005, 0), "chest": (0, 4, 12), "move:fire": (0, 0.012, 0), "at:AL": (-0.10, 0.54, 0.02), "at:AR": (-0.08, 0.52, -0.04), "pole:AL": (-0.6, 0, -1), "pole:AR": (-0.6, 0, 1), "handL": (0, 0, 30), "handR": (0, 0, 30), "at:LL": (-0.04, 0, 0), "at:LR": (0.02, 0, 0)})
    c.station("OVER", {"move:hips": (0.02, 0.01, 0), "chest": (0, 0, -2), "at:AL": (0.12, 0.47, 0.07), "at:AR": (0.12, 0.46, -0.07), "pole:AL": (-0.4, 0.2, -1), "pole:AR": (-0.4, 0.2, 1), "at:LL": (0.04, 0.03, 0)})
    c.station("STRIKE", {"move:hips": (0.075, -0.055, 0), "hips": (0, 0, -5), "chest": (0, 0, -18), "flues": (0, 0, -4), "at:AL": (0.200, 0.050, 0.12), "at:AR": (0.200, 0.050, -0.12), "pole:AL": (-0.2, 0.2, -1), "pole:AR": (-0.2, 0.2, 1), "at:LL": (0.13, 0, 0), "at:LR": (-0.02, 0, 0)})
    c.poses(ARM_POSES)
    c.finish()


# ---------------------------------------------------------------- the moth

def pale_moth(m, make_mat):
    """The Pale Moth: it does not land. A furred white body, feathered horns, and four great wings that give their own light, with eyes on them."""
    col = palette(make_mat, "pm", {
        "fur": ((232, 226, 214), 0.12), "fur_hi": ((250, 248, 238), 0.22), "fur_dark": ((176, 164, 172),), "leg": ((120, 106, 122),), "eye": ((26, 20, 44), 0.0, 0.2), "eye_hi": ((176, 140, 255), 0.9),
        "wing": ((206, 214, 206), 0.34), "wing_hi": ((236, 240, 222), 0.48), "wing_dim": ((158, 176, 184), 0.28), "band": ((112, 110, 168), 0.34), "edge": ((170, 168, 214), 0.5),
        "vein": ((250, 250, 232), 0.75), "ring": ((90, 64, 140), 0.25), "spot": ((255, 226, 140), 1.0), "core": ((255, 250, 222), 1.0), "mote": ((226, 244, 220), 1.0), "horn": ((214, 196, 168), 0.2),
    })
    bones = {"root": (None, (0, 0, 0)), "body": ("root", (0, 0.50, 0)), "abdomen": ("body", (-0.03, 0.45, 0)), "head": ("body", (0.035, 0.565, 0)), "legs": ("body", (0.02, 0.45, 0))}
    for s, k in (("R", 1), ("L", -1)):
        bones.update({f"fore{s}": ("body", (-0.025, 0.53, k * 0.035)), f"tip{s}": (f"fore{s}", (-0.115, 0.68, k * 0.21)), f"hind{s}": ("body", (-0.045, 0.475, k * 0.03)), f"tail{s}": (f"hind{s}", (-0.14, 0.30, k * 0.14))})
    c = Creature(m, col, bones)
    b = c.clay(soft=0.025)
    b.ball((0.0, 0.515, 0), (0.066, 0.078, 0.066), "fur", "body")
    b.ball((0.045, 0.595, 0), (0.044, 0.041, 0.046), "fur_hi", "head", soft=0.012)
    b.chain([(-0.02, 0.45, 0, 0.056), (-0.055, 0.36, 0, 0.054), (-0.075, 0.27, 0, 0.040), (-0.070, 0.19, 0, 0.016)], "fur", "abdomen")

    def paint(mid, normal, names):
        out = []
        for p, name in zip(mid, names):
            if p[1] < 0.44 and p[0] < 0.02 and math.sin(p[1] * 130) > 0.35:
                name = "fur_dark"
            out.append(name)
        return out
    b.set(620, step=0.008, rough=((0.004, 40),), paint=paint)
    dice = Dice(81)
    for p, n in spots(b, 84, 0.021, lambda q, n: (q[:, 1] > 0.475) & (q[:, 1] < 0.585) & ~((q[:, 0] > 0.05) & (q[:, 1] > 0.56))):
        c.lock(p - n * 0.006, n * 0.8 + np.array((0.1, -0.75, 0)), dice(0.042, 0.066), 0.025, ("fur", "fur_hi", "fur_hi", "fur_dark")[int(dice(0, 3.99))], out=-n, curl=0.1)
        c.hold("body")
    for s in (-1, 1):
        m.sphere((0.068, 0.600, s * 0.030), (0.021, 0.025, 0.021), col["eye"], subdiv=2)
        m.sphere((0.084, 0.614, s * 0.043), (0.007, 0.009, 0.007), col["eye_hi"], subdiv=1)
        # Feathered horns.
        line = [np.array((0.055, 0.628, s * 0.016)), np.array((0.095, 0.690, s * 0.045)), np.array((0.105, 0.750, s * 0.085)), np.array((0.085, 0.800, s * 0.125))]
        m.tube([(*p, r) for p, r in zip(line, (0.006, 0.005, 0.004, 0.002))], segs=4, mat=col["horn"])
        for i in range(11):
            t = 0.12 + i / 11 * 0.86
            u = t * 3
            j = min(2, int(u))
            p = line[j] + (line[j + 1] - line[j]) * (u - j)
            way = unit(line[j + 1] - line[j])
            for w in (-1, 1):
                d = unit(np.cross(way, (1.0, 0.1, 0.3 * s)) * w + way * 0.7)
                c.leaf(p, d, 0.052 * math.sin(math.pi * (0.18 + 0.80 * t)) + 0.012, 0.012, "horn" if i % 2 else "fur_hi", face=(1, 0, 0))
    c.hold("head")
    for s, k in (("R", 1), ("L", -1)):
        for x, dx, y in ((0.045, 0.085, 0.36), (0.025, 0.05, 0.31), (0.0, 0.0, 0.29)):
            m.tube([(x, 0.46, k * 0.03, 0.009), (x + dx * 0.9, 0.425, k * 0.075, 0.006), (x + dx * 0.6, y, k * 0.058, 0.004), (x + dx * 0.8, y - 0.035, k * 0.05, 0.002)], segs=4, mat=col["leg"])
    c.hold("legs")

    # ---- wings. Each is laid out flat (how far out from the body, how high) and then swept back.
    def wing(k, bone, far, root, outline, spine, sweep, rows, eye):
        """`outline(t)`: the (out, up) of the leading and of the trailing edge, `t` of the way out along it."""
        cs, sn = math.cos(math.radians(sweep)), math.sin(math.radians(sweep))

        def put(o, u, push=0.0):
            bow = -0.10 * (o / 0.5) ** 2      # the wing bows back towards its end
            return np.array((root[0] - o * sn + bow * 0.5 + push * cs, root[1] + u, k * (root[2] + o * cs + push * sn)))
        cols = 9
        grid = []
        for i in range(cols + 1):
            (a0, a1), (b0, b1) = outline(i / cols)
            grid.append([(a0 + (b0 - a0) * j / rows, a1 + (b1 - a1) * j / rows) for j in range(rows + 1)])
        pts, faces, names = [], [], []
        n = rows + 1
        for side in (0.004, -0.004):
            for i in range(cols + 1):
                for j in range(n):
                    edge = i == cols or j in (0, rows)
                    pts.append(put(*grid[i][j], push=side * (0.25 if edge else 1.0)))
        off = (cols + 1) * n
        for i in range(cols):
            for j in range(rows):
                t = (i + 0.5) / cols
                if i == cols - 1 or j == rows - 1:
                    name = "edge"
                elif 0.70 < t < 0.82:
                    name = "band"
                elif t > 0.58 or j == rows - 2:
                    name = "wing_dim"
                else:
                    name = "wing_hi" if t < 0.28 or j == 0 else "wing"
                p = i * n + j
                for q, back in ((p, False), (p + off, True)):
                    f = [(q, q + n, q + n + 1), (q, q + n + 1, q + 1)]
                    faces += [x[::-1] for x in f] if back else f
                    names += [name, name]
        # Round the rim, so that each wing is one closed skin (the builder turns its faces outward by that).
        for i in range(cols):
            for j in (0, rows):
                p = i * n + j
                faces += [(p, p + off, p + off + n), (p, p + off + n, p + n)]
                names += ["edge", "edge"]
        for j in range(rows):
            for i in (0, cols):
                p = i * n + j
                faces += [(p, p + 1, p + off + 1), (p, p + off + 1, p + off)]
                names += ["edge", "edge"]
        pts = np.array(pts)

        def weight(p):
            if bone.startswith("fore"):
                t = (math.hypot(p[2] - k * root[2], p[0] - root[0]) / 0.42 - 0.42) / 0.5
            else:
                t = (root[1] - 0.10 - p[1]) / 0.16
            t = min(1.0, max(0.0, t))
            return {bone: 1 - t, far: t}
        c.mesh(pts, faces, names, [weight(p) for p in pts])
        for j in spine:
            line = [put(*grid[i][j], push=0.0) for i in (0, 3, 6, cols)]
            m.tube([(*p, r) for p, r in zip(line, (0.0085, 0.007, 0.0055, 0.002))], segs=4, mat=col["vein"])
        c.hold(weight)
        o, u, size = eye
        for push in (1, -1):
            for r, name, h in ((1.0, "ring", 0.006), (0.70, "spot", 0.009), (0.42, "eye", 0.012)):
                face = [put(o + math.cos(a / 9 * TAU) * size * r, u + math.sin(a / 9 * TAU) * size * r * 1.15, push=push * h) for a in range(9)]
                deep = [put(o + math.cos(a / 9 * TAU) * size * r, u + math.sin(a / 9 * TAU) * size * r * 1.15, push=-push * 0.001) for a in range(9)]
                m.loft([[tuple(p) for p in deep], [tuple(p) for p in face]], col[name])
        # (The eye is held as one: bent with the wing, its rings would cut through each other.)
        whole = weight(put(o, u))
        c.hold(lambda _p: whole)

    def fore(t):
        # (The end of the wing is drawn in round.)
        end = max(0.0, t - 0.6) / 0.4
        lead = (0.475 * t - 0.018 * end ** 3, 0.02 + 0.50 * math.sin(t * 1.50) * (0.62 + 0.38 * t) - 0.085 * end ** 3)
        trail = (0.455 * t ** 0.9, -0.035 + 0.16 * t ** 1.4 + 0.012 * math.sin(t * 22) + 0.115 * end ** 2)
        return lead, trail

    def hind(t):
        # Down to a long tail that trails.
        lead = (0.335 * math.sin(min(1.0, t * 1.5) * 1.35) * (1 - 0.46 * max(0.0, t - 0.55) / 0.45), 0.02 - 0.40 * t ** 1.45)
        trail = (0.040 + 0.135 * t ** 1.2, -0.06 - 0.36 * t ** 0.85)
        return lead, trail
    for s, k in (("R", 1), ("L", -1)):
        wing(k, f"fore{s}", f"tip{s}", (-0.025, 0.53, 0.035), fore, (0, 2), 42, 5, (0.285, 0.235, 0.050))
        wing(k, f"hind{s}", f"tail{s}", (-0.045, 0.485, 0.030), hind, (0, 2), 52, 4, (0.185, -0.165, 0.038))
        for i in range(3):      # streamers
            o = np.array((-0.175 - i * 0.012, 0.105 + i * 0.012, k * (0.125 + i * 0.022)))
            c.lock(o, (-0.35, -1, k * (0.1 + i * 0.12)), 0.115 - i * 0.02, 0.026, "edge" if i else "wing_hi", out=(-1, 0, 0), curl=0.3, thick=0.2)
        c.hold(f"tail{s}")
    for i in range(22):      # the dust it sheds
        a, r = dice(0, TAU), dice(0.12, 0.42)
        c.leaf((math.cos(a) * r - 0.08, dice(0.10, 0.62), math.sin(a) * r), (0, 1, 0), dice(0.010, 0.020), 0.012, "mote" if i % 3 else "spot")
    c.hold("root")

    def beat(fore_, hind_, tip=0.0, up=0.0):
        """The wings swung forward (above 0) about the body, their ends with or behind them, and raised."""
        return {"foreR": (up, fore_, 0), "foreL": (-up, -fore_, 0), "tipR": (0, tip, 0), "tipL": (0, -tip, 0), "hindR": (up * 0.4, hind_, 0), "hindL": (-up * 0.4, -hind_, 0), "tailR": (0, tip * 0.6, 0), "tailL": (0, -tip * 0.6, 0)}
    # (Its wings beat back, not forward: from the side, as the map and a fight show it, they are seen broad.)
    c.station("SWAY", {**beat(-22, -16, -12, 5), "abdomen": (0, 0, -7), "legs": (0, 0, 6), "head": (0, 5, 2)})
    c.station("BLOCK", {"move:body": (-0.05, -0.04, 0), "body": (0, 0, -6), **beat(74, 58, 34, -4), "abdomen": (0, 0, 10), "head": (0, 0, -12)})
    c.station("WINDUP", {"move:body": (-0.06, 0.0, 0), "body": (0, 0, 16), **beat(-10, -8, -14, -14), "abdomen": (0, 0, 14), "head": (0, 0, -12), "legs": (0, 0, 24)})
    c.station("OVER", {"move:body": (0.03, 0.07, 0), "body": (0, 0, 2), **beat(22, 16, -16, -8), "abdomen": (0, 0, 18), "head": (0, 0, -2), "legs": (0, 0, 30)})
    c.station("STRIKE", {"move:body": (0.14, -0.015, 0), "body": (0, 0, -20), **beat(64, 44, 26, 6), "abdomen": (0, 0, 34), "head": (0, 0, 14), "legs": (0, 0, 44)})
    c.poses(BODY_POSES)
    c.finish()


# What build_models.py builds: each with how large it is drawn (the same numbers are in src/render/countryModels.js COUNTRY_SCALE).
CREATURES = {
    "rimewolf": (rimewolf, 1.7), "greymane": (greymane, 2.85), "oldWinter": (old_winter, 2.3),
    "wight": (wight, 1.7), "barrowKing": (barrow_king, 2.4),
    "rustantler": (rustantler, 1.22), "redHart": (red_hart, 1.62), "mirelurk": (mirelurk, 1.7), "oldSallow": (old_sallow, 2.15), "gloamcap": (gloamcap, 1.65),
    "cinderling": (cinderling, 1.35), "kilnheart": (kilnheart, 2.12), "paleMoth": (pale_moth, 1.75),
}
# The lords: they may stand as tall as a guardian, and fill their hex.
LORDS = {"greymane", "redHart", "oldSallow", "barrowKing", "kilnheart", "oldWinter", "paleMoth"}
