/**
 * Item definitions (Task 11): everything the player can carry. Gameplay
 * only; text lives in src/ui/itemText.js.
 *
 * Every item has an `id`, a `name` (and `plural` where it differs), a
 * `kind` and a short `about` line:
 *  - 'material': wood, stone and herbs. Carried, not used in the field: they
 *    pay for crafting and research at the sanctuary (herbs make the healing
 *    cards, Herbal Surge and Bandage);
 *  - 'sample' (W13): an anomaly sample, carried home for research
 *    (data/research.js); not used in the field;
 *  - 'consumable': used up by a `use` action (one turn) to restore `heal`
 *    health, up to the maximum; `verb` is the button word (Eat, Drink…).
 *    `carry` is the most of it the pack holds (more is left behind: gathering
 *    stops, finds over it stay where they lay; systems/inventory.js takeItems).
 *    `fieldOnly` (food and rations): eaten on the map, never in a battle, so a
 *    potion is the one heal in a fight;
 *  - 'weapon' / 'armor': worn in the slot of the same name by an `equip`
 *    action (one turn), adding `attack` / `defense` to the player's stats,
 *    and `battleCards` (G07): the battle cards it adds to the battle deck,
 *    `{ cardId: count }` (data/battleCards.js; checked by validateGearCards).
 *    A weapon also has a `verb`: what its plain attack is called in a fight
 *    (Cut, Swing…; attackVerbOf), and a `skill: { card, glow }`: the gear
 *    card it plays from the bar and the Glow that costs (skillOf; checked
 *    by data/battleCards.js validateSkill). That card is in no deck;
 *  - 'offhand' / 'charm': worn in the off-hand and charm slots the same
 *    way. An off-hand piece gives a card or two (`battleCards`) and a
 *    little else; a charm gives no cards, only `rules`. Either may add
 *    `attack` or `defense`. None is in the starting kit: they are found.
 * Any of the four may have `rules`: passive effects while worn, `{ rule: n }`
 * (data/gearAffixes.js GEAR_RULES). A piece of gear can also be built from
 * one of these as its base and affixes: see "gear built from parts" below.
 *
 * Gathered resources (data/resources.js) keep their ids here: wood, stone,
 * herbs and food (what you forage or fish). Rations are the food you set
 * out with. Items found in chests and ruins or taken from fallen enemies
 * use the same ids, so gathering, finds, rewards and the inventory UI all
 * read one inventory.
 */

