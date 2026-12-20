/**
 * Battle cards. Gameplay data only: the rules are in src/systems/battle.js,
 * the run deck in src/systems/deck.js.
 *
 * There are three kinds:
 *  - **Gear cards** come with what is worn: each weapon and armor in
 *    src/data/items.js lists the cards it gives (`battleCards: { id: count }`).
 *    They never run out. A weapon's **skill** (`skill: { card, glow }` there)
 *    is a gear card too, but one no deck holds: it is played from the bar,
 *    for Glow (GLOW_START) and no energy (systems/battle.js).
 *  - **Techniques** are picked up during an expedition (one of three after
 *    each fight won, systems/deck.js) and are lost when it ends. Which ones
 *    can turn up is permanent: `game.progress.techniques`, starting with
 *    TECHNIQUES_START and widened by what is learned in the world. They
 *    have a `tier` (1–3: how far out a place must be to teach it).
 *  - **Charged cards** are carried in the pouch (systems/pouch.js) and have
 *    `charges` (1–3: uses when new), a `tier`, a `craft` cost in materials
 *    and a `plural`. Each play spends a charge; at 0 the card is gone.
 *
 * Every card has a `rarity` (RARITIES: common, uncommon, rare, epic or
 * legendary). It says how strong a card is allowed to be and how often it
 * turns up: a technique pick draws by RARITY_WEIGHT, which leans further
 * towards the rare the further out the fight was (systems/deck.js). It
 * goes with the tier: the first tier holds commons and uncommons, the
 * second uncommons to epics, the third rares to legendaries (RARITY_TIERS).
 * A new game knows the common techniques of the body, and three spells.
 *
 * Every card has an `id`, a `name`, an `about` line, a `cost` in energy
 * (0–3) and its effect:
 *  - `attack: { bonus, all?, others?, hits?, block? }`: strike an enemy with attack + bonus;
 *    `all` strikes every enemy; `others` strikes every other enemy too, with
 *    that bonus in place of `bonus` (the card still needs its target; any
 *    status it carries goes on the target alone); `hits` strikes that many
 *    times; `block` adds the block you have when it is played. A battle
 *    has no positions, so nothing is ever out of reach;
 *  - `pierce: true` (with `attack`): the strike ignores the enemy's defense
 *    and block;
 *  - `splash: n` (with `attack`): n damage to every other enemy, whatever
 *    its defense;
 *  - `ifBleeding: n` (with `attack`): n more attack for each point of Bleed
 *    the enemy has, so a deck that stacks Bleed hits harder with it;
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
 *  - `attack.spell: true`: a spell. It deals `bonus` (its power) plus your
 *    Focus, not your weapon's attack; armor doesn't turn it; a countering
 *    enemy doesn't answer it. `school: 'magic'` marks the wardens' craft
 *    (a spell, or a sign that only wards or lulls), for the card's frame;
 *  - `reach: true` (with `attack`): a countering enemy doesn't answer it;
 *  - `sunder: true` (with `attack`): the enemy's block is broken first;
 *  - `ignoreUnbowed: true` (with `attack`): ignores an enemy's `unbowed` per-round cap (and doesn't trigger `unbowedRage`);
 *  - `leech: true` (with `attack`): you heal the damage it deals;
 *  - `ifExposed: n`, `ifBurning: n` (with `attack`): n more for each turn
 *    of Exposed the enemy has left / each point of its Burn;
 *  - `burn: n`: Burn (damage at the start of its turn, then it loses a
 *    third, rounded up);
 *    `lull: n`: the enemy sleeps through its next n turns;
 *  - `burst: 'bleed' | 'burn'`: the enemy takes that status as damage at once;
 *  - `might: n`, `focus: n`: your strikes / spells deal n more for the rest
 *    of the fight; `ward: n`: block that isn't lost between turns;
 *  - `doubleBlock: true`: your block is doubled; `mend: true`: your bleeding stops;
 *  - `pain: n`: you lose n health (never your last);
 *  - `later: { energy?, draw?, block? }`: yours at the start of your next turn;
 *  - `loud: n` (1–3): the fight is that much louder, and the land hears
 *    it when the fight is over (the Wake rises by the fight's noise);
 *  - `quick: true`: the card doesn't count towards the cards you may play
 *    in a turn (systems/battle.js CARD_LIMIT). Its `about` says "Quick.".
 *    For what costs nothing or only sets a turn up; never a charged card,
 *    which doesn't count anyway;
 *  - `followUp: { bonus?, draw?, energy?, block? }`: Follow-up. If you have
 *    already struck this turn (a card that strikes, or the bar's Attack),
 *    the card also gets these: `bonus` more attack on its own strike (it
 *    needs an `attack`), and cards, energy or block when played;
 * `plus` (gear cards and techniques) is what honing changes
 * (systems/deck.js): the fields it replaces, with its own `about`.
 * `kindled: { glow, …overrides }` (techniques): played from the hand with
 * that much Glow (1 to GLOW_MAX), the card spends it and plays with the
 * overrides (KINDLE_FIELDS), unless told not to (systems/battle.js). Its
 * `about` says "Kindled", and no other card's does. A honed form may
 * change it (`plus.kindled`).
 */

