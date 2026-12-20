/**
 * Gear affixes: the parts a piece of gear is built from, beside its base
 * item (data/items.js). Gameplay data only.
 *
 * A piece of gear is a base (a weapon, an off-hand piece, an armor or a
 * charm) and up to MAX_AFFIXES affixes, each at a level. To add an affix,
 * add an entry here; to take one out, remove it (a save holding a piece
 * with it no longer loads, as with any item taken out). Nothing else names
 * an affix by id.
 *
 * Every affix has:
 *  - `id`, and a `name` that goes into the piece's name: before the base
 *    for a `place: 'prefix'` ("Keen short sword"), after "of" for a
 *    `place: 'suffix'` ("Short sword of warding");
 *  - `slots`: the slots whose pieces may carry it;
 *  - `levels`: what it gives at level 1, 2, …: `{ attack?, defense?, rules? }`;
 *  - `weight` (optional, 1 if not given): how often the loot generator
 *    picks it against the other affixes that fit (data/gearLoot.js);
 *  - `kind` (optional): `'rider'` (a prefix that changes what the bar's
 *    Attack, Guard or Skill does) or `'link'` (a suffix that ties the bar
 *    to the card after it). Neither has more than one level, and each also
 *    has a `short` (RIDER_SHORT_MAX characters at most) for the bar. An
 *    affix with no kind is a number affix. A piece carries one rider and
 *    one link at most, and a link only with a rider (data/items.js
 *    gearProblem); its rarity is what it carries (gearRarity).
 * A piece has at most MAX_PREFIXES prefixes and MAX_SUFFIXES suffixes, so
 * its name stays readable.
 *    `attack` and `defense` add to the wearer's stats; `rules` are passive
 *    effects, `{ rule: n }` with rules from GEAR_RULES.
 *
 * GEAR_RULES are the battle rules gear may change, each a whole number
 * added to what the slotted relics say (data/relics.js BATTLE_RULE_DEFAULTS,
 * systems/battleFlow.js battleRulesOf):
 *  - `energy: n`: n more energy each turn; `firstQuick: n`: your first n
 *    cards each fight don't count towards the cards you may play in a turn;
 *  - `draw: n`: n more cards each turn;
 *  - `blockPlus: n`: your block cards and Guard give n more; `guardPlus: n`:
 *    Guard alone gives n more;
 *  - `startFocus: n`: you start each fight with Focus n (spells deal n more);
 *  - `startWard: n`: you start each fight with Ward n;
 *  - `thorns: n`: an enemy that strikes you takes n damage;
 *  - `bleedPlus: n`: Bleed you apply is n higher;
 *  - `exposePlus: n`: a card that strikes an Exposed enemy deals n more still.
 *  - costs, which the pieces the land made and the trade-off affixes carry (a price;
 *    systems/battle.js): `slowStart` (n less energy on the first turn),
 *    `blockLess` (block cards and Guard give n less), `enemyDamage` (enemies
 *    deal n more), `startBleed` (you start each fight bleeding n), `loudMore`
 *    (each loud card is that many times louder again).
 *
 * The riders', links' and legendaries' rules (ONCE_RULES) are counted once:
 * across the pieces worn a rule is its highest value, not the sum
 * (systems/inventory.js gearRule). What each does is in systems/battle.js:
 *  - riders: `attackBleed`, `attackBurn` (Attack past block adds that much
 *    Bleed to an enemy not bleeding / Burn), `attackExpose` (Attack Exposes
 *    an enemy that held block), `attackReach` (Attack can't be countered),
 *    `attackStagger` (Attack deals n more to a Staggered enemy), `guardFirst`
 *    (Guard gives n more block if you hold none), `guardWard` (Guard gives
 *    Ward n), `guardGlow` (Guard gives n more Glow), `glowStart` (n more Glow
 *    to start a fight), `skillKillGlow` (a Skill that kills gives back n Glow),
 *    `guardSpend` (Guard spends 2 Glow, if you have it, for n more block),
 *    `attackSpend` (the Attack spends 2 Glow, if you have it, to deal n more),
 *    `skillWard` (the Skill also gives Ward n), `guardCharge` (Guard gives n
 *    more block while an enemy shows a charge or a heavy blow), `skillCheap`
 *    (the Skill costs n less Glow), `skillEdge` (the Skill deals n more),
 *    `skillDraw` (the Skill draws n);
 *  - links: `guardFree` (after Guard, the next card costs n less and
 *    doesn't count), `attackEdge` (after Attack, the next striking card deals n more
 *    on its first hit), `secondGlow` (the second card of a turn gives n Glow
 *    if it cost 2 or more), `skillBrace` (after the Skill, the next block
 *    card gives n more block), `skillWick` (after the Skill, the next striking
 *    card deals n more for each Glow held, up to 4), `guardParry` (after
 *    Guard, the next counter or vengeance this turn misses), `secondEdge` (the
 *    turn's second card deals n more if it strikes), `guardSpare` (after
 *    Guard, the next card doesn't count towards the turn's two);
 *  - legendaries: `bothHands`, `steadyGlow`, `cardsMore`, `drawLess`,
 *    `keepMore`, `spellAttack`.
 */

