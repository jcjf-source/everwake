"""The dead of the Barrow Downs, built by country_creatures.py.

The King and his guard share the cut of their armour, the face under it and the
smith's mark on their blades. The harness is made to fit the joints of each
figure. Both sword hands are built round the hilt, then the arms reach them.
Everwake axes throughout (x forward, y up, z right). The left is the near side
in a fight.
"""
import math

import numpy as np

from sculpt import Creature, Dice, TAU, unit


# Colour, glow, roughness, metal (country_creatures.palette). Only the eyes,
# stones and cuts in the blades catch the light from the door of the barrow.
BOTH = {
    "void": ((14, 20, 25),), "bone": ((185, 180, 154),), "ivory": ((221, 216, 190),),
    "socket": ((12, 70, 81), 0.38), "eye": ((72, 247, 233), 1.0),
    "rune": ((89, 212, 216), 0.78), "gem": ((56, 143, 166), 0.38, 0.25),
    "strap": ((72, 49, 41),), "hide": ((113, 78, 55),),
    "gutter": ((33, 61, 71), 0.0, 0.46, 0.32),
    "blade": ((138, 166, 177), 0.0, 0.36, 0.48), "edge": ((215, 231, 225), 0.0, 0.31, 0.38),
}
KING = {
    **BOTH,
    "mail": ((40, 39, 50),), "iron": ((60, 64, 78), 0.0, 0.54, 0.35),
    "steel": ((92, 101, 118), 0.0, 0.44, 0.43), "wear": ((140, 145, 152), 0.0, 0.48, 0.36),
    "tarnish": ((126, 77, 40), 0.0, 0.62, 0.38), "rim": ((202, 147, 68), 0.0, 0.44, 0.4),
    "gilt": ((244, 201, 111), 0.0, 0.37, 0.42),
    "lining": ((58, 19, 36),), "fold": ((97, 24, 40),),
    "cloth": ((136, 34, 46),), "ridge": ((171, 50, 54),),
    "braid": ((157, 92, 42),),
    "pelt": ((55, 43, 44),), "fur": ((98, 77, 66),), "tips": ((150, 126, 98),),
    "ash": ((93, 92, 96),), "silver": ((145, 149, 150),), "white": ((187, 187, 181),),
}
WIGHT = {
    **BOTH,
    "old_bone": ((130, 128, 110),), "blade": ((123, 155, 161), 0.0, 0.48, 0.33),
    "mail": ((30, 44, 49),), "iron": ((54, 78, 82), 0.0, 0.72, 0.24),
    "steel": ((88, 122, 125), 0.0, 0.6, 0.3), "wear": ((147, 169, 167), 0.0, 0.5, 0.29),
    "tarnish": ((77, 91, 72), 0.0, 0.74, 0.2), "rim": ((155, 124, 75), 0.0, 0.63, 0.32),
    "gilt": ((194, 165, 109), 0.0, 0.56, 0.27),
    "lining": ((42, 65, 70),), "fold": ((76, 106, 110),),
    "cloth": ((114, 142, 143),), "ridge": ((146, 167, 163),),
}


SIDES = (("R", 1), ("L", -1))
HILT = np.array((0, 0.468, 0))
GRIP = 0.063


class Swordsman(Creature):
    def __init__(self, m, colours, king):
        self.king = king
        self.shoulder = 0.116 if king else 0.094
        self.hip = 0.061 if king else 0.052
        bones = {
            "root": (None, (0, 0, 0)), "hips": ("root", (0, 0.315, 0)),
            "chest": ("hips", (0, 0.365, 0)), "head": ("chest", (0.006, 0.554, 0)),
            "cloak": ("root", (-0.06, 0.495, 0)), "sword": ("root", HILT),
        }
        if not king:
            bones["claw"] = ("root", (0, 0.3, 0))
        for side, s in SIDES:
            bones.update({
                "arm" + side: ("chest", (0, 0.515, s * self.shoulder)),
                "fore" + side: ("arm" + side, (-0.018, 0.38, s * (self.shoulder + 0.026))),
                "hand" + side: ("fore" + side, (0.014, 0.252, s * (self.shoulder + 0.035))),
                "thigh" + side: ("hips", (0, 0.315, s * self.hip)),
                "shin" + side: ("thigh" + side, (0.061, 0.185, s * 0.078)),
                "foot" + side: ("shin" + side, (0, 0.046, s * 0.092)),
            })
        super().__init__(m, colours, bones)
        for side, s in SIDES:
            self.limb("A" + side, "arm" + side, "fore" + side, "hand" + side, (-0.8, -0.75, s * 0.95), plant=False)
            self.limb("L" + side, "thigh" + side, "shin" + side, "foot" + side, (1, 0, s * 0.26))
        self.held("sword", (0, -1, 0), (-1, 0, 0))
        if king:
            self.grip("AR", "sword", HILT + (0, 0.004, 0.028))
            self.grip("AL", "sword", HILT + (0, GRIP - 0.009, -0.032))
        else:
            self.grip("AL", "sword", HILT + (0.018, -0.001, -0.027))
            self.grip("AR", "claw", self.pivot("claw"))

    def shell(self, rings, colours, trim=None):
        """A colour between each pair of rings. Trim runs lengthwise
        (the bright edges of a blade, the dark sole of a boot)."""
        if isinstance(colours, str):
            colours = [colours] * (len(rings) - 1)
        mats = [self.colours[name] for name in colours]
        faces = self.m.loft(rings, mats[0], seg_mats=mats, cap_end_mat=mats[-1])
        if trim:
            n = len(rings[0])
            for i, colour in enumerate(trim):
                if colour:
                    self.m._assign_mat(faces[i:n * len(mats):n], self.colours[colour])

    def lathe(self, sections, colours, n=10, shape=None):
        """Horizontal rings (height, depth radius, width radius, optional centre x, z)."""
        rings = []
        for i, (y, rx, rz, *offset) in enumerate(sections):
            x, z = (offset + [0, 0])[:2]
            ring = []
            for j in range(n):
                a = j * TAU / n
                p = (x + math.cos(a) * rx, y, z + math.sin(a) * rz)
                ring.append(shape(i, a, *p) if shape else p)
            rings.append(ring)
        self.shell(rings, colours)

    def facet(self, outline, crest, colour, back):
        """A solid with a ridge on each face, like one point of the crown."""
        n = len(outline)
        pts = [*outline, crest, back]
        faces = [(i, (i + 1) % n, n) for i in range(n)]
        faces += [((i + 1) % n, i, n + 1) for i in range(n)]
        self.m._add_verts_faces(pts, faces, self.colours[colour])

    def jewel(self, at, normal, w, h, colour="gem"):
        p, v = np.asarray(at), unit(normal)
        side = unit(np.cross(v, (0, 1, 0))) * w
        up = unit(np.cross(side, v)) * h
        self.facet([p + up, p - side, p - up, p + side], p + v * w * 0.65, colour, p - v * w * 0.4)

    def line(self, points, colour, segs=5):
        self.m.tube(points, segs=segs, mat=self.colours[colour])

    def ball(self, at, radii, colour, **kw):
        self.m.sphere(at, radii, self.colours[colour], subdiv=1, **kw)