import { GEAR_CARDS } from './cards/gear.js';
import { TECHNIQUES } from './cards/techniques.js';
import { SPELLS } from './cards/spells.js';
import { CHARGED_CARDS } from './cards/charged.js';

// The definitions, a file for each kind (data/cards/). Their order here is the order of BATTLE_CARD_IDS.
const defs = [...GEAR_CARDS, ...TECHNIQUES, ...SPELLS, ...CHARGED_CARDS];

/** The rarities, from the plainest up. */
export const RARITIES = Object.freeze(['common', 'uncommon', 'rare', 'epic', 'legendary']);

/**
 * How often a rarity turns up in a technique pick, by distance tier
 * (0 inner, 1 mid, 2 deep): the weight of one card of that rarity among
 * those that could be offered (systems/deck.js).
 */
export const RARITY_WEIGHT = Object.freeze({
  common: Object.freeze([60, 42, 30]),
  uncommon: Object.freeze([30, 30, 28]),
  rare: Object.freeze([12, 18, 24]),
  epic: Object.freeze([5, 8, 14]),
  legendary: Object.freeze([2, 3, 6]),
});

/** The rarities a tier may hold: `RARITY_TIERS[tier - 1]`. */
export const RARITY_TIERS = Object.freeze([
  Object.freeze(['common', 'uncommon']),
  Object.freeze(['uncommon', 'rare', 'epic']),
  Object.freeze(['rare', 'epic', 'legendary']),
]);

/** The fields a card's `plus` may replace. */
export const PLUS_FIELDS = Object.freeze(['about', 'cost', 'attack', 'block', 'dodge', 'heal', 'draw', 'energy', 'bleed', 'expose', 'stagger', 'ifBleeding', 'splash',
  'burn', 'lull', 'might', 'focus', 'ward', 'pain', 'later', 'ifExposed', 'ifBurning', 'loud', 'followUp', 'kindled']);

/** The fields a card's `kindled` may replace, besides its `glow`. */
export const KINDLE_FIELDS = Object.freeze(PLUS_FIELDS.filter((k) => !['about', 'cost', 'kindled'].includes(k)));

/** What a Follow-up may add (see the header). */
export const FOLLOW_UP_FIELDS = Object.freeze(['bonus', 'draw', 'energy', 'block']);

