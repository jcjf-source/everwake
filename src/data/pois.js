/**
 * Point-of-interest definitions (gameplay only; art lives in
 * src/render/poiArt.js, placement in src/world/poiPlacement.js).
 *
 * Every POI type has:
 *  - `name` (the type, "Ruins") and `names`: the specific places a POI of
 *    this type can be ("Fallen watchtower"), chosen per POI by hash;
 *  - `verb` / `done`: what interacting does ("Search") and the state once
 *    nothing is left ("searched");
 *  - `uses` [min, max]: how many interactions it holds (each one turn);
 *  - `effect`: 'finds' (each use yields one roll of `finds`, weighted),
 *    'reveal' (the shrine: maps the land within `revealRadius` of it) or
 *    'waystone' (W09: the first touch attunes it, then activating starts a hold; never spent) or 'anomaly'
 *    (W11: always an event, drawn for the field's kind) or 'pass' (the way
 *    out of the land, held by a guardian: its scene is `event`, opened as
 *    often as the player likes, and it is spent only when the guardian
 *    falls: systems/pois.js).
 * Since W08 every type holds site events (data/events/), and a site opens
 * its event instead; `effect` and its tables are what a site used before it
 * had events (a save from before W03) still does.
 * `finds` has one table per distance tier (G10, world/tiers.js):
 * `{ inner, mid, deep }`, chosen by the POI's own tier. `inner` is the
 * table every POI used before G10; the Mid Wilds and the Deep Frontier give
 * more materials, and potions and gear more often.
 * Find tables list `[weight, entry]` (data/items.js pickWeighted): items
 * `{ item: count }`, a charged battle card `{ card: id }` (G12), or a
 * blueprint `{ blueprint: true }` (G12; rare, in Deep Frontier ruins). Every
 * entry is non-empty, so each use has a real outcome. Besides materials and
 * herbs, ruins, chests, camps and caves can hold potions, old gear and
 * charged cards: tier 1 cards in every table, tier 2 from the Mid Wilds out,
 * tier 3 only in the Deep Frontier (validation refuses a card above its
 * table's tier).
 */
import { freezeLootTable, validateLootTable } from './items.js';
import { TIERS } from './expeditionTuning.js';

/** The tiers a find table is kept for (data/expeditionTuning.js TIERS ids). */
export const FIND_TIERS = Object.freeze(TIERS.map((t) => t.id));

