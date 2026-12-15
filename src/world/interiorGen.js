/**
 * The inside of a cave: a small hex map of its own (docs/INTERIORS_IDEAS.md).
 *
 * This is the layout, what the wanderer's light shows of it from where they
 * stand (`litFrom`), and the ground a fight inside is drawn on
 * (`caveArenaTile`). systems/interior.js walks it in the game (a cave is
 * entered since stage 1) and tools/browser/interior.html draws it on a
 * bench. A ruin's is `ruinInterior`, further down: built where a cave is worn.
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
 *  - a few **alcoves**: a hex or two of dead end off a tunnel;
 *  - in some (SLEEPER_CHANCE of those of two rooms or more, where there is
 *    room), a **den**: an alcove of two hexes past the first chamber, with
 *    a beast asleep at its end (a nook of kind `sleeper`:
 *    systems/mechanisms.js). Being straight and two deep, its end is in
 *    sight from its foot, so the sleeper is always seen before it is stood
 *    beside.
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
export const INTERIOR_LAYOUT_VERSION = 2; // 2: ruins with barred gates and a winch; caves with a sleeper's den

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
/** How likely a cave of two rooms or more is to have a beast asleep in it. */
const SLEEPER_CHANCE = 0.65;
/** How likely a ruin is to have a barred cell, and a winch. */
const GATE_CHANCE = 0.65;
/** What an alcove or ruin cell may hold: a salvage stash, a Company note, an unlit brazier/crystal, or a Picks-gated seam. */
export const NOOK_KINDS = Object.freeze(['cache', 'note', 'light', 'seam']);
/** …and the nooks that open a scene of their own (systems/mechanisms.js): a beast asleep in a cave, a strongbox behind bars in a ruin. */
export const SCENE_NOOKS = Object.freeze(['sleeper', 'strongbox']);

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

  // Alcoves: a hex or two of dead end, off a tunnel hex that is not in a chamber. Each alcove's tip is a nook.
  const nooks = [];
  const nookOf = new Map();
  const passage = tunnels.flat().filter((h) => !chamberOf.has(hexKey(h)) && hexKey(h) !== hexKey(mouth));
  for (let i = 0; i < ALCOVES && passage.length; i++) {
    const from = passage[roll(70, i) % passage.length];
    const d = DIRECTIONS[roll(71, i) % 6];
    const one = hex(from.q + d.q, from.r + d.r);
    // Only into solid rock with rock beyond it: an alcove never opens a second way through.
    const solid = (h) => inside(h) && !floor.has(hexKey(h)) && hexNeighbors(h).every((n) => hexKey(n) === hexKey(from) || !floor.has(hexKey(n)));
    if (!solid(one)) continue;
    cut(one);
    let tip = one;
    const two = hex(one.q + d.q, one.r + d.r);
    if (chance(72, i) < 0.5 && inside(two) && hexNeighbors(two).every((n) => hexKey(n) === hexKey(one) || !floor.has(hexKey(n)))) {
      cut(two);
      tip = two;
    }
    const at = Object.freeze(hex(tip.q, tip.r));
    const idx = nooks.length;
    nookOf.set(hexKey(at), idx);
    nooks.push(Object.freeze({ index: idx, at, kind: NOOK_KINDS[roll(73, i) % NOOK_KINDS.length] }));
  }
  // If no dead-end alcove was carved, tuck one nook into a tunnel bend so every cave has something off the main beats.
  if (!nooks.length && passage.length) {
    const pick = passage[roll(74) % passage.length];
    const at = Object.freeze(hex(pick.q, pick.r));
    nookOf.set(hexKey(at), 0);
    nooks.push(Object.freeze({ index: 0, at, kind: NOOK_KINDS[roll(75) % NOOK_KINDS.length] }));
  }

  // The den: two hexes straight into solid rock, past the first chamber (so the cave is spent before it can be come to), a beast at its end.
  if (rooms >= 2 && chance(80) < SLEEPER_CHANCE) {
    // What can be walked to from the mouth without going into any chamber.
    const before = new Set([hexKey(mouth)]);
    for (const queue = [mouth]; queue.length;) {
      for (const n of hexNeighbors(queue.pop())) {
        if (before.has(hexKey(n)) || !floor.has(hexKey(n)) || chamberOf.has(hexKey(n))) continue;
        before.add(hexKey(n));
        queue.push(n);
      }
    }
    const solidBut = (h, from) => inside(h) && !floor.has(hexKey(h)) && hexNeighbors(h).every((n) => hexKey(n) === hexKey(from) || !floor.has(hexKey(n)));
    const taken = new Set(nooks.map((n) => hexKey(n.at)));
    // (The den's first hex may touch the floor beside its root, where the end is in plain sight from there too, and so
    // opens no new way; its end touches nothing else.)
    const rootedAt = (h, root, end) => inside(h) && !floor.has(hexKey(h)) && hexNeighbors(h).every((n) => !floor.has(hexKey(n))
      || (hexDistance(n, root) <= 1 && hexKey(hexLine(n, end)[1]) === hexKey(h) && !before.has(hexKey(n)) && !taken.has(hexKey(n))));
    const dens = (list) => list.filter((h) => !before.has(hexKey(h)) && !taken.has(hexKey(h))).flatMap((from) => DIRECTIONS.flatMap((d) => {
      const one = hex(from.q + d.q, from.r + d.r);
      const two = hex(one.q + d.q, one.r + d.r);
      return rootedAt(one, from, two) && solidBut(two, one) ? [[one, two]] : [];
    }));
    // Best off a hex that every way to the heart crosses, so whoever goes there sees the sleeper in passing (two hexes off,
    // in a straight line, with any light); else off the tunnels from chamber to chamber; else off any chamber. Never the heart.
    const way = [...new Map(tunnels.slice(0, rooms).flat().map((h) => [hexKey(h), h])).values()]
      .filter((h) => !chambers[chamberOf.get(hexKey(h))]?.heart);
    const crossed = (x) => {
      const reached = new Set([hexKey(mouth), hexKey(x)]);
      for (const queue of [[mouth]]) for (const h of queue) for (const n of hexNeighbors(h)) if (floor.has(hexKey(n)) && !reached.has(hexKey(n))) { reached.add(hexKey(n)); queue.push(n); }
      return !chambers[rooms - 1].hexes.some((h) => reached.has(hexKey(h)));
    };
    let fits = dens(way.filter(crossed));
    if (!fits.length) fits = dens(way);
    if (!fits.length) fits = dens(chambers.filter((c) => !c.heart).flatMap((c) => c.hexes));
    if (fits.length) {
      const [one, two] = fits[roll(81) % fits.length];
      cut(one);
      cut(two);
      const at = Object.freeze(hex(two.q, two.r));
      nookOf.set(hexKey(at), nooks.length);
      nooks.push(Object.freeze({ index: nooks.length, at, kind: 'sleeper', from: Object.freeze(hex(one.q, one.r)) }));
    }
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
    nooks: Object.freeze(nooks),
    links: Object.freeze(links),
    chamberAt: (h) => chamberOf.get(hexKey(h)) ?? -1,
    nookAt: (h) => nookOf.get(hexKey(h)) ?? -1,
  });
}