import { battleCardDef, isChargedCard, validateSkill } from './battleCards.js';
import { GEAR_AFFIXES, GEAR_AFFIX_IDS, MAX_AFFIXES, MAX_PREFIXES, MAX_SUFFIXES, affixKind, gearAffixDef, gearRulesProblems } from './gearAffixes.js';
import { TIERS } from './expeditionTuning.js';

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
  { id: 'herbs', name: 'Herbs', kind: 'material', about: 'Bitter leaves. Worked at the sanctuary into salves and bandages.' },
  { id: 'food', name: 'Food', kind: 'consumable', verb: 'Eat', heal: 3, carry: 6, fieldOnly: true, about: 'Berries, fish or game, found on the way. Eaten on the road, not in a fight.' },
  { id: 'rations', name: 'Rations', kind: 'consumable', verb: 'Eat', heal: 4, carry: 4, fieldOnly: true, about: 'Dried food packed at the sanctuary. Eaten on the road, not in a fight.' },
  { id: 'healingPotion', name: 'Healing potion', plural: 'Healing potions', kind: 'consumable', verb: 'Drink', heal: 12, carry: 3, about: 'A small flask of restorative tincture. The one thing that heals in a fight.' },
  // W13: anomaly samples, research inputs (data/research.js SAMPLES).
  { id: 'stillwaterSample', name: 'Stillwater sample', plural: 'Stillwater samples', kind: 'sample', about: 'A sealed flask of water that never ripples.' },
  { id: 'driftSample', name: 'Drift sample', plural: 'Drift samples', kind: 'sample', about: 'A twist of air that keeps turning in its jar.' },
  { id: 'hollowLightSample', name: 'Hollow light sample', plural: 'Hollow light samples', kind: 'sample', about: 'A stone that glows with a light of its own.' },
  { id: 'mirefogSample', name: 'Mirefog sample', plural: 'Mirefog samples', kind: 'sample', about: 'A stoppered vial of fog. Don’t breathe it.' },
  { id: 'huntingKnife', name: 'Hunting knife', plural: 'Hunting knives', kind: 'weapon', verb: 'Cut', attack: 2, battleCards: { slash: 3, lunge: 1 }, skill: { card: 'doubleCut', glow: 2 }, about: 'Plain, sharp, and better than bare hands.' },
  { id: 'shortSword', name: 'Short sword', plural: 'Short swords', kind: 'weapon', verb: 'Swing', attack: 3, battleCards: { slash: 3, lunge: 1 }, skill: { card: 'cleave', glow: 2 }, about: 'Old but sound steel.' },
  { id: 'hatchet', name: 'Hatchet', kind: 'weapon', verb: 'Chop', attack: 2, battleCards: { hack: 3 }, skill: { card: 'fell', glow: 3 }, about: 'A woodsman’s tool. What it opens stays open.' },
  { id: 'spear', name: 'Spear', kind: 'weapon', verb: 'Jab', attack: 2, battleCards: { thrust: 3 }, skill: { card: 'setSpear', glow: 2 }, about: 'Ash and a leaf of iron: it keeps a thing at its length.' },
  { id: 'ashStaff', name: 'Ash staff', plural: 'Ash staves', kind: 'weapon', verb: 'Rap', attack: 1, battleCards: { spark: 3, lunge: 2, attune: 1 }, skill: { card: 'ashbolt', glow: 2 }, about: 'Cut with the wardens’ marks. It is warm where you hold it.' },
  // The later weapons. Physical: the maul, the pitch hook, the quarterstaff and the javelins. Magic (school 'magic' cards):
  // the duelling blade (a spell for its skill), the sickle (a hex on every enemy), the bloodletter (Focus paid for in
  // health) and the warden's rod (the quiet craft: its spells are hushed).
  { id: 'maul', name: 'Maul', kind: 'weapon', verb: 'Crush', attack: 4, battleCards: { bash: 2 }, skill: { card: 'ringBell', glow: 4 }, about: 'Heavy iron on a short haft. What it meets, it rings.' },
  { id: 'pitchHook', name: 'Pitch hook', kind: 'weapon', verb: 'Hook', attack: 2, battleCards: { brand: 2, hack: 1 }, skill: { card: 'douse', glow: 3 }, rules: { attackBurn: 2 }, about: 'An iron hook wrapped in pitch-soaked rag. Lit, it smokes and stinks, and the smell carries.' },
  { id: 'duellingBlade', name: 'Duelling blade', kind: 'weapon', verb: 'Touch', attack: 2, battleCards: { slash: 2, probe: 2 }, skill: { card: 'throughGap', glow: 2 }, rules: { attackEdge: 2 }, about: 'A slender blade with a warden’s mark on the ricasso. It finds the gap, and something follows it in.' },
  { id: 'quarterstaff', name: 'Quarterstaff', plural: 'Quarterstaves', kind: 'weapon', verb: 'Thump', attack: 2, battleCards: { lunge: 2, brace: 2 }, skill: { card: 'turningStaff', glow: 2 }, rules: { glowStart: 1 }, about: 'Six feet of seasoned ash, shod with iron at both ends. It turns a blow as well as it gives one.' },
  { id: 'sickle', name: 'Sickle', kind: 'weapon', verb: 'Reap', attack: 2, battleCards: { hack: 2, slash: 1 }, skill: { card: 'harvest', glow: 3 }, about: 'A crescent of black iron, cut with marks that are not the wardens’. What it reaps keeps bleeding.' },
  { id: 'bloodletter', name: 'Bloodletter', kind: 'weapon', verb: 'Nick', attack: 2, battleCards: { stab: 2, letBlood: 1 }, skill: { card: 'drinkDeep', glow: 3 }, about: 'A narrow knife with a groove down the blade. Its wardens paid for their craft in their own blood.' },
  { id: 'wardensRod', name: 'Warden’s rod', plural: 'Warden’s rods', kind: 'weapon', verb: 'Tap', attack: 1, battleCards: { veil: 2, stillingSign: 1, attune: 1 }, skill: { card: 'stillWord', glow: 3 }, rules: { spellHush: 1 }, about: 'A short rod of pale wood bound in silver wire. Its marks are for keeping quiet, not for making noise.' },
  { id: 'javelins', name: 'Javelins', plural: 'Javelins', kind: 'weapon', verb: 'Throw', attack: 2, battleCards: { stab: 3 }, skill: { card: 'volley', glow: 2 }, rules: { attackReach: 1 }, about: 'A sheaf of short ash shafts with iron heads. Thrown, they reach what a blade can’t.' },
  { id: 'paddedJerkin', name: 'Padded jerkin', plural: 'Padded jerkins', kind: 'armor', defense: 1, battleCards: { brace: 3, sidestep: 1 }, about: 'Quilted cloth that softens a blow.' },
  { id: 'wardedCloak', name: 'Warded cloak', kind: 'armor', defense: 1, battleCards: { brace: 3, veil: 2, sidestep: 1 }, about: 'Grey wool with a thread of the old marks in its hem.' },
  // Off-hand pieces: a card or two, and a little besides.
  { id: 'buckler', name: 'Buckler', kind: 'offhand', defense: 1, battleCards: { bash: 1, brace: 1 }, rules: { guardPlus: 2 }, about: 'A small round shield, good for a shove.' },
  { id: 'parryingDagger', name: 'Parrying dagger', plural: 'Parrying daggers', kind: 'offhand', attack: 1, battleCards: { stab: 2 }, about: 'Long in the guard, short in the blade.' },
  { id: 'torch', name: 'Torch', plural: 'Torches', kind: 'offhand', attack: 1, battleCards: { brand: 2 }, about: 'Pitch and rag. Beasts mind it, and so does everything else that hears it.' },
  { id: 'emberStone', name: 'Ember stone', plural: 'Ember stones', kind: 'offhand', battleCards: { spark: 1 }, rules: { startFocus: 1 }, about: 'A palm stone that holds a coal’s warmth. Spells come easier with it in hand.' },
  { id: 'kiteShield', name: 'Kite shield', plural: 'Kite shields', kind: 'offhand', defense: 2, battleCards: { holdFast: 1, bash: 1 }, about: 'Long and heavy, painted once. It covers you from chin to knee.' },
  { id: 'weightedNet', name: 'Weighted net', plural: 'Weighted nets', kind: 'offhand', battleCards: { probe: 1 }, rules: { exposePlus: 1 }, about: 'Knotted cord with lead in the hem. What it tangles can’t guard itself.' },
  { id: 'smokePot', name: 'Smoke pot', plural: 'Smoke pots', kind: 'offhand', battleCards: { sidestep: 2 }, about: 'A clay pot of damp straw and resin, smouldering. Hard to hit what you can’t see.' },
  { id: 'bookOfMarks', name: 'Book of marks', plural: 'Books of marks', kind: 'offhand', battleCards: { veil: 1, attune: 1 }, about: 'A warden’s hand-copied primer, the pages soft with use.' },
  // Charms: no cards, one small passive.
  { id: 'haresFoot', name: 'Hare’s foot', plural: 'Hare’s feet', kind: 'charm', rules: { firstQuick: 1 }, about: 'For a quick start.' },
  { id: 'bronzeToken', name: 'Bronze token', plural: 'Bronze tokens', kind: 'charm', rules: { startWard: 3 }, about: 'A bronze disc on a cord, warm to the touch.' },
  { id: 'ironRing', name: 'Iron ring', plural: 'Iron rings', kind: 'charm', rules: { blockPlus: 1 }, about: 'Heavy on the hand, steady in the guard.' },
  { id: 'boneTalisman', name: 'Bone talisman', plural: 'Bone talismans', kind: 'charm', rules: { thorns: 2 }, about: 'Wolf teeth on a thong. What bites you is bitten.' },
  { id: 'redThread', name: 'Red thread', plural: 'Red threads', kind: 'charm', rules: { bleedPlus: 1 }, about: 'Tied round the wrist. A hunter’s luck: what is cut keeps bleeding.' },
  { id: 'cinderLocket', name: 'Cinder locket', plural: 'Cinder lockets', kind: 'charm', rules: { burnPlus: 1 }, about: 'A tin locket with a live coal in it that never goes out.' },
  { id: 'watchersBead', name: 'Watcher’s bead', plural: 'Watcher’s beads', kind: 'charm', rules: { exposePlus: 1 }, about: 'A glass bead with an eye painted in it. It sees where the guard is thin.' },
  { id: 'mothWing', name: 'Moth wing', plural: 'Moth wings', kind: 'charm', rules: { spellHush: 1 }, about: 'A grey wing pressed in horn. Spells cast near it fall softer.' },
  { id: 'ringMail', name: 'Ring mail', kind: 'armor', defense: 2, battleCards: { brace: 3, holdFast: 1, sidestep: 1 }, rules: { guardPlus: 1 }, about: 'Heavy rings on leather; turns teeth and blades.' },
  // The later armour: thorns, light and quick, the heaviest, the wardens' craft, and the lantern's.
  { id: 'hideVest', name: 'Hide vest', plural: 'Hide vests', kind: 'armor', defense: 1, battleCards: { brace: 2, sidestep: 1 }, rules: { thorns: 1 }, about: 'Boar hide with the bristles left on. What bites it gets a mouthful.' },
  { id: 'huntersLeathers', name: 'Hunter’s leathers', plural: 'Hunter’s leathers', kind: 'armor', defense: 1, battleCards: { sidestep: 2, brace: 1, stab: 1 }, about: 'Soft, close-fitting and quiet, with a knife sheathed at the hip.' },
  { id: 'scaleCoat', name: 'Scale coat', plural: 'Scale coats', kind: 'armor', defense: 3, battleCards: { brace: 2, holdFast: 2 }, about: 'Iron scales sewn on in rows, heavy as a wet sack. Nothing gets through it, and nothing gets out of its way.' },
  { id: 'ashenRobe', name: 'Ashen robe', plural: 'Ashen robes', kind: 'armor', defense: 1, battleCards: { brace: 2, veil: 1, attune: 1 }, rules: { startFocus: 1 }, about: 'Grey wool, ash-dyed, the marks of the wardens worked into the cuffs.' },
  { id: 'lanternCoat', name: 'Lantern-bearer’s coat', plural: 'Lantern-bearer’s coats', kind: 'armor', defense: 1, battleCards: { brace: 3, sidestep: 1 }, rules: { guardGlow: 1 }, about: 'Oilcloth, with a hook at the shoulder for the lantern. It keeps the light dry.' },
  // Legendaries (docs/COMBAT_OVERHAUL.md §7): hand-made, never rolled, carrying no affixes. Each changes how a turn goes.
  { id: 'twinWick', name: 'Twin-wick charm', kind: 'charm', legendary: true, rules: { bothHands: 1, blockPlus: 1 }, about: 'Two wicks in one bead of glass. Both burn, and neither for long.' },
  { id: 'stormLantern', name: 'Storm lantern', kind: 'offhand', legendary: true, defense: 2, battleCards: { bash: 1, brace: 1 }, rules: { steadyGlow: 1, guardPlus: 4 }, about: 'Horn panes in a cage of iron. No wind has put it out.' },
  { id: 'gamblersKnuckle', name: 'Gambler’s knuckle', plural: 'Gambler’s knuckles', kind: 'charm', legendary: true, rules: { cardsMore: 1, energy: 1, draw: 1 }, about: 'A knucklebone worn smooth by a thumb. It always lands.' },
  { id: 'knottedCord', name: 'Knotted cord', kind: 'charm', legendary: true, rules: { keepMore: 1, blockPlus: 1 }, about: 'A cord of seven knots, for keeping count of what matters.' },
  { id: 'emberblade', name: 'Emberblade', kind: 'weapon', legendary: true, verb: 'Sear', attack: 3, battleCards: { slash: 1, spark: 2, brand: 1 }, skill: { card: 'fell', glow: 3 }, rules: { spellAttack: 3 }, about: 'A warden’s blade that never cooled. It burns what it touches, and armour is no help.' },
];
for (const d of defs) {
  if (d.battleCards) Object.freeze(d.battleCards);
  if (d.skill) Object.freeze(d.skill);
  Object.freeze(d);
}

