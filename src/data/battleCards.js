/**
 * Battle cards (G07; design: docs/EXPEDITION_DECK.md §5.3). Gameplay data
 * only: the rules are in src/systems/battle.js. The battle deck is built
 * from the gear worn (README decision 7); each weapon and armor in
 * src/data/items.js lists the cards it gives (`battleCards: { id: count }`).
 *
 * Every card has an `id`, a `name`, an `about` line and its effect:
 *  - `attack: { bonus, reach, all? }`: strike an enemy within `reach`
 *    (1: adjacent) with attack + bonus; `all` strikes every enemy in reach;
 *  - `step: 1`: move one hex first (Lunge strikes after it, Sidestep blocks);
 *  - `block: n`: +n defense against every blow until your next turn.
 *
 * The gear's cards (the task names the knife's and jerkin's; the rest are
 * ours, documented in docs/TECHNICAL.md):
 *  - Hunting knife: Slash ×3, Lunge;
 *  - Short sword: Slash ×3, Lunge, Cleave (a little more reach in a crowd
 *    than the knife, at no extra power per blow: the sword's +1 attack is in
 *    its stats already);
 *  - Padded jerkin: Brace ×2, Sidestep;
 *  - Ring mail: Brace ×2, Hold Fast (a heavier block), Sidestep.
 * Spear cards (Thrust, reach 2; Set Against Charge) wait until spears exist.
 */

const defs = [
  { id: 'slash', name: 'Slash', about: 'Strike beside you, +1 attack.', attack: { bonus: 1, reach: 1 } },
  { id: 'lunge', name: 'Lunge', about: 'Step one hex, then strike.', step: 1, attack: { bonus: 0, reach: 1 } },
  { id: 'cleave', name: 'Cleave', about: 'Strike every enemy beside you, −1 attack.', attack: { bonus: -1, reach: 1, all: true } },
  { id: 'brace', name: 'Brace', about: '+3 defense until your next turn.', block: 3 },
  { id: 'holdFast', name: 'Hold Fast', about: '+5 defense until your next turn.', block: 5 },
  { id: 'sidestep', name: 'Sidestep', about: 'Step one hex, then +1 defense until your next turn.', step: 1, block: 1 },
];
for (const d of defs) {
  if (d.attack) Object.freeze(d.attack);
  Object.freeze(d);
}

/** Battle cards keyed by id. */
export const BATTLE_CARDS = Object.freeze(Object.fromEntries(defs.map((d) => [d.id, d])));

/** Battle card ids in a stable order. */
export const BATTLE_CARD_IDS = Object.freeze(defs.map((d) => d.id));

/** The battle card with `id`, or null (own properties only). */
export const battleCardDef = (id) => (typeof id === 'string' && Object.hasOwn(BATTLE_CARDS, id) ? BATTLE_CARDS[id] : null);

/**
 * The basic actions, always available whatever is drawn (§5.3), as card-like
 * data for the rules: Strike is a weak attack (−1), Step moves one hex. Use
 * item and Flee have rules of their own (systems/battle.js).
 */
export const BASIC_STRIKE = Object.freeze({ bonus: -1, reach: 1 });

/** Problems with a battle card definition (empty if valid). */
export function validateBattleCard(d) {
  const problems = [];
  if (!d || typeof d !== 'object') return ['card must be an object'];
  if (typeof d.id !== 'string' || !d.id) problems.push('missing id');
  if (typeof d.name !== 'string' || !d.name) problems.push(`${d.id}: missing name`);
  if (typeof d.about !== 'string' || !d.about) problems.push(`${d.id}: missing about`);
  if (!d.attack && !d.step && !d.block) problems.push(`${d.id}: a card must attack, step or block`);
  if (d.attack !== undefined) {
    const a = d.attack;
    if (!a || !Number.isInteger(a.bonus)) problems.push(`${d.id}: attack bonus must be an integer`);
    if (!a || !Number.isInteger(a.reach) || a.reach < 1) problems.push(`${d.id}: attack reach must be an integer >= 1`);
    if (a && a.all !== undefined && a.all !== true) problems.push(`${d.id}: attack all must be true`);
  }
  if (d.step !== undefined && d.step !== 1) problems.push(`${d.id}: step must be 1`);
  if (d.block !== undefined && (!Number.isInteger(d.block) || d.block < 1)) problems.push(`${d.id}: block must be an integer >= 1`);
  return problems;
}

/** Problems with a gear item's `battleCards` list (empty if valid). */
export function validateGearCards(item) {
  const problems = [];
  const cards = item.battleCards;
  if (!cards || typeof cards !== 'object' || Array.isArray(cards) || Object.keys(cards).length === 0) {
    return [`${item.id}: gear must list its battle cards`];
  }
  for (const [id, n] of Object.entries(cards)) {
    if (!battleCardDef(id)) problems.push(`${item.id}: unknown battle card ${id}`);
    if (!Number.isInteger(n) || n < 1) problems.push(`${item.id}: count for ${id} must be an integer >= 1`);
  }
  return problems;
}
