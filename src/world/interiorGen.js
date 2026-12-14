/**
 * The inside of a cave: a small hex map of its own (docs/INTERIORS_IDEAS.md).
 *
 * This is the layout, what the wanderer's light shows of it from where they
 * stand (`litFrom`), and the ground a fight inside is drawn on
 * (`caveArenaTile`). systems/interior.js walks it in the game (a cave is
 * entered since stage 1) and tools/browser/interior.html draws it on a
 * bench. Ruins have no layout here yet.
 *
 * `caveInterior(seedNumber, site, rooms)` is a pure function of the world's
 * seed, the site's hex and how many rooms deep the site goes (data/pois.js
 * `rooms`): the same cave is found on every visit and in every copy of a
 * seed, so nothing of the layout is saved.
 *
 * The cave is a hexagon of rock, `radius` hexes about its own (0, 0), with
 * a floor cut into it:
 *  - the **mouth**, at the foot of the map (the way in and out);
 *  - `rooms` **chambers**, each higher up the map than the last, so going
 *    in is going up the screen; the last is the **heart**, the largest;
 *  - **tunnels**, one hex wide, from the mouth to the first chamber and
 *    from each chamber to the next. Each is a shortest way that turns by
 *    the seed wherever two steps are as short, so it wanders but can never
 *    leave the rock or miss its end;
 *  - at most one **squeeze**: a second tunnel past a chamber, from the one
 *    before it to the one after, so a deeper cave is a loop and not a line;
 *  - a few **alcoves**: a hex or two of dead end off a tunnel.
 * The outermost ring is always rock, so the floor never meets the edge.
 *
 * It answers as a world does (`has`, `tileAt`, `isWalkable`, `cells`,
 * `radius`), on terrain of its own (data/terrain.js INTERIOR_TERRAIN): cave
 * floor, and solid rock. So pathfinding, map memory and all three renderers
 * take it as it is.
 *
 * Pure.
 */
import { hashInts, hashString, toUnit } from '../core/rng.js';
import { DIRECTIONS, hex, hexDistance, hexesInRange, hexKey, hexLine, hexNeighbors } from './hex.js';

/** Bump when a layout changes for the same seed and site: a save made inside one is then refused (systems/interior.js). */
export const INTERIOR_LAYOUT_VERSION = 1;

const SALT = 0x1c4a7e55;
const ORIGIN = Object.freeze(hex(0, 0));

/** The fewest and most rooms a cave is laid out for. */
export const CAVE_ROOMS = Object.freeze({ min: 1, max: 4 });
/** The cave's radius: this many rings, and one more for each room. */
const BASE_RADIUS = 4;
/** How likely each hex round a chamber's middle is to be floor. */
const CHAMBER_FILL = 0.72;
/** The heart is larger: each hex of its second ring is floor this often, where it touches the first. */
const HEART_OUTER = 0.3;
/** How likely a cave of three rooms or more is to have a squeeze. */
const SQUEEZE_CHANCE = 0.6;
/** How many alcoves are tried for. */
const ALCOVES = 2;

const FLOOR = 'caveFloor';
const ROCK = 'caveWall';

/** The radius of a cave of `rooms` rooms. */
export const caveRadius = (rooms) => BASE_RADIUS + rooms;

/**
 * The cave at `site`, `rooms` rooms deep.
 * @param {number} seedNumber the world's (world.seedNumber)
 * @param {{ q: number, r: number }} site the cave's hex on the world map
 * @param {number} rooms whole, CAVE_ROOMS.min … max
 * @returns {{
 *   version: number, kind: 'cave', radius: number, rooms: number,
 *   cells: ReadonlyArray<{q:number,r:number}>, floor: ReadonlyArray<{q:number,r:number}>,
 *   has: (h: {q:number,r:number}) => boolean, tileAt: (h: {q:number,r:number}) => object | null,
 *   isWalkable: (h: {q:number,r:number}) => boolean,
 *   mouth: {q:number,r:number},
 *   chambers: ReadonlyArray<{ index: number, at: {q:number,r:number}, hexes: ReadonlyArray<{q:number,r:number}>, heart: boolean }>,
 *   links: ReadonlyArray<readonly [number, number]>,
 *   chamberAt: (h: {q:number,r:number}) => number,
 * }} `links`: each tunnel as the two chambers it joins (-1 is the mouth); `chamberAt`: the index of the chamber a hex is part of, or -1
 */
