/**
 * Relics (W04; design: docs/EXPLORATION_REWORK.md §7.2): carried finds that
 * bend the rules, most with a catch. Gameplay data only; what each rule
 * does is in systems/relics.js and the systems it touches, and the words
 * on screen are in ui/relicText.js.
 *
 * A relic has an `id`, a `name`, an `upside` and a `catch` (one line each,
 * as the player reads them), and `rules`: what it changes while slotted
 * (RELIC_RULES). A relic in the pack but not slotted does nothing.
 * `guardian: true`: it is a guardian's own (data/events/pass.js): no pick
 * offers it until its pass has been opened in this world
 * (systems/relics.js relicsNotCarried).
 *
 * W04 adds the four relics whose upside and catch both work before the
 * Wake (W06) and anomalies (W11) exist: Hollow Coin, Weeping Stone,
 * Thornknot and Ember Tooth. W10 adds the Iron Seed and the Still
 * Hourglass (with the Hound), and W11 the Glass Moth (with anomalies).
 */

/** How many relics can be slotted at once (§7.2: 2 to start; research raises it, W13). */
export const RELIC_SLOTS = 2;

/**
 * The rules a battle is fought under (systems/battle.js), with what each is
 * when no relic sets it. Every one is a relic rule of the same name
 * (systems/battleFlow.js battleRulesOf reads them from the relics slotted):
 *  - `noFlee`: neither Flee nor a fleeing card can be played;
 *  - `thorns: n`: an enemy that strikes you takes n damage;
 *  - `halfHeal: [itemId]`: those items heal half (rounded up);
 *  - `energy: n`: n more energy each turn; `slowStart: n`: n less on the
 *    first turn of a fight;
 *  - `draw: n`: n more cards each turn; `drawLess: n`: n fewer;
 *  - `twinStrike`: the first card that strikes each turn strikes twice (a spell is not a strike: it is passed by);
 *  - `keepBlock`: block isn't lost at the start of your turn;
 *  - `enemyDamage: n`: every enemy blow deals n more;
 *  - `bleedPlus: n`: Bleed you apply is n higher; `startBleed: n`: you
 *    start each fight with Bleed n;
 *  - `exposePlus: n`: a card that strikes an Exposed enemy deals n more still;
 *    `blockLess: n`: your block cards and Guard give n less (at least 1);
 *  - `startWard: n`: you start each fight with Ward n;
 *  - `firstQuick: n`: your first n cards each fight don't count towards
 *    the cards you may play in a turn (quick cards are not among them);
 *    `startFocus: n`: you start each fight with Focus n; `blockPlus: n`:
 *    your block cards and Guard give n more; `guardPlus: n`: Guard alone
 *    gives n more (gear sets it).
 * The gear worn adds to the number rules it may change (data/gearAffixes.js
 * GEAR_RULES).
 */
export const BATTLE_RULE_DEFAULTS = Object.freeze({
  noFlee: false, thorns: 0, halfHeal: Object.freeze([]),
  energy: 0, slowStart: 0, draw: 0, drawLess: 0, twinStrike: false, keepBlock: false,
  enemyDamage: 0, bleedPlus: 0, startBleed: 0, exposePlus: 0, blockLess: 0, startWard: 0,
  firstQuick: 0, startFocus: 0, blockPlus: 0, guardPlus: 0,
  burnPlus: 0, spellHush: 0, followUpDraw: 0,
  // Gear's riders, links and legendaries (data/gearAffixes.js ONCE_RULES; systems/battle.js). No relic gives them.
  attackBleed: 0, attackBurn: 0, attackExpose: 0, attackReach: 0, attackStagger: 0, guardFirst: 0, guardWard: 0, guardGlow: 0, glowStart: 0, skillKillGlow: 0,
  guardSpend: 0, attackSpend: 0, skillWard: 0, guardCharge: 0, skillCheap: 0, skillEdge: 0, skillDraw: 0,
  guardFree: 0, attackEdge: 0, secondGlow: 0, skillBrace: 0, skillWick: 0, guardParry: 0, secondEdge: 0, guardSpare: 0,
  bothHands: 0, steadyGlow: 0, cardsMore: 0, keepMore: 0, spellAttack: 0,
  // The terms of a fight inside (data/battleModifiers.js): only the foremost enemy acts; loud cards are louder. No relic or gear gives them.
  heldBack: 0, loudMore: 0,
});

