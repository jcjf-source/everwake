/**
 * Relics (W04; design: docs/EXPLORATION_REWORK.md §7.2): carried finds that
 * bend the rules, most with a catch. Gameplay data only; what each rule
 * does is in systems/relics.js and the systems it touches, and the words
 * on screen are in ui/relicText.js.
 *
 * A relic has an `id`, a `name`, an `upside` and a `catch` (one line each,
 * as the player reads them), and `rules`: what it changes while slotted
 * (RELIC_RULES). A relic in the pack but not slotted does nothing.
 *
 * W04 adds the four relics whose upside and catch both work before the
 * Wake (W06) and anomalies (W11) exist: Hollow Coin, Weeping Stone,
 * Thornknot and Ember Tooth. W10 adds the Iron Seed and the Still
 * Hourglass (with the Hound), and W11 the Glass Moth (with anomalies).
 */

/** How many relics can be slotted at once (§7.2: 2 to start; research raises it, W13). */
export const RELIC_SLOTS = 2;

/**
 * What a relic's rules may say, and where each applies:
 *  - `pickExtra: n`: each reward pick shows n more choices (systems/rewards.js);
 *  - `firstBattleExtraEnemy: true`: the first battle of each expedition
 *    starts with one more enemy (systems/battleFlow.js);
 *  - `healAfterBattle: n`: heal n after each battle won or fled;
 *  - `noFlee: true`: battles can't be fled (neither from the edge nor by a card);
 *  - `thorns: n`: an enemy that strikes you takes n damage (systems/battle.js);
 *  - `halfHeal: [itemId]`: those items heal half (rounded up), in battle or out;
 *  - `extraCharge: n`: a charged card found comes with n more charges than
 *    a new one has (systems/pouch.js);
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
]);

/** The rules that are flags (true when set); the rest are numbers, except `halfHeal`. */
export const RELIC_FLAGS = Object.freeze(['firstBattleExtraEnemy', 'noFlee', 'siteNoWake', 'showAnomalies']);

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
    catch: 'Herbs and healing potions heal you half as much.',
    rules: { thorns: 1, halfHeal: ['herbs', 'healingPotion'] },
    catchRules: ['halfHeal'],
  },
  {
    id: 'emberTooth',
    name: 'Ember Tooth',
    about: 'A fang that is warm to the touch.',
    upside: 'Charged cards you find have 1 more use.',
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
