/**
 * Item definitions (Task 11): everything the player can carry. Gameplay
 * only; text lives in src/ui/itemText.js.
 *
 * Every item has an `id`, a `name` (and `plural` where it differs), a
 * `kind` and a short `about` line:
 *  - 'material': wood and stone. Carried, not used (crafting and building
 *    come later);
 *  - 'sample' (W13): an anomaly sample, carried home for research
 *    (data/research.js); not used in the field;
 *  - 'consumable': used up by a `use` action (one turn) to restore `heal`
 *    health, up to the maximum; `verb` is the button word (Eat, Drink…);
 *  - 'weapon' / 'armor': worn in the slot of the same name by an `equip`
 *    action (one turn), adding `attack` / `defense` to the player's stats,
 *    and `battleCards` (G07): the battle cards it adds to the battle deck,
 *    `{ cardId: count }` (data/battleCards.js; checked by validateGearCards);
 *  - 'offhand' / 'charm': worn in the off-hand and charm slots the same
 *    way. No item of either kind exists yet (the slots are there for the
 *    loot to come). An off-hand piece may give `battleCards`; a charm gives
 *    none. Either may add `attack` or `defense`.
 *
 * Gathered resources (data/resources.js) keep their ids here: wood, stone,
 * herbs and food (what you forage or fish). Rations are the food you set
 * out with. Items found in chests and ruins or taken from fallen enemies
 * use the same ids, so gathering, finds, rewards and the inventory UI all
 * read one inventory.
 */

import { battleCardDef, isChargedCard } from './battleCards.js';

/**
 * Equipment slots, in display order. A slot is named for the item `kind`
 * that goes in it, and everything that reads what is worn goes through
 * this list (the inventory, the battle deck, the stats, saves, the pack
 * panel), so a new slot is a new entry here, a name in ui/itemText.js and a
 * case in validateItem.
 */
export const SLOTS = Object.freeze(['weapon', 'offhand', 'armor', 'charm']);

const defs = [
  { id: 'wood', name: 'Wood', kind: 'material', about: 'Deadfall and branches.' },
  { id: 'stone', name: 'Stone', kind: 'material', about: 'Loose, workable stone.' },
  { id: 'herbs', name: 'Herbs', kind: 'consumable', verb: 'Use', heal: 5, about: 'Bitter leaves that close small wounds.' },
  { id: 'food', name: 'Food', kind: 'consumable', verb: 'Eat', heal: 3, about: 'Berries, fish or game, found on the way.' },
  { id: 'rations', name: 'Rations', kind: 'consumable', verb: 'Eat', heal: 4, about: 'Dried food packed at the sanctuary.' },
  { id: 'healingPotion', name: 'Healing potion', plural: 'Healing potions', kind: 'consumable', verb: 'Drink', heal: 12, about: 'A small flask of restorative tincture.' },
  // W13: anomaly samples, research inputs (data/research.js SAMPLES).
  { id: 'stillwaterSample', name: 'Stillwater sample', plural: 'Stillwater samples', kind: 'sample', about: 'A sealed flask of water that never ripples.' },
  { id: 'driftSample', name: 'Drift sample', plural: 'Drift samples', kind: 'sample', about: 'A twist of air that keeps turning in its jar.' },
  { id: 'hollowLightSample', name: 'Hollow light sample', plural: 'Hollow light samples', kind: 'sample', about: 'A stone that glows with a light of its own.' },
  { id: 'mirefogSample', name: 'Mirefog sample', plural: 'Mirefog samples', kind: 'sample', about: 'A stoppered vial of fog. Don’t breathe it.' },
  { id: 'huntingKnife', name: 'Hunting knife', plural: 'Hunting knives', kind: 'weapon', attack: 2, battleCards: { slash: 4, lunge: 1 }, about: 'Plain, sharp, and better than bare hands.' },
  { id: 'shortSword', name: 'Short sword', plural: 'Short swords', kind: 'weapon', attack: 3, battleCards: { slash: 4, lunge: 1, cleave: 1 }, about: 'Old but sound steel.' },
  { id: 'hatchet', name: 'Hatchet', kind: 'weapon', attack: 2, battleCards: { hack: 4, chop: 1 }, about: 'A woodsman’s tool. What it opens stays open.' },
  { id: 'spear', name: 'Spear', kind: 'weapon', attack: 2, battleCards: { thrust: 4, setSpear: 1 }, about: 'Ash and a leaf of iron: it keeps a thing at its length.' },
  { id: 'ashStaff', name: 'Ash staff', plural: 'Ash staves', kind: 'weapon', attack: 1, battleCards: { spark: 3, lunge: 2, attune: 1 }, about: 'Cut with the wardens’ marks. It is warm where you hold it.' },
  { id: 'paddedJerkin', name: 'Padded jerkin', plural: 'Padded jerkins', kind: 'armor', defense: 1, battleCards: { brace: 4, sidestep: 1 }, about: 'Quilted cloth that softens a blow.' },
  { id: 'wardedCloak', name: 'Warded cloak', kind: 'armor', defense: 1, battleCards: { brace: 3, veil: 2, sidestep: 1 }, about: 'Grey wool with a thread of the old marks in its hem.' },
  { id: 'ringMail', name: 'Ring mail', kind: 'armor', defense: 2, battleCards: { brace: 4, holdFast: 1, sidestep: 1 }, about: 'Heavy rings on leather; turns teeth and blades.' },
];
for (const d of defs) {
  if (d.battleCards) Object.freeze(d.battleCards);
  Object.freeze(d);
}

/** Items keyed by id. */
export const ITEMS = Object.freeze(Object.fromEntries(defs.map((d) => [d.id, d])));