/** The battle rules gear may change (base items and affixes). */
export const GEAR_RULES = Object.freeze(['energy', 'firstQuick', 'draw', 'blockPlus', 'guardPlus', 'startFocus', 'startWard', 'thorns', 'bleedPlus', 'exposePlus', 'burnPlus', 'spellHush',
  // Costs, for the pieces the land made (data/items/landmade.js): the relics' catches (data/relics.js).
  'slowStart', 'blockLess', 'enemyDamage', 'startBleed', 'loudMore',
  // Riders, links and legendaries (ONCE_RULES).
  'attackBleed', 'attackBurn', 'attackExpose', 'attackReach', 'attackStagger', 'guardFirst', 'guardWard', 'guardGlow', 'glowStart', 'skillKillGlow',
  'guardSpend', 'attackSpend', 'skillWard', 'guardCharge', 'skillCheap', 'skillEdge', 'skillDraw',
  'guardFree', 'attackEdge', 'secondGlow', 'skillBrace', 'skillWick', 'guardParry', 'secondEdge', 'guardSpare',
  'bothHands', 'steadyGlow', 'cardsMore', 'drawLess', 'keepMore', 'spellAttack']);

/** The gear rules counted once across the pieces worn (their highest value, not the sum): the riders', links' and legendaries'. */
export const ONCE_RULES = Object.freeze(GEAR_RULES.slice(GEAR_RULES.indexOf('attackBleed')));

/** The kinds an affix may be (none: a number affix). */
export const AFFIX_KINDS = Object.freeze(['rider', 'link']);

/** The longest a rider's or link's `short` may be, in characters. */
export const RIDER_SHORT_MAX = 10;

/** The most affixes one piece may carry: two prefixes and one suffix. */
export const MAX_AFFIXES = 3;
export const MAX_PREFIXES = 2;
export const MAX_SUFFIXES = 1;

/** The highest level an affix may have (a level is one digit in a piece's id). */
export const MAX_AFFIX_LEVEL = 9;

