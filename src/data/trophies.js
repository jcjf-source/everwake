/**
 * What a country's lord (data/countries.js `lord`) leaves the one who beat
 * it: a trophy, kept for good, through every death. Data, and the pure
 * functions that turn the trophies held into what they do; they are won in
 * systems/lords.js and saved as `game.progress.trophies` (the lords' types,
 * in the order they fell).
 *
 *  - `name`, `about`: the trophy, and what it does in words;
 *  - `effects`: added to the upgrades' own effects (data/upgrades.js
 *    NO_EFFECTS: maxHealth, sight, stealth, gather, pouch, stride, pace);
 *  - `stats`: added to the wanderer's attack, defense or focus
 *    (systems/combat.js playerStats).
 *
 * A trophy works from the moment it is won: it is the one thing that makes
 * the wanderer stronger for good out in the land and not at the sanctuary.
 */

const trophy = (name, about, { effects = {}, stats = {} }) => Object.freeze({ name, about, effects: Object.freeze(effects), stats: Object.freeze(stats) });

/** By the lord's enemy type. */
export const TROPHIES = Object.freeze({
  greymane: trophy('Greymane’s Pelt', 'Creatures notice you from one hex closer.', { effects: { stealth: 1 } }),
  redHart: trophy('The Burning Tine', 'New ground stirs the land a fifth less.', { effects: { stride: 20 } }),
  oldSallow: trophy('Sallow’s Heartwood', '+6 maximum health.', { effects: { maxHealth: 6 } }),
  barrowKing: trophy('The King’s Ring', 'One more charged card in the pouch.', { effects: { pouch: 1 } }),
  kilnheart: trophy('The Last Coal', '+1 attack.', { stats: { attack: 1 } }),
  oldWinter: trophy('Winter’s Claw', '+1 defence.', { stats: { defense: 1 } }),
  paleMoth: trophy('A Pale Wing', '+1 focus.', { stats: { focus: 1 } }),
});

/** Insight for beating a lord, banked at once, by the distance tier of its country. */
export const LORD_INSIGHT = Object.freeze({ inner: 40, mid: 80, deep: 120 });

/** How much less (percent) a step stirs the land in a country whose lord has fallen. */
export const CALM = 25;

/**
 * The one trophy no country's lord leaves. A save records it apart from theirs (`progress.reach`), and every build
 * gives it the same effect, so that a fight saved in one loads in another. Its words and picture come with
 * `describeTrophy`; until then it has none, and the Pack doesn't list it.
 */
const others = { blackScale: trophy('', '', { stats: { defense: 1 } }) };
export const describeTrophy = (id, words) => (others[id] = Object.freeze({ ...others[id], ...words }));
export const trophyDef = (id) => TROPHIES[id] ?? others[id];

/** Every trophy a character holds: the lords' (`progress.trophies`), then that one. */
export const heldTrophies = (progress) => [...(progress?.trophies ?? []), ...(progress?.reach?.leviathan === true ? ['blackScale'] : [])];

const sum = (held, of) => {
  const out = {};
  for (const id of held ?? []) for (const [k, n] of Object.entries(trophyDef(id)?.[of] ?? {})) out[k] = (out[k] ?? 0) + n;
  return out;
};

/** What the trophies `held` add to the upgrades' effects: `{ effect: n }`. */
export const trophyEffects = (held) => sum(held, 'effects');

/** What the trophies `held` add to attack, defense and focus: `{ stat: n }`. */
export const trophyStats = (held) => sum(held, 'stats');
