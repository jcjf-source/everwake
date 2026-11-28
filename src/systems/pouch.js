/**
 * The battle pouch (G11; design: docs/EXPEDITION_REWORK.md §3, README
 * decisions 15–18): the charged battle cards the player carries between
 * fights, `game.player.pouch: [{ id, charges }]`, in the order they were
 * added.
 *
 * - Capacity counts cards, not charges (`pouchCapacityOf`: POUCH.capacity
 *   in data/expeditionTuning.js, plus G14's Bandolier). A full pouch
 *   refuses another card (`full`).
 * - A card's charges stay between 1 and its cap (the card's `charges` when
 *   new, plus one from an Ember Tooth on a found card: W04, `chargeCapOf`).
 *   A card at 0 is not kept: it leaves the pouch.
 * - In a battle each card is its own instance in the draw pile
 *   (systems/battle.js); when the battle ends, systems/battleFlow.js writes
 *   the charges left back here (`applyBattleCharges`).
 * - Endings (systems/expedition.js): a defeat empties the pouch with the
 *   pack; a return keeps it. A new game starts with an empty pouch.
 * - Dropping a card is the `dropCard` pipeline action (core/actions.js,
 *   cost 0): logged and saved, but not a turn.
 * - Cards come from loot (G12, `findCard`: POI finds and enemy loot; a full
 *   pouch leaves the card behind) and from crafting at the sanctuary (G13,
 *   systems/crafting.js).
 *
 * Simulation only (no DOM).
 */
import { battleCardDef, isChargedCard } from '../data/battleCards.js';
import { POUCH } from '../data/expeditionTuning.js';
import { effectsOf, maxEffects } from '../data/upgrades.js';
import { MAX_EXTRA_CHARGE } from '../data/relics.js';
import { relicRule } from './relics.js';

/** How many cards the pouch holds now: POUCH.capacity plus Bandolier (G14). */
export const pouchCapacityOf = (game) => POUCH.capacity + effectsOf(game).pouch;

/** The largest capacity any save may hold (every Bandolier level; for checks that run before the game exists). */
export const MAX_POUCH_CAPACITY = POUCH.capacity + maxEffects().pouch;

/** A card's charges when new. */
export const maxChargesOf = (id) => battleCardDef(id)?.charges ?? 0;

/**
 * The most charges a card can hold: its charges when new, plus what an
 * Ember Tooth gives a found card (W04: relic rule `extraCharge`, at most
 * data/relics.js MAX_EXTRA_CHARGE).
 */
export const chargeCapOf = (id) => maxChargesOf(id) + MAX_EXTRA_CHARGE;

const pouchOf = (game) => {
  if (!Array.isArray(game.player.pouch)) game.player.pouch = [];
  return game.player.pouch;
};

/** A copy of the pouch: `[{ id, charges }]`. */
export const pouchList = (game) => (game.player.pouch ?? []).map((c) => ({ id: c.id, charges: c.charges }));

/**
 * Can `id` go into the pouch (with `charges`, its maximum by default)?
 * Changes nothing. Refusals: `notCharged`, `badCharges`, `full`.
 */
export function checkAddCard(game, id, charges = maxChargesOf(id)) {
  if (!isChargedCard(id)) return { ok: false, reason: 'notCharged' };
  if (!Number.isInteger(charges) || charges < 1 || charges > chargeCapOf(id)) return { ok: false, reason: 'badCharges' };
  if ((game.player.pouch ?? []).length >= pouchCapacityOf(game)) return { ok: false, reason: 'full' };
  return { ok: true };
}

/** Put `id` in the pouch (checked first): `{ ok: true, card }` or a refusal. */
export function addCard(game, id, charges = maxChargesOf(id)) {
  const v = checkAddCard(game, id, charges);
  if (!v.ok) return v;
  const card = { id, charges };
  pouchOf(game).push(card);
  return { ok: true, card: { ...card } };
}

/**
 * May the card at `index` be dropped? `card`, if given, must be its id (a
 * stale button names the card it showed). Refusals: `noCard`.
 */
export function checkDropCard(game, index, card) {
  const pouch = game.player.pouch ?? [];
  if (!Number.isInteger(index) || index < 0 || index >= pouch.length) return { ok: false, reason: 'noCard' };
  if (card !== undefined && pouch[index].id !== card) return { ok: false, reason: 'noCard' };
  return { ok: true };
}

/** Take the card at `index` out of the pouch (checked): its `{ id, charges }`. */
export function removeCard(game, index) {
  const v = checkDropCard(game, index);
  if (!v.ok) throw new Error('removeCard: no card there');
  return pouchOf(game).splice(index, 1)[0];
}

/** The `dropCard` action's effect (checked): `[{ type: 'cardDropped', card, charges, index }]`. */
export function dropCard(game, index) {
  const c = removeCard(game, index);
  return [{ type: 'cardDropped', card: c.id, charges: c.charges, index }];
}

/**
 * A charged card found in the world (G12, README decision 20): it goes into
 * the pouch at full charges, or is left behind if the pouch is full.
 * `where` adds context to the event (`at`, and the POI or enemy it came
 * from). Returns the `cardFound { card, charges, left?, …where }` event
 * (`left: true` when it was left behind).
 */
export function findCard(game, id, where = {}) {
  // W04: an Ember Tooth slotted gives a found card more charges than a new one has.
  const charges = Math.min(chargeCapOf(id), maxChargesOf(id) + relicRule(game, 'extraCharge'));
  const r = addCard(game, id, charges);
  if (!r.ok && r.reason !== 'full') throw new Error(`findCard: ${id} cannot go in the pouch (${r.reason})`);
  return { type: 'cardFound', card: id, charges, ...(r.ok ? {} : { left: true }), ...where };
}

/** Empty the pouch (a defeat). */
export function clearPouch(game) {
  game.player.pouch = [];
}

/**
 * After a battle: the pouch takes the charges its instances have left
 * (`charges[i]` for pouch card i), clamped to the card's range; cards at 0
 * are removed. Returns the ids of the cards that were spent.
 */
export function applyBattleCharges(game, charges) {
  const pouch = pouchOf(game);
  if (charges.length !== pouch.length) throw new Error('applyBattleCharges: the battle does not match the pouch');
  const spent = [];
  const kept = [];
  pouch.forEach((c, i) => {
    const left = Math.max(0, Math.min(chargeCapOf(c.id), charges[i]));
    if (left === 0) spent.push(c.id);
    else kept.push({ id: c.id, charges: left });
  });
  game.player.pouch = kept;
  return spent;
}

/**
 * Fill the pouch with `ids` (POUCH.debugCards by default), each with its
 * full charges, up to capacity. The `?debug=pouch` testing aid (main.js).
 */
export function fillDebugPouch(game, ids = POUCH.debugCards) {
  for (const id of ids) if (!addCard(game, id).ok) break;
  return pouchList(game);
}

/** Problem with a saved pouch (a list of `{ id, charges }`), or null. */
export function pouchProblem(pouch, capacity = MAX_POUCH_CAPACITY) {
  if (!Array.isArray(pouch)) return 'the pouch must be a list';
  if (pouch.length > capacity) return `the pouch holds more than ${capacity} cards`;
  for (const c of pouch) {
    if (!c || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).length !== 2) return 'a pouch card must be { id, charges }';
    if (!isChargedCard(c.id)) return `the pouch holds unknown card ${c.id}`;
    if (!Number.isInteger(c.charges) || c.charges < 1 || c.charges > chargeCapOf(c.id)) return `pouch card ${c.id} has impossible charges`;
  }
  return null;
}