/** Items keyed by id. */
export const ITEMS = Object.freeze(Object.fromEntries(defs.map((d) => [d.id, d])));

/** Item ids in display order (materials, consumables, then equipment). */
export const ITEM_IDS = Object.freeze(defs.map((d) => d.id));

/** Consumable ids in button order. */
export const CONSUMABLE_IDS = Object.freeze(defs.filter((d) => d.kind === 'consumable').map((d) => d.id));

// ---------------------------------------------------------------- gear built from parts

/**
 * A piece of gear is its base item and its affixes (data/gearAffixes.js),
 * and its id says both: "shortSword" is a plain short sword,
 * "shortSword+keen:2+warding" one with Keen at level 2 and warding at level
 * 1 (a level of 1 is not written; affixes are in GEAR_AFFIX_IDS order, so
 * a piece has one id). Everything that holds an item id holds these the
 * same way (the pack, a slot, a loot entry, a report, the remains), and
 * `itemDef` gives the piece's own definition: the base's, with
 *  - `id` the piece's id, `base` the base's, `affixes: [{ id, level }]`;
 *  - `name` and `plural` with the affixes' names;
 *  - `attack`, `defense` and `rules` with what the affixes add;
 *  - `rarity`, from how much it carries (gearRarity).
 * Two pieces with the same parts are the same item and stack.
 */