export function caveInterior(seedNumber, site, rooms) {
  if (!Number.isInteger(rooms) || rooms < CAVE_ROOMS.min || rooms > CAVE_ROOMS.max) throw new RangeError(`a cave has ${CAVE_ROOMS.min} to ${CAVE_ROOMS.max} rooms, not ${rooms}`);
  const radius = caveRadius(rooms);
  const inner = radius - 1; // the floor keeps inside this; the last ring is rock
  const s = hashInts(seedNumber ^ SALT, site.q, site.r, rooms);
  const roll = (a, b = 0) => hashInts(s, a, b);
  const chance = (a, b = 0) => toUnit(roll(a, b));
  const inside = (h) => hexDistance(h, ORIGIN) <= inner;

  const floor = new Map();
  const cut = (h) => { if (inside(h) && !floor.has(hexKey(h))) floor.set(hexKey(h), Object.freeze(hex(h.q, h.r))); };

  // The mouth: the middle of the lowest row of floor.
  const mouth = Object.freeze(hex(-Math.floor(inner / 2), inner));
  cut(mouth);

  // The chambers' middles: one to a band of rows, from just above the mouth to the top, anywhere across.
  const reach = inner - 1; // a middle keeps a ring of its own inside the floor's bounds
  const middles = [];
  for (let i = 1; i <= rooms; i++) {
    const r = Math.max(-reach, inner - Math.max(2, Math.round((i * (inner + reach)) / rooms)));
    const lo = Math.max(-reach, -reach - r);
    const hi = Math.min(reach, reach - r);
    middles.push(hex(lo + (roll(10, i) % (hi - lo + 1)), r));
  }

  const chamberOf = new Map();
  const chambers = middles.map((at, index) => {
    const heart = index === rooms - 1;
    const hexes = [at];
    const round = hexNeighbors(at);
    const kept = round.filter((_, k) => chance(20 + index, k) < CHAMBER_FILL);
    // Never a chamber of one hex: the two sides nearest the seed's choice are kept at least.
    if (kept.length < 2) {
      const k = roll(30, index) % 6;
      for (const n of [round[k], round[(k + 1) % 6]]) if (!kept.includes(n)) kept.push(n);
    }
    hexes.push(...kept);
    if (heart) {
      const first = new Set(kept.map(hexKey));
      for (const h of hexesInRange(at, 2)) {
        if (hexDistance(h, at) !== 2 || !hexNeighbors(h).some((n) => first.has(hexKey(n)))) continue;
        if (chance(40, h.q * 64 + h.r) < HEART_OUTER) hexes.push(h);
      }
    }
    // (A hex already another chamber's stays that chamber's.)
    const own = hexes.filter((h) => inside(h) && !chamberOf.has(hexKey(h))).map((h) => Object.freeze(hex(h.q, h.r)));
    for (const h of own) { cut(h); chamberOf.set(hexKey(h), index); }
    return Object.freeze({ index, at: Object.freeze(at), hexes: Object.freeze(own), heart });
  });

  // Tunnels: the mouth to the first chamber, each chamber to the next, and perhaps one squeeze past a chamber.
  const links = [];
  const tunnels = [];
  const join = (a, b, tag) => {
    const from = a < 0 ? mouth : chambers[a].at;
    const path = wander(from, chambers[b].at, (n) => roll(50 + tag, n));
    for (const h of path) cut(h);
    tunnels.push(path);
    links.push(Object.freeze([a, b]));
  };
  for (let i = 0; i < rooms; i++) join(i - 1, i, i);
  if (rooms >= 3 && chance(60) < SQUEEZE_CHANCE) {
    const past = 1 + (roll(61) % (rooms - 2)); // the chamber it goes round
    join(past - 1, past + 1, 8);
  }

  // Alcoves: a hex or two of dead end, off a tunnel hex that is not in a chamber.
  const passage = tunnels.flat().filter((h) => !chamberOf.has(hexKey(h)) && hexKey(h) !== hexKey(mouth));
  for (let i = 0; i < ALCOVES && passage.length; i++) {
    const from = passage[roll(70, i) % passage.length];
    const d = DIRECTIONS[roll(71, i) % 6];
    const one = hex(from.q + d.q, from.r + d.r);
    // Only into solid rock with rock beyond it: an alcove never opens a second way through.
    const solid = (h) => inside(h) && !floor.has(hexKey(h)) && hexNeighbors(h).every((n) => hexKey(n) === hexKey(from) || !floor.has(hexKey(n)));
    if (!solid(one)) continue;
    cut(one);
    const two = hex(one.q + d.q, one.r + d.r);
    if (chance(72, i) < 0.5 && inside(two) && hexNeighbors(two).every((n) => hexKey(n) === hexKey(one) || !floor.has(hexKey(n)))) cut(two);
  }

  const cells = Object.freeze(hexesInRange(ORIGIN, radius).map(Object.freeze));
  const has = (h) => !!h && Number.isInteger(h.q) && Number.isInteger(h.r) && hexDistance(h, ORIGIN) <= radius;
  const isFloor = (h) => floor.has(hexKey(h));
  const tiles = new Map();
  for (const h of cells) {
    const open = isFloor(h);
    // The rock stands a little higher or lower from hex to hex, as a range does; the floor is level.
    const elevation = open ? 0.7 : 0.75 + 0.2 * toUnit(hashInts(s, h.q, h.r, 90));
    tiles.set(hexKey(h), Object.freeze({ q: h.q, r: h.r, terrain: open ? FLOOR : ROCK, elevation, moisture: 0.5, river: false }));
  }
  const byRow = (a, b) => a.r - b.r || a.q - b.q;

  return Object.freeze({
    version: INTERIOR_LAYOUT_VERSION,
    kind: 'cave',
    radius,
    rooms,
    cells,
    /** Every hex of floor, row by row. */
    floor: Object.freeze([...floor.values()].sort(byRow)),
    has,
    tileAt: (h) => (has(h) ? tiles.get(hexKey(h)) : null),
    isWalkable: (h) => has(h) && isFloor(h),
    mouth,
    chambers: Object.freeze(chambers),
    links: Object.freeze(links),
    chamberAt: (h) => chamberOf.get(hexKey(h)) ?? -1,
  });
}

