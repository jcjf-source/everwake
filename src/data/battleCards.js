/**
 * Battle cards (G07; design: docs/EXPEDITION_DECK.md §5.3, and §3 of
 * docs/EXPEDITION_REWORK.md for charged cards, G11). Gameplay data only: the
 * rules are in src/systems/battle.js.
 *
 * There are two kinds:
 *  - **Gear cards** never run out. The battle deck is built from the gear
 *    worn (README decision 7); each weapon and armor in src/data/items.js
 *    lists the cards it gives (`battleCards: { id: count }`). They have no
 *    `charges` or `tier`.
 *  - **Charged cards** (G11) are carried in the pouch (systems/pouch.js) and
 *    have `charges` (1–3: uses when new), a `tier` (1 common, 2 uncommon,
 *    3 rare), a `craft` cost in materials (`{ wood, stone, herbs }`, used
 *    by G13) and a `plural` ("Smoke Bombs", for "You learn to make Smoke
 *    Bombs", G12). Each play spends a charge; at 0 the card is gone.
 *
 * Every card has an `id`, a `name`, an `about` line and its effect:
 *  - `attack: { bonus, reach, all? }`: strike an enemy within `reach`
 *    (1: adjacent) with attack + bonus; `all` strikes every enemy in reach;
 *  - `pierce: true` (with `attack`): the strike ignores the enemy's defense
 *    and block (cover still counts);
 *  - `splash: n` (with `attack`): n damage to each other enemy beside the
 *    target, whatever its defense;
 *  - `step: 1`: move one hex first (Lunge strikes after it, Sidestep blocks);
 *  - `block: n`: +n defense against every blow until your next turn;
 *  - `heal: n`: restore up to n health (never above the maximum);
 *  - `fleeAnywhere: true`: flee the battle from any hex, at once.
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
 *
 * The charged set (G11; numbers tuned in G15, docs/TECHNICAL.md "Simulation and tuning pass"):
 * Herbal Surge, Smoke Bomb, Piercing Thrust, Whirlwind and Fire Flask.
 */

const defs = [
  { id: 'slash', name: 'Slash', about: 'Strike beside you, +1 attack.', attack: { bonus: 1, reach: 1 } },
  { id: 'lunge', name: 'Lunge', about: 'Step one hex, then strike.', step: 1, attack: { bonus: 0, reach: 1 } },
  { id: 'cleave', name: 'Cleave', about: 'Strike every enemy beside you, −1 attack.', attack: { bonus: -1, reach: 1, all: true } },
  { id: 'brace', name: 'Brace', about: '+3 defense until your next turn.', block: 3 },
  { id: 'holdFast', name: 'Hold Fast', about: '+5 defense until your next turn.', block: 5 },
  { id: 'sidestep', name: 'Sidestep', about: 'Step one hex, then +1 defense until your next turn.', step: 1, block: 1 },
  // Charged cards (G11).
  {
    id: 'herbalSurge', name: 'Herbal Surge', plural: 'Herbal Surges', about: 'Heal 4, and +2 defense until your next turn.',
    heal: 4, block: 2, charges: 2, tier: 1, craft: { herbs: 4 },
  },
  {
    id: 'smokeBomb', name: 'Smoke Bomb', plural: 'Smoke Bombs', about: 'Flee the battle from any hex.',
    fleeAnywhere: true, charges: 1, tier: 1, craft: { wood: 1, herbs: 2 },
  },
  {
    id: 'piercingThrust', name: 'Piercing Thrust', plural: 'Piercing Thrusts', about: 'Strike up to 2 hexes away, +1 attack, ignoring defense.',
    attack: { bonus: 1, reach: 2 }, pierce: true, charges: 3, tier: 2, craft: { wood: 3, stone: 3 },
  },
  {
    id: 'whirlwind', name: 'Whirlwind', plural: 'Whirlwinds', about: 'Strike every enemy beside you, +1 attack.',
    attack: { bonus: 1, reach: 1, all: true }, charges: 2, tier: 2, craft: { wood: 1, stone: 3 },
  },
  {
    id: 'fireFlask', name: 'Fire Flask', plural: 'Fire Flasks', about: 'Strike up to 3 hexes away, +2 attack, and 1 damage to each enemy beside it.',
    attack: { bonus: 2, reach: 3 }, splash: 1, charges: 1, tier: 3, craft: { wood: 2, stone: 1, herbs: 2 },
  },
];
for (const d of defs) {
  if (d.attack) Object.freeze(d.attack);
  if (d.craft) Object.freeze(d.craft);
  Object.freeze(d);
}

/** Battle cards keyed by id. */
export const BATTLE_CARDS = Object.freeze(Object.fromEntries(defs.map((d) => [d.id, d])));

/** Battle card ids in a stable order. */
export const BATTLE_CARD_IDS = Object.freeze(defs.map((d) => d.id));

/** The battle card with `id`, or null (own properties only). */
export const battleCardDef = (id) => (typeof id === 'string' && Object.hasOwn(BATTLE_CARDS, id) ? BATTLE_CARDS[id] : null);