/** Item ids in display order (materials, consumables, then equipment). */
export const ITEM_IDS = Object.freeze(defs.map((d) => d.id));

/** Consumable ids in button order. */
export const CONSUMABLE_IDS = Object.freeze(defs.filter((d) => d.kind === 'consumable').map((d) => d.id));

/** The item with `id`, or null (own properties only). */
export const itemDef = (id) => (typeof id === 'string' && Object.hasOwn(ITEMS, id) ? ITEMS[id] : null);

/** The equipment slot an item goes in, or null if it cannot be worn. */
export const slotOf = (id) => {
  const d = itemDef(id);
  return d && SLOTS.includes(d.kind) ? d.kind : null;
};

/**
 * Loot tables (POI finds, enemy rewards) are lists of `[weight, entry]`.
 * An entry is one of (G12):
 *  - items, `{ item: count }`;
 *  - a charged battle card at full charges, `{ card: id }` (data/battleCards.js);
 *    a table may only hold cards up to its own tier (`maxCardTier`);
 *  - a blueprint, `{ blueprint: true }`: teaches a recipe not yet known, from
 *    the table's tier and below (systems/blueprints.js), or nothing if every
 *    one is known. Only find tables may hold them.
 * The entry a hash `u32` picks (weights summed, `u32 % total`). Returns a copy.
 */
export function pickWeighted(table, u32) {
  const total = table.reduce((n, [w]) => n + w, 0);
  let pick = u32 % total;
  for (const [w, items] of table) {
    if (pick < w) return { ...items };
    pick -= w;
  }
  return { ...table[table.length - 1][1] };
}

/** What a loot entry holds: `'card'`, `'blueprint'` or `'items'`. */
export const lootKind = (entry) => (Object.hasOwn(entry, 'card') ? 'card' : Object.hasOwn(entry, 'blueprint') ? 'blueprint' : 'items');

/** The items a loot entry gives (`{}` for a card or a blueprint), as a copy. */
export const lootItems = (entry) => (lootKind(entry) === 'items' ? { ...entry } : {});

/** The charged card a loot entry gives, or null. */
export const lootCard = (entry) => (lootKind(entry) === 'card' ? entry.card : null);

/**
 * Problems with a loot table (empty if valid); `label` prefixes each.
 * `maxCardTier`: the highest card tier the table may hold (1 Inner Wilds, 2
 * Mid Wilds, 3 Deep Frontier); `blueprints`: whether blueprint entries are
 * allowed (find tables only).
 */
export function validateLootTable(table, label, { maxCardTier = 1, blueprints = false } = {}) {
  const problems = [];
  if (!Array.isArray(table) || table.length === 0) return [`${label}: must be a non-empty list`];
  for (const [w, items] of table) {
    if (!Number.isInteger(w) || w < 1) problems.push(`${label}: weight must be an integer >= 1`);
    const entries = Object.entries(items ?? {});
    if (entries.length === 0) problems.push(`${label}: an entry must contain something`);
    const kind = entries.length ? lootKind(items) : 'items';
    if (kind === 'card') {
      const def = battleCardDef(items.card);
      if (entries.length !== 1) problems.push(`${label}: a card entry holds only the card`);
      if (!isChargedCard(items.card)) problems.push(`${label}: unknown charged card ${items.card}`);
      else if (def.tier > maxCardTier) problems.push(`${label}: ${items.card} is tier ${def.tier}, above this table's tier ${maxCardTier}`);
      continue;
    }
    if (kind === 'blueprint') {
      if (entries.length !== 1 || items.blueprint !== true) problems.push(`${label}: a blueprint entry must be { blueprint: true }`);
      if (!blueprints) problems.push(`${label}: only find tables may hold blueprints`);
      continue;
    }
    for (const [id, n] of entries) {
      if (!itemDef(id)) problems.push(`${label}: unknown item ${id}`);
      if (!Number.isInteger(n) || n < 1) problems.push(`${label}: count for ${id} must be an integer >= 1`);
    }
  }
  return problems;
}

/** Freeze a loot table in place and return it. */
export function freezeLootTable(table) {
  for (const entry of table) { Object.freeze(entry[1]); Object.freeze(entry); }
  return Object.freeze(table);
}

/** Problems with an item definition (empty if valid). */
export function validateItem(d) {
  const problems = [];
  if (typeof d.id !== 'string' || !d.id) problems.push('missing id');
  if (typeof d.name !== 'string' || !d.name) problems.push(`${d.id}: missing name`);
  if (typeof d.about !== 'string' || !d.about) problems.push(`${d.id}: missing about`);
  const posInt = (v) => Number.isInteger(v) && v >= 1;
  switch (d.kind) {
    case 'material': case 'sample': break;
    case 'consumable':
      if (typeof d.verb !== 'string' || !d.verb) problems.push(`${d.id}: missing verb`);
      if (!posInt(d.heal)) problems.push(`${d.id}: heal must be an integer >= 1`);
      break;
    case 'weapon':
      if (!posInt(d.attack)) problems.push(`${d.id}: attack must be an integer >= 1`);
      break;
    case 'armor':
      if (!posInt(d.defense)) problems.push(`${d.id}: defense must be an integer >= 1`);
      break;
    case 'offhand': case 'charm':
      for (const k of ['attack', 'defense']) if (d[k] !== undefined && !posInt(d[k])) problems.push(`${d.id}: ${k} must be an integer >= 1`);
      if (d.kind === 'charm' && d.battleCards !== undefined) problems.push(`${d.id}: a charm gives no battle cards`);
      break;
    default:
      problems.push(`${d.id}: unknown kind ${d.kind}`);
  }
  return problems;
}