# ---------------------------------------------------------------- the face and the two headdresses

def skull(c):
    # A dark recess behind the cheekbones. The orbits, bridge of the nose and
    # upper jaw stand out separately even when the head is only a few pixels.
    c.lathe([(0.552, 0.029, 0.027, 0.037), (0.574, 0.034, 0.038, 0.035),
             (0.608, 0.049, 0.051, 0.018), (0.639, 0.055, 0.055, 0.014),
             (0.667, 0.038, 0.039, 0.012)], "void", 12)
    c.lathe([(0.546, 0.017, 0.019, 0.048), (0.555, 0.029, 0.029, 0.044),
             (0.562, 0.024, 0.032, 0.049)], "bone", 8)
    c.lathe([(0.576, 0.011, 0.026, 0.065), (0.583, 0.017, 0.032, 0.063),
             (0.593, 0.012, 0.027, 0.059)], ["ivory", "bone"], 8)
    for s in (-1, 1):
        c.line([(0.055, 0.552, s * 0.022, 0.009), (0.038, 0.563, s * 0.039, 0.009),
                (0.026, 0.594, s * 0.045, 0.007)], "bone")
        c.facet([(0.069, 0.617, 0), (0.065, 0.635, s * 0.017), (0.039, 0.634, s * 0.054),
                 (0.051, 0.617, s * 0.043), (0.072, 0.608, s * 0.011)],
                (0.074, 0.622, s * 0.023), "ivory", (0.043, 0.616, s * 0.025))
        c.facet([(0.066, 0.58, s * 0.02), (0.074, 0.597, s * 0.015), (0.059, 0.597, s * 0.039),
                 (0.039, 0.614, s * 0.052), (0.028, 0.595, s * 0.051), (0.049, 0.584, s * 0.042)],
                (0.066, 0.591, s * 0.038), "bone", (0.04, 0.592, s * 0.023))
        c.line([(0.069, 0.618, 0, 0.009), (0.074, 0.605, s * 0.006, 0.006),
                (0.077, 0.589, s * 0.011, 0.004)], "bone")
        c.ball((0.059, 0.607, s * 0.024), (0.012, 0.015, 0.021), "socket", rot=(s * -0.3, 0, 0))
        c.facet([(0.073, 0.605, s * 0.01), (0.07, 0.614, s * 0.024),
                 (0.057, 0.616, s * 0.041), (0.066, 0.598, s * 0.027)],
                (0.075, 0.606, s * 0.025), "eye", (0.055, 0.605, s * 0.02))
        for i in range(3):
            z = s * (0.004 + 0.008 * i)
            x = 0.074 - 0.0014 * i * i
            c.line([(x, 0.58, z, 0.0055), (x, 0.567 + 0.003 * (i == 1), z, 0.0036)], "ivory", 4)
            c.line([(x - 0.002, 0.555, z, 0.005), (x, 0.565 - 0.002 * (i == 2), z, 0.003)], "bone", 4)
    c.facet([(0.078, 0.605, 0), (0.079, 0.586, -0.009), (0.079, 0.586, 0.009)],
            (0.083, 0.591, 0), "void", (0.064, 0.59, 0))


def crown(c):
    # The three high points from the mark over the King's door, joined by
    # lower ones round the back. Each has a raised spine and a dark inset.
    c.lathe([(0.621, 0.063, 0.056, 0.01), (0.648, 0.065, 0.06, 0.01),
             (0.675, 0.055, 0.052, 0.008), (0.691, 0.032, 0.03, 0.006),
             (0.695, 0.01, 0.01)], ["iron", "mail", "iron", "mail"], 14)
    c.lathe([(0.624, 0.064, 0.058, 0.01), (0.63, 0.072, 0.065, 0.01),
             (0.637, 0.071, 0.064, 0.01), (0.655, 0.072, 0.066, 0.01),
             (0.661, 0.074, 0.069, 0.01)], ["tarnish", "gilt", "tarnish", "rim"], 16,
            lambda i, a, x, y, z: (x, y - 0.009 * abs(math.cos(4 * a)) if i < 2 else y, z))
    for i, peak in enumerate((0.767, 0.688, 0.74, 0.685, 0.72, 0.685, 0.74, 0.688)):
        a = i * TAU / 8
        toward = np.array((math.cos(a), 0, math.sin(a)))
        side = np.array((-math.sin(a), 0, math.cos(a)))

        def point(r, y, w=0):
            return (0.01, y, 0) + toward * r + side * w

        r = 0.07 - abs(math.sin(a)) * 0.005
        tip = r + (0.024 if i % 2 == 0 else 0.012)
        c.facet([point(r + 0.004, 0.617), point(r - 0.003, 0.654, -0.032),
                 point(r + 0.002, 0.667, -0.024), point(tip, peak),
                 point(r + 0.002, 0.667, 0.024), point(r - 0.003, 0.654, 0.032)],
                point(r + 0.016, 0.658), "rim", point(r - 0.011, 0.654))
        if i % 2 == 0:
            c.facet([point(r + 0.004, 0.641, -0.011), point(r + 0.015, 0.68, -0.01),
                     point(tip + 0.001, peak), point(r + 0.015, 0.68, 0.01), point(r + 0.004, 0.641, 0.011)],
                    point(r + 0.02, 0.672), "gilt", point(r - 0.002, 0.661))
            c.jewel(point(r + 0.017, 0.653), toward, 0.016, 0.029, "tarnish")
            c.jewel(point(r + 0.022, 0.653), toward, 0.012, 0.022, "gem" if i == 0 else "lining")
            if i == 0:
                c.jewel(point(r + 0.028, 0.653), toward, 0.0065, 0.014, "rune")
        else:
            c.jewel(point(r + 0.014, 0.652), toward, 0.009, 0.015, "gilt")