/** The fewest and most rooms a ruin is laid out for. */
export const RUIN_ROOMS = Object.freeze({ min: 2, max: 4 });
const RUIN_SALT = 0x52a1e9c3;
const PAVING = 'ruinFloor';
const MASONRY = 'ruinWall';
/** The two ways the door can face: down the screen to the left, or to the right (DIRECTIONS). */
const DOORWAYS = Object.freeze([4, 5]);

/** The radius of a ruin: a great one is a ring larger. */
export const ruinRadius = (great = false) => (great ? 6 : 5);

/**
 * The inside of the ruin at `site`, `rooms` rooms deep: built, where a cave is
 * worn. Every room is a whole hexagon of floor and every way between two
 * rooms is a doorway one hex wide, so nothing wanders.
 *
 *  - the **door** (`mouth`), at the foot, and one hex of threshold;
 *  - the **court**: a hexagon of seven hexes the door opens on, which is no
 *    chamber (nothing opens there): the wanderer stands in it and sees the
 *    doorways round it;
 *  - the **heart**, straight across the court from the door (the nave runs
 *    door, court, heart): seven hexes, or in a great ruin a hall of
 *    nineteen with two piers standing in it;
 *  - `rooms - 1` **wings**, each a hexagon of seven hexes off one of the
 *    court's four other sides. Two wings side by side, and a wing beside the
 *    heart, share a doorway too, so the plan has rings to walk and not only
 *    dead ends;
 *  - **cells**: three hexes of dead end off a side of the court that has
 *    walls standing over it and no wing;
 *  - in many (GATE_CHANCE), **gates** and a **winch** (systems/mechanisms.js
 *    raises them). One cell (under a wall left over, else on an open side)
 *    is barred: its doorway is a gate, and a strongbox stands behind it, in
 *    sight from the middle of the court. Where a wing shares a doorway with
 *    the heart, the heart's own doorway on the court is barred too: the
 *    heart is then come to round through that wing, and seen before that
 *    through its bars. The one winch, against the far wall of a wing (one
 *    that is not on the way to the heart, where there is one), raises both.
 *    `gates`: `[{ at, dir, kind: 'cell' | 'nave' }]` (`dir`: the direction
 *    of DIRECTIONS that goes in through it), `winch`: `{ at, room, dir }`
 *    or null. The layout is the place with its gates down: a gate's hex is
 *    no floor, but light passes it (`sees`); `raisedLayout` is the same
 *    place with them up. Every hex but the barred cell can be walked to
 *    with the gates down.
 *
 * **The plan follows the walls that stand outside** (`ring`: the directions,
 * 0 to 5 as DIRECTIONS, of the hexes round the site its walls stand on:
 * world/poiPlacement.js). The door is on a side with no wall where there is
 * one; the wings are built towards the walls first, and only then on open
 * sides; each wall left over has a cell under it. So a ruin of one wall is a
 * court and little else, and one with five is most of a house.
 *
 * It answers as a cave does, on terrain of its own (`ruinFloor`, `ruinWall`),
 * and its walls all stand to one height.
 * @param {number} seedNumber the world's
 * @param {{ q: number, r: number }} site the ruin's hex on the world map
 * @param {number} rooms whole, RUIN_ROOMS.min … max
 * @param {{ ring?: ReadonlyArray<number>, great?: boolean }} [walls]
 */