const defs = [
  // Prefixes.
  { id: 'keen', name: 'Keen', place: 'prefix', slots: ['weapon', 'offhand'], levels: [{ attack: 1 }, { attack: 2 }, { attack: 3 }] },
  { id: 'serrated', name: 'Serrated', place: 'prefix', slots: ['weapon'], levels: [{ rules: { bleedPlus: 1 } }, { rules: { bleedPlus: 2 } }] },
  { id: 'cruel', name: 'Cruel', place: 'prefix', slots: ['weapon', 'offhand', 'charm'], levels: [{ rules: { exposePlus: 1 } }, { rules: { exposePlus: 2 } }] },
  { id: 'sturdy', name: 'Sturdy', place: 'prefix', slots: ['armor', 'offhand'], levels: [{ defense: 1 }, { defense: 2 }] },
  { id: 'stalwart', name: 'Stalwart', place: 'prefix', slots: ['armor', 'offhand', 'charm'], levels: [{ rules: { blockPlus: 1 } }, { rules: { blockPlus: 2 } }, { rules: { blockPlus: 3 } }] },
  { id: 'barbed', name: 'Barbed', place: 'prefix', slots: ['armor', 'offhand', 'charm'], levels: [{ rules: { thorns: 1 } }, { rules: { thorns: 2 } }] },
  { id: 'ashen', name: 'Ashen', place: 'prefix', slots: ['weapon', 'offhand', 'charm'], levels: [{ rules: { burnPlus: 1 } }, { rules: { burnPlus: 2 } }] },
  // Trade-offs for the armour (and off-hand): more of one thing for a price.
  { id: 'ironbound', name: 'Ironbound', place: 'prefix', slots: ['armor', 'offhand'], levels: [{ defense: 2, rules: { slowStart: 1 } }, { defense: 3, rules: { slowStart: 1 } }] },
  { id: 'scribed', name: 'Scribed', place: 'prefix', slots: ['armor', 'offhand'], levels: [{ rules: { startFocus: 3, loudMore: 1 } }, { rules: { startFocus: 4, loudMore: 1 } }] },
  // Riders (prefixes): what the bar's Attack, Guard or Skill does (docs/COMBAT_OVERHAUL.md §7).
  { id: 'rending', name: 'Rending', place: 'prefix', kind: 'rider', short: '+Bleed 3', slots: ['weapon'], levels: [{ rules: { attackBleed: 3 } }] },
  { id: 'searing', name: 'Searing', place: 'prefix', kind: 'rider', short: '+Burn 2', slots: ['weapon', 'offhand'], levels: [{ rules: { attackBurn: 2 } }] },
  { id: 'prying', name: 'Prying', place: 'prefix', kind: 'rider', short: 'Expose 2', slots: ['weapon'], levels: [{ rules: { attackExpose: 2 } }] },
  { id: 'reaching', name: 'Reaching', place: 'prefix', kind: 'rider', short: 'reach', slots: ['weapon'], levels: [{ rules: { attackReach: 1 } }] },
  { id: 'heavy', name: 'Heavy', place: 'prefix', kind: 'rider', short: '+3 stagger', slots: ['weapon'], levels: [{ rules: { attackStagger: 3 } }] },
  { id: 'bracing', name: 'Bracing', place: 'prefix', kind: 'rider', short: '+1 if bare', slots: ['armor', 'offhand'], levels: [{ rules: { guardFirst: 1 } }] },
  { id: 'hallowed', name: 'Hallowed', place: 'prefix', kind: 'rider', short: '+Ward 1', slots: ['armor', 'offhand'], levels: [{ rules: { guardWard: 1 } }] },
  // (Trimmed, Bright and Echoing gave Glow, which measured as worth nothing: Glow is plentiful. Since 2026-12-20 they serve the Skill.)
  { id: 'trimmed', name: 'Trimmed', place: 'prefix', kind: 'rider', short: 'Skill −1', slots: ['offhand', 'charm'], levels: [{ rules: { skillCheap: 1 } }] },
  { id: 'bright', name: 'Bright', place: 'prefix', kind: 'rider', short: 'Skill +2', slots: ['weapon', 'charm'], levels: [{ rules: { skillEdge: 2 } }] },
  { id: 'echoing', name: 'Echoing', place: 'prefix', kind: 'rider', short: 'Skill draw', slots: ['weapon'], levels: [{ rules: { skillDraw: 1 } }] },
  // Riders that spend the Glow the bar gives (the charm's first that aren't a Glow gain), and the armour's own.
  { id: 'lamplit', name: 'Lamplit', place: 'prefix', kind: 'rider', short: '+4, 2 Glow', slots: ['charm', 'offhand'], levels: [{ rules: { guardSpend: 4 } }] },
  { id: 'flaring', name: 'Flaring', place: 'prefix', kind: 'rider', short: '+3, 2 Glow', slots: ['charm', 'weapon'], levels: [{ rules: { attackSpend: 3 } }] },
  { id: 'sigiled', name: 'Sigiled', place: 'prefix', kind: 'rider', short: '+Ward 2', slots: ['charm', 'armor'], levels: [{ rules: { skillWard: 2 } }] },
  { id: 'rooted', name: 'Rooted', place: 'prefix', kind: 'rider', short: '+4 charge', slots: ['armor'], levels: [{ rules: { guardCharge: 4 } }] },
  // Suffixes.
  { id: 'quickening', name: 'quickening', place: 'suffix', slots: ['weapon', 'offhand', 'charm'], levels: [{ rules: { firstQuick: 1 } }, { rules: { firstQuick: 2 } }] },
  { id: 'marks', name: 'the marks', place: 'suffix', slots: ['weapon', 'offhand', 'charm'], levels: [{ rules: { startFocus: 1 } }, { rules: { startFocus: 2 } }, { rules: { startFocus: 3 } }] },
  { id: 'warding', name: 'warding', place: 'suffix', slots: ['armor', 'offhand', 'charm'], levels: [{ rules: { startWard: 2 } }, { rules: { startWard: 4 } }, { rules: { startWard: 6 } }] },
  { id: 'hush', name: 'hush', place: 'suffix', slots: ['weapon', 'armor', 'charm'], levels: [{ rules: { spellHush: 1 } }, { rules: { spellHush: 2 } }] },
  { id: 'clarity', name: 'clarity', place: 'suffix', slots: ['weapon', 'offhand', 'charm'], weight: 1, levels: [{ rules: { draw: 1 } }] },
  // Links (suffixes): the bar and the card after it.
  // (The vigil's card was free as well, and measured far over its band: since 2026-12-20 it costs what it costs.)
  { id: 'vigil', name: 'the vigil', place: 'suffix', kind: 'link', short: '+1 card', slots: ['armor', 'offhand'], levels: [{ rules: { guardSpare: 1 } }] },
  { id: 'opening', name: 'the opening', place: 'suffix', kind: 'link', short: 'next +3', slots: ['weapon'], levels: [{ rules: { attackEdge: 3 } }] },
  { id: 'embers', name: 'embers', place: 'suffix', kind: 'link', short: '2nd +2', slots: ['weapon', 'charm'], levels: [{ rules: { secondEdge: 2 } }] },
  { id: 'reckoning', name: 'the reckoning', place: 'suffix', kind: 'link', short: 'next +5 bl', slots: ['weapon', 'charm'], levels: [{ rules: { skillBrace: 5 } }] },
  { id: 'wick', name: 'the wick', place: 'suffix', kind: 'link', short: 'next +Glow', slots: ['charm', 'offhand'], levels: [{ rules: { skillWick: 1 } }] },
  { id: 'riposte', name: 'the riposte', place: 'suffix', kind: 'link', short: 'next parry', slots: ['armor', 'offhand'], levels: [{ rules: { guardParry: 1 } }] },
];
for (const d of defs) {
  Object.freeze(d.slots);
  for (const l of d.levels) { if (l.rules) Object.freeze(l.rules); Object.freeze(l); }
  Object.freeze(d.levels);
  Object.freeze(d);
}