def helm(c):
    # A fluted cap with a bronze nose guard, cheek pieces and swept raven
    # wings. One of the pinions has broken short in its long time underground.
    c.lathe([(0.606, 0.063, 0.058, 0.007), (0.631, 0.069, 0.065, 0.008),
             (0.667, 0.062, 0.055), (0.69, 0.034, 0.035, -0.009),
             (0.695, 0.008, 0.009, -0.015)], ["iron", "steel", "steel", "wear"], 12,
            lambda i, a, x, y, z: (x, y + (0.02 * math.cos(a) if i < 2 else 0), z))
    c.lathe([(0.611, 0.068, 0.064, 0.009), (0.617, 0.072, 0.068, 0.009),
             (0.629, 0.071, 0.067, 0.007), (0.633, 0.068, 0.064, 0.006)],
            ["gilt", "tarnish", "rim"], 16,
            lambda i, a, x, y, z: (x, y + math.cos(a) * 0.012 + abs(math.sin(2 * a)) * 0.006, z))
    c.line([(-0.064, 0.61, 0, 0.008), (-0.058, 0.677, 0, 0.011), (-0.012, 0.699, 0, 0.01),
            (0.048, 0.68, 0, 0.009), (0.077, 0.636, 0, 0.011), (0.085, 0.585, 0, 0.004)], "rim")
    c.jewel((0.081, 0.635, 0), (1, 0, 0), 0.014, 0.024, "gilt")
    c.jewel((0.088, 0.635, 0), (1, 0, 0), 0.008, 0.014, "gem")
    for s in (-1, 1):
        c.facet([(0.051, 0.623, s * 0.051), (0.047, 0.599, s * 0.049), (0.055, 0.555, s * 0.037),
                 (0.002, 0.576, s * 0.054), (-0.026, 0.614, s * 0.058)],
                (0.02, 0.603, s * 0.069), "iron", (0.022, 0.601, s * 0.036))
        c.line([(0.05, 0.622, s * 0.052, 0.005), (0.046, 0.596, s * 0.05, 0.004),
                (0.056, 0.557, s * 0.039, 0.002)], "wear", 4)
        for i in range(3):
            y = 0.776 - i * 0.042 - (0.018 if s == 1 and i == 0 else 0)
            x = -0.071 - i * 0.037
            z = s * (0.102 + i * 0.004)
            h = 0.635 - i * 0.021
            c.facet([(0.027 - i * 0.009, h - 0.011, s * 0.059), (0.011 - i * 0.017, h + 0.048, s * 0.077),
                     (x, y, z), (x + 0.017, y - 0.041, z), (-0.049 - i * 0.019, h + 0.007, s * 0.074)],
                    (-0.017 - i * 0.021, h + 0.028, s * 0.091), "steel" if i == 0 else "iron",
                    (-0.018 - i * 0.021, h + 0.02, s * 0.064))
            c.line([(0.025 - i * 0.01, h, s * 0.065, 0.006),
                    (-0.003 - i * 0.017, h + 0.057, s * 0.084, 0.005),
                    (x, y, z, 0.001)], "rim" if i == 0 else "wear", 4)
        c.jewel((0.005, 0.627, s * 0.078), (0.22, 0, s), 0.022, 0.035, "rim")
        c.jewel((0.007, 0.627, s * 0.088), (0.22, 0, s), 0.012, 0.023, "tarnish")


def whiskers(c):
    # Broad locks sweep back under the crown. The beard is bound in three
    # places so it keeps a single dark outline against the breastplate.
    for i in range(11):
        a = math.radians(69 + 22.2 * i)
        u, v = math.cos(a), math.sin(a)
        c.lock((0.01 + 0.05 * u, 0.634, 0.05 * v), (0.35 * u - 0.3, -1, 0.42 * v),
               0.138 + 0.018 * math.sin(i * 2.4), 0.044, "ash" if i % 3 else "silver",
               out=(u, 0, v), curl=0.12, thick=0.68)
    c.hold("head")
    c.lathe([(0.442, 0.005, 0.004, 0.106), (0.503, 0.023, 0.042, 0.086),
             (0.542, 0.029, 0.053, 0.064), (0.558, 0.017, 0.033, 0.051)],
            "ash", 8)
    for s in (-1, 1):
        c.lock((0.046, 0.57, s * 0.038), (0.56, -1, 0.26 * s), 0.11, 0.039, "ash",
               out=(1, 0, 0.3 * s), curl=0.06, thick=0.64)
        c.lock((0.052, 0.568, s * 0.035), (0.68, -1, 0.19 * s), 0.116, 0.029, "silver",
               out=(1, 0, 0.35 * s), curl=-0.03)
        c.lock((0.068, 0.557, s * 0.021), (0.52, -1, 0.22 * s), 0.137, 0.037, "silver",
               out=(1, 0, s * 0.5), curl=0.067, thick=0.7)
        c.lock((0.072, 0.556, s * 0.019), (0.61, -1, 0.25 * s), 0.112, 0.018, "white",
               out=(1, 0, 0.15 * s), curl=0.09)
        c.line([(0.114, 0.484, s * 0.039, 0.016), (0.121, 0.472, s * 0.042, 0.014)], "rim", 6)
    c.lock((0.072, 0.555, 0), (0.43, -1, 0), 0.16, 0.049, "silver", out=(1, 0, 0), curl=-0.058, thick=0.77)
    c.lock((0.078, 0.552, -0.003), (0.57, -1, 0), 0.105, 0.028, "white", out=(1, 0, 0), curl=-0.028)
    c.line([(0.114, 0.458, 0, 0.021), (0.117, 0.445, 0, 0.016)], "rim", 6)

    def braid(p):
        # Follow the jaw at the top, lie against the plate below the chin.
        w = float(np.clip((p[1] - 0.49) / 0.063, 0, 1))
        return {"chest": 1 - w, "head": w}

    c.hold(braid)


# ---------------------------------------------------------------- the harness

