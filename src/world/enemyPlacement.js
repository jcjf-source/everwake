/**
 * Enemy spawn placement: part of the generated *world definition* (where
 * each enemy lives). Where enemies are now, and their health, is live game
 * state (src/systems/enemies.js), never stored here.
 *
 * Two kinds of spawn, both from hashes of (seed, coordinates) only, so the
 * result does not depend on generation order and works per chunk later:
 *  - roaming beasts: the plane is divided into axial cells of CELL × CELL
 *    hexes; a cell may hold one, at the best of a few sampled hexes in its
 *    interior, as the archetype whose habitat suits that terrain best
 *    (wolves in woods and hills, boars in grassland and forest). More cells
 *    hold one the further out they are (CELL_CHANCE), and past the Inner
 *    Wilds some of them hold a pack instead (data/encounters.js): its leader
 *    there, the others on the hexes round it, each on ground its kind lives
 *    on. A pack's spawns share a `pack` number;
 *  - site guards (data/guards.js): a share of the ruins, caves, camps,
 *    shrines and chests, more of them further out, each held by one enemy
 *    standing on a free hex beside it, of a type drawn for the site's kind
 *    and distance tier. Its spawn names the site it holds (`site`). A guard
 *    never notices or hunts (systems/enemies.js), so it may stand as near
 *    the sanctuary as GUARD_FROM.
 *  - the keepers of the stair's seals (data/enemies.js `keeper`): up to
 *    three of the great ruins (`keeperSites`) are held by a keeper instead
 *    of the guard drawn for them: the nearest of the three to the sanctuary
 *    by the first of KEEPER_IDS, and so on outward.
 * A type with `from` roams only that far from the sanctuary or farther.
 * Spawns sit on walkable dry land, never on a POI; a roaming beast at
 * least CLEARANCE hexes from the sanctuary, so nothing notices you at the
 * start. Sampling only a cell's interior keeps beasts from neighbouring
 * cells apart, and a beast within GUARD_SPACING of a guard is dropped.
 */
import { ENEMY_TYPES, ENEMY_TYPE_IDS, KEEPER_IDS } from '../data/enemies.js';
import { GUARDIAN, KEEPERS } from '../data/expeditionTuning.js';
import { SITE_GUARDS, GUARD_FROM } from '../data/guards.js';
import { PACK, PACKS } from '../data/encounters.js';
import { TIER_IDS, tierIndexAt } from './tiers.js';
import { hashInts, toUnit } from '../core/rng.js';
import { pickWeighted, lootItems, lootCard } from '../data/items.js';
import { resolveGear, rollGear, rollLegendary, LEGENDARY_ODDS } from '../data/gearLoot.js';
import { rankOf } from '../data/elites.js';
import { hexDistance, hexNeighbor } from './hex.js';
import { COUNTRIES, countryDef, countryOfLord } from '../data/countries.js';

/** Bump when placement output changes (a golden test guards it). */
export const ENEMY_LAYOUT_VERSION = 13; // 13: one keep in each Mid Wilds country, which keeper holds which by seed. 12: more beasts the further out, and packs. 11: each country's own beasts, and the lords in their lairs. 10: no warden husk holds a ruin in the Inner Wilds. 9: sparser resource nodes (POI layout 10). 8: the three keepers of the stair's seals, each in a fallen keep. 7: every great ruin held. 6: guards follow the denser sites (POI layout 7). 2: adders, crows, bears, wisps and warden husks. 3: none near the pass. 4: guards at every kind of site. 5: the sanctuary by the south-west wall

/** Cell size in hexes (axial). */
export const CELL = 8;
/** No roaming spawn closer than this to the sanctuary: nothing within sight of the start (4) can notice you there. */
export const CLEARANCE = 10;
/** Beasts closer than this to a site's guard are dropped. */
export const GUARD_SPACING = 3;

/** The share of cells that hold a roaming beast or a pack, by distance tier (inner, mid, deep): few by the sanctuary, most far out. */
export const CELL_CHANCE = Object.freeze([0.45, 0.8, 0.95]);
const CANDIDATES = 5;
const MIN_SCORE = 0.2;
const SALT = 0x3e1d07c5;

