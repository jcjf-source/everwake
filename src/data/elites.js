/**
 * Elite enemies. Gameplay data only: which enemies are elite is decided in
 * systems/bands.js (`eliteOf`), what an affix does in a fight in
 * systems/battle.js.
 *
 * An **elite** is an ordinary enemy with more health, one **affix** and a
 * better reward. Which enemies are elite is part of the world, like what a
 * chest holds: a hash of the seed and the enemy's home, so the same wolf is
 * elite every expedition. Only enemies the world places can be elite: never
 * the Wake's extra spawns, a scene's enemies or the Hound.
 *
 *  - `health`: an elite's maximum health is its usual one times this;
 *  - `from`: none lives nearer the sanctuary than this many hexes;
 *  - `chance`: the share of placed enemies that are elite, by distance tier
 *    (inner, mid, deep);
 *  - `reward`: the plainest rarity the technique offered after beating one
 *    can be (data/battleCards.js RARITIES).
 *
 * An affix changes what the fight asks for:
 *  - **enraged** (`rage`): its attack grows by this much after each of its
 *    turns. A slow fight is a lost one;
 *  - **warded** (`block`): it starts the fight with this much block and
 *    takes it up again after each of its turns. Break it, or go round it;
 *  - **vengeful** (`less`): every card or Strike that strikes it and leaves
 *    it standing is answered at once, with its attack less this much,
 *    whatever it shows. Block first, or strike with Reach or a spell.
 * An affix is idle while its enemy sleeps.
 */

export const ELITE = Object.freeze({
  health: 1.5,
  from: 12,
  chance: Object.freeze([0.15, 0.18, 0.24]),
  reward: 'rare',
});

const defs = [
  { id: 'enraged', name: 'Enraged', about: 'Its attack grows by 1 after each of its turns.', rage: 1 },
  { id: 'warded', name: 'Warded', about: 'It takes up 5 block after each of its turns.', block: 5 },
  { id: 'vengeful', name: 'Vengeful', about: 'It answers every card that strikes it, whatever it shows.', less: 4 },
];

/** Affixes keyed by id. */
export const AFFIXES = Object.freeze(Object.fromEntries(defs.map((d) => [d.id, Object.freeze(d)])));

/** Affix ids in a stable order. */
export const AFFIX_IDS = Object.freeze(defs.map((d) => d.id));

/** The affix with `id`, or null (own properties only). */
export const affixDef = (id) => (typeof id === 'string' && Object.hasOwn(AFFIXES, id) ? AFFIXES[id] : null);

/** An elite's maximum health, from its usual one. */
export const eliteHealth = (health) => Math.round(health * ELITE.health);