def cuirass(c):
    k = 1.0 if c.king else 0.81

    def breast(i, a, x, y, z):
        # A high keel down the sternum and armour cut up over the hip.
        keel = max(math.cos(a), 0) ** 5
        if not c.king:
            return x * 0.89, y - 0.012 * keel, z * k * 0.86
        return x + keel * 0.01 * k, y - (0.018 if i in (2, 3, 4) else 0.004) * keel, z * k

    c.lathe([(0.331, 0.067 * k, 0.085), (0.388, 0.072 * k, 0.097),
             (0.475, 0.086 * k, 0.116), (0.524, 0.069 * k, 0.125),
             (0.546, 0.053 * k, 0.065)], "mail", 12, breast)
    c.lathe([(0.509, 0.057, 0.065), (0.543, 0.048, 0.052), (0.59, 0.034, 0.038)],
            ["iron", "mail"])
    if c.king:
        c.lathe([(0.356, 0.074, 0.092), (0.375, 0.081, 0.1), (0.411, 0.081, 0.103),
                 (0.422, 0.088, 0.11), (0.43, 0.089, 0.108), (0.479, 0.093, 0.123),
                 (0.518, 0.083, 0.126), (0.55, 0.052, 0.07)],
                ["steel", "iron", "steel", "rim", "iron", "steel", "iron"], 12, breast)
        for s in (-1, 1):
            c.line([(0.101, 0.412, 0, 0.003), (0.094, 0.461, s * 0.047, 0.007),
                    (0.054, 0.496, s * 0.1, 0.004)], "rim", 4)
    else:
        # Exposed ribs curving down from a broken breastbone, under
        # what's left of the sword belt.
        for s in (-1, 1):
            for i in range(1, 4):
                h = 0.478 - i * 0.023
                x = 0.078 - i * 0.003
                w = s * (0.096 - i * 0.005)
                c.line([(x, h + 0.008, s * (0.003 + 0.012 * i), 0.003), (x, h, w * 0.42, 0.008),
                        (x * 0.7, h - 0.012, w * 0.8, 0.008), (0.006, h - 0.014, w, 0.007),
                        (-0.039, h + 0.007, w * 0.57, 0.004)], "bone" if i < 3 else "old_bone", 5)
        c.line([(0.075, 0.487, 0, 0.013), (0.079, 0.458, 0, 0.009),
                (0.069, 0.425, 0, 0.003)], "bone")
        c.line([(0.013, 0.533, -0.095, 0.018, 0.009), (0.071, 0.48, -0.065, 0.019, 0.01),
                (0.092, 0.444, 0, 0.018, 0.01), (0.065, 0.393, 0.066, 0.016, 0.009),
                (0.024, 0.357, 0.079, 0.016, 0.01)], "strap", 6)
        c.jewel((0.088, 0.466, -0.038), (1, 0, -0.4), 0.016, 0.021, "rim")
    c.hold("chest")

    # The belt closes on a lozenge like the stone of the King's Ring.
    c.lathe([(0.288, 0.08 * k, 0.109 * k), (0.353, 0.075 * k, 0.099 * k),
             (0.377, 0.071 * k, 0.089 * k)], ["fold", "strap"], 12)
    c.lathe([(0.323, 0.082 * k, 0.114 * k), (0.33, 0.087 * k, 0.115 * k),
             (0.361, 0.086 * k, 0.108 * k), (0.367, 0.081 * k, 0.102 * k)],
            ["tarnish", "strap", "hide"], 12)
    if c.king:
        for s in (-1, 1):
            for i in range(3):
                a = 0.62 + i * 0.5
                x, z = math.cos(a), math.sin(a) * s
                c.jewel((0.086 * x, 0.343, 0.113 * z), (x, 0, z), 0.011, 0.019, "rim")
    else:
        # The loose end of the sword belt.
        c.line([(0.064, 0.344, -0.02, 0.014, 0.007), (0.081, 0.322, -0.055, 0.017, 0.008),
                (0.088, 0.274, -0.071, 0.016, 0.007), (0.093, 0.256, -0.075, 0.008, 0.004)], "hide", 5)
        c.jewel((0.092, 0.276, -0.073), (1, 0, -0.3), 0.008, 0.014, "tarnish")
    c.jewel((0.087 * k, 0.344, 0), (1, 0, 0), 0.044 * k, 0.036 * k, "rim")
    c.jewel((0.104 * k, 0.344, 0), (1, 0, 0), 0.022 * k, 0.021 * k, "gilt" if c.king else "tarnish")
    c.hold("hips")


def sleeve(c, bone, end, sections, colours, n=8):
    """Tapered bands measured along the bone. A fold at each end covers
    the joint when it bends. The ridge on the front catches the sky."""
    start = c.pivot(bone)
    length = c.pivot(end) - start
    z = unit(np.cross(length, (1, 0, 0)))
    x = unit(np.cross(z, length))
    rings = []
    for t, r in sections:
        ring = []
        for i in range(n):
            a = TAU * i / n
            d = math.cos(a) * x + math.sin(a) * z
            ring.append(start + length * t + r * d * (1.14 if i == 0 else 1))
        rings.append(ring)
    c.shell(rings, colours)
    c.hold(bone)


def arms(c, side, s):
    # The King's vaulted pauldrons, a single weathered pauldron on the
    # wight's leading shoulder. The front edge sweeps up to clear the forearm.
    arm, fore, hand = "arm" + side, "fore" + side, "hand" + side
    if c.king or side == "R":
        k = 1 if c.king else 0.83
        for layer in (1, 0):
            y = 0.521 - layer * 0.04
            z = s * (c.shoulder + 0.014 + layer * 0.007)
            r = (0.078 - layer * 0.014) * k

            def flare(i, a, x, h, w):
                return x, h - (w - z) * s * 0.35 + x * 0.14, w

            c.lathe([(y - 0.022, r, r * 0.91, 0, z), (y - 0.015, r * 1.04, r, 0, z),
                     (y - 0.006, r * 1.03, r, 0, z), (y + 0.032, r * 0.81, r * 0.75, 0, z),
                     (y + 0.053, r * 0.32, r * 0.33, 0, z)],
                    ["tarnish", "rim" if not layer else "wear", "iron" if layer else "steel", "steel"], 9, flare)
        c.jewel((0.019, 0.514, z + s * r * 0.94), (0.2, 0.28, s), 0.026, 0.032, "rim")
        c.jewel((0.021, 0.517, z + s * (r * 0.94 + 0.011)), (0.2, 0.28, s), 0.013, 0.018, "gilt")
        c.hold("chest")
    if c.king:
        sleeve(c, arm, fore, [(0, 0.042), (0.45, 0.041), (0.78, 0.036), (1.04, 0.029)], ["mail", "iron", "mail"])
    else:
        sleeve(c, arm, fore, [(0, 0.031), (0.37, 0.035), (0.46, 0.034), (0.54, 0.031),
                              (0.58, 0.028), (0.6, 0.016), (1.04, 0.012)],
               ["fold", "cloth", "fold", "ridge", "mail", "bone"], 7)
    r = 0.036 if c.king else 0.024
    c.ball(c.pivot(fore), (r, r, r), "iron" if c.king else "bone")
    c.hold(fore)
    if c.king or side == "L":
        sleeve(c, fore, hand, [(0, r * 0.8), (0.1, r * 1.18), (0.17, r * 1.21), (0.28, r * 1.14),
                               (0.69, r * 0.79), (0.73, r * 0.87), (0.81, r * 0.83), (0.985, r * 0.66)],
               ["iron", "rim", "steel", "iron", "gilt", "rim", "mail"])
    else:
        # The uncovered right forearm, and a rag still tied at the wrist.
        a, b = c.pivot(fore), c.pivot(hand)
        for k in (-1, 1):
            d = np.array((0.009 * k, 0, 0))
            c.line([(*a, 0.011), (*(a * 0.75 + b * 0.25 + d), 0.007), (*(b + d * 0.65), 0.008)], "bone")
        sleeve(c, fore, hand, [(0.47, 0.023), (0.59, 0.021), (0.7, 0.023), (0.77, 0.019), (0.86, 0.02)],
               ["cloth", "fold", "cloth", "rim"], 6)