/** Affixes keyed by id. */
export const GEAR_AFFIXES = Object.freeze(Object.fromEntries(defs.map((d) => [d.id, d])));

/** The kind of affix `id`: 'rider', 'link' or 'number' (null if unknown). */
export const affixKind = (id) => { const d = gearAffixDef(id); return d ? d.kind ?? 'number' : null; };

/** Affix ids in order: prefixes, then suffixes. It is the order they take in a piece's id and name. */
export const GEAR_AFFIX_IDS = Object.freeze(defs.map((d) => d.id));

/** The affix with `id`, or null (own properties only). */
export const gearAffixDef = (id) => (typeof id === 'string' && Object.hasOwn(GEAR_AFFIXES, id) ? GEAR_AFFIXES[id] : null);

const posInt = (v) => Number.isInteger(v) && v >= 1;

/** Problems with passive rules `{ rule: n }` (empty if valid); `label` prefixes each. */
export function gearRulesProblems(rules, label) {
  if (!rules || typeof rules !== 'object' || Array.isArray(rules) || Object.keys(rules).length === 0) return [`${label}: rules must name at least one rule`];
  const problems = [];
  for (const [k, n] of Object.entries(rules)) {
    if (!GEAR_RULES.includes(k)) problems.push(`${label}: gear cannot change the rule ${k}`);
    else if (!posInt(n)) problems.push(`${label}: ${k} must be an integer >= 1`);
  }
  return problems;
}

