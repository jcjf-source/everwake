/**
 * Battle cards. Gameplay data only: the rules are in src/systems/battle.js,
 * the run deck in src/systems/deck.js.
 *
 * There are three kinds:
 *  - **Gear cards** come with what is worn: each weapon and armor in
 *    src/data/items.js lists the cards it gives (`battleCards: { id: count }`).
 *    They never run out.
 *  - **Techniques** are picked up during an expedition (one of three after
 *    each fight won, systems/deck.js) and are lost when it ends. Which ones
 *    can turn up is permanent: `game.progress.techniques`, starting with
 *    TECHNIQUES_START and widened by what is learned in the world. They
 *    have a `tier` (1–3: how far out a place must be to teach it).
 *  - **Charged cards** are carried in the pouch (systems/pouch.js) and have
 *    `charges` (1–3: uses when new), a `tier`, a `craft` cost in materials
 *    and a `plural`. Each play spends a charge; at 0 the card is gone.
 *
 * Every card has an `id`, a `name`, an `about` line, a `cost` in energy
 * (0–3) and its effect:
 *  - `attack: { bonus, all?, hits?, block? }`: strike an enemy with attack + bonus;
 *    `all` strikes every enemy; `hits` strikes that many times; `block`
 *    adds the block you have when it is played. A battle
 *    has no positions, so nothing is ever out of reach;
 *  - `pierce: true` (with `attack`): the strike ignores the enemy's defense
 *    and block;
 *  - `splash: n` (with `attack`): n damage to every other enemy, whatever
 *    its defense;
 *  - `ifBleeding: n` (with `attack`): n more attack against a bleeding enemy;
 *  - `bleed: n`, `expose: n`, `stagger: n`: the enemy struck (or aimed at)
 *    gains that much of the status (systems/battle.js: Bleed hurts it each
 *    turn, Exposed makes blows on it land harder, Staggered weakens its own);
 *  - `aim: true`: the card needs a target though it doesn't strike;
 *  - `block: n`: n block, which soaks up damage until your next turn;
 *  - `dodge: n`: the next n attacks against you this turn miss altogether;
 *  - `heal: n`: restore up to n health (never above the maximum);
 *  - `draw: n`: draw n cards; `energy: n`: gain n energy;
 *  - `exhaust: true`: the card is gone for the rest of the battle once played;
 *  - `retain: true`: the card stays in hand at the end of the turn;
 *  - `fleeAnywhere: true`: flee the battle at once (the basic Flee lets the
 *    enemies act first).
 * `plus` (gear cards and techniques) is what honing changes
 * (systems/deck.js): the fields it replaces, with its own `about`.
 */

