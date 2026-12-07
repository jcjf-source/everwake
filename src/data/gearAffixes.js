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
 *    picks it against the other affixes that fit (data/gearLoot.js).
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
 */

/** The battle rules gear may change (base items and affixes). */
export const GEAR_RULES = Object.freeze(['energy', 'firstQuick', 'draw', 'blockPlus', 'guardPlus', 'startFocus', 'startWard', 'thorns', 'bleedPlus', 'exposePlus', 'burnPlus', 'spellHush']);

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
  // Suffixes.
  { id: 'quickening', name: 'quickening', place: 'suffix', slots: ['weapon', 'offhand', 'charm'], levels: [{ rules: { firstQuick: 1 } }, { rules: { firstQuick: 2 } }] },
  { id: 'marks', name: 'the marks', place: 'suffix', slots: ['weapon', 'offhand', 'charm'], levels: [{ rules: { startFocus: 1 } }, { rules: { startFocus: 2 } }, { rules: { startFocus: 3 } }] },
  { id: 'warding', name: 'warding', place: 'suffix', slots: ['armor', 'offhand', 'charm'], levels: [{ rules: { startWard: 2 } }, { rules: { startWard: 4 } }, { rules: { startWard: 6 } }] },
  { id: 'hush', name: 'hush', place: 'suffix', slots: ['weapon', 'armor', 'charm'], levels: [{ rules: { spellHush: 1 } }, { rules: { spellHush: 2 } }] },
  { id: 'clarity', name: 'clarity', place: 'suffix', slots: ['weapon', 'offhand', 'charm'], weight: 1, levels: [{ rules: { draw: 1 } }] },
];
for (const d of defs) {
  Object.freeze(d.slots);
  for (const l of d.levels) { if (l.rules) Object.freeze(l.rules); Object.freeze(l); }
  Object.freeze(d.levels);
  Object.freeze(d);
}

/** Affixes keyed by id. */
export const GEAR_AFFIXES = Object.freeze(Object.fromEntries(defs.map((d) => [d.id, d])));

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