/**
 * What a relic's rules may say, and where each applies:
 *  - `pickExtra: n`: each reward pick shows n more choices (systems/rewards.js);
 *  - `firstBattleExtraEnemy: true`: the first battle of each expedition
 *    starts with one more enemy (systems/battleFlow.js);
 *  - `healAfterBattle: n`: heal n after each battle won or fled;
 *  - `noFlee: true`: battles can't be fled (neither from the edge nor by a card);
 *  - `thorns: n`: an enemy that strikes you takes n damage (systems/battle.js);
 *  - `halfHeal: [itemId]`: those items heal half (rounded up), in battle or out;
 *  - `extraCharge: n`: a charged card has n more charges than a new one
 *    has: found, crafted, requisitioned, and made up at home (systems/pouch.js
 *    fullChargesOf);
 *  - `hurtAfterBattle: n`: lose n health after each battle won or fled
 *    (never below 1);
 *  - `maxHealth: n` (W10): n more maximum health while slotted
 *    (systems/relics.js slotRelic, systems/expedition.js);
 *  - `startWake: n` (W10): each expedition starts at Wake n (or higher);
 *  - `siteNoWake: true` (W10): opening a site adds no Wake (systems/wake.js);
 *  - `houndAt: n` (W10): the Hound comes at Wake n instead of HOUND.at
 *    (systems/hound.js);
 *  - `showAnomalies: true` (W11): every anomaly field shows its hexes
 *    (systems/anomalies.js knownAnomalyAt);
 *  - `wakePerLeg: n` (W11): each travel leg adds n Wake (systems/travelEvents.js).
 * Which rules are the upside and which the catch is in `catchRules`: the
 * catch is unknown ("???") until one of those rules first applies, or the
 * relic is studied (W13).
 */
export const RELIC_RULES = Object.freeze([
  'pickExtra', 'firstBattleExtraEnemy', 'healAfterBattle', 'noFlee', 'thorns', 'halfHeal', 'extraCharge', 'hurtAfterBattle',
  'maxHealth', 'startWake', 'siteNoWake', 'houndAt', 'showAnomalies', 'wakePerLeg',
  ...Object.keys(BATTLE_RULE_DEFAULTS).filter((k) => !['noFlee', 'thorns', 'halfHeal'].includes(k)), 'battleWake',
]);

/** The rules that are flags (true when set); the rest are numbers, except `halfHeal`. */
export const RELIC_FLAGS = Object.freeze(['firstBattleExtraEnemy', 'noFlee', 'siteNoWake', 'showAnomalies', 'twinStrike', 'keepBlock']);