/** Problems with an affix definition (empty if valid). `slots`: the gear slots there are. */
export function validateAffix(d, slots) {
  const problems = [];
  if (typeof d.id !== 'string' || !/^[A-Za-z]+$/.test(d.id)) return ['an affix id must be letters only'];
  if (typeof d.name !== 'string' || !d.name) problems.push(`${d.id}: missing name`);
  if (d.place !== 'prefix' && d.place !== 'suffix') problems.push(`${d.id}: place must be prefix or suffix`);
  if (d.weight !== undefined && !posInt(d.weight)) problems.push(`${d.id}: weight must be an integer >= 1`);
  if (d.kind !== undefined) {
    if (!AFFIX_KINDS.includes(d.kind)) problems.push(`${d.id}: kind must be one of ${AFFIX_KINDS.join(', ')}`);
    else if (d.place !== (d.kind === 'rider' ? 'prefix' : 'suffix')) problems.push(`${d.id}: a rider is a prefix and a link a suffix`);
    if (Array.isArray(d.levels) && d.levels.length !== 1) problems.push(`${d.id}: a ${d.kind} has one level`);
    if (typeof d.short !== 'string' || !d.short || d.short.length > RIDER_SHORT_MAX) problems.push(`${d.id}: a ${d.kind} needs a short of 1 to ${RIDER_SHORT_MAX} characters`);
    const rules = Object.keys(d.levels?.[0]?.rules ?? {});
    if (rules.length !== 1 || !ONCE_RULES.includes(rules[0]) || Object.keys(d.levels?.[0] ?? {}).length !== 1) problems.push(`${d.id}: a ${d.kind} gives one rule counted once, and nothing else`);
  } else {
    if (d.short !== undefined) problems.push(`${d.id}: only a rider or a link has a short`);
    for (const l of d.levels ?? []) for (const k of Object.keys(l?.rules ?? {})) if (ONCE_RULES.includes(k)) problems.push(`${d.id}: a number affix can't give ${k}`);
  }
  if (!Array.isArray(d.slots) || d.slots.length === 0 || d.slots.some((s) => !slots.includes(s))) problems.push(`${d.id}: slots must name gear slots`);
  if (!Array.isArray(d.levels) || d.levels.length === 0 || d.levels.length > MAX_AFFIX_LEVEL) problems.push(`${d.id}: needs 1 to ${MAX_AFFIX_LEVEL} levels`);
  else d.levels.forEach((l, i) => {
    const label = `${d.id} level ${i + 1}`;
    const keys = Object.keys(l ?? {});
    if (keys.length === 0) problems.push(`${label}: gives nothing`);
    for (const k of keys) {
      if (k === 'rules') problems.push(...gearRulesProblems(l.rules, label));
      else if (k !== 'attack' && k !== 'defense') problems.push(`${label}: unknown effect ${k}`);
      else if (!posInt(l[k])) problems.push(`${label}: ${k} must be an integer >= 1`);
    }
  });
  return problems;
}