def legs(c, side, s):
    thigh, shin, foot = "thigh" + side, "shin" + side, "foot" + side
    k = 1 if c.king else 0.8
    sleeve(c, thigh, shin, [(0, 0.058 * k), (0.5, 0.047 * k), (0.83, 0.038 * k), (1.03, 0.033 * k)],
           ["iron", "mail", "strap"])
    # Overlapping tassets hanging from the belt.
    for i in range(2):
        y = 0.314 - i * 0.041
        x = 0.009 + i * 0.016
        z = s * (c.hip + 0.015 + i * 0.003)
        c.lathe([(y - 0.051, 0.067 * k, 0.056 * k, x + 0.017, z), (y - 0.044, 0.068 * k, 0.058 * k, x + 0.016, z),
                 (y - 0.009, 0.063 * k, 0.054 * k, x, z), (y, 0.054 * k, 0.048 * k, x, z)],
                ["rim" if c.king and i == 1 else "wear", "iron" if i else "steel", "mail"], 8,
                lambda j, a, u, h, v: (u, h - 0.012 * abs(math.sin(a)), v))
    c.hold(thigh)
    knee = c.pivot(shin)
    c.ball(knee, (0.044 * k, 0.047 * k, 0.045 * k), "iron")
    c.jewel(knee + (0.038 * k, 0, 0), (1, 0.24, s * 0.16), 0.047 * k, 0.053 * k, "rim" if c.king else "steel")
    c.jewel(knee + (0.054 * k, 0.005, 0), (1, 0.25, s * 0.16), 0.028 * k, 0.036 * k, "steel" if c.king else "wear")
    if c.king or side == "L":
        sleeve(c, shin, foot, [(0, 0.032 * k), (0.16, 0.048 * k), (0.22, 0.049 * k), (0.37, 0.044 * k),
                               (0.79, 0.03 * k), (0.82, 0.034 * k), (0.89, 0.034 * k), (1.08, 0.028 * k)],
               ["mail", "rim", "steel", "iron", "wear", "steel", "strap"])
    else:
        # One greave lost: a strip of linen hangs from the knee, and the
        # two bones show above the bindings of the boot.
        ankle = c.pivot(foot)
        c.line([(*knee, 0.022), (*(0.53 * knee + 0.47 * ankle), 0.011),
                (*(0.28 * knee + 0.72 * ankle), 0.009), (*ankle, 0.017)], "bone", 6)
        c.line([(*knee, 0.009), (*(0.52 * knee + 0.48 * ankle - (0.013, 0, -0.012)), 0.006),
                (*(ankle + (-0.014, 0.004, 0.011)), 0.009)], "bone")
        c.lock(knee + (-0.009, -0.031, 0.012), (-0.59, -1, 0.25), 0.086, 0.034, "fold", out=(0, 0, 1))
        sleeve(c, shin, foot, [(0.16, 0.031), (0.27, 0.028), (0.34, 0.026), (0.39, 0.021)],
               ["fold", "cloth", "fold"], 6)
        sleeve(c, shin, foot, [(0.72, 0.023), (0.78, 0.026), (0.85, 0.025), (1.06, 0.023)],
               ["fold", "cloth", "strap"], 7)
    sabaton(c, foot, k)


def sabaton(c, foot, k):
    # Sections from heel to toe. The instep and the toe have separate
    # overlapping plates, and the bottom three faces form the sole.
    z = c.pivot(foot)[2]
    sections = [(-0.04, 0.022, 0.039, 0.004), (-0.028, 0.033, 0.061, 0), (0.01, 0.034, 0.073, 0),
                (0.028, 0.035, 0.06, 0.004), (0.054, 0.038, 0.039, 0), (0.057, 0.04, 0.045, 0),
                (0.082, 0.036, 0.036, 0.002), (0.116, 0.016, 0.025, 0.01)]
    rings = []
    for x, w, h, ground in sections:
        bottom = ground + 0.01
        profile = [(bottom, -1), (ground, -0.87), (ground, 0.87), (bottom, 1),
                   (0.72 * h, 0.95), (h, 0.28), (h, -0.28), (0.72 * h, -0.95)]
        rings.append([(x * k, height, z + side * w * k) for height, side in profile])
    c.shell(rings, ["iron", "strap", "iron", "steel", "wear", "steel", "iron"] if c.king else
            ["strap", "strap", "fold", "strap", "tarnish", "iron", "steel"], ["mail"] * 3)
    c.hold(foot)


# ---------------------------------------------------------------- burial cloth

def cloth(c, rows, dye, weight):
    """A pleated sheet with a lining. The same edge closes both sides,
    including the cuts in the hem. Rows run shoulder to hem, or belt to knee."""
    h, w = len(rows), len(rows[0])
    outside = np.vstack(rows)
    inside = outside.copy()
    back = outside[:, 0].mean() < 0
    inside += (0.005, -0.003, 0) if back else (-0.004, 0, 0)
    faces, colours = [], []

    def quad(i, j, k, l, colour):
        faces.extend([(i, j, k), (k, l, i)])
        colours.extend([colour, colour])

    n = h * w
    for r in range(h - 1):
        for j in range(w - 1):
            i = r * w + j
            quad(i, i + 1, i + w + 1, i + w, dye(r, j))
            quad(i + n, i + w + n, i + w + n + 1, i + n + 1, "lining" if j % 2 else "fold")
        i = r * w
        quad(i, i + w, i + w + n, i + n, "fold")
        i += w - 1
        quad(i, i + n, i + w + n, i + w, "fold")
    for j in range(w - 1):
        quad(j, j + n, j + n + 1, j + 1, "lining")
        i = n - w + j
        quad(i, i + 1, i + n + 1, i + n, "lining")
    verts = np.vstack([outside, inside])
    c.mesh(verts, faces, colours, [weight(p) for p in verts])