const defs = [
  // Gear cards.
  { id: 'slash', name: 'Slash', cost: 1, about: 'Strike, +1 attack.', attack: { bonus: 1 }, plus: { about: 'Strike, +3 attack.', attack: { bonus: 3 } } },
  { id: 'lunge', name: 'Lunge', cost: 1, about: 'Strike, and 3 block.', attack: { bonus: 0 }, block: 3, plus: { about: 'Strike, +1 attack, and 5 block.', attack: { bonus: 1 }, block: 5 } },
  { id: 'cleave', name: 'Cleave', cost: 1, about: 'Strike every enemy, −1 attack.', attack: { bonus: -1, all: true }, plus: { about: 'Strike every enemy, +1 attack.', attack: { bonus: 1, all: true } } },
  { id: 'brace', name: 'Brace', cost: 1, about: '5 block.', block: 5, plus: { about: '8 block.', block: 8 } },
  { id: 'holdFast', name: 'Hold Fast', cost: 2, about: '10 block.', block: 10, plus: { about: '10 block, for 1 energy.', cost: 1 } },
  { id: 'sidestep', name: 'Sidestep', cost: 1, about: 'The next attack against you this turn misses.', dodge: 1, plus: { about: 'The next attack against you this turn misses. Costs nothing.', cost: 0 } },
  // Techniques, tier 1 (a new game knows these: TECHNIQUES_START).
  { id: 'rend', name: 'Rend', kind: 'technique', tier: 1, cost: 1, about: 'Strike, and Bleed 3.', attack: { bonus: 0 }, bleed: 3, plus: { about: 'Strike, and Bleed 5.', bleed: 5 } },
  { id: 'feint', name: 'Feint', kind: 'technique', tier: 1, cost: 0, about: 'Stagger an enemy for 1 turn. Draw a card.', aim: true, stagger: 1, draw: 1, plus: { about: 'Stagger an enemy for 2 turns. Draw a card.', stagger: 2 } },
  { id: 'findGap', name: 'Find the Gap', kind: 'technique', tier: 1, cost: 1, about: 'Strike, and Expose for 2 turns.', attack: { bonus: 0 }, expose: 2, plus: { about: 'Strike, +1 attack, and Expose for 3 turns.', attack: { bonus: 1 }, expose: 3 } },
  { id: 'flick', name: 'Flick', kind: 'technique', tier: 1, cost: 0, about: 'Strike, −1 attack. Costs nothing.', attack: { bonus: -1 }, plus: { about: 'Strike, +1 attack. Costs nothing.', attack: { bonus: 1 } } },
  { id: 'steadyBreath', name: 'Steady Breath', kind: 'technique', tier: 1, cost: 1, about: '4 block. Draw a card.', block: 4, draw: 1, plus: { about: '6 block. Draw a card.', block: 6 } },
  { id: 'riposte', name: 'Riposte', kind: 'technique', tier: 1, cost: 1, about: '5 block. Retain: it stays in hand until played.', block: 5, retain: true, plus: { about: '8 block. Retain: it stays in hand until played.', block: 8 } },
  { id: 'shieldBash', name: 'Shield Bash', kind: 'technique', tier: 1, cost: 1, about: 'Strike, adding the block you have to the attack.', attack: { bonus: 0, block: true }, plus: { about: 'Strike, +2 attack, adding the block you have.', attack: { bonus: 2, block: true } } },
  // Tier 2.
  { id: 'flurry', name: 'Flurry', kind: 'technique', tier: 2, cost: 1, about: 'Strike 3 times, −2 attack.', attack: { bonus: -2, hits: 3 }, plus: { about: 'Strike 4 times, −2 attack.', attack: { bonus: -2, hits: 4 } } },
  { id: 'hamstring', name: 'Hamstring', kind: 'technique', tier: 2, cost: 1, about: 'Strike, and Stagger for 2 turns.', attack: { bonus: 0 }, stagger: 2, plus: { about: 'Strike, +2 attack, and Stagger for 2 turns.', attack: { bonus: 2 } } },
  { id: 'bulwark', name: 'Bulwark', kind: 'technique', tier: 2, cost: 2, about: '12 block.', block: 12, plus: { about: '16 block.', block: 16 } },
  { id: 'lowGuard', name: 'Low Guard', kind: 'technique', tier: 2, cost: 1, about: '4 block. Stagger an enemy for 1 turn.', block: 4, aim: true, stagger: 1, plus: { about: '6 block. Stagger an enemy for 2 turns.', block: 6, stagger: 2 } },
  { id: 'surge', name: 'Surge', kind: 'technique', tier: 2, cost: 0, about: 'Gain 2 energy. Exhaust.', energy: 2, exhaust: true, plus: { about: 'Gain 3 energy. Exhaust.', energy: 3 } },
  { id: 'twistBlade', name: 'Twist the Blade', kind: 'technique', tier: 2, cost: 1, about: 'Strike; +5 attack against a bleeding enemy.', attack: { bonus: 0 }, ifBleeding: 5, plus: { about: 'Strike; +8 attack against a bleeding enemy.', ifBleeding: 8 } },
  // Tier 3.
  { id: 'finisher', name: 'Finisher', kind: 'technique', tier: 3, cost: 2, about: 'Strike, +8 attack. Exhaust.', attack: { bonus: 8 }, exhaust: true, plus: { about: 'Strike, +12 attack. Exhaust.', attack: { bonus: 12 } } },
  { id: 'reapingArc', name: 'Reaping Arc', kind: 'technique', tier: 3, cost: 2, about: 'Strike every enemy, +1 attack, and Bleed 2.', attack: { bonus: 1, all: true }, bleed: 2, plus: { about: 'Strike every enemy, +1 attack, and Bleed 4.', bleed: 4 } },
  { id: 'deepBreath', name: 'Deep Breath', kind: 'technique', tier: 3, cost: 1, about: 'Heal 3. Draw a card. Exhaust.', heal: 3, draw: 1, exhaust: true, plus: { about: 'Heal 5. Draw a card. Exhaust.', heal: 5 } },
  // Charged cards.
  {
    id: 'herbalSurge', name: 'Herbal Surge', plural: 'Herbal Surges', cost: 1, about: 'Heal 4, and 4 block.',
    heal: 4, block: 4, charges: 2, tier: 1, craft: { herbs: 4 },
  },
  {
    id: 'smokeBomb', name: 'Smoke Bomb', plural: 'Smoke Bombs', cost: 0, about: 'Flee the battle at once: no enemy gets a blow in.',
    fleeAnywhere: true, charges: 1, tier: 1, craft: { wood: 1, herbs: 2 },
  },
  {
    id: 'piercingThrust', name: 'Piercing Thrust', plural: 'Piercing Thrusts', cost: 1, about: 'Strike, +2 attack, ignoring defense and block.',
    attack: { bonus: 2 }, pierce: true, charges: 3, tier: 2, craft: { wood: 3, stone: 3 },
  },
  {
    id: 'whirlwind', name: 'Whirlwind', plural: 'Whirlwinds', cost: 1, about: 'Strike every enemy, +2 attack.',
    attack: { bonus: 2, all: true }, charges: 2, tier: 2, craft: { wood: 1, stone: 3 },
  },
  {
    id: 'fireFlask', name: 'Fire Flask', plural: 'Fire Flasks', cost: 1, about: 'Strike, +5 attack, and 3 damage to every other enemy.',
    attack: { bonus: 5 }, splash: 3, charges: 1, tier: 3, craft: { wood: 2, stone: 1, herbs: 2 },
  },
];