const defs = [
  {
    id: 'hollowCoin',
    name: 'Hollow Coin',
    about: 'A coin with nothing inside, that rattles anyway.',
    upside: 'Every find offers one more choice.',
    catch: 'The first fight of each expedition brings one more enemy.',
    rules: { pickExtra: 1, firstBattleExtraEnemy: true },
    catchRules: ['firstBattleExtraEnemy'],
  },
  {
    id: 'weepingStone',
    name: 'Weeping Stone',
    about: 'A smooth grey stone, always damp.',
    upside: 'Heal 2 after each fight.',
    catch: 'You can’t flee from a fight.',
    rules: { healAfterBattle: 2, noFlee: true },
    catchRules: ['noFlee'],
  },
  {
    id: 'thornknot',
    name: 'Thornknot',
    about: 'A fist of briar, tied tight. It pricks whoever holds it.',
    upside: 'Enemies that strike you take 1 damage.',
    catch: 'Healing potions heal you half as much.',
    rules: { thorns: 1, halfHeal: ['healingPotion'] },
    catchRules: ['halfHeal'],
  },
  {
    id: 'emberTooth',
    name: 'Ember Tooth',
    about: 'A fang that is warm to the touch.',
    upside: 'Charged cards in your pouch have 1 more use.',
    catch: 'Lose 1 health after each fight.',
    rules: { extraCharge: 1, hurtAfterBattle: 1 },
    catchRules: ['hurtAfterBattle'],
  },
  {
    // W10. Its catch shows when an expedition starts with it slotted.
    id: 'ironSeed',
    name: 'Iron Seed',
    about: 'A seed of black iron, heavier than it should be. Something in it is growing.',
    upside: '6 more maximum health.',
    catch: 'Each expedition starts at Wake 15.',
    rules: { maxHealth: 6, startWake: 15 },
    catchRules: ['startWake'],
  },
  {
    // W10. Its catch shows when the Hound comes early.
    id: 'stillHourglass',
    name: 'Still Hourglass',
    about: 'An hourglass whose sand doesn’t fall, whichever way up you hold it.',
    upside: 'Opening a site adds no Wake.',
    catch: 'The Hound comes at Wake 80, not 100.',
    rules: { siteNoWake: true, houndAt: 80 },
    catchRules: ['houndAt'],
  },
  {
    // W11. Its catch shows on the first leg of travel with it slotted.
    id: 'glassMoth',
    name: 'Glass Moth',
    about: 'A moth of clear glass that flutters when nothing moves it.',
    upside: 'Anomaly fields show their exact hexes.',
    catch: 'Every leg of travel adds 1 Wake.',
    rules: { showAnomalies: true, wakePerLeg: 1 },
    catchRules: ['wakePerLeg'],
  },
  // The combat rework: relics that shape a deck. Their catches show when a fight starts with them slotted
  // (the Crow Feather's when it ends).
  {
    id: 'twinFang',
    name: 'Twin Fang',
    about: 'Two teeth grown from one root. They never quite stop clicking.',
    upside: 'Your first striking card each turn strikes twice. Spells and the Attack button do not count.',
    catch: 'You draw 1 fewer card each turn.',
    rules: { twinStrike: true, drawLess: 1 },
    catchRules: ['drawLess'],
  },
  {
    id: 'coalHeart',
    name: 'Coal Heart',
    about: 'A lump of something black that beats, slowly, when you run.',
    upside: '1 more energy each turn.',
    catch: 'Every enemy blow deals 1 more damage.',
    rules: { energy: 1, enemyDamage: 1 },
    catchRules: ['enemyDamage'],
  },
  {
    id: 'redThread',
    name: 'Red Thread',
    about: 'A thread that is always wet, and stains whatever it is wound round.',
    upside: 'Bleed you cause is 2 higher.',
    catch: 'You start each fight with Bleed 3.',
    rules: { bleedPlus: 2, startBleed: 3 },
    catchRules: ['startBleed'],
  },
  {
    id: 'standingStone',
    name: 'Standing Stone',
    about: 'A finger of grey stone that is very hard to knock over.',
    upside: 'Your block isn’t lost between turns.',
    catch: '1 less energy on the first turn of each fight.',
    rules: { keepBlock: true, slowStart: 1 },
    catchRules: ['slowStart'],
  },
  {
    id: 'crowFeather',
    name: 'Crow Feather',
    about: 'Black, glossy, and never where you left it.',
    upside: 'You draw 1 more card each turn.',
    catch: 'Each fight adds 2 more Wake.',
    rules: { draw: 1, battleWake: 2 },
    catchRules: ['battleWake'],
  },
  {
    id: 'whettedShard',
    name: 'Whetted Shard',
    about: 'A sliver of something that was never a blade, and cuts anyway.',
    upside: 'Blows on an Exposed enemy deal 2 more damage.',
    catch: 'Your block cards give 1 less block.',
    rules: { exposePlus: 2, blockLess: 1 },
    catchRules: ['blockLess'],
  },
  {
    id: 'cinderGlass',
    name: 'Cinder Glass',
    about: 'A lens of blackened glass, still hot at the rim.',
    upside: 'Burn you apply is 2 higher.',
    catch: 'You start each fight with Bleed 2.',
    rules: { burnPlus: 2, startBleed: 2 },
    catchRules: ['startBleed'],
  },
  {
    id: 'hushBell',
    name: 'Hush Bell',
    about: 'A small copper bell whose clapper is wrapped in wool.',
    upside: 'Start each fight with Focus 2, and spells wake the land 1 less.',
    catch: 'Your block cards give 1 less block.',
    rules: { startFocus: 2, spellHush: 1, blockLess: 1 },
    catchRules: ['blockLess'],
  },
  {
    id: 'windVane',
    name: 'Wind Vane',
    about: 'A thin tin arrow that turns before the breeze arrives.',
    upside: 'Your first card each fight doesn’t count towards the two a turn, and your first follow-up each turn draws a card.',
    catch: 'Each fight adds 2 more Wake.',
    rules: { firstQuick: 1, followUpDraw: 1, battleWake: 2 },
    catchRules: ['battleWake'],
  },
  {
    // The Stair-warden's own (data/events/pass.js). Its catch shows when an expedition starts with it slotted.
    id: 'wardensSeal',
    name: 'Warden’s Seal',
    about: 'A disc of green bronze from the Stair-warden’s mail. The air in front of it has an edge.',
    upside: 'You start each fight with Ward 8.',
    catch: 'Each expedition starts at Wake 10.',
    rules: { startWard: 8, startWake: 10 },
    catchRules: ['startWake'],
    guardian: true,
  },
];