const freezeCard = (d) => {
  if (d.attack) Object.freeze(d.attack);
  if (d.kindled) { if (d.kindled.attack) Object.freeze(d.kindled.attack); Object.freeze(d.kindled); }
  if (d.craft) Object.freeze(d.craft);
  if (d.later) Object.freeze(d.later);
  if (d.followUp) Object.freeze(d.followUp);
  return Object.freeze(d);
};
/** Each card's honed form, by id (cards with a `plus` only). */
const honedDefs = {};
for (const d of defs) {
  if (d.plus) {
    if (d.plus.attack) Object.freeze(d.plus.attack);
    if (d.plus.later) Object.freeze(d.plus.later);
    if (d.plus.followUp) Object.freeze(d.plus.followUp);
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

const kindledDefs = new WeakMap();
/**
 * Card `c` (a definition, honed or not) as it plays kindled: its `kindled` overrides in place (without the `glow`),
 * and `lit: true`; `c` itself if it has none.
 */
export function kindledAs(c) {
  if (!c?.kindled) return c;
  if (!kindledDefs.has(c)) {
    const { glow: _, ...over } = c.kindled;
    kindledDefs.set(c, freezeCard({ ...c, ...over, lit: true }));
  }
  return kindledDefs.get(c);
}

/** Is `id` a charged card (one with charges, carried in the pouch)? */
export const isChargedCard = (id) => Number.isInteger(battleCardDef(id)?.charges);

/** Is `id` a technique (picked up during an expedition)? */
export const isTechnique = (id) => battleCardDef(id)?.kind === 'technique';

/** Charged card ids, in a stable order. */
export const CHARGED_CARD_IDS = Object.freeze(BATTLE_CARD_IDS.filter(isChargedCard));

/** Technique ids, in a stable order. */
export const TECHNIQUE_IDS = Object.freeze(BATTLE_CARD_IDS.filter(isTechnique));

/** The spells a new game knows; the rest of the wardens' craft is found (systems/deck.js). */
export const SPELLS_START = Object.freeze(['cinder', 'stoneSign', 'pullTheThread']);

/** Is `id` of the wardens' craft (a spell or a sign)? */
export const isMagic = (id) => battleCardDef(id)?.school === 'magic';

/** The techniques a new game knows: every common technique of the body, and SPELLS_START. */
export const TECHNIQUES_START = Object.freeze(TECHNIQUE_IDS.filter((id) => (isMagic(id) ? SPELLS_START.includes(id) : BATTLE_CARDS[id].rarity === 'common')));

/** The weight of card `id` in a pick at distance tier `tierIndex` (0 inner, 1 mid, 2 deep). */
export const rarityWeight = (id, tierIndex = 0) => RARITY_WEIGHT[battleCardDef(id)?.rarity]?.[Math.max(0, Math.min(2, tierIndex))] ?? 0;

/**
 * The builds a card belongs to, read from what it does (so a new card is
 * tagged without anyone remembering to): `bleed`, `burn`, `expose`, `guard`
 * (block and ward), `flurry` (many hits, and Might that every hit adds),
 * `spell` (spells and Focus), `control` (Stagger and sleep) and `followUp`.
 * A technique pick leans towards the builds the deck already holds
 * (systems/deck.js). Plain cards have none.
 */
export const BUILD_TAGS = Object.freeze(['bleed', 'burn', 'expose', 'guard', 'flurry', 'spell', 'control', 'followUp']);
const EMPTY_TAGS = Object.freeze([]);
const CARD_TAGS = Object.freeze(Object.fromEntries(BATTLE_CARD_IDS.map((id) => {
  const c = BATTLE_CARDS[id];
  const has = {
    bleed: !!(c.bleed || c.ifBleeding || c.burst === 'bleed'),
    burn: !!(c.burn || c.ifBurning || c.burst === 'burn'),
    expose: !!(c.expose || c.ifExposed),
    guard: !!(c.block || c.ward || c.doubleBlock || c.attack?.block || c.later?.block),
    flurry: !!((c.attack?.hits ?? 1) >= 2 || c.might),
    spell: !!(c.attack?.spell || c.focus),
    control: !!(c.stagger || c.lull),
    followUp: !!c.followUp,
  };
  return [id, Object.freeze(BUILD_TAGS.filter((t) => has[t]))];
})));
export const cardTags = (id) => (typeof id === 'string' && Object.hasOwn(CARD_TAGS, id) ? CARD_TAGS[id] : EMPTY_TAGS);

/** Gear card ids: from what is worn. */
export const GEAR_CARD_IDS = Object.freeze(BATTLE_CARD_IDS.filter((id) => !isChargedCard(id) && !isTechnique(id)));

/** Does a card need a target (it strikes one enemy, or aims at one)? */
export const needsTarget = (c) => (!!c.attack && !c.attack.all) || !!c.aim;

/**
 * The bar: the two actions always there whatever is drawn, one of them a
 * turn, free (systems/battle.js). Attack is a plain strike (+0), named by
 * the weapon in hand (data/items.js `verb`); Guard gives `block` (and what
 * the rules add: `guardPlus`, `blockPlus`). Neither is a card. Use item,
 * End turn and Flee have rules of their own.
 */
export const BAR = Object.freeze({
  attack: Object.freeze({ bonus: 0 }),
  guard: Object.freeze({ block: 4, verb: 'Guard' }),
});

/**
 * Glow: the lantern's light in a fight (systems/battle.js). It runs 0 to
 * GLOW_MAX, each fight starts at GLOW_START, and a weapon's skill is paid
 * for with it: SKILL_GLOW_MIN at the least, so one turn's spare energy
 * never pays for a skill by itself.
 */
export const GLOW_START = 2;
export const GLOW_MAX = 5;
export const SKILL_GLOW_MIN = 2;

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
  if (!RARITIES.includes(d.rarity)) problems.push(`${d.id}: rarity must be one of ${RARITIES.join(', ')}`);
  const does = ['attack', 'block', 'dodge', 'heal', 'draw', 'energy', 'fleeAnywhere', 'stagger', 'expose', 'bleed',
    'burn', 'lull', 'burst', 'might', 'focus', 'ward', 'doubleBlock', 'mend', 'later'];
  if (!does.some((k) => d[k])) problems.push(`${d.id}: a card must do something`);
  if (d.attack !== undefined) {
    const a = d.attack;
    if (!a || !Number.isInteger(a.bonus)) problems.push(`${d.id}: attack bonus must be an integer`);
    if (a && a.reach !== undefined) problems.push(`${d.id}: attacks have no reach (battles have no positions)`);
    if (a && a.all !== undefined && a.all !== true) problems.push(`${d.id}: attack all must be true`);
    if (a && a.others !== undefined && (!Number.isInteger(a.others) || a.all)) problems.push(`${d.id}: attack others must be an integer, and not with all`);
    if (a && a.hits !== undefined && (!posInt(a.hits) || a.hits < 2)) problems.push(`${d.id}: attack hits must be an integer >= 2`);
    if (a && a.block !== undefined && a.block !== true) problems.push(`${d.id}: attack block must be true`);
    if (a && a.spell !== undefined && a.spell !== true) problems.push(`${d.id}: attack spell must be true`);
    if (a && a.spell && (a.bonus < 1 || a.block || d.pierce || d.reach)) problems.push(`${d.id}: a spell has a power of 1 or more, and needs no pierce, reach or block`);
  }
  if (d.step !== undefined) problems.push(`${d.id}: cards can't step (battles have no positions)`);
  for (const k of ['block', 'dodge', 'heal', 'draw', 'energy', 'bleed', 'expose', 'stagger', 'ifBleeding', 'splash', 'burn', 'lull', 'might', 'focus', 'ward', 'pain', 'ifExposed', 'ifBurning', 'loud']) {
    if (d[k] !== undefined && !posInt(d[k])) problems.push(`${d.id}: ${k} must be an integer >= 1`);
  }
  for (const k of ['fleeAnywhere', 'pierce', 'aim', 'exhaust', 'retain', 'reach', 'sunder', 'ignoreUnbowed', 'leech', 'doubleBlock', 'mend', 'quick']) {
    if (d[k] !== undefined && d[k] !== true) problems.push(`${d.id}: ${k} must be true`);
  }
  if (typeof d.about === 'string' && !!d.quick !== /\bQuick\./.test(d.about)) problems.push(`${d.id}: a quick card says "Quick.", and no other does`);
  if (typeof d.about === 'string' && !!d.kindled !== /\bKindled\b/.test(d.about.replace(d.name ?? '', ''))) problems.push(`${d.id}: a kindled card says "Kindled", and no other does`);
  if (d.kindled !== undefined) {
    const k = d.kindled;
    if (!k || typeof k !== 'object' || Array.isArray(k) || !Number.isInteger(k.glow) || k.glow < 1 || k.glow > GLOW_MAX) problems.push(`${d.id}: kindled needs a glow of 1 to ${GLOW_MAX}`);
    else {
      const keys = Object.keys(k).filter((x) => x !== 'glow');
      if (keys.length === 0) problems.push(`${d.id}: kindled must change something`);
      for (const x of keys) if (!KINDLE_FIELDS.includes(x)) problems.push(`${d.id}: kindled can't change ${x}`);
      if (keys.every((x) => KINDLE_FIELDS.includes(x))) {
        const { kindled: _, glow: __, plus: ___, ...base } = { ...d, ...k };
        problems.push(...validateBattleCard({ ...base, about: base.about.replace(/\bKindled\b/g, '') }).map((x) => `${x} (kindled)`));
      }
    }
    if (d.kind !== 'technique') problems.push(`${d.id}: only a technique can be kindled`);
  }
  if (d.fleeAnywhere && does.some((k) => k !== 'fleeAnywhere' && d[k])) problems.push(`${d.id}: a flee card does nothing else`);
  if ((d.pierce || d.ifBleeding) && !d.attack) problems.push(`${d.id}: pierce and ifBleeding go with an attack`);
  if ((d.reach || d.sunder || d.ignoreUnbowed || d.leech || d.ifExposed || d.ifBurning) && !d.attack) problems.push(`${d.id}: reach, sunder, ignoreUnbowed, leech, ifExposed and ifBurning go with an attack`);
  if (d.burst !== undefined && !['bleed', 'burn'].includes(d.burst)) problems.push(`${d.id}: burst must be 'bleed' or 'burn'`);
  if (d.loud !== undefined && d.loud > 3) problems.push(`${d.id}: loud must be 1 to 3`);
  if (d.school !== undefined && d.school !== 'magic') problems.push(`${d.id}: unknown school ${d.school}`);
  if (d.later !== undefined) {
    const l = d.later;
    if (!l || typeof l !== 'object' || Array.isArray(l) || Object.keys(l).length === 0 || Object.entries(l).some(([k, v]) => !['energy', 'draw', 'block'].includes(k) || !posInt(v))) {
      problems.push(`${d.id}: later must be { energy?, draw?, block? } of integers >= 1`);
    }
  }
  if (d.followUp !== undefined) {
    const f = d.followUp;
    if (!f || typeof f !== 'object' || Array.isArray(f) || Object.keys(f).length === 0 || Object.entries(f).some(([k, v]) => !FOLLOW_UP_FIELDS.includes(k) || !posInt(v))) {
      problems.push(`${d.id}: followUp must be { bonus?, draw?, energy?, block? } of integers >= 1`);
    } else if (f.bonus && !d.attack) problems.push(`${d.id}: a follow-up bonus goes with an attack`);
  }
  if (d.splash !== undefined && (!d.attack || d.attack.all || d.attack.others !== undefined)) problems.push(`${d.id}: splash goes with a single-target attack`);
  if (d.aim && d.attack) problems.push(`${d.id}: a card that strikes needs no aim`);
  if ((d.bleed || d.expose || d.stagger || d.burn || d.lull || d.burst) && !d.attack && !d.aim) problems.push(`${d.id}: a status needs an attack or an aim`);
  if (d.kind !== undefined && d.kind !== 'technique') problems.push(`${d.id}: unknown kind ${d.kind}`);
  const charged = d.charges !== undefined || d.craft !== undefined;
  if (d.plural !== undefined && (typeof d.plural !== 'string' || !d.plural)) problems.push(`${d.id}: plural must be a non-empty string`);
  if (d.kind === 'technique' || charged) {
    if (!Number.isInteger(d.tier) || d.tier < 1 || d.tier > 3) problems.push(`${d.id}: tier must be 1 to 3`);
    else if (RARITIES.includes(d.rarity) && !RARITY_TIERS[d.tier - 1].includes(d.rarity)) problems.push(`${d.id}: a tier ${d.tier} card can't be ${d.rarity}`);
  }
  if (charged) {
    if (d.kind === 'technique') problems.push(`${d.id}: a technique has no charges`);
    if (d.plus !== undefined) problems.push(`${d.id}: a charged card can't be honed`);
    if (d.quick) problems.push(`${d.id}: a charged card never counts, so it is not quick`);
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

/**
 * Problems with a weapon's `skill` (empty if valid): `{ card, glow }`, a
 * gear card that none of the weapon's own `battleCards` is and that doesn't
 * exhaust (it is played turn after turn), for SKILL_GLOW_MIN to GLOW_MAX Glow.
 */
export function validateSkill(item) {
  const s = item.skill;
  if (!s || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).sort().join() !== 'card,glow') return [`${item.id}: a weapon's skill must be { card, glow }`];
  const problems = [];
  const c = battleCardDef(s.card);
  if (!c) problems.push(`${item.id}: unknown skill card ${s.card}`);
  else if (!GEAR_CARD_IDS.includes(s.card)) problems.push(`${item.id}: a skill must be a gear card, not ${s.card}`);
  else {
    if (Object.hasOwn(item.battleCards ?? {}, s.card)) problems.push(`${item.id}: its skill ${s.card} must not be among its battle cards`);
    if (c.exhaust) problems.push(`${item.id}: a skill can't exhaust`);
    if (c.fleeAnywhere) problems.push(`${item.id}: a skill can't be a way out of the fight`);
  }
  if (!Number.isInteger(s.glow) || s.glow < SKILL_GLOW_MIN || s.glow > GLOW_MAX) problems.push(`${item.id}: a skill costs ${SKILL_GLOW_MIN} to ${GLOW_MAX} Glow`);
  return problems;
}
