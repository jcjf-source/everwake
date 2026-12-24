/**
 * Lantern Isle as the captain mends it: the same tower and cottages that
 * stand there from the start (carvedCoast.js), with their roofs whole, a
 * lens and a light. Only the campaign loads this.
 */
import { carve, supplyModel } from './figureModels.js';
import { COTTAGES, cottageRow, towerStone } from './carvedCoast.js';

const PI = Math.PI;

/** Level 1 has its gallery, roof and lens. From 2 the lens is lit, and 3 is the great lamp. */
function tower(level) {
  return kit => {
    const { part, C, cyl, cone, octa, torus } = kit;
    const iron = C(48, 68, 72), copper = C(42, 119, 117), brass = C(214, 158, 78);
    const lens = level > 1 ? C(255, 221, 142) : C(171, 205, 200);
    const out = towerStone(kit);
    // Ten new posts and an unbroken rail.
    for (let i = 0; i < 10; i++) {
      const a = i * PI / 5, x = Math.sin(a), z = Math.cos(a);
      out.push(part(cyl(0.015, 0.017, 0.21, x * 0.34, 1.61, z * 0.34), iron));
      if (i % 2) out.push(part(cyl(0.015, 0.015, 0.36, x * 0.23, 1.68, z * 0.23), brass));
    }
    out.push(part(torus(0.34, 0.014, 0, 1.7, 0), iron), part(torus(0.34, 0.01, 0, 1.6, 0), iron),
      part(cyl(0.1, 0.13, 0.05, 0, 1.53, 0, { seg: 8 }), iron),
      part(octa(0.17, 0.16, 0.17, 0, 1.7, 0), lens, [0, 0.2, 0.9, 1][level]),
      part(cyl(0.31, 0.31, 0.04, 0, 1.87, 0, { seg: 10 }), iron),
      part(cone(0.33, 0.22, 0, 2, 0, { seg: 10 }), copper),
      part(cyl(0.012, 0.02, 0.09, 0, 2.13, 0), brass));
    if (level > 2) out.push(part(torus(0.2, 0.022, 0, 1.6, 0), brass, 0.5), part(torus(0.2, 0.022, 0, 1.8, 0), brass, 0.5));
    return out;
  };
}

/** Level 1 has new ridges, pots and pale planks where the holes were. At 2 there is a light in each window. */
function cottages(level) {
  return kit => {
    const { part, C, box, cyl } = kit;
    const ridge = C(221, 183, 128), clay = C(196, 104, 66), plank = C(203, 158, 103);
    const out = cottageRow(kit, level > 1 ? 1 : 0);
    for (const [x, z] of COTTAGES) {
      out.push(part(box(0.09, 0.05, 0.72, x, 0.622, z), ridge), part(cyl(0.035, 0.045, 0.09, x + 0.12, 0.745, z - 0.13), clay));
      for (const [side, along] of [[-1, 0.12], [1, -0.2], [-1, -0.16]]) {
        out.push(part(box(0.27, 0.02, 0.1, 0, 0, 0).rotateZ(-side * 0.54).translate(x + side * 0.185, 0.532, z + along), plank));
      }
      // The end wall seen from the quay has a window too.
      if (level > 1) out.push(part(box(0.035, 0.12, 0.12, x - 0.262, 0.26, z + 0.06), C(255, 201, 112), 1));
    }
    return out;
  };
}

for (const level of [1, 2, 3]) supplyModel('isle:lighthouse' + level, () => carve(tower(level)));
for (const level of [1, 2]) supplyModel('isle:cottages' + level, () => carve(cottages(level)));

// What the lit ones shed around them (figurePlace.js `Figure.light`).
const GLOW = {
  'isle:lighthouse2': { color: 0xffd381, power: 3.4, reach: 4, y: 1.7, pulse: 'breathe', byDay: 0.76 },
  'isle:lighthouse3': { color: 0xffe0a0, power: 3.9, reach: 5, y: 1.7, pulse: 'breathe', byDay: 0.86 },
  'isle:cottages2': { color: 0xffb765, power: 1.7, reach: 1.9, y: 0.32, pulse: 'breathe', byDay: 0.55 },
};
/** The model for a landmark on the island and its light, or null while it is still a ruin. */
export function isleModel(feature, look) {
  const level = look?.[feature];
  if (!level) return null;
  const key = 'isle:' + feature + level, light = GLOW[key];
  return light ? { key, light } : { key };
}