/** The fields a card's `plus` may replace. */
export const PLUS_FIELDS = Object.freeze(['about', 'cost', 'attack', 'block', 'dodge', 'heal', 'draw', 'energy', 'bleed', 'expose', 'stagger', 'ifBleeding', 'splash']);

const freezeCard = (d) => {
  if (d.attack) Object.freeze(d.attack);
  if (d.craft) Object.freeze(d.craft);
  return Object.freeze(d);
};
/** Each card's honed form, by id (cards with a `plus` only). */
const honedDefs = {};
for (const d of defs) {
  if (d.plus) {
    if (d.plus.attack) Object.freeze(d.plus.attack);
    Object.freeze(d.plus);
    const { plus, ...base } = d;
    honedDefs[d.id] = freezeCard({ ...base, ...plus, name: `${d.name}+`, honed: true });
  }
  freezeCard(d);
}

/** Battle cards keyed by id. */
export const BATTLE_CARDS = Object.freeze(Object.fromEntries(defs.map((d) => [d.id, d])));

/** Battle card ids in a stable order. */
export const BATTLE_CARD_IDS = Object.freeze(defs.map((d) => d.id));

/** The battle card with `id`, or null (own properties only). */
export const battleCardDef = (id) => (typeof id === 'string' && Object.hasOwn(BATTLE_CARDS, id) ? BATTLE_CARDS[id] : null);

/** Can the card `id` be honed (it has a `plus`)? */
export const canHone = (id) => Object.hasOwn(honedDefs, id);

/** The card `id` as it plays: its honed form when `honed` (and it has one), else the card itself; null if unknown. */
export const cardAs = (id, honed = false) => (honed && canHone(id) ? honedDefs[id] : battleCardDef(id));

/** Is `id` a charged card (one with charges, carried in the pouch)? */
export const isChargedCard = (id) => Number.isInteger(battleCardDef(id)?.charges);

/** Is `id` a technique (picked up during an expedition)? */
export const isTechnique = (id) => battleCardDef(id)?.kind === 'technique';

/** Charged card ids, in a stable order. */
export const CHARGED_CARD_IDS = Object.freeze(BATTLE_CARD_IDS.filter(isChargedCard));

/** Technique ids, in a stable order. */
export const TECHNIQUE_IDS = Object.freeze(BATTLE_CARD_IDS.filter(isTechnique));

/** The techniques a new game knows: every tier 1 technique. */
export const TECHNIQUES_START = Object.freeze(TECHNIQUE_IDS.filter((id) => BATTLE_CARDS[id].tier === 1));

/** Gear card ids: from what is worn. */
export const GEAR_CARD_IDS = Object.freeze(BATTLE_CARD_IDS.filter((id) => !isChargedCard(id) && !isTechnique(id)));

/** Does a card need a target (it strikes one enemy, or aims at one)? */
export const needsTarget = (c) => (!!c.attack && !c.attack.all) || !!c.aim;

/**
 * The basic actions, always available whatever is drawn, as card-like data
 * for the rules: Strike is a weak attack (−1) for 1 energy. Use item, End
 * turn and Flee have rules of their own (systems/battle.js).
 */
export const BASIC_STRIKE = Object.freeze({ bonus: -1, cost: 1 });

/** Materials a craft cost may name (crafting takes them from the pack). */
export const CRAFT_MATERIALS = Object.freeze(['wood', 'stone', 'herbs']);

const posInt = (v) => Number.isInteger(v) && v >= 1;

