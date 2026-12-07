/**
 * The player's carried items and worn equipment. Expedition state, and the
 * one source of truth for everything carried: gathering, POI finds, enemy
 * rewards, consumables, equipment and the inventory UI all read and write
 * it through these functions.
 *
 *   inventory = { items: { id: count }, equipped: { [slot]: id | null } }   (a key for each of SLOTS)
 *
 * An item id is one of ITEMS, or a piece of gear built from a base and
 * affixes (data/items.js itemDef); both are held and counted the same way.
 *
 * An equipped item is held in its slot, not counted in `items`: `items`
 * holds what is carried spare. Equipping moves one unit from `items` into
 * the slot (and the item it replaces back); unequipping moves it back.
 *
 * Carrying: the healing items have a most the pack holds (data/items.js
 * `carry`; `capOf`, `roomFor`). `addItem` adds exactly what it is told (the
 * starting kit, saves, gear); everything found or gathered goes through
 * `takeItems`, which takes what fits and reports the rest as left behind.
 * Other items have no limit yet (see docs/TECHNICAL.md). The rules for
 * when these may be done (and what they cost) are in systems/items.js.
 * Simulation only (no DOM).
 */
import { SLOTS, slotOf, itemDef, attackVerbOf } from '../data/items.js';
import { GEAR_RULES, ONCE_RULES } from '../data/gearAffixes.js';

/** @param {{ items?: Record<string, number>, equipped?: Partial<Record<string, string>> }} [start] */
export function createInventory(start = {}) {
  const inv = { items: {}, equipped: Object.fromEntries(SLOTS.map((s) => [s, null])) };
  for (const [id, n] of Object.entries(start.items ?? {})) addItem(inv, id, n);
  for (const [slot, id] of Object.entries(start.equipped ?? {})) {
    if (slotOf(id) !== slot) throw new RangeError(`${id} does not go in the ${slot} slot`);
    inv.equipped[slot] = id;
  }
  return inv;
}

/** How many of `id` are carried spare (0 if none; equipped items are not counted). */
export function countOf(inventory, id) {
  return Object.hasOwn(inventory.items, id) ? inventory.items[id] : 0;
}

/** Add `qty` (an integer ≥ 1) of `id`. Returns the new count. */
export function addItem(inventory, id, qty) {
  if (typeof id !== 'string' || !id) throw new TypeError('item id must be a non-empty string');
  if (!itemDef(id)) throw new RangeError(`unknown item ${id}`);
  if (!Number.isInteger(qty) || qty < 1) throw new RangeError(`quantity must be a positive integer, got ${qty}`);
  inventory.items[id] = countOf(inventory, id) + qty;
  return inventory.items[id];
}

/** The most of `id` the pack holds (Infinity for anything without a `carry`). */
export const capOf = (id) => itemDef(id)?.carry ?? Infinity;

/** How many more of `id` fit in the pack (0 when full; Infinity without a limit). */
export const roomFor = (inventory, id) => Math.max(0, capOf(id) - countOf(inventory, id));

/**
 * Take what fits of `bundle` (`{ id: count }`) into the pack: `{ taken, left }`,
 * each `{ id: count }` (empty when none). What doesn't fit is left behind.
 */
export function takeItems(inventory, bundle) {
  const taken = {};
  const left = {};
  for (const [id, n] of Object.entries(bundle ?? {})) {
    const fit = Math.min(n, roomFor(inventory, id));
    if (fit > 0) { addItem(inventory, id, fit); taken[id] = fit; }
    if (n > fit) left[id] = n - fit;
  }
  return { taken, left };
}

/** A `packFull` event for what was left behind, or null when everything fitted. */
export const packFullEvent = (left, at = null) =>
  Object.keys(left).length ? { type: 'packFull', left: { ...left }, ...(at ? { at: { q: at.q, r: at.r } } : {}) } : null;

/** Add every `{ id: count }` in `bundle`. */
export function addItems(inventory, bundle) {
  for (const [id, n] of Object.entries(bundle)) addItem(inventory, id, n);
}

/** Remove `qty` (an integer ≥ 1, at most the count carried) of `id`. Returns the new count. */
export function removeItem(inventory, id, qty = 1) {
  if (!Number.isInteger(qty) || qty < 1) throw new RangeError(`quantity must be a positive integer, got ${qty}`);
  const have = countOf(inventory, id);
  if (have < qty) throw new RangeError(`cannot remove ${qty} ${id}: only ${have} carried`);
  if (have === qty) delete inventory.items[id];
  else inventory.items[id] = have - qty;
  return have - qty;
}

/** The item id worn in `slot`, or null. */
export const equippedIn = (inventory, slot) => inventory.equipped[slot] ?? null;

/**
 * Wear one carried `id` in its slot; the item it replaces goes back into
 * the carried items. Returns the replaced id or null. Throws if `id` is not
 * equipment or not carried (systems/items.js checks first).
 */
export function equip(inventory, id) {
  const slot = slotOf(id);
  if (!slot) throw new RangeError(`${id} cannot be equipped`);
  removeItem(inventory, id, 1);
  const replaced = inventory.equipped[slot];
  inventory.equipped[slot] = id;
  if (replaced) addItem(inventory, replaced, 1);
  return replaced;
}

/** Take off what is worn in `slot` and carry it. Returns its id. Throws if the slot is empty. */
export function unequip(inventory, slot) {
  const id = equippedIn(inventory, slot);
  if (!id) throw new RangeError(`nothing worn in ${slot}`);
  inventory.equipped[slot] = null;
  addItem(inventory, id, 1);
  return id;
}

/** What a plain attack is called with the weapon worn (data/items.js `verb`; "Punch" bare-handed). */
export const weaponVerb = (inventory) => attackVerbOf(equippedIn(inventory, 'weapon'));

/** Attack and defense added by what is worn: `{ attack, defense }`. */
export function equipmentBonus(inventory) {
  let attack = 0;
  let defense = 0;
  for (const slot of SLOTS) {
    const id = equippedIn(inventory, slot);
    if (!id) continue;
    attack += itemDef(id).attack ?? 0;
    defense += itemDef(id).defense ?? 0;
  }
  return { attack, defense };
}

/**
 * What the gear worn adds to the battle rule `rule` (a whole number; 0 for none, or for a rule gear cannot change):
 * the pieces' values added up, or for a rule counted once (a rider's, a link's or a legendary's: ONCE_RULES) the highest.
 */
export function gearRule(inventory, rule) {
  const once = ONCE_RULES.includes(rule);
  let n = 0;
  for (const slot of SLOTS) {
    const v = itemDef(equippedIn(inventory, slot))?.rules?.[rule] ?? 0;
    n = once ? Math.max(n, v) : n + v;
  }
  return n;
}

/** Every passive effect of the gear worn: `{ rule: n }` in GEAR_RULES order, only those above 0. */
export function gearRules(inventory) {
  return Object.fromEntries(GEAR_RULES.map((k) => [k, gearRule(inventory, k)]).filter(([, n]) => n > 0));
}
