/**
 * Elite enemies and champions. Gameplay data only: which enemies are which
 * is decided in systems/bands.js (`eliteOf`), what an affix does in a fight
 * in systems/battle.js, and a rallying one's company in
 * systems/battleFlow.js.
 *
 * An **elite** is an ordinary enemy with more health, one **affix** and a
 * better reward. A **champion** is rarer and stronger: far more health,
 * two affixes and a better reward still. Which enemies are which is part
 * of the world, like what a chest holds: a hash of the seed and the
 * enemy's home, so the same wolf is elite every expedition. Only enemies
 * the world places can be either: never the Wake's extra spawns, a scene's
 * enemies or the Hound.
 *
 * A rank (RANKS.elite, RANKS.champion):
 *  - `affixes`: how many it carries (which says what rank an enemy is);
 *  - `health`: its maximum health is its usual one times this;
 *  - `chance`: the share of placed enemies of this rank, by distance tier
 *    (inner, mid, deep). Champions are rolled first; there are none in the
 *    Inner Wilds;
 *  - `gear`: the piece of gear one leaves as well as its loot, rolled for
 *    `tier` with at least `atLeast` affixes and at least the `grade` (a
 *    rider for an elite, a link for a champion), or with `legendary`, a
 *    legendary piece one time in LEGENDARY_ODDS (data/gearLoot.js,
 *    world/enemyPlacement.js rollEliteGear);
 *  - `reward`: the plainest rarity the technique offered after beating one
 *    can be (data/battleCards.js RARITIES).
 * `ELITE_FROM`: neither lives nearer the sanctuary than this many hexes.
 * `KEPT_APART`: pairs of affixes a champion never carries together
 * nearer than tier `from` (0 inner, 1 mid, 2 deep): an enraged and
 * vengeful bear in the Mid Wilds was out of reach of any deck found there
 * (tools/sim/battles.mjs).
 *
 * An affix changes what the fight asks for:
 *  - **enraged** (`rage`, `most`): its attack grows by this much after each
 *    of its turns, up to `most` in all. A slow fight is a lost one;
 *  - **warded** (`block`): it starts the fight with this much block and
 *    takes it up again after each of its turns. Break it, or go round it;
 *  - **vengeful** (`share`): every card or Strike that strikes it and leaves
 *    it standing is answered at once, with this share of its attack
 *    (rounded up), whatever it shows. Block first, or strike with Reach or a spell;
 *  - **wakeful**: it can't be put to sleep or Staggered. No stalling;
 *  - **hushed** (`noise`): while it stands, a loud card is this many times
 *    as loud. Magic is paid for on the map;
 *  - **shrouded** (`from`, `chance`): a spell does half as much against it
 *    (rounded up, on each hit; Burn still takes hold). Steel is not dulled.
 *    It is rolled apart from the rest (systems/bands.js eliteOf): in tier
 *    `from` and beyond, this share of elites carry it in place of the affix
 *    they would have had (a champion, of its second), so the affixes a
 *    world gave before there was a shroud are otherwise as they were;
 *  - **rallying** (`pack`, `lone`, `health`): this many more of its kind
 *    join the fight as it begins, already hurt, with this share of their
 *    health. Strike them all. Only creatures that run in company rally:
 *    one of `lone` health or more (a boar, a bear, a husk) never does, and
 *    carries the next affix instead (systems/bands.js eliteOf).
 * An enraged or warded affix is idle while its enemy sleeps, and a
 * vengeful one answers nothing.
 */

export const ELITE_FROM = 12;

export const KEPT_APART = Object.freeze([Object.freeze({ affixes: Object.freeze(['enraged', 'vengeful']), from: 2 })]);

/** May a champion in tier `tier` (0 inner, 1 mid, 2 deep) carry affixes `a` and `b` together? */
export const together = (a, b, tier) => !KEPT_APART.some((k) => tier < k.from && k.affixes.includes(a) && k.affixes.includes(b) && a !== b);

export const RANKS = Object.freeze({
  elite: Object.freeze({ id: 'elite', name: 'Elite', affixes: 1, health: 1.4, chance: Object.freeze([0.15, 0.18, 0.24]), reward: 'rare', gear: Object.freeze({ tier: 'mid', atLeast: 1, grade: 'rider' }) }),
  champion: Object.freeze({ id: 'champion', name: 'Champion', affixes: 2, health: 1.6, chance: Object.freeze([0, 0.03, 0.06]), reward: 'epic', gear: Object.freeze({ tier: 'deep', atLeast: 2, grade: 'link', legendary: true }) }),
});

/** An elite's numbers (RANKS.elite). */
export const ELITE = RANKS.elite;
/** A champion's numbers (RANKS.champion). */
export const CHAMPION = RANKS.champion;

const defs = [
  { id: 'enraged', name: 'Enraged', about: 'Its attack grows by 1 after each of its turns, up to 5 more.', rage: 1, most: 5 },
  { id: 'warded', name: 'Warded', about: 'It takes up 5 block after each of its turns.', block: 5 },
  { id: 'vengeful', name: 'Vengeful', about: 'It answers every strike on it, at half strength, whatever it shows.', share: 0.5 },
  { id: 'wakeful', name: 'Wakeful', about: 'It can’t be put to sleep or Staggered.' },
  { id: 'hushed', name: 'Hushed', about: 'While it stands, your loud cards are twice as loud.', noise: 2 },
  { id: 'rallying', name: 'Rallying', about: 'More of its kind, already hurt, join the fight as it begins.', pack: 2, lone: 56, health: 0.5 },
  { id: 'shrouded', name: 'Shrouded', about: 'Spells do half as much against it.', from: 1, chance: 0.15 },
];

/** Affixes keyed by id. */
export const AFFIXES = Object.freeze(Object.fromEntries(defs.map((d) => [d.id, Object.freeze(d)])));

/** Affix ids in a stable order. */
export const AFFIX_IDS = Object.freeze(defs.map((d) => d.id));

/** The affix with `id`, or null (own properties only). */
export const affixDef = (id) => (typeof id === 'string' && Object.hasOwn(AFFIXES, id) ? AFFIXES[id] : null);

/** The rank of an enemy carrying `affixes` (a list, or null): RANKS.elite, RANKS.champion, or null for a plain one. */
export const rankOf = (affixes) => (!affixes?.length ? null : affixes.length >= CHAMPION.affixes ? CHAMPION : ELITE);

/** Problem with a list of affixes, or null: none, one or two known affixes, each once. */
export function affixesProblem(list) {
  if (!Array.isArray(list) || list.length > CHAMPION.affixes) return 'affixes must be a list of at most two';
  if (list.some((id) => !affixDef(id)) || new Set(list).size !== list.length) return 'an unknown affix, or one twice';
  return null;
}

/** The maximum health of an enemy carrying `affixes`, from its usual one. */
export const rankedHealth = (health, affixes) => Math.round(health * (rankOf(affixes)?.health ?? 1));

/** The plainest rarity the technique for beating an enemy carrying `affixes` can be, or null for a plain one. */
export const rewardOf = (affixes) => rankOf(affixes)?.reward ?? null;