/** Problems with a battle card definition (empty if valid). */
export function validateBattleCard(d) {
  const problems = [];
  if (!d || typeof d !== 'object') return ['card must be an object'];
  if (typeof d.id !== 'string' || !d.id) problems.push('missing id');
  if (typeof d.name !== 'string' || !d.name) problems.push(`${d.id}: missing name`);
  if (typeof d.about !== 'string' || !d.about) problems.push(`${d.id}: missing about`);
  if (!Number.isInteger(d.cost) || d.cost < 0 || d.cost > 3) problems.push(`${d.id}: cost must be 0 to 3`);
  const does = ['attack', 'block', 'dodge', 'heal', 'draw', 'energy', 'fleeAnywhere', 'stagger', 'expose', 'bleed'];
  if (!does.some((k) => d[k])) problems.push(`${d.id}: a card must do something`);
  if (d.attack !== undefined) {
    const a = d.attack;
    if (!a || !Number.isInteger(a.bonus)) problems.push(`${d.id}: attack bonus must be an integer`);
    if (a && a.reach !== undefined) problems.push(`${d.id}: attacks have no reach (battles have no positions)`);
    if (a && a.all !== undefined && a.all !== true) problems.push(`${d.id}: attack all must be true`);
    if (a && a.hits !== undefined && (!posInt(a.hits) || a.hits < 2)) problems.push(`${d.id}: attack hits must be an integer >= 2`);
    if (a && a.block !== undefined && a.block !== true) problems.push(`${d.id}: attack block must be true`);
  }
  if (d.step !== undefined) problems.push(`${d.id}: cards can't step (battles have no positions)`);
  for (const k of ['block', 'dodge', 'heal', 'draw', 'energy', 'bleed', 'expose', 'stagger', 'ifBleeding', 'splash']) {
    if (d[k] !== undefined && !posInt(d[k])) problems.push(`${d.id}: ${k} must be an integer >= 1`);
  }
  for (const k of ['fleeAnywhere', 'pierce', 'aim', 'exhaust', 'retain']) {
    if (d[k] !== undefined && d[k] !== true) problems.push(`${d.id}: ${k} must be true`);
  }
  if (d.fleeAnywhere && does.some((k) => k !== 'fleeAnywhere' && d[k])) problems.push(`${d.id}: a flee card does nothing else`);
  if ((d.pierce || d.ifBleeding) && !d.attack) problems.push(`${d.id}: pierce and ifBleeding go with an attack`);
  if (d.splash !== undefined && (!d.attack || d.attack.all)) problems.push(`${d.id}: splash goes with a single-target attack`);
  if (d.aim && d.attack) problems.push(`${d.id}: a card that strikes needs no aim`);
  if ((d.bleed || d.expose || d.stagger) && !d.attack && !d.aim) problems.push(`${d.id}: a status needs an attack or an aim`);
  if (d.kind !== undefined && d.kind !== 'technique') problems.push(`${d.id}: unknown kind ${d.kind}`);
  const charged = d.charges !== undefined || d.craft !== undefined;
  if (d.plural !== undefined && (typeof d.plural !== 'string' || !d.plural)) problems.push(`${d.id}: plural must be a non-empty string`);
  if (d.kind === 'technique' || charged) {
    if (!Number.isInteger(d.tier) || d.tier < 1 || d.tier > 3) problems.push(`${d.id}: tier must be 1 to 3`);
  }
  if (charged) {
    if (d.kind === 'technique') problems.push(`${d.id}: a technique has no charges`);
    if (d.plus !== undefined) problems.push(`${d.id}: a charged card can't be honed`);
    if (!Number.isInteger(d.charges) || d.charges < 1 || d.charges > 3) problems.push(`${d.id}: charges must be 1 to 3`);
    const c = d.craft;
    if (!c || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).length === 0) problems.push(`${d.id}: a charged card must have a craft cost`);
    else {
      for (const [m, n] of Object.entries(c)) {
        if (!CRAFT_MATERIALS.includes(m)) problems.push(`${d.id}: craft cost names unknown material ${m}`);
        if (!Number.isInteger(n) || n < 1) problems.push(`${d.id}: craft cost of ${m} must be an integer >= 1`);
      }
    }
  }
  if (d.plus !== undefined) {
    const p = d.plus;
    if (!p || typeof p !== 'object' || typeof p.about !== 'string' || !p.about) problems.push(`${d.id}: plus needs its own about`);
    else {
      for (const k of Object.keys(p)) if (!PLUS_FIELDS.includes(k)) problems.push(`${d.id}: plus can't change ${k}`);
      if (Object.keys(p).length < 2) problems.push(`${d.id}: plus must change something`);
      const { plus: _, ...base } = d;
      problems.push(...validateBattleCard({ ...base, ...p }).map((x) => `${x} (honed)`));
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
    else if (!GEAR_CARD_IDS.includes(id)) problems.push(`${item.id}: gear cannot give the card ${id}`);
    if (!Number.isInteger(n) || n < 1) problems.push(`${item.id}: count for ${id} must be an integer >= 1`);
  }
  return problems;
}