def train(c, weight):
    # The three points over the King's door, woven in old gold. Moving
    # the stitches with the folds keeps the mark on the train as it turns.
    hem = (0.073, 0.056, 0.077, 0.046, 0.058, 0.052, 0.037, 0.026, 0.047, 0.029,
           0.021, 0.034, 0.064, 0.048, 0.061, 0.038, 0.048, 0.071, 0.091)
    points = (0.455, 0.33, 0.4, 0.432, 0.285, 0.432, 0.4, 0.33, 0.455)
    dice = Dice(83)
    fold = [dice(-0.007, 0.008) + (-0.013 if j % 2 else 0.014) for j in range(len(hem))]
    rows = []
    for r, level in enumerate((0, 0.18, 0.38, 0.48, 0.505, 0.534, 0.75, 0.875, 0.953, 1)):
        row = []
        for j, end in enumerate(hem):
            u = (j - 9) / 9
            t = level
            if 5 <= j <= 13:
                if r == 2:
                    t = points[j - 5]
                elif r in (3, 4, 5):
                    t += 0.023 * (1 - abs(j - 9) / 4)
            pleat = (fold[j] + math.sin(9 * u + 4 * t) * 0.014) * (t + 0.14)
            arc = math.sin(u * 1.29)
            x = -0.082 + 0.085 * arc ** 2 - pleat - t * 0.056 - t * t * 0.14
            y = 0.544 - 0.523 * t + (end - 0.021) * t ** 6
            z = arc * (0.146 + t * (0.078 + pleat)) - t * t * 0.05 + 0.018 * math.sin(t * 5.1)
            row.append((x, y, z))
        rows.append(row)

    def dye(r, j):
        if r in (2, 4) and 5 <= j < 13:
            return "braid" if j % 2 else "rim"
        if r == 8 or j in (0, 17):
            return "tarnish" if (j + r) % 3 else "braid"
        if r in (0, 7):
            return "fold"
        return ("cloth", "fold", "cloth", "ridge", "cloth", "fold")[j % 6]

    cloth(c, rows, dye, weight)


def shroud(c, weight):
    # Tear the winding sheet from the bottom up. The strips overlap under
    # the scarf, then twist apart, each with its own length and ragged edge.
    strips = [
        # shoulder, half width, drop, trail, sideways drift
        (-0.079, 0.042, 0.352, 0.216, -0.104),
        (-0.033, 0.047, 0.448, 0.292, -0.044),
        (0.018, 0.041, 0.396, 0.216, 0.034),
        (0.07, 0.048, 0.432, 0.304, 0.082),
        (-0.092, 0.035, 0.236, 0.251, -0.094),
    ]
    dice = Dice(57)
    for i, (at, width, drop, trail, drift) in enumerate(strips):
        cut = [dice(0.75, 0.93), 1, dice(0.59, 0.72), 0.92, dice(0.71, 0.9)]
        rows = []
        for q in (0, 0.18, 0.41, 0.6, 0.83, 1):
            row = []
            for j, rag in enumerate(cut):
                t = q + (rag - 1) * q ** 2
                v = (j - 2) / 2
                wave = math.sin(t * 6.8 + 2.6 * i)
                twist = wave * 0.82 + (0.65 if i == 4 else 0)
                w = v * width * (1.12 - 0.18 * t)
                z = at + w * math.cos(twist) + drift * t + t * 0.043 * wave
                y = 0.54 - drop * t + w * math.sin(twist) + t * 0.012 * wave
                x = -0.071 + 0.032 * (at / 0.09) ** 2 - trail * t ** 1.42
                x += 0.025 * math.sin(7 * t + i) * t - (j % 2) * 0.016
                row.append((x, y, z))
            rows.append(row)
        cloth(c, rows, lambda r, j: ("fold", "cloth", "fold", "ridge" if i % 2 else "cloth")[j], weight)


def mantle(c):
    def weight(p):
        w = float(np.clip((0.525 - p[1]) / 0.32, 0, 1))
        return {"chest": 1 - w, "cloak": w}

    king = c.king
    if king:
        train(c, weight)
    else:
        shroud(c, weight)
    # A split surcoat between the thigh plates.
    rows = []
    for t in (0, 0.27, 0.6, 0.915, 1):
        row = []
        for j, end in enumerate((0.173, 0.162, 0.141, 0.151, 0.11, 0.138, 0.126, 0.148, 0.162)):
            u = (j - 4) / 4
            x = 0.081 + 0.043 * t - 0.017 * u * u + 0.009 * t * (j % 2)
            y = 0.338 * (1 - t) + t * end
            z = u * (0.061 + 0.008 * t) - 0.016 * t
            if not king:
                x *= 0.84
                z *= 0.84
                y += (0.057 if j in (2, 5) else 0.013) * t ** 3
            row.append((x, y, z))
        rows.append(row)
    cloth(c, rows, lambda r, j: "tarnish" if king and (r == 3 or j in (0, 7)) else ("cloth" if j % 2 else "fold"),
          lambda p: {"hips": 1})


def collar(c):
    if c.king:
        # The wolf pelt rises high behind the neck and spills over the
        # pauldrons to the two gold clasps.
        dice = Dice(14)
        c.lathe([(0.505, 0.085, 0.144, -0.023), (0.548, 0.116, 0.162, -0.025),
                 (0.586, 0.094, 0.132, -0.035), (0.613, 0.069, 0.086, -0.049)], ["pelt", "fur", "pelt"], 13,
                lambda i, a, x, y, z: (x, y - 0.064 * max(math.cos(a), 0), z))
        for row in range(2):
            for i in range(15):
                a = math.radians(59 + (i + row * 0.42) * 16.7)
                x, z = math.cos(a), math.sin(a)
                y = 0.6 - 0.046 * row - 0.038 * max(x, 0)
                colour = ("fur", "tips", "fur", "pelt")[int(dice(0, 3.99))] if row == 0 else ("fur" if i % 3 else "pelt")
                c.lock((-0.03 + x * (0.089 + row * 0.01), y + dice(-0.014, 0.001), z * (0.111 + row * 0.019)),
                       (x - 0.28, -0.84 - row * 0.4, z), dice(0.076, 0.108), dice(0.044, 0.06),
                       colour, out=(x, 1, z), curl=-0.12, thick=0.71)
        for s in (-1, 1):
            for i, colour in enumerate(("fur", "tips", "fur", "pelt", "fur", "tips")):
                z = 0.15 - i * 0.016
                c.lock((0.004 + 0.005 * i, 0.593 - 0.004 * i, s * z),
                       (1, -0.63 - 0.12 * i, s * (0.43 - 0.06 * i)), dice(0.087, 0.11), 0.05,
                       colour, out=(1, 1, s * 0.4), curl=-0.14, thick=0.86)
            c.jewel((0.082, 0.509, s * 0.091), (1, 0.16, s * 0.55), 0.031, 0.038, "rim")
            c.jewel((0.098, 0.511, s * 0.1), (1, 0.16, s * 0.55), 0.016, 0.023, "gem")
    else:
        # Overlapping turns of the shroud, knotted over the nearer shoulder.
        for i in range(3):
            y = 0.493 + 0.028 * i
            k = 1 - i * 0.142
            c.lathe([(y - 0.014, 0.091 * k, 0.138 * k), (y + 0.006, 0.099 * k, 0.151 * k),
                     (y + 0.029, 0.1 * k, 0.147 * k), (y + 0.046, 0.084 * k, 0.12 * k)],
                    ["fold", "cloth", "ridge"], 12,
                    lambda j, a, x, h, z: (x - 0.01, h - x * 0.37 + 0.14 * z * (-1) ** i, z))
        c.jewel((0.052, 0.5, -0.099), (0.61, 0.2, -1), 0.042, 0.045, "fold")
        c.jewel((0.058, 0.506, -0.107), (0.61, 0.2, -1), 0.034, 0.04, "rim")
        c.jewel((0.067, 0.511, -0.122), (0.61, 0.2, -1), 0.021, 0.028, "iron")
        c.jewel((0.071, 0.511, -0.13), (0.61, 0.2, -1), 0.009, 0.017, "rune")
    c.hold("chest")