const isWater = (t) => t === 'deepWater' || t === 'shallowWater';

/**
 * Enemy spawns for a bounded map.
 * @param {number} seedNumber
 * @param {{
 *   radius: number,
 *   has: (h: {q:number,r:number}) => boolean,
 *   tileAt: (h: {q:number,r:number}) => { terrain: string } | null,
 *   isWalkable: (h: {q:number,r:number}) => boolean,
 *   poiAt: (h: {q:number,r:number}) => object | null,
 *   pois: ReadonlyArray<{ q: number, r: number, type: string }>,
 *   sanctuary: {q:number,r:number},
 * }} ctx
 * @returns {ReadonlyArray<{ id: number, type: string, q: number, r: number, site?: {q:number,r:number}, pack?: number }>}
 *   in map row order; `id` is the index; `site`: the site a guard holds; `pack`: the pack a beast roams in (the id of the first of it).
 */
export function placeEnemies(seedNumber, ctx) {
  const s = (seedNumber ^ SALT) >>> 0;
  // The way up to the pass is quiet: nothing lives near it (the guardian is its site's, data/events/pass.js).
  const stands = (h, from) => ctx.has(h) && ctx.isWalkable(h) && !isWater(ctx.tileAt(h).terrain)
    && !ctx.poiAt(h) && hexDistance(h, ctx.sanctuary) >= from
    && (!ctx.pass || hexDistance(h, ctx.pass) >= GUARDIAN.clearing);
  const allowed = (h) => stands(h, CLEARANCE);

  // Site guards: one beside each held site, on the first free hex round it (in a seeded rotation).
  const guards = [];
  const held = new Set();
  // The keeps the keepers of the stair's seals hold (`keeperSites`): `"q,r"` → the keeper's type.
  const types = keeperTypes(seedNumber);
  const keeps = new Map(keeperSites(seedNumber, ctx).map((p, i) => [`${p.q},${p.r}`, types[i]]));
  for (const p of ctx.pois) {
    // A lair is held by its country's lord, always.
    if (p.type === 'lair') {
      const lord = countryDef(p.country).lord;
      for (let i = 0; i < 6; i++) {
        const h = hexNeighbor(p, (hashInts(s, p.q, p.r, 2) + i) % 6);
        const key = `${h.q},${h.r}`;
        if (!stands(h, GUARD_FROM) || held.has(key)) continue;
        held.add(key);
        guards.push({ type: lord, q: h.q, r: h.r, site: { q: p.q, r: p.r } });
        break;
      }
      continue;
    }
    const table = SITE_GUARDS[p.type];
    if (!table) continue;
    const tier = tierIndexAt(hexDistance(p, ctx.sanctuary));
    // A great ruin is always held.
    if (!p.great && toUnit(hashInts(s, p.q, p.r, 1)) >= table.share[tier]) continue;
    // In a country with a beast of its own, some of the sites are held by it (data/countries.js `holds`).
    const country = countryDef(ctx.tileAt(p).country);
    const local = country?.beast && tier >= tierIndexAt(ENEMY_TYPES[country.beast].from) && toUnit(hashInts(s, p.q, p.r, 4)) < country.holds ? country.beast : null;
    const type = keeps.get(`${p.q},${p.r}`) ?? local ?? pickWeighted(table.who[TIER_IDS[tier]], hashInts(s, p.q, p.r, 3)).type;
    const start = hashInts(s, p.q, p.r, 2) % 6;
    for (let i = 0; i < 6; i++) {
      const h = hexNeighbor(p, (start + i) % 6);
      const key = `${h.q},${h.r}`;
      if (!stands(h, GUARD_FROM) || held.has(key)) continue;
      held.add(key);
      guards.push({ type, q: h.q, r: h.r, site: { q: p.q, r: p.r } });
      break;
    }
  }

  /** May a beast of `type` live on `h`: ground of its kind, and far enough out for it? */
  const livesAt = (type, h) => (ENEMY_TYPES[type].habitat[ctx.tileAt(h).terrain] ?? 0) > 0 && hexDistance(h, ctx.sanctuary) >= (ENEMY_TYPES[type].from ?? 0);
  /** One of the kinds that live on `h`, drawn by how well the ground and the country suit each, or null. */
  function drawBeast(h) {
    const fauna = countryDef(ctx.tileAt(h).country)?.fauna;
    const suits = ENEMY_TYPE_IDS.filter((id) => livesAt(id, h)).map((id) => [id, ENEMY_TYPES[id].habitat[ctx.tileAt(h).terrain] * (fauna ? fauna[id] ?? 0 : 1)]).filter(([, n]) => n > 0);
    let pick = toUnit(hashInts(s, h.q, h.r, 53)) * suits.reduce((n, [, x]) => n + x, 0);
    return suits.find(([, n]) => { pick -= n; return pick < 0; })?.[0] ?? null;
  }
  /**
   * The pack whose leader lives at `h`, `[{ type, q, r }]`, leader first: one of the country's whose leader can live
   * on that ground, with as many of the rest as find ground of their own beside it. Empty where no pack leads.
   */
  function packAt(h) {
    if (toUnit(hashInts(s, h.q, h.r, 50)) >= PACK.share[tierIndexAt(hexDistance(h, ctx.sanctuary))]) return [];
    const rows = (PACKS[ctx.tileAt(h).country] ?? []).filter(([, types]) => livesAt(types[0], h));
    if (rows.length === 0) return [];
    const [leader, ...rest] = pickWeighted(rows.map(([w, types]) => [w, { types }]), hashInts(s, h.q, h.r, 51)).types;
    const out = [{ type: leader, q: h.q, r: h.r }];
    const start = hashInts(s, h.q, h.r, 52) % 6;
    const round = [0, 1, 2, 3, 4, 5].map((i) => hexNeighbor(h, (start + i) % 6)).filter((n) => allowed(n) && !held.has(`${n.q},${n.r}`));
    for (const type of rest) {
      const i = round.findIndex((n) => livesAt(type, n));
      if (i >= 0) out.push({ type, q: round[i].q, r: round.splice(i, 1)[0].r });
    }
    return out;
  }

  // Roaming beasts, one cell at a time. (A cell's beasts all stand inside it, so no two cells' share a hex.)
  const beasts = [];
  let packs = 0;
  const lo = Math.floor(-ctx.radius / CELL) - 1;
  const hi = Math.floor(ctx.radius / CELL) + 1;
  for (let cr = lo; cr <= hi; cr++) {
    for (let cq = lo; cq <= hi; cq++) {
      const roll = toUnit(hashInts(s, cq, cr, 0));
      if (roll >= Math.max(...CELL_CHANCE)) continue;
      let best = null;
      for (let i = 0; i < CANDIDATES; i++) {
        const hq = hashInts(s, cq, cr, 10 + i);
        const h = { q: cq * CELL + 1 + (hq % (CELL - 2)), r: cr * CELL + 1 + ((hq >>> 12) % (CELL - 2)) };
        if (!allowed(h)) continue;
        const terrain = ctx.tileAt(h).terrain;
        const far = hexDistance(h, ctx.sanctuary);
        const fauna = countryDef(ctx.tileAt(h).country)?.fauna;
        ENEMY_TYPE_IDS.forEach((id, ti) => {
          const suit = (ENEMY_TYPES[id].habitat[terrain] ?? 0) * (fauna ? fauna[id] ?? 0 : 1);
          if (suit <= 0 || far < (ENEMY_TYPES[id].from ?? 0)) return;
          const score = suit * (0.6 + 0.8 * toUnit(hashInts(s, h.q, h.r, 20 + ti)));
          if (!best || score > best.score) best = { type: id, q: h.q, r: h.r, score };
        });
      }
      if (!best || best.score < MIN_SCORE || roll >= CELL_CHANCE[tierIndexAt(hexDistance(best, ctx.sanctuary))]) continue;
      if (guards.some((g) => hexDistance(g, best) < GUARD_SPACING)) continue;
      // Past the Inner Wilds what lives on that hex is drawn by how well the ground and the country suit each kind: the best
      // of them alone would be the country's own beast every time.
      if (tierIndexAt(hexDistance(best, ctx.sanctuary)) > 0) best.type = drawBeast(best) ?? best.type;
      const pack = packAt(best);
      if (pack.length > 1) {
        packs += 1;
        beasts.push(...pack.map((e) => ({ ...e, group: packs })));
      } else beasts.push({ type: best.type, q: best.q, r: best.r });
    }
  }

  const all = [...guards, ...beasts].sort((a, b) => a.r - b.r || a.q - b.q);
  // A pack goes by the id of the first of it.
  const packIds = new Map();
  all.forEach((e, id) => { if (e.group && !packIds.has(e.group)) packIds.set(e.group, id); });
  return Object.freeze(all.map((e, id) => Object.freeze({ id, type: e.type, q: e.q, r: e.r, ...(e.site ? { site: Object.freeze(e.site) } : {}), ...(e.group ? { pack: packIds.get(e.group) } : {}) })));
}