/** Is `id` a charged card (one with charges, carried in the pouch)? */
export const isChargedCard = (id) => Number.isInteger(battleCardDef(id)?.charges);

/** Charged card ids (G11), in a stable order. */
export const CHARGED_CARD_IDS = Object.freeze(BATTLE_CARD_IDS.filter(isChargedCard));

/** Gear card ids: unlimited, from what is worn. */
export const GEAR_CARD_IDS = Object.freeze(BATTLE_CARD_IDS.filter((id) => !isChargedCard(id)));

/**
 * The basic actions, always available whatever is drawn (§5.3), as card-like
 * data for the rules: Strike is a weak attack (−1), Step moves one hex. Use
 * item and Flee have rules of their own (systems/battle.js).
 */
export const BASIC_STRIKE = Object.freeze({ bonus: -1, reach: 1 });

/** Materials a craft cost may name (G13 crafts from the pack). */
export const CRAFT_MATERIALS = Object.freeze(['wood', 'stone', 'herbs']);

/** Problems with a battle card definition (empty if valid). */
export function validateBattleCard(d) {
  const problems = [];
  if (!d || typeof d !== 'object') return ['card must be an object'];
  if (typeof d.id !== 'string' || !d.id) problems.push('missing id');
  if (typeof d.name !== 'string' || !d.name) problems.push(`${d.id}: missing name`);
  if (typeof d.about !== 'string' || !d.about) problems.push(`${d.id}: missing about`);
  if (!d.attack && !d.step && !d.block && !d.heal && !d.fleeAnywhere) problems.push(`${d.id}: a card must attack, step, block, heal or flee`);
  if (d.attack !== undefined) {
    const a = d.attack;
    if (!a || !Number.isInteger(a.bonus)) problems.push(`${d.id}: attack bonus must be an integer`);
    if (!a || !Number.isInteger(a.reach) || a.reach < 1) problems.push(`${d.id}: attack reach must be an integer >= 1`);
    if (a && a.all !== undefined && a.all !== true) problems.push(`${d.id}: attack all must be true`);
  }
  if (d.step !== undefined && d.step !== 1) problems.push(`${d.id}: step must be 1`);
  if (d.block !== undefined && (!Number.isInteger(d.block) || d.block < 1)) problems.push(`${d.id}: block must be an integer >= 1`);
  if (d.heal !== undefined && (!Number.isInteger(d.heal) || d.heal < 1)) problems.push(`${d.id}: heal must be an integer >= 1`);
  if (d.fleeAnywhere !== undefined && d.fleeAnywhere !== true) problems.push(`${d.id}: fleeAnywhere must be true`);
  if (d.fleeAnywhere && (d.attack || d.step || d.block || d.heal)) problems.push(`${d.id}: a flee card does nothing else`);
  if (d.pierce !== undefined && (d.pierce !== true || !d.attack)) problems.push(`${d.id}: pierce must be true, on an attack`);
  if (d.splash !== undefined && (!Number.isInteger(d.splash) || d.splash < 1 || !d.attack || d.attack.all)) {
    problems.push(`${d.id}: splash must be an integer >= 1, on a single-target attack`);
  }
  const charged = d.charges !== undefined || d.tier !== undefined || d.craft !== undefined;
  if (d.plural !== undefined && (typeof d.plural !== 'string' || !d.plural)) problems.push(`${d.id}: plural must be a non-empty string`);
  if (charged) {
    if (!Number.isInteger(d.charges) || d.charges < 1 || d.charges > 3) problems.push(`${d.id}: charges must be 1 to 3`);
    if (!Number.isInteger(d.tier) || d.tier < 1 || d.tier > 3) problems.push(`${d.id}: tier must be 1 to 3`);
    const c = d.craft;
    if (!c || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).length === 0) problems.push(`${d.id}: a charged card must have a craft cost`);
    else {
      for (const [m, n] of Object.entries(c)) {
        if (!CRAFT_MATERIALS.includes(m)) problems.push(`${d.id}: craft cost names unknown material ${m}`);
        if (!Number.isInteger(n) || n < 1) problems.push(`${d.id}: craft cost of ${m} must be an integer >= 1`);
      }
    }
  }
  return problems;
}

/** Problems with a gear item's `battleCards` list (empty if valid). Gear gives gear cards only. */
export function validateGearCards(item) {
  const problems = [];
  const cards = item.battleCards;
  if (!cards || typeof cards !== 'object' || Array.isArray(cards) || Object.keys(cards).length === 0) {
    return [`${item.id}: gear must list its battle cards`];
  }
  for (const [id, n] of Object.entries(cards)) {
    if (!battleCardDef(id)) problems.push(`${item.id}: unknown battle card ${id}`);
    else if (isChargedCard(id)) problems.push(`${item.id}: gear cannot give the charged card ${id}`);
    if (!Number.isInteger(n) || n < 1) problems.push(`${item.id}: count for ${id} must be an integer >= 1`);
  }
  return problems;
}