for (const d of defs) {
  for (const v of Object.values(d.rules)) if (Array.isArray(v)) Object.freeze(v);
  Object.freeze(d.rules);
  Object.freeze(d.catchRules);
  Object.freeze(d);
}

/** Relics keyed by id. */
export const RELICS = Object.freeze(Object.fromEntries(defs.map((d) => [d.id, d])));

/** Relic ids in a stable order (the order reward picks draw them in). */
export const RELIC_IDS = Object.freeze(defs.map((d) => d.id));

/** The relic with `id`, or null (own properties only). */
export const relicDef = (id) => (typeof id === 'string' && Object.hasOwn(RELICS, id) ? RELICS[id] : null);

/** The most extra charges any relic gives a found card (systems/pouch.js uses it to bound saved charges). */
export const MAX_EXTRA_CHARGE = Math.max(0, ...defs.map((d) => d.rules.extraCharge ?? 0));

/** Problems with a relic definition (empty if valid). */
export function validateRelic(d) {
  const problems = [];
  const isText = (v) => typeof v === 'string' && v.trim().length > 0;
  if (!isText(d.id)) problems.push('missing id');
  for (const k of ['name', 'about', 'upside', 'catch']) if (!isText(d[k])) problems.push(`${d.id}: missing ${k}`);
  if (!d.rules || typeof d.rules !== 'object' || Object.keys(d.rules).length === 0) problems.push(`${d.id}: rules must name at least one rule`);
  else {
    for (const [k, v] of Object.entries(d.rules)) {
      if (!RELIC_RULES.includes(k)) problems.push(`${d.id}: unknown rule ${k}`);
      else if (k === 'halfHeal') { if (!Array.isArray(v) || v.length === 0) problems.push(`${d.id}: halfHeal must list items`); }
      else if (RELIC_FLAGS.includes(k)) { if (v !== true) problems.push(`${d.id}: ${k} must be true`); }
      else if (!Number.isInteger(v) || v < 1) problems.push(`${d.id}: ${k} must be an integer >= 1`);
    }
  }
  if (!Array.isArray(d.catchRules) || d.catchRules.length === 0) problems.push(`${d.id}: catchRules must name the catch`);
  else for (const k of d.catchRules) if (!d.rules || !Object.hasOwn(d.rules, k)) problems.push(`${d.id}: catch rule ${k} is not one of its rules`);
  return problems;
}