/**
 * A shortest way from `a` to `b`, both included, that turns by `pick(n)`
 * (any whole number) wherever more than one next step is as short. Every
 * hex of it lies between its ends on all three axes, so it is never
 * further from (0, 0) than the further of them.
 */
function wander(a, b, pick) {
  const path = [hex(a.q, a.r)];
  let at = path[0];
  for (let n = 0; hexDistance(at, b) > 0; n++) {
    const d = hexDistance(at, b);
    const nearer = hexNeighbors(at).filter((h) => hexDistance(h, b) < d);
    at = nearer[pick(n) % nearer.length];
    path.push(at);
  }
  return path;
}

/**
 * What a light at `at` (a hex of floor) shows of the cave, `sight` hexes
 * far: every hex of floor within that reach with nothing but floor on the
 * straight line to it, and the rock that stands against any of them (the
 * walls of what is lit). Rock stops the light, so a chamber round a corner
 * stays dark until the wanderer comes to it. `at` itself is always shown.
 * @returns {Array<{q:number,r:number}>}
 */
export function litFrom(layout, at, sight) {
  const reach = Math.max(0, Math.floor(sight));
  const seen = new Map();
  const add = (h) => { if (layout.has(h) && !seen.has(hexKey(h))) seen.set(hexKey(h), h); };
  for (const h of hexesInRange(at, reach)) {
    if (!layout.isWalkable(h)) continue;
    if (hexLine(at, h).every((x) => layout.isWalkable(x))) add(h);
  }
  add(at);
  for (const h of [...seen.values()]) for (const n of hexNeighbors(h)) if (!layout.isWalkable(n)) add(n);
  return [...seen.values()];
}

/**
 * The ground a fight inside a cave is drawn on (render/battleArt.js: a hex
 * of the picture, `dq`, `dr` from where the wanderer stands in it, facing
 * the enemies along +q): a chamber of floor round the two lines, its edge
 * broken by the seed of the place, and rock beyond it on every side.
 * `salt`: any whole number (the cave's own, so each cave's is its own shape).
 */
export function caveArenaTile(dq, dr, salt = 0) {
  // The floor: the lines' own rows and one each side, and a little further at the ends by the seed.
  const along = dq >= -2 && dq <= 5;
  const edge = toUnit(hashInts(salt ^ SALT, dq, dr, 91));
  const open = along && (Math.abs(dr) <= 1 || (Math.abs(dr) === 2 && edge < 0.45))
    || ((dq === -3 || dq === 6) && Math.abs(dr) <= 1 && edge < 0.4);
  const elevation = open ? 0.7 : 0.75 + 0.2 * toUnit(hashInts(salt ^ SALT, dq, dr, 90));
  return { q: dq, r: dr, terrain: open ? FLOOR : ROCK, elevation, moisture: 0.5, river: false };
}

/** A short text that changes whenever the layout does (tests keep a golden one). */
export function interiorFingerprint(layout) {
  const chambers = layout.chambers.map((c) => `${c.at.q},${c.at.r}:${c.hexes.length}${c.heart ? 'h' : ''}`).join('|');
  const links = layout.links.map(([a, b]) => `${a}>${b}`).join(',');
  return `${layout.radius}:${layout.floor.length}:${hashString(`${layout.floor.map(hexKey).join(';')}#${chambers}#${links}#${hexKey(layout.mouth)}`)}`;
}
