/** Which stretches of the Reach's coast are rock. Every shore of the chart is sand to walk on, and stays so: this only
 * says where the sea breaks on stone and throws up spray (rockyShore.js) and where it runs up a beach (strand.js).
 * Read from the seed and the place, so a coast is the same on every visit. Nothing is saved, and no rule reads it. */
import { hashCoords } from '../core/hash.js';
import { hexDistance, hexNeighbors } from '../world/hex.js';

const SQ3 = Math.sqrt(3);
/** How long a stretch runs (the noise's cells to a hex's width), and how much of the coast is rock. */
const RUN = 0.21, SHARE = 0.5;
/** No rock this close to where a boat comes in. */
const LANDING = 2;
const ease = (v) => v * v * (3 - 2 * v);

function drift(x, y, salt) {
  const i = Math.floor(x), k = Math.floor(y), u = ease(x - i), v = ease(y - k);
  const a = hashCoords(i, k, salt), b = hashCoords(i + 1, k, salt);
  const c = hashCoords(i, k + 1, salt), d = hashCoords(i + 1, k + 1, salt);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const kept = new WeakMap();
/** `cragAt(h)` for a campaign's world: whether the sea meets rock at this hex of land. Null for a world with no
 * islands (the land above the stair, which the campaign's build draws too). */
export function cragsOf(world) {
  if (!world.islands) return null;
  if (kept.has(world)) return kept.get(world);
  const known = new Map(), berths = world.islands.map((p) => p.landing.water);
  const isRock = (h) => {
    const tile = world.tileAt(h);
    // The quay, the old arch and the rest keep the ground they were made for. Palms stand on either.
    if (tile?.terrain !== 'sand' || (tile.feature && tile.feature !== 'palms')) return false;
    const open = hexNeighbors(h).filter((n) => world.tileAt(n)?.sea).length;
    if (!open || berths.some((b) => hexDistance(b, h) <= LANDING)) return false;
    // A point takes the sea on both sides and is worn to rock. A bay fills with sand.
    return drift((h.q + h.r / 2) * SQ3 * RUN, h.r * 1.5 * RUN, world.seedNumber % 9973) + (open - 2.4) * 0.07 > 1 - SHARE;
  };
  const cragAt = (h) => {
    const key = `${h.q},${h.r}`;
    let rock = known.get(key);
    if (rock === undefined) known.set(key, rock = isRock(h));
    return rock;
  };
  kept.set(world, cragAt);
  return cragAt;
}
