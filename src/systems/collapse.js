/**
 * The place comes down behind you (docs/INTERIORS_IDEAS.md ideas 97 and
 * 101, adapted): once the heart of a cave or a ruin has been opened and its
 * scene is done, some places start to fall. Rockfall in a cave, the vault
 * giving way in a ruin. systems/interior.js keeps the state and walks it;
 * this module is the rule, on the layout alone (no game, no DOM).
 *
 * **Which places fall** is fixed by the world's seed and the site
 * (`fallsAt`): never a place of one room, COLLAPSE.chance of those of two,
 * most of those of three or four. The same place falls in every copy of a
 * seed.
 *
 * **How it spreads.** Every hex of floor has a ring: how many steps along
 * the floor it is from the heart's middle (`ringsOf`). The rings fall in
 * order, one for each step the wanderer takes inside (or turn spent there:
 * an item used, a wait), starting with ring 0. The ring that falls next is
 * always shown (`next`), so the danger front can be read before it moves.
 * The mouth never falls: the way out holds.
 *
 * **The lead.** When it begins, the first ring waits `wait` steps, so
 * that a wanderer who walks the shortest way out stays at least
 * COLLAPSE.lead rings ahead of the ring about to fall: COLLAPSE.lead less
 * the wanderer's own ring, and one more for each step of that way that
 * does not take them further from the heart (`routeDeficit`), at least 0.
 * Each step that does not take them further from the heart costs a ring of
 * the lead (`spare`, systems/interior.js collapseOf, is what is left of
 * it); a wanderer caught up with by the ring about to fall is caught when
 * it falls.
 *
 * **State** (on `game.interior.collapse`, saved): `{ fallen, wait, ended }`.
 * `fallen`: how many rings are down (rings 0 … fallen − 1 are rubble);
 * `wait`: steps left before the next ring falls; `ended`: the fall has
 * stopped (the wanderer was caught), and nothing more comes down.
 *
 * **Gates** (systems/mechanisms.js). The rings of a place are always those
 * of the place with its gates down, so a raised gate does not bring the
 * fall on any faster: it only gives the wanderer a shorter way through it
 * (`ringsOf`: a gate's own hex, and the cell behind it, are a ring past
 * the nearest floor they open on). Every shortest way out, with the gates
 * up or down, keeps the lead; with the heart's own gate up it gains on it.
 *
 * Fallen floor is rubble: `collapsedLayout` answers as the layout does, with
 * fallen hexes as rock (caveWall in a cave, ruinWall in a ruin), not
 * walkable, and not floor. So pathfinding, sight, map memory and the
 * renderers take it as they take the layout.
 *
 * Pure.
 */
import { hashInts, toUnit } from '../core/rng.js';
import { hexKey, hexNeighbors, hexEquals } from '../world/hex.js';
import { raisedLayout } from '../world/interiorGen.js';

export const COLLAPSE = Object.freeze({
  /** How likely a place of this many rooms is to come down when its heart is opened. */
  chance: Object.freeze({ 1: 0, 2: 0.4, 3: 0.75, 4: 0.75 }),
  /** Rings between a wanderer walking straight out and the ring about to fall. */
  lead: 2,
  /** The share of the wanderer's maximum health a caught wanderer loses (never the last point of it). */
  harm: 0.2,
});

const SALT = 0x0c011a95;

/** Does the place laid out as `layout`, at `at` on the world map, come down when its heart is opened? */
export function fallsAt(seedNumber, layout, at) {
  const chance = COLLAPSE.chance[layout.rooms] ?? 0;
  return chance > 0 && toUnit(hashInts((seedNumber ?? 0) ^ SALT, at.q, at.r, layout.rooms)) < chance;
}

/** The heart of `layout`: its chamber. */
export const heartOf = (layout) => layout.chambers.find((c) => c.heart);

const rings = new WeakMap();

/**
 * Every hex of floor's ring: steps along the floor from the heart's middle
 * (or the heart's first hex, should its middle be another chamber's).
 * `{ of(h): number (Infinity off the floor), last: the highest ring but the mouth's }`.
 * With its gates up (world/interiorGen.js raisedLayout) the rings are the same, and the hexes the gates opened have theirs
 * from the floor beside them (see the header). `last` is the same too: raising a gate never starts a fall again that had run its length.
 */