export function ruinInterior(seedNumber, site, rooms, { ring = [], great = false } = {}) {
  if (!Number.isInteger(rooms) || rooms < RUIN_ROOMS.min || rooms > RUIN_ROOMS.max) throw new RangeError(`a ruin has ${RUIN_ROOMS.min} to ${RUIN_ROOMS.max} rooms, not ${rooms}`);
  const walls = [...new Set(ring)].filter((k) => Number.isInteger(k) && k >= 0 && k < 6).sort((a, b) => a - b);
  const radius = ruinRadius(great);
  const s = hashInts(seedNumber ^ RUIN_SALT, site.q, site.r, rooms * 128 + walls.reduce((m, k) => m | (1 << k), 0) * 2 + (great ? 1 : 0));
  const roll = (a, b = 0) => hashInts(s, a, b);

  // The door faces a side with no wall over it, where there is just one such; else by the seed.
  const open = DOORWAYS.filter((k) => !walls.includes(k));
  const down = open.length === 1 ? open[0] : DOORWAYS[roll(1) % 2];
  const up = (down + 3) % 6;
  const step = (from, k, n = 1) => hex(from.q + DIRECTIONS[k].q * n, from.r + DIRECTIONS[k].r * n);
  // (A great ruin's court stands a hex nearer the door, to leave room for its hall.)
  const court = great ? step(ORIGIN, down) : ORIGIN;

  const floor = new Map();
  const cut = (h) => { if (!floor.has(hexKey(h))) floor.set(hexKey(h), Object.freeze(hex(h.q, h.r))); };
  const mouth = Object.freeze(step(court, down, 3));
  cut(mouth);
  cut(step(court, down, 2));
  for (const h of hexesInRange(court, 1)) cut(h);

  // The wings: towards the walls first, then the open sides, each in the seed's order.
  const sides = [0, 1, 2, 3, 4, 5].filter((k) => k !== down && k !== up);
  const byRoll = (list) => list.map((k) => [roll(2, k), k]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, k]) => k);
  const order = [...byRoll(sides.filter((k) => walls.includes(k))), ...byRoll(sides.filter((k) => !walls.includes(k)))];
  const wings = order.slice(0, rooms - 1);

  const chamberOf = new Map();
  const room = (index, at, hexes, heart) => {
    const own = hexes.map((h) => Object.freeze(hex(h.q, h.r)));
    for (const h of own) { cut(h); chamberOf.set(hexKey(h), index); }
    return Object.freeze({ index, at: Object.freeze(at), hexes: Object.freeze(own), heart });
  };
  // The gates (see the header): which cell is barred, and whether the heart's own doorway is.
  const gated = toUnit(roll(7)) < GATE_CHANCE;
  const leftOver = sides.filter((k) => !wings.includes(k));
  const cellSides = leftOver.filter((k) => walls.includes(k));
  const barred = gated ? byRoll(cellSides.length ? cellSides : leftOver)[0] : null;
  const besideHeart = (k) => k === (up + 1) % 6 || k === (up + 5) % 6;
  const nave = gated && wings.some(besideHeart);
  const gates = [];
  const bar = (k, kind) => gates.push(Object.freeze({ at: Object.freeze(step(court, k, 2)), dir: k, kind }));
  if (gated) bar(barred, 'cell');
  if (nave) bar(up, 'nave');
  const isGate = (h) => gates.some((g) => g.at.q === h.q && g.at.r === h.r);

  const chambers = wings.map((k, index) => { const at = step(court, k, 3); return room(index, at, hexesInRange(at, 1), false); });
  // The heart: across the court from the door. A great ruin's is a hall, with a pier either side of its middle.
  const heartAt = step(court, up, great ? 4 : 3);
  const piers = great ? [step(heartAt, (up + 1) % 6), step(heartAt, (up + 4) % 6)].map(hexKey) : [];
  chambers.push(room(rooms - 1, heartAt, hexesInRange(heartAt, great ? 2 : 1).filter((h) => !piers.includes(hexKey(h)) && !isGate(h)), true));
  // The winch: against the far wall of a wing, one off the way to the heart where there is one.
  let winch = null;
  if (gated) {
    const away = wings.filter((k) => !besideHeart(k));
    const from = nave && away.length ? away : wings;
    const k = from[roll(8) % from.length];
    winch = Object.freeze({ at: Object.freeze(step(court, k, 4)), room: wings.indexOf(k), dir: k });
  }

  // A cell under each wall left over: off the court, three hexes, and no way on. Its tip is a nook.
  const nooks = [];
  const nookOf = new Map();
  for (const k of walls) {
    if (k === down || k === up || k === barred || wings.includes(k)) continue;
    const end = step(court, k, 3);
    const tip = step(end, (k + (roll(3, k) % 2 ? 1 : 5)) % 6);
    cut(step(court, k, 2));
    cut(end);
    cut(tip);
    const at = Object.freeze(hex(tip.q, tip.r));
    const idx = nooks.length;
    nookOf.set(hexKey(at), idx);
    nooks.push(Object.freeze({ index: idx, at, kind: NOOK_KINDS[roll(4, k) % NOOK_KINDS.length] }));
  }
  // The barred cell: one hex behind its gate, so what it holds is seen through the bars.
  if (gated) {
    const at = Object.freeze(step(court, barred, 3));
    cut(at);
    nookOf.set(hexKey(at), nooks.length);
    nooks.push(Object.freeze({ index: nooks.length, at, kind: 'strongbox' }));
  }
  // If every wall became a wing (no side cell), place a nook on a quiet edge of the court.
  if (!nooks.length) {
    const edges = hexNeighbors(court).filter((h) => hexDistance(h, mouth) > 2);
    if (edges.length) {
      const pick = edges[roll(5) % edges.length];
      const at = Object.freeze(hex(pick.q, pick.r));
      nookOf.set(hexKey(at), 0);
      nooks.push(Object.freeze({ index: 0, at, kind: NOOK_KINDS[roll(6) % NOOK_KINDS.length] }));
    }
  }

  // Which rooms open on which: the court (-1) on every room it touches, and rooms on each other.
  const touches = (a, b) => a.some((x) => b.some((y) => hexDistance(x, y) === 1));
  const courtHexes = hexesInRange(court, 1);
  const links = [];
  chambers.forEach((c) => { if (touches(courtHexes, c.hexes)) links.push(Object.freeze([-1, c.index])); });
  chambers.forEach((a) => chambers.forEach((b) => { if (a.index < b.index && touches(a.hexes, b.hexes)) links.push(Object.freeze([a.index, b.index])); }));

  const cells = Object.freeze(hexesInRange(ORIGIN, radius).map(Object.freeze));
  const has = (h) => !!h && Number.isInteger(h.q) && Number.isInteger(h.r) && hexDistance(h, ORIGIN) <= radius;
  const isFloor = (h) => floor.has(hexKey(h));
  const tiles = new Map();
  for (const h of cells) {
    const paved = isFloor(h) || isGate(h); // (the paving runs on under a gate)
    tiles.set(hexKey(h), Object.freeze({ q: h.q, r: h.r, terrain: paved ? PAVING : MASONRY, elevation: paved ? 0.7 : 0.85, moisture: 0.5, river: false }));
  }
  const byRow = (a, b) => a.r - b.r || a.q - b.q;

  return Object.freeze({
    version: INTERIOR_LAYOUT_VERSION,
    kind: 'ruin',
    great,
    radius,
    rooms,
    cells,
    floor: Object.freeze([...floor.values()].sort(byRow)),
    has,
    tileAt: (h) => (has(h) ? tiles.get(hexKey(h)) : null),
    isWalkable: (h) => has(h) && isFloor(h),
    /** Does light pass over `h`? Floor, and a barred gate. */
    sees: (h) => has(h) && (isFloor(h) || isGate(h)),
    mouth,
    /** The middle of the court. */
    court: Object.freeze(court),
    chambers: Object.freeze(chambers),
    nooks: Object.freeze(nooks),
    gates: Object.freeze(gates),
    winch,
    links: Object.freeze(links),
    chamberAt: (h) => chamberOf.get(hexKey(h)) ?? -1,
    nookAt: (h) => nookOf.get(hexKey(h)) ?? -1,
  });
}