const GEAR_SEP = '+';
const AFFIX_PART = /^([A-Za-z]+)(?::([2-9]))?$/;
const lowerFirst = (s) => s[0].toLowerCase() + s.slice(1);

/**
 * Problem with a piece made of the base item `base` and `affixes` (`[{ id, level }]`), or null. Besides
 * the counts by place: one rider and one link at most, a link only with a rider, and none on a legendary.
 */
export function gearProblem(base, affixes) {
  const b = typeof base === 'string' && Object.hasOwn(ITEMS, base) ? ITEMS[base] : null;
  if (!b || !SLOTS.includes(b.kind)) return `${base} is not gear`;
  if (!Array.isArray(affixes)) return 'affixes must be a list';
  if (b.legendary && affixes.length) return `${base} is legendary: it carries no affixes`;
  if (affixes.length > MAX_AFFIXES) return `a piece carries at most ${MAX_AFFIXES} affixes`;
  const seen = new Set();
  for (const a of affixes) {
    const d = gearAffixDef(a?.id);
    if (!d) return `unknown affix ${a?.id}`;
    if (seen.has(d.id)) return `the affix ${d.id} is there twice`;
    seen.add(d.id);
    if (!d.slots.includes(b.kind)) return `${d.id} does not go on ${b.kind} gear`;
    if (!Number.isInteger(a.level) || a.level < 1 || a.level > d.levels.length) return `${d.id} has no level ${a.level}`;
  }
  const placed = (place) => affixes.filter((a) => GEAR_AFFIXES[a.id].place === place).length;
  if (placed('prefix') > MAX_PREFIXES) return `a piece has at most ${MAX_PREFIXES} prefixes`;
  if (placed('suffix') > MAX_SUFFIXES) return `a piece has at most ${MAX_SUFFIXES} suffix`;
  const kinds = (kind) => affixes.filter((a) => affixKind(a.id) === kind).length;
  if (kinds('rider') > 1) return 'a piece carries one rider at most';
  if (kinds('link') > 1) return 'a piece carries one link at most';
  if (kinds('link') && !kinds('rider')) return 'a link needs a rider';
  return null;
}