/**
 * The keeps of the keepers of the stair's seals: up to KEEPER_IDS.length of
 * the world's great ruins, KEEPERS.from hexes or more from the sanctuary and
 * with free ground beside them: one in each Mid Wilds country, the countries
 * in a seeded order, so the first is the keep whose country is open from the
 * start (data/expeditionTuning.js SEALED). None in a world with no pass.
 * Each is the first in a seeded order of its country's ruins at least
 * KEEPERS.spacing from those chosen before it; a country with none is made
 * up from any other ruin, the Mid Wilds' first. Where the land holds too few so far apart, the
 * spacing is halved until three are found or it reaches nothing. The
 * keeper of each, in the same order, is `keeperTypes`'s.
 * @param {number} seedNumber
 * @param {{ pois: ReadonlyArray<object>, sanctuary: {q:number,r:number}, pass?: object | null }} ctx the placement's context, or a world
 * @returns {Array<{ q: number, r: number }>} the keeps' ruins (the world's own POI objects)
 */
export function keeperSites(seedNumber, ctx) {
  if (!ctx.pass) return [];
  // (`ctx` may be the placement's own context, whose `pass` is a hex, or a finished world, whose `pass` holds it as `at`.)
  const pass = ctx.pass.at ?? ctx.pass;
  const s = (seedNumber ^ SALT) >>> 0;
  const far = (p) => hexDistance(p, ctx.sanctuary);
  const open = (p) => !ctx.has || [0, 1, 2, 3, 4, 5].some((i) => {
    const h = hexNeighbor(p, i);
    return ctx.has(h) && ctx.isWalkable(h) && !isWater(ctx.tileAt(h).terrain) && !ctx.poiAt(h) && hexDistance(h, pass) >= GUARDIAN.clearing;
  });
  const ruins = ctx.pois.filter((p) => p.great && far(p) >= KEEPERS.from && open(p))
    .sort((a, b) => hashInts(s, a.q, a.r, 90) - hashInts(s, b.q, b.r, 90) || a.r - b.r || a.q - b.q);
  const countryOf = (p) => ctx.tileAt(p)?.country ?? null;
  // One keep in each Mid Wilds country, the countries in the seed's order (the first is the one open from the
  // start: data/expeditionTuning.js SEALED); then, where a country has no great ruin, any other, as far apart as the land allows.
  const mids = COUNTRIES.filter((c) => c.tier === 'mid').map((c, i) => ({ id: c.id, roll: hashInts(s, i, 91) }))
    .sort((a, b) => a.roll - b.roll || (a.id < b.id ? -1 : 1)).map((c) => c.id);
  const held = mids.filter((id) => ruins.some((r) => countryOf(r) === id)).slice(0, KEEPER_IDS.length);
  const want = Math.min(KEEPER_IDS.length, ruins.length);
  // (Made up from the Mid Wilds before the Deep Frontier: a keep there is open sooner.)
  const nearestTierFirst = [...ruins].sort((a, b) => tierIndexAt(far(a)) - tierIndexAt(far(b)));
  let picked = [];
  for (let spacing = KEEPERS.spacing; ; spacing = Math.floor(spacing / 2)) {
    picked = [];
    const apart = (p) => !picked.includes(p) && picked.every((o) => hexDistance(o, p) >= spacing);
    for (const id of held) {
      const p = ruins.find((r) => countryOf(r) === id && apart(r));
      if (p) picked.push(p);
    }
    // (Every Mid Wilds country with a great ruin keeps one first; only then are the rest made up.)
    if (picked.length < held.length && spacing > 0) continue;
    for (const p of nearestTierFirst) {
      if (picked.length >= want) break;
      if (apart(p)) picked.push(p);
    }
    if (picked.length >= want || spacing === 0) break;
  }
  return picked;
}

