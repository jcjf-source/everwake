/**
 * Sanctuary crafting (G13; standing
 * decision 19 in docs/TECHNICAL.md): turning materials carried home into fresh charged cards
 * before setting out.
 *
 * - Crafting is allowed only between expeditions (on the sanctuary screen),
 *   for a known blueprint (systems/blueprints.js), when the pack holds the
 *   card's `craft` cost (data/battleCards.js) and the pouch has room. It
 *   takes the materials from the pack and adds the card at full charges.
 * - Like learning an upgrade (systems/progression.js `buyUpgrade`) it is not
 *   a turn: the pipeline refuses every action between expeditions. main.js
 *   saves the game straight after.
 * - Cards crafted since the last expedition ended are counted in
 *   `game.progress.prepared` (`{ id: n }`); setting out moves them into the
 *   new expedition's tally (`crafted`), so its report lists them
 *   (systems/expedition.js beginExpedition).
 * - Dropping a pouch card at the sanctuary (`dropAtSanctuary`) makes room;
 *   during an expedition the `dropCard` action does that instead.
 *
 * Refusals, in the order checked: `onExpedition`, `notKnown`, `noMaterials`
 * (with `missing: { material: n }`), `pouchFull`.
 *
 * Simulation only (no DOM).
 */
import { battleCardDef, CHARGED_CARD_IDS, CRAFT_MATERIALS } from '../data/battleCards.js';
import { countOf, removeItem } from './inventory.js';
import { knowsBlueprint } from './blueprints.js';
import { addCard, checkAddCard, checkDropCard, fullChargesOf, removeCard } from './pouch.js';

const onExpedition = (game) => game.expedition?.status === 'active';

/** A card's craft cost as `[{ item, need, have }]` in CRAFT_MATERIALS order, against the pack. */
export function craftCost(game, id) {
  const cost = battleCardDef(id)?.craft ?? {};
  return CRAFT_MATERIALS.filter((m) => cost[m] > 0).map((m) => ({ item: m, need: cost[m], have: countOf(game.player.inventory, m) }));
}

/**
 * Can card `id` be crafted now? Changes nothing.
 * @returns {{ ok: true, cost: Record<string, number> }
 *   | { ok: false, reason: 'onExpedition' | 'notKnown' | 'pouchFull' }
 *   | { ok: false, reason: 'noMaterials', missing: Record<string, number> }}
 */
export function checkCraft(game, id) {
  if (onExpedition(game)) return { ok: false, reason: 'onExpedition' };
  if (!battleCardDef(id)?.craft || !knowsBlueprint(game, id)) return { ok: false, reason: 'notKnown' };
  const parts = craftCost(game, id);
  const missing = Object.fromEntries(parts.filter((p) => p.have < p.need).map((p) => [p.item, p.need - p.have]));
  if (Object.keys(missing).length) return { ok: false, reason: 'noMaterials', missing };
  if (!checkAddCard(game, id).ok) return { ok: false, reason: 'pouchFull' };
  return { ok: true, cost: { ...battleCardDef(id).craft } };
}

/**
 * Craft card `id` (checked first): the materials leave the pack and the card
 * joins the pouch at full charges. Returns `{ ok: true, event }` with a
 * `crafted { card, charges, cost }` event, or the refusal, having changed
 * nothing.
 */
export function craft(game, id) {
  const v = checkCraft(game, id);
  if (!v.ok) return v;
  for (const [m, n] of Object.entries(v.cost)) removeItem(game.player.inventory, m, n);
  // (With an Ember Tooth slotted, one more charge: systems/pouch.js fullChargesOf.)
  addCard(game, id, fullChargesOf(game, id));
  const p = game.progress;
  p.prepared = { ...(p.prepared ?? {}), [id]: (p.prepared?.[id] ?? 0) + 1 };
  return { ok: true, event: { type: 'crafted', card: id, charges: fullChargesOf(game, id), cost: v.cost } };
}

/**
 * The Prepare list: every known blueprint in CHARGED_CARD_IDS order,
 * `[{ id, def, charges, cost: [{ item, need, have }], check }]`.
 */
export function craftView(game) {
  return CHARGED_CARD_IDS.filter((id) => knowsBlueprint(game, id)).map((id) => ({
    id, def: battleCardDef(id), charges: fullChargesOf(game, id), cost: craftCost(game, id), check: checkCraft(game, id),
  }));
}

/**
 * Drop the pouch card at `index` at the sanctuary (between expeditions; not
 * a turn). `card`, if given, must be its id. Returns `{ ok: true, event }`
 * with a `cardDropped { card, charges, index }` event, or a refusal
 * (`onExpedition`, `noCard`).
 */
export function dropAtSanctuary(game, index, card) {
  if (onExpedition(game)) return { ok: false, reason: 'onExpedition' };
  const v = checkDropCard(game, index, card);
  if (!v.ok) return v;
  const c = removeCard(game, index);
  return { ok: true, event: { type: 'cardDropped', card: c.id, charges: c.charges, index } };
}