/**
 * The id of the piece made of `base` and `affixes`: each an affix id (level
 * 1) or `{ id, level }`, in any order. Throws if they do not make a piece
 * (gearProblem).
 */
export function gearKey(base, affixes = []) {
  const list = affixes.map((a) => (typeof a === 'string' ? { id: a, level: 1 } : { id: a?.id, level: a?.level ?? 1 }));
  const err = gearProblem(base, list);
  if (err) throw new RangeError(err);
  list.sort((x, y) => GEAR_AFFIX_IDS.indexOf(x.id) - GEAR_AFFIX_IDS.indexOf(y.id));
  return [base, ...list.map((a) => (a.level > 1 ? `${a.id}:${a.level}` : a.id))].join(GEAR_SEP);
}

/**
 * How rare a piece is, from what it carries: `{ base, affixes }` (a base item id and `[{ id }]`).
 * Legendary: a legendary base (it carries nothing). Epic: a rider and a link. Rare: a rider.
 * Uncommon: number affixes only. Common: nothing.
 */
export const gearRarity = ({ base, affixes = [] }) => {
  if (ITEMS[base]?.legendary) return 'legendary';
  const has = (kind) => affixes.some((a) => affixKind(a.id) === kind);
  return has('link') ? 'epic' : has('rider') ? 'rare' : affixes.length ? 'uncommon' : 'common';
};