# ---------------------------------------------------------------- the swords and hands

def sword(c):
    """Build point down so the very tip can touch the ground (Creature.finish).
    The fuller, bright edges and flats are one blade, seen from either side."""
    king = c.king
    length, width = (0.415, 0.037) if king else (0.315, 0.026)
    heel = HILT[1] - 0.053
    cross = [(-1, 0), (-0.72, 0.64), (-0.32, 1), (0.32, 1), (0.72, 0.64), (1, 0),
             (0.72, -0.64), (0.32, -1), (-0.32, -1), (-0.72, -0.64)]
    bands = ["edge", "blade", "gutter", "blade", "edge"] * 2
    sections = ([(0, 1), (0.105, 1.12), (0.17, 0.89), (0.79, 0.74), (0.91, 0.59), (1, 0.018)]
                if king else [(0, 0.85), (0.19, 0.78), (0.51, 0.94), (0.55, 0.96), (0.59, 0.98), (0.75, 1.0), (0.89, 0.71), (1, 0.021)])
    rings = []
    for t, r in sections:
        ring = []
        for x, z in cross:
            nick = 0.39 * max(0, (x - 0.32) / 0.68) if not king and t == 0.55 else 0
            ring.append(((x - nick) * width * r, heel - length * t, z * min(1, r * 1.4) * 0.008))
        rings.append(ring)
    c.shell(rings, "blade", bands)
    h = HILT[1]
    grip = h + (0.109 if king else 0.057)
    c.line([(0, grip, 0, 0.012), (0, heel, 0, 0.012)], "strap", 7)
    c.lathe([(grip + 0.031, 0.005, 0.005), (grip + 0.014, 0.021, 0.018), (grip, 0.015, 0.014),
             (grip - 0.006, 0.011, 0.011)], ["rim", "gilt", "tarnish"], 6)
    for s in (-1, 1):
        # Swept quillons with a second point echoing the crown.
        w = 0.093 if king else 0.074
        c.facet([(0, heel + 0.017, 0), (s * w * 0.59, heel + 0.008, 0), (s * w * 0.96, heel - 0.009, 0),
                 (s * w, heel - 0.046, 0), (s * w * 0.65, heel - 0.016, 0), (0, heel - 0.021, 0)],
                (s * w * 0.44, heel, 0.018), "rim", (s * w * 0.44, heel, -0.018))
        c.line([(s * w * 0.07, heel - 0.01, 0, 0.009), (s * w * 0.5, heel - 0.009, 0, 0.008),
                (s * w * 0.6, heel - 0.034, 0, 0.001)], "gilt", 4)
        c.jewel((0, heel - 0.008, s * 0.012), (0, 0, s), width, 0.047, "tarnish")
        c.jewel((0, heel - 0.007, s * 0.024), (0, 0, s), width * 0.64, 0.031, "gilt")
        c.jewel((0, heel - 0.007, s * 0.032), (0, 0, s), width * 0.36, 0.019, "gem")
        # A broken line of cold light let into the fuller.
        for at, size in ((0.208, 0.072), (0.337, 0.031), (0.544, 0.143)):
            c.jewel((0, heel - length * at, s * 0.0085), (0, 0, s), width * 0.19, length * size, "rune")
    c.hold("sword")


def fist(c, s, h):
    armour = "steel" if c.king else "bone"
    c.lathe([(h - 0.028, 0.02, 0.021), (h - 0.014, 0.031, 0.029),
             (h + 0.019, 0.029, 0.03), (h + 0.026, 0.021, 0.02)], ["iron", "mail", "iron"], 7)
    for i in range(4):
        y = h - 0.019 + i * 0.012
        c.line([(0.003, y, s * 0.025, 0.007), (0.024, y, s * 0.019, 0.008),
                (0.028, y, -s * 0.005, 0.007), (0.014, y, -s * 0.02, 0.005)], armour, 4)
    c.line([(-0.018, h + 0.016, -s * 0.016, 0.011), (0.006, h + 0.013, -s * 0.03, 0.01),
            (0.022, h, -s * 0.02, 0.008)], armour)
    c.jewel((-0.006, h, s * 0.027), (0, 0, s), 0.028, 0.027, "wear" if c.king else "strap")
    c.hold("sword")


def claw(c):
    # The free hand that takes life. The fingers are separately curled so
    # the sky shows between them when the arm reaches out.
    c.ball((0.018, 0.293, 0), (0.032, 0.014, 0.032), "bone")
    for i in range(4):
        z = (i - 1.5) * 0.014
        y = 0.288 - 0.004 * abs(i - 1)
        x = 0.086 - 0.009 * abs(i - 1)
        c.line([(0, 0.295, z * 0.36, 0.006), (0.039, y + 0.004, z, 0.008),
                (x - 0.004, y, z * 1.48, 0.0065), (x, y - 0.022, z * 1.48, 0.005),
                (x - 0.008, y - 0.034, z * 1.32, 0.002)], "ivory", 4)
    c.line([(0, 0.298, -0.014, 0.01), (0.016, 0.285, -0.035, 0.009),
            (0.031, 0.267, -0.041, 0.006), (0.043, 0.258, -0.03, 0.003)], "bone")
    c.hold("claw")


# ---------------------------------------------------------------- the fight