/** Which keeper holds each of `keeperSites`'s keeps, in its order: KEEPER_IDS in the seed's order. */
export function keeperTypes(seedNumber) {
  const s = (seedNumber ^ SALT) >>> 0;
  return KEEPER_IDS.map((id, i) => ({ id, roll: hashInts(s, i, 92) })).sort((a, b) => a.roll - b.roll || (a.id < b.id ? -1 : 1)).map((k) => k.id);
}

/**
 * What `enemy` leaves when it falls: one roll of its type's loot table from
 * hashes of (seed, home hex), so it is part of the world definition, like a
 * chest's contents. Items `{ item: n }` or a charged card `{ card: id }`
 * (G12; data/items.js lootKind). Pure.
 * @param {{ type: string, home: {q:number,r:number} }} enemy
 * @returns {Record<string, unknown>} a copy
 */
export function rollLootEntry(seedNumber, enemy) {
  const s = (seedNumber ^ SALT) >>> 0;
  return resolveGear(pickWeighted(ENEMY_TYPES[enemy.type].loot, hashInts(s, enemy.home.q, enemy.home.r, 77)), hashInts(s, enemy.home.q, enemy.home.r, 79));
}

/**
 * The piece of gear an elite or a champion leaves as well as its loot
 * (data/elites.js `gear`: the tier it is rolled for and the fewest
 * affixes), or a keeper of the stair's seals (KEEPERS.gear), or null for any other enemy. Its affixes are `elite` on the
 * map and `affixes` in a battle. Pure.
 */