/** The definition of the piece with the id `key`, or null if it is not one (or is not written the one way gearKey writes it). */
function buildGear(key) {
  const [base, ...rest] = key.split(GEAR_SEP);
  const affixes = [];
  for (const part of rest) {
    const m = AFFIX_PART.exec(part);
    if (!m) return null;
    affixes.push({ id: m[1], level: m[2] ? Number(m[2]) : 1 });
  }
  if (affixes.length === 0 || gearProblem(base, affixes) || gearKey(base, affixes) !== key) return null;
  const b = ITEMS[base];
  let attack = b.attack ?? 0;
  let defense = b.defense ?? 0;
  const rules = { ...(b.rules ?? {}) };
  for (const a of affixes) {
    const level = GEAR_AFFIXES[a.id].levels[a.level - 1];
    attack += level.attack ?? 0;
    defense += level.defense ?? 0;
    for (const [k, n] of Object.entries(level.rules ?? {})) rules[k] = (rules[k] ?? 0) + n;
  }
  const names = (place) => affixes.filter((a) => GEAR_AFFIXES[a.id].place === place).map((a) => GEAR_AFFIXES[a.id].name);
  // Only the first word of a name is capitalised: 'Keen serrated short sword'.
  const pre = names('prefix').map((n, i) => (i ? lowerFirst(n) : n)).join(' ');
  const suf = names('suffix').join(' and ');
  const named = (n) => `${pre ? `${pre} ${lowerFirst(n)}` : n}${suf ? ` of ${suf}` : ''}`;
  for (const a of affixes) Object.freeze(a);
  return Object.freeze({
    ...b, id: key, base, affixes: Object.freeze(affixes),
    name: named(b.name), plural: named(b.plural ?? b.name),
    ...(attack ? { attack } : {}), ...(defense ? { defense } : {}),
    ...(Object.keys(rules).length ? { rules: Object.freeze(rules) } : {}),
    rarity: gearRarity({ base, affixes }),
  });
}

const builtGear = new Map();

/** The item with `id`, or null: one of ITEMS, or a piece of gear built from a base and affixes. */
export const itemDef = (id) => {
  if (typeof id !== 'string') return null;
  if (Object.hasOwn(ITEMS, id)) return ITEMS[id];
  if (!id.includes(GEAR_SEP)) return null;
  if (builtGear.has(id)) return builtGear.get(id);
  const def = buildGear(id);
  if (def) builtGear.set(id, def);
  return def;
};

/** How rare a piece of gear is (`common` for a plain one), or null for what is not gear. */
export const rarityOf = (id) => { const d = itemDef(id); return !d || !SLOTS.includes(d.kind) ? null : d.rarity ?? gearRarity({ base: d.id }); };

/** The legendary pieces, in ITEM order (never rolled: data/gearLoot.js `{ legendary: true }`). */
export const LEGENDARY_IDS = Object.freeze(defs.filter((d) => d.legendary).map((d) => d.id));