export function ringsOf(layout) {
  let made = rings.get(layout);
  if (made) return made;
  if (layout.shut) {
    const shut = ringsOf(layout.shut);
    const more = new Map();
    const of = (h) => Math.min(shut.of(h), more.get(hexKey(h)) ?? Infinity);
    let left = layout.floor.filter((h) => shut.of(h) === Infinity);
    while (left.length) {
      // The nearest of those left first, so each has the fewest steps it can.
      const next = left.map((h) => [Math.min(...hexNeighbors(h).map(of)) + 1, h]).reduce((a, b) => (b[0] < a[0] ? b : a));
      if (!Number.isFinite(next[0])) break;
      more.set(hexKey(next[1]), next[0]);
      left = left.filter((h) => h !== next[1]);
    }
    made = Object.freeze({ of, last: shut.last });
    rings.set(layout, made);
    return made;
  }
  const heart = heartOf(layout);
  const from = layout.isWalkable(heart.at) ? heart.at : heart.hexes[0];
  const dist = new Map([[hexKey(from), 0]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const h = queue[i];
    const d = dist.get(hexKey(h));
    for (const n of hexNeighbors(h)) {
      if (dist.has(hexKey(n)) || !layout.isWalkable(n)) continue;
      dist.set(hexKey(n), d + 1);
      queue.push(n);
    }
  }
  let last = 0;
  for (const h of layout.floor) if (!hexEquals(h, layout.mouth)) last = Math.max(last, dist.get(hexKey(h)) ?? 0);
  made = Object.freeze({ of: (h) => dist.get(hexKey(h)) ?? Infinity, last });
  rings.set(layout, made);
  return made;
}

/** Steps along the floor of `layout` to its mouth from every hex of floor. */
function stepsToMouth(layout) {
  const dist = new Map([[hexKey(layout.mouth), 0]]);
  const queue = [layout.mouth];
  for (let i = 0; i < queue.length; i++) {
    const d = dist.get(hexKey(queue[i]));
    for (const n of hexNeighbors(queue[i])) {
      if (dist.has(hexKey(n)) || !layout.isWalkable(n)) continue;
      dist.set(hexKey(n), d + 1);
      queue.push(n);
    }
  }
  return dist;
}

/**
 * How far behind its own ring a wanderer at `at` can fall on a shortest
 * way out, at worst over every such way: each step that is no further from
 * the heart puts them one behind, and a step nearer it two. (The step onto
 * the mouth is not counted: the mouth never falls.)
 */
export function routeDeficit(layout, at) {
  const toMouth = stepsToMouth(layout);
  const rings = ringsOf(layout);
  const start = toMouth.get(hexKey(at));
  if (start === undefined) return 0;
  // worst(h): the most a walk on from h falls behind at any point, over every shortest way; nearest the mouth first.
  const worst = new Map();
  const order = [...toMouth.entries()].filter(([, d]) => d <= start).sort((a, b) => a[1] - b[1]);
  const byKey = new Map(layout.floor.map((h) => [hexKey(h), h]));
  for (const [key, d] of order) {
    if (d === 0) { worst.set(key, 0); continue; }
    const h = byKey.get(key);
    let w = 0;
    for (const n of hexNeighbors(h)) {
      if (toMouth.get(hexKey(n)) !== d - 1) continue;
      if (hexEquals(n, layout.mouth)) continue;
      const cost = 1 - (rings.of(n) - rings.of(h));
      w = Math.max(w, cost, cost + worst.get(hexKey(n)));
    }
    worst.set(key, w);
  }
  return worst.get(hexKey(at)) ?? 0;
}

/** A new fall, for a wanderer standing at `at` in `layout`. */
export function startCollapse(layout, at) {
  const mine = ringsOf(layout).of(at);
  const own = Number.isFinite(mine) ? mine : 0;
  return { fallen: 0, wait: Math.max(0, COLLAPSE.lead - own + routeDeficit(layout, at)), ended: false };
}

/** The whole building: `layout` with its gates up. (A gate still down, and the cell behind it, come down when they would with it up: nothing is left standing in the rubble.) */
const wholeOf = (layout) => (layout.shut ? layout : raisedLayout(layout));

/** Has the hex `h` of `layout` come down under `collapse`? (The mouth never does.) */
export function isFallen(layout, collapse, h) {
  if (!collapse || !collapse.fallen || hexEquals(h, layout.mouth)) return false;
  return ringsOf(wholeOf(layout)).of(h) < collapse.fallen;
}

/** Is any ring still to fall? */
export const isFalling = (layout, collapse) => !!collapse && !collapse.ended && collapse.fallen <= ringsOf(layout).last;

/** One step (or turn) of the fall: the wait shortens, or the next ring comes down. Changes `collapse`. */
export function advanceCollapse(layout, collapse) {
  if (!isFalling(layout, collapse)) return;
  if (collapse.wait > 0) collapse.wait -= 1;
  else collapse.fallen += 1;
}

/** The hexes of floor that fall on the next step that brings one down (none once the fall has stopped). */
export function nextToFall(layout, collapse) {
  if (!isFalling(layout, collapse)) return [];
  const r = ringsOf(layout);
  return layout.floor.filter((h) => r.of(h) === collapse.fallen && !hexEquals(h, layout.mouth));
}

/** The hexes of floor that have come down. */
export const fallenOf = (layout, collapse) => layout.floor.filter((h) => isFallen(layout, collapse, h));

const overlays = new WeakMap();

/**
 * `layout` as it stands under `collapse`: the same place, with the fallen
 * hexes as rock. The layout itself when nothing has fallen. Made once for
 * each number of rings down, so its `tileAt` changes only when the ground
 * does (render/glTerrain.js keeps its meshes while it is the same).
 */
export function collapsedLayout(layout, collapse) {
  if (!collapse || !collapse.fallen) return layout;
  let made = overlays.get(layout);
  if (!made) overlays.set(layout, (made = new Map()));
  if (made.has(collapse.fallen)) return made.get(collapse.fallen);
  const fell = (h) => isFallen(layout, { fallen: collapse.fallen }, h);
  const rock = layout.kind === 'ruin' ? 'ruinWall' : 'caveWall';
  const tiles = new Map();
  for (const h of wholeOf(layout).floor) {
    if (!fell(h)) continue;
    // Rubble lies a little lower than the standing rock, and rougher (by the hex).
    const elevation = 0.76 + 0.08 * toUnit(hashInts(SALT, h.q, h.r, 7));
    tiles.set(hexKey(h), Object.freeze({ q: h.q, r: h.r, terrain: rock, elevation, moisture: 0.5, river: false, rubble: true }));
  }
  const overlay = Object.freeze({
    ...layout,
    floor: Object.freeze(layout.floor.filter((h) => !tiles.has(hexKey(h)))),
    tileAt: (h) => (h && tiles.get(hexKey(h))) ?? layout.tileAt(h),
    isWalkable: (h) => layout.isWalkable(h) && !tiles.has(hexKey(h)),
    sees: (h) => (layout.sees ?? layout.isWalkable)(h) && !tiles.has(hexKey(h)),
    /** How many rings are down in this picture of the place. */
    collapsed: collapse.fallen,
  });
  made.set(collapse.fallen, overlay);
  return overlay;
}

/**
 * Where a caught wanderer at `at` is thrown: along the shortest way over
 * the place's own floor (rubble and all) towards the mouth, the first hex
 * still standing from which the mouth can be walked to, and that `avoid`
 * does not refuse (a chamber not yet opened: it is not walked into by being
 * thrown). The mouth at worst.
 */
export function throwClear(layout, collapse, at, avoid = () => false) {
  const standing = (h) => layout.isWalkable(h) && !isFallen(layout, collapse, h);
  // What can still walk to the mouth.
  const free = new Set([hexKey(layout.mouth)]);
  const queue = [layout.mouth];
  for (let i = 0; i < queue.length; i++) {
    for (const n of hexNeighbors(queue[i])) {
      if (free.has(hexKey(n)) || !standing(n)) continue;
      free.add(hexKey(n));
      queue.push(n);
    }
  }
  // Steps to the mouth over the whole floor, fallen or not.
  const toMouth = new Map([[hexKey(layout.mouth), 0]]);
  const q2 = [layout.mouth];
  for (let i = 0; i < q2.length; i++) {
    const d = toMouth.get(hexKey(q2[i]));
    for (const n of hexNeighbors(q2[i])) {
      if (toMouth.has(hexKey(n)) || !layout.isWalkable(n)) continue;
      toMouth.set(hexKey(n), d + 1);
      q2.push(n);
    }
  }
  let h = at;
  for (let guard = 0; guard < 400; guard++) {
    if (free.has(hexKey(h)) && !avoid(h)) return { q: h.q, r: h.r };
    const d = toMouth.get(hexKey(h));
    if (d === undefined || d === 0) break;
    const on = hexNeighbors(h).find((n) => toMouth.get(hexKey(n)) === d - 1);
    if (!on) break;
    h = on;
  }
  return { q: layout.mouth.q, r: layout.mouth.r };
}

/** The share of health a catch takes, as a number of points: never the last one. */
export function collapseHarm(player) {
  return Math.max(0, Math.min(player.health - 1, Math.ceil(player.maxHealth * COLLAPSE.harm)));
}