export function rollEliteGear(seedNumber, enemy) {
  const s = (seedNumber ^ SALT) >>> 0;
  const u = hashInts(s, enemy.home.q, enemy.home.r, 78);
  // A keeper of the stair's seals leaves a piece as a champion does, never a legendary one (the warden's own).
  if (ENEMY_TYPES[enemy.type]?.keeper) return rollGear(u, KEEPERS.gear.tier, { atLeast: KEEPERS.gear.atLeast, grade: KEEPERS.gear.grade });
  // A country's lord leaves a legendary piece; the green country's, a first lord, one as a keeper does.
  const lord = countryOfLord(enemy.type);
  if (lord) return lord.tier === 'inner' ? rollGear(u, KEEPERS.gear.tier, { atLeast: KEEPERS.gear.atLeast, grade: KEEPERS.gear.grade }) : rollLegendary(u);
  const rank = rankOf(enemy.elite ?? enemy.affixes);
  if (!rank?.gear) return null;
  if (rank.gear.legendary && hashInts(u, 0x1e6) % LEGENDARY_ODDS === 0) return rollLegendary(u);
  return rollGear(u, rank.gear.tier, { atLeast: rank.gear.atLeast, grade: rank.gear.grade ?? 'plain' });
}

/** The items `enemy` leaves (`{}` when its loot is a card), and an elite's gear. */
export const rollLoot = (seedNumber, enemy) => {
  const items = lootItems(rollLootEntry(seedNumber, enemy));
  const gear = rollEliteGear(seedNumber, enemy);
  if (gear) items[gear] = (items[gear] ?? 0) + 1;
  return items;
};

/** The charged card `enemy` leaves (G12; systems/battleFlow.js puts it in the pouch), or null. */
export const rollLootCard = (seedNumber, enemy) => lootCard(rollLootEntry(seedNumber, enemy));