/** The base item's id of any item id (its own, unless it is a piece with affixes). */
export const baseOf = (id) => itemDef(id)?.base ?? id;

/** Item ids in display order: ITEM order by base, a plain piece before its affixed ones. */
export function sortItems(ids) {
  const at = (id) => ITEM_IDS.indexOf(baseOf(id));
  return [...ids].sort((a, b) => at(a) - at(b) || (a < b ? -1 : a > b ? 1 : 0));
}

/** The equipment slot an item goes in, or null if it cannot be worn. */
export const slotOf = (id) => {
  const d = itemDef(id);
  return d && SLOTS.includes(d.kind) ? d.kind : null;
};

/** What a plain attack is called with no weapon in hand. */
export const UNARMED_VERB = 'Punch';

/** What a plain attack with weapon `id` is called (a piece with affixes as its base): UNARMED_VERB for none, or for what is no weapon. */
export const attackVerbOf = (id) => {
  const d = itemDef(id);
  return d?.kind === 'weapon' ? d.verb : UNARMED_VERB;
};

/** The skill of weapon `id` (a piece with affixes as its base): `{ card, glow }`, or null for bare hands, or for what is no weapon. */
export const skillOf = (id) => {
  const d = itemDef(id);
  return d?.kind === 'weapon' ? d.skill ?? null : null;
};

/**
 * Loot tables (POI finds, enemy rewards) are lists of `[weight, entry]`.
 * An entry is one of (G12):
 *  - items, `{ item: count }`;
 *  - a charged battle card at full charges, `{ card: id }` (data/battleCards.js);
 *    a table may only hold cards up to its own tier (`maxCardTier`);
 *  - a blueprint, `{ blueprint: true }`: teaches a recipe not yet known, from
 *    the table's tier and below (systems/blueprints.js), or nothing if every
 *    one is known. Only find tables may hold them;
 *  - a piece of gear rolled for a tier, `{ gear: tier }`, alone or with items
 *    (`{ gear: 'deep', healingPotion: 1 }`): data/gearLoot.js resolveGear
 *    rolls it when the entry is picked, and a table may only roll gear up
 *    to its own tier (`maxGearTier`, `maxCardTier` if not given);
 *  - a legendary piece, `{ legendary: true }`, alone or with items: resolveGear
 *    picks which (data/gearLoot.js; the stair warden's).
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
export function validateLootTable(table, label, { maxCardTier = 1, maxGearTier = maxCardTier, blueprints = false } = {}) {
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
      if (id === 'legendary') {
        if (n !== true) problems.push(`${label}: legendary must be true`);
        continue;
      }
      if (id === 'gear') {
        const at = TIERS.findIndex((t) => t.id === n);
        if (at < 0) problems.push(`${label}: gear must name a tier`);
        else if (at + 1 > maxGearTier) problems.push(`${label}: gear of the ${n} tier is above this table's tier ${maxGearTier}`);
        continue;
      }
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
      if (d.carry !== undefined && !posInt(d.carry)) problems.push(`${d.id}: carry must be an integer >= 1`);
      if (d.fieldOnly !== undefined && typeof d.fieldOnly !== 'boolean') problems.push(`${d.id}: fieldOnly must be true or false`);
      break;
    case 'weapon':
      if (typeof d.verb !== 'string' || !d.verb) problems.push(`${d.id}: missing verb`);
      if (!posInt(d.attack)) problems.push(`${d.id}: attack must be an integer >= 1`);
      problems.push(...validateSkill(d));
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
  if (d.legendary !== undefined && (d.legendary !== true || !SLOTS.includes(d.kind) || !d.rules)) problems.push(`${d.id}: legendary is true, on gear with rules`);
  if (d.rules !== undefined) {
    if (!SLOTS.includes(d.kind)) problems.push(`${d.id}: only gear has rules`);
    else problems.push(...gearRulesProblems(d.rules, d.id));
  }
  if (!d.base && typeof d.id === 'string' && !/^[A-Za-z]+$/.test(d.id)) problems.push(`${d.id}: an item id must be letters only`);
  return problems;
}