def bearing(hip, chest, head, cloak, step, rear):
    """Step out on the right. Keep both soles flat and swing the mantle
    independently of the chest, so its hem trails a blow."""
    return {
        "move:hips": hip, "chest": (0, *chest), "head": (0, *head), "cloak": (0, 0, cloak),
        "at:LR": (step, 0, 0.009), "at:LL": (rear, 0, -0.01),
        "footR": (0, -8, 0), "footL": (0, 24, 0),
    }


def reach(x, y, z, angle):
    return {"move:claw": (x, y - 0.3, z), "claw": (-14, -12, angle)}


def king_poses():
    # The King holds the sword on its point. Turn the lifted blade away
    # from his face on guard, and draw it over his left shoulder to reap.
    stand = bearing((0, 0, 0), (5, -3), (9, 0), -1, 0.04, -0.064)
    sway = bearing((0, -0.005, 0.003), (7, -5), (13, -1), -4, 0.04, -0.064)
    guard = bearing((-0.015, -0.032, 0), (7, -11), (5, 7), -4, 0.086, -0.093)
    wind = bearing((-0.018, -0.078, 0), (29, -20), (-21, 9), -12, 0.092, -0.135)
    strike = bearing((0.078, -0.05, 0), (-6, -21), (17, 12), -19, 0.179, -0.052)
    return stand, sway, guard, wind, strike


def wight_poses():
    # The wight leads with its empty hand, reaching for the wanderer's
    # warmth, then brings the blade round from the opposite shoulder.
    stand = bearing((0, -0.018, 0), (14, -15), (4, 11), -4, 0.084, -0.079) | reach(0.182, 0.319, 0.178, -29)
    sway = bearing((0.006, -0.024, -0.004), (17, -17), (6, 11), -10, 0.084, -0.079) | reach(0.203, 0.328, 0.17, -21)
    guard = bearing((-0.03, -0.052, 0), (-12, -17), (24, 13), -9, 0.121, -0.1) | reach(0.127, 0.334, -0.013, 47)
    wind = bearing((-0.01, -0.048, 0), (19, -22), (-3, 18), -11, 0.105, -0.108) | reach(0.333, 0.438, 0.09, 11)
    strike = bearing((0.089, -0.063, 0), (-32, -34), (44, 26), -23, 0.217, -0.055) | reach(0.023, 0.336, 0.262, -23)
    return stand, sway, guard, wind, strike


def poses(c):
    # The body transfers its weight steadily. The sword moves on an arc:
    # sample the hand and blade direction at each stop (COUNTRY_STANCES).
    stand, sway, guard, wind, strike = king_poses() if c.king else wight_poses()
    stations = {
        "base": stand, "sway": sway, "block1": c.between(stand, guard, 0.33),
        "block2": c.between(stand, guard, 0.67), "block": guard,
        "up1": c.between(stand, wind, 0.23), "up2": c.between(stand, wind, 0.5),
        "up3": c.between(stand, wind, 0.78), "windup": wind,
        "swing1": c.between(wind, strike, 0.32), "swing2": c.between(wind, strike, 0.67),
        "strike": strike, "recover": c.between(strike, stand, 0.53),
    }
    # Sword hand (x, y, z), blade elevation, direction of the cut.
    king = {
        "base": (0.215, 0.464, 0.034, -82, 22),
        "block1": (0.239, 0.418, 0.005, -39, 28),
        "block2": (0.255, 0.392, 0.015, 3, 23),
        "block": (0.232, 0.402, 0.016, 41, 26),
        "up1": (0.249, 0.416, 0.014, -24, 20),
        "up2": (0.26, 0.438, -0.049, 35, 19),
        "up3": (0.207, 0.449, -0.132, 89, 39),
        "windup": (0.158, 0.375, -0.156, 141, 39),
        "swing1": (0.252, 0.453, -0.115, 89, 31),
        "swing2": (0.329, 0.456, -0.036, 34, 20),
        "strike": (0.364, 0.34, 0.029, -22, 15),
        "recover": (0.282, 0.406, -0.003, -54, 19),
    }
    wight = {
        "base": (0.16, 0.315, -0.137, -28, 33),
        "block1": (0.177, 0.32, -0.099, -4, 36),
        "block2": (0.205, 0.366, -0.074, 18, 35),
        "block": (0.216, 0.412, -0.033, 39, 32),
        "up1": (0.158, 0.355, -0.179, 12, 27),
        "up2": (0.125, 0.431, -0.222, 56, 20),
        "up3": (0.049, 0.491, -0.251, 101, 15),
        "windup": (-0.02, 0.526, -0.228, 144, 11),
        "swing1": (0.155, 0.554, -0.199, 88, 21),
        "swing2": (0.326, 0.486, -0.104, 33, 26),
        "strike": (0.396, 0.283, 0.034, -22, 16),
        "recover": (0.258, 0.296, -0.054, -32, 24),
    }
    path = king if c.king else wight
    for name, body in stations.items():
        x, y, z, pitch, yaw = path["base" if name == "sway" else name]
        # Keep the elbows outside the breastplate. The King's left arm
        # dips under the crossguard as he takes the sword over it.
        if c.king:
            body["pole:AR"] = (0.8, 0.34, 0.92) if name == "windup" else (0.61, -0.1, 0.64)
            body["pole:AL"] = (0.55, -3.1, -0.5) if name == "windup" else (0.71, -0.1, -0.64)
        else:
            body["pole:AL"] = (0.8, 0.4, -0.3) if name in ("base", "sway") else (0.7, 0.3, -0.5)
        p, a = math.radians(pitch), math.radians(yaw)
        body["move:sword"] = np.array((x, y, z)) - HILT
        body["aim:sword"] = (math.cos(p) * math.cos(a), math.sin(p), math.cos(p) * math.sin(a))
        body["edge:sword"] = (math.sin(p) * math.cos(a), -math.cos(p), math.sin(p) * math.sin(a))
        c.short = 0
        c.frames[name] = c.stand(body)
        if c.short > 0:
            raise ValueError(f"{c.m.name} {name} out of reach by {c.short:.4f}")


def build(m, colours, king):
    c = Swordsman(m, colours, king)
    skull(c)
    if king:
        crown(c)
        whiskers(c)
    else:
        helm(c)
    c.hold("head")
    cuirass(c)
    for side, s in SIDES:
        arms(c, side, s)
        legs(c, side, s)
    mantle(c)
    collar(c)
    sword(c)
    if king:
        fist(c, 1, HILT[1])
        fist(c, -1, HILT[1] + GRIP)
    else:
        fist(c, -1, HILT[1])
        claw(c)
    poses(c)
    c.finish()