const defs = [
  {
    id: 'ruins', name: 'Ruins', verb: 'Search', done: 'searched', uses: [2, 3], effect: 'finds',
    // How many rooms deep it goes, by distance tier (systems/sites.js: going deeper).
    rooms: Object.freeze({ inner: 2, mid: 3, deep: 3 }),
    names: ['Fallen watchtower', 'Broken chapel', 'Sunken hall', 'Toppled colonnade', 'Old waystation'],
    // How many of the six hexes round it its broken walls stand on, in a row (world/poiPlacement.js
    // `ruinRing`): with its own hex, a ruin of two to six hexes. Fewer where the ground round it is not open.
    ring: Object.freeze([1, 5]),
    // Great ruins: a fallen stronghold whose walls stand over all six. `share`: of the ruins `from`
    // hexes out or more, by tier (and only those whose whole ring is open, dry ground);
    // they go `rooms` deeper, have names of their own, and are always held (world/enemyPlacement.js).
    great: Object.freeze({
      share: Object.freeze({ inner: 0.3, mid: 0.45, deep: 0.6 }),
      from: 6,
      rooms: 1,
      names: Object.freeze(['Fallen keep', 'Broken bastion', 'Sunken citadel', 'Ruined stronghold', 'Old king’s hall']),
    }),
    finds: {
      inner: [[3, { stone: 3 }], [2, { stone: 2, herbs: 1 }], [2, { herbs: 2 }], [2, { wood: 2, stone: 1 }], [1, { healingPotion: 1, stone: 1 }], [2, { gear: 'inner' }], [1, { card: 'herbalSurge' }]],
      mid: [[2, { stone: 4 }], [2, { stone: 3, herbs: 2 }], [2, { wood: 3, stone: 2 }], [2, { healingPotion: 1, stone: 2 }], [4, { gear: 'mid' }], [1, { card: 'herbalSurge' }], [1, { card: 'piercingThrust' }]],
      deep: [[2, { stone: 5, herbs: 2 }], [2, { wood: 3, stone: 3 }], [3, { healingPotion: 2 }], [4, { gear: 'deep', healingPotion: 1 }], [1, { card: 'whirlwind' }], [1, { card: 'fireFlask' }], [1, { blueprint: true }]],
    },
  },
  {
    id: 'camp', name: 'Abandoned camp', verb: 'Search', done: 'searched', uses: [1, 1], effect: 'finds',
    names: ['Abandoned camp', "Trapper's camp", 'Cold hearth', "Woodcutter's lean-to"],
    finds: {
      inner: [[3, { food: 2 }], [2, { wood: 3 }], [2, { food: 1, herbs: 1 }], [2, { wood: 2, rations: 2 }], [1, { healingPotion: 1 }], [1, { card: 'smokeBomb' }]],
      mid: [[3, { food: 3 }], [2, { wood: 4 }], [2, { food: 2, herbs: 2 }], [2, { wood: 3, rations: 3 }], [2, { healingPotion: 1, food: 1 }], [1, { card: 'smokeBomb' }]],
      deep: [[2, { food: 3, rations: 2 }], [2, { wood: 5 }], [2, { herbs: 3, food: 2 }], [3, { healingPotion: 1, rations: 2 }], [1, { gear: 'deep' }], [1, { card: 'smokeBomb' }], [1, { card: 'herbalSurge' }]],
    },
  },
  {
    id: 'chest', name: 'Chest', verb: 'Open', done: 'opened', uses: [1, 1], effect: 'finds',
    names: ['Half-buried chest', 'Mossy strongbox', "Traveller's cache"],
    finds: {
      inner: [[2, { healingPotion: 2 }], [2, { healingPotion: 1, herbs: 2 }], [2, { rations: 3, herbs: 2 }], [2, { gear: 'inner' }], [1, { card: 'herbalSurge' }], [1, { card: 'smokeBomb' }]],
      mid: [[2, { healingPotion: 2, herbs: 1 }], [2, { healingPotion: 1, herbs: 3 }], [2, { rations: 4, herbs: 2 }], [4, { gear: 'mid' }], [1, { card: 'smokeBomb' }], [1, { card: 'piercingThrust' }], [1, { card: 'whirlwind' }]],
      deep: [[3, { healingPotion: 3 }], [2, { healingPotion: 2, rations: 3 }], [4, { gear: 'deep', healingPotion: 1 }], [2, { card: 'fireFlask' }], [1, { card: 'piercingThrust' }]],
    },
  },
  {
    id: 'shrine', name: 'Shrine', verb: 'Read', done: 'read', uses: [1, 1], effect: 'reveal', revealRadius: 7,
    names: ['Moss-grown shrine', 'Wayshrine', 'Weathered stele', 'Carved stele'],
  },
  {
    id: 'cave', name: 'Cave', verb: 'Search', done: 'searched', uses: [1, 1], effect: 'finds',
    rooms: Object.freeze({ inner: 2, mid: 2, deep: 3 }),
    names: ['Cave mouth', 'Dark hollow', 'Mountain cleft'],
    finds: {
      inner: [[3, { stone: 3, herbs: 1 }], [2, { stone: 2 }], [2, { herbs: 2 }], [1, { gear: 'inner', stone: 1 }], [1, { card: 'smokeBomb' }]],
      mid: [[3, { stone: 4, herbs: 1 }], [2, { stone: 3, herbs: 2 }], [2, { herbs: 3 }], [1, { healingPotion: 1, stone: 2 }], [1, { gear: 'mid', stone: 1 }], [1, { card: 'whirlwind' }]],
      deep: [[3, { stone: 5, herbs: 2 }], [2, { herbs: 4 }], [2, { healingPotion: 1, stone: 3 }], [2, { gear: 'deep', stone: 2 }], [1, { card: 'fireFlask' }], [1, { card: 'whirlwind' }]],
    },
  },
  {
    // W09: extraction and fast travel (systems/waystones.js). The first touch attunes it; after that
    // it can be activated (held) on every expedition. Never spent. Placed by world/poiPlacement.js placeWaystones, not by the cells.
    id: 'waystone', name: 'Waystone', verb: 'Activate', done: 'activated', uses: [1, 1], effect: 'waystone',
    names: ['Waystone', 'Old waystone', 'Ringed stone', 'Tall stone'],
  },
  {
    // W11: the heart of an anomaly field (world/anomalyPlacement.js names it); its event is drawn
    // for the field's kind (data/events/anomaly.js). Placed with the fields, not by the cells.
    id: 'anomaly', name: 'Anomaly', verb: 'Approach', done: 'emptied', uses: [1, 1], effect: 'anomaly',
    names: ['Shimmering ground', 'Strange ground', 'Bright hollow', 'Quiet ground'],
  },
  {
    // A lord's lair (data/countries.js): one to a country, placed by world/poiPlacement.js placeLairs and named for
    // its country. Its lord holds it (world/enemyPlacement.js), and what it kept is its scene (data/events/lairs.js).
    id: 'lair', name: 'Lair', verb: 'Search', done: 'searched', uses: [1, 1], effect: 'lair',
    names: ['Lair'],
  },
  {
    // A high place to see the country from, two to each past the green one (world/poiPlacement.js placeLookouts;
    // data/events/lookouts.js).
    id: 'lookout', name: 'Lookout', verb: 'Climb', done: 'climbed', uses: [1, 1], effect: 'reveal', revealRadius: 12,
    names: ['Old watch-tower', 'Leaning tower', 'Signal tower', 'Wardens’ watch'],
  },
  {
    // The pass down out of the land (docs/THE_CENTRE.md §4), placed by world/world.js at the middle of the
    // north-east edge. `guardian` holds it (data/enemies.js); `event` is its scene while it is held.
    id: 'pass', name: 'Pass', verb: 'Descend', done: 'open', uses: [1, 1], effect: 'pass',
    guardian: 'stairWarden', event: 'stairWarden',
    names: ['The cliff stair'],
  },
];