const raised = new WeakMap();

/**
 * `layout` with its gates up: the same place, the gates' hexes floor like
 * any other (`shut`: the place with them down). Itself where it has none.
 * Made once, so a renderer that keeps what it made of a layout keeps it.
 */
export function raisedLayout(layout) {
  if (!layout?.gates?.length) return layout;
  let made = raised.get(layout);
  if (made) return made;
  const up = new Set(layout.gates.map((g) => hexKey(g.at)));
  const isWalkable = (h) => layout.isWalkable(h) || (!!h && up.has(hexKey(h)));
  made = Object.freeze({
    ...layout,
    floor: Object.freeze([...layout.floor, ...layout.gates.map((g) => g.at)].sort((a, b) => a.r - b.r || a.q - b.q)),
    isWalkable,
    sees: isWalkable,
    shut: layout,
  });
  raised.set(layout, made);
  return made;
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
 * stays dark until the wanderer comes to it. Light passes a barred gate
 * (`layout.sees`), so what stands behind it is seen. `at` itself is always shown.
 * @returns {Array<{q:number,r:number}>}
 */
export function litFrom(layout, at, sight) {
  const reach = Math.max(0, Math.floor(sight));
  const seen = new Map();
  const open = layout.sees ?? layout.isWalkable;
  const add = (h) => { if (layout.has(h) && !seen.has(hexKey(h))) seen.set(hexKey(h), h); };
  for (const h of hexesInRange(at, reach)) {
    if (!open(h)) continue;
    if (hexLine(at, h).every(open)) add(h);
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

/**
 * The ground a fight inside a ruin is drawn on (as `caveArenaTile`): a hall,
 * its paving square to the two lines and its walls straight, to one height.
 */
export function ruinArenaTile(dq, dr) {
  const paved = dq >= -3 && dq <= 6 && Math.abs(dr) <= 2;
  return { q: dq, r: dr, terrain: paved ? PAVING : MASONRY, elevation: paved ? 0.7 : 0.85, moisture: 0.5, river: false };
}

/** A short text that changes whenever the layout does (tests keep a golden one). */
export function interiorFingerprint(layout) {
  const chambers = layout.chambers.map((c) => `${c.at.q},${c.at.r}:${c.hexes.length}${c.heart ? 'h' : ''}`).join('|');
  const links = layout.links.map(([a, b]) => `${a}>${b}`).join(',');
  // (The gates, the winch and the nooks that open a scene, where there are any.)
  const works = [...(layout.gates ?? []).map((g) => `${g.kind}@${hexKey(g.at)}`), ...(layout.winch ? [`winch@${hexKey(layout.winch.at)}`] : []),
    ...layout.nooks.filter((n) => SCENE_NOOKS.includes(n.kind)).map((n) => `${n.kind}@${hexKey(n.at)}`)].join(',');
  return `${layout.radius}:${layout.floor.length}:${hashString(`${layout.floor.map(hexKey).join(';')}#${chambers}#${links}#${hexKey(layout.mouth)}${works ? `#${works}` : ''}`)}`;
}