for (const d of defs) {
  Object.freeze(d.uses);
  Object.freeze(d.names);
  if (d.finds) {
    for (const t of FIND_TIERS) freezeLootTable(d.finds[t]);
    Object.freeze(d.finds);
  }
  Object.freeze(d);
}

/** POI types keyed by id. */
export const POI_TYPES = Object.freeze(Object.fromEntries(defs.map((d) => [d.id, d])));

/** POI type ids in a stable order. */
export const POI_TYPE_IDS = Object.freeze(defs.map((d) => d.id));

/** Problems with a POI type definition (empty if valid). */
export function validatePoiType(d) {
  const problems = [];
  if (typeof d.id !== 'string' || !d.id) problems.push('missing id');
  for (const k of ['name', 'verb', 'done']) if (typeof d[k] !== 'string' || !d[k]) problems.push(`${d.id}: missing ${k}`);
  if (!Array.isArray(d.names) || d.names.length === 0 || !d.names.every((n) => typeof n === 'string' && n)) problems.push(`${d.id}: names must be non-empty strings`);
  const [lo, hi] = d.uses ?? [];
  if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo < 1 || hi < lo) problems.push(`${d.id}: uses must be [min >= 1, max >= min]`);
  if (d.effect === 'finds') {
    if (!d.finds || typeof d.finds !== 'object' || Array.isArray(d.finds)) problems.push(`${d.id}: finds must have a table per tier (${FIND_TIERS.join(', ')})`);
    else {
      FIND_TIERS.forEach((t, i) => problems.push(...validateLootTable(d.finds[t], `${d.id} ${t} finds`, { maxCardTier: i + 1, blueprints: true })));
      for (const k of Object.keys(d.finds)) if (!FIND_TIERS.includes(k)) problems.push(`${d.id}: finds has unknown tier ${k}`);
    }
  } else if (d.effect === 'reveal') {
    if (!Number.isInteger(d.revealRadius) || d.revealRadius < 1) problems.push(`${d.id}: revealRadius must be an integer >= 1`);
  } else if (d.effect === 'pass') {
    for (const k of ['guardian', 'event']) if (typeof d[k] !== 'string' || !d[k]) problems.push(`${d.id}: a pass names its ${k}`);
  } else if (d.effect !== 'waystone' && d.effect !== 'anomaly' && d.effect !== 'lair') {
    problems.push(`${d.id}: unknown effect ${d.effect}`);
  }
  return problems;
}
