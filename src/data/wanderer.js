/**
 * Who the wanderer is: what they look like and what they bring with them.
 * Gameplay data only: the rules are in src/systems/wanderer.js, the
 * pictures in src/render/wandererLook.js.
 *
 * The choice is kept for good (`game.progress.wanderer`) and made before
 * setting out: on a new world's first morning, and at the sanctuary
 * between expeditions.
 *
 *  - **Cloaks** and **lanterns** are looks only: `rgb` is the colour drawn,
 *    a lantern's `light` the colour of the light it throws on the ground.
 *  - **Backgrounds** are innate gifts, one at a time, taken on at setting
 *    out and kept for the whole expedition. Each gives some of:
 *    `maxHealth: n`, `attack: n`, `defense: n`, `focus: n` (spells deal n
 *    more: systems/combat.js playerStats) and `sight: n` (hexes seen further).
 *    They are small and of a size, so the choice is how you like to play,
 *    not which is best: Focus counts only for spells, so it gives more.
 */

export const CLOAKS = Object.freeze([
  { id: 'moss', name: 'Moss', rgb: [52, 66, 60] },
  { id: 'slate', name: 'Slate', rgb: [62, 66, 78] },
  { id: 'russet', name: 'Russet', rgb: [112, 60, 40] },
  { id: 'dusk', name: 'Dusk', rgb: [58, 54, 94] },
  { id: 'oxblood', name: 'Oxblood', rgb: [96, 36, 42] },
  { id: 'ochre', name: 'Ochre', rgb: [134, 102, 48] },
].map(Object.freeze));

export const LANTERNS = Object.freeze([
  { id: 'amber', name: 'Amber', rgb: [252, 214, 130], light: 0xffc27a },
  { id: 'moon', name: 'Moonlight', rgb: [214, 228, 246], light: 0xcfe0ff },
  { id: 'wisp', name: 'Wisp', rgb: [170, 238, 196], light: 0x9cf0c0 },
  { id: 'ember', name: 'Ember', rgb: [255, 150, 104], light: 0xff8a5c },
].map(Object.freeze));

export const BACKGROUNDS = Object.freeze([
  { id: 'hardy', name: 'Hardy', gift: { maxHealth: 4 }, rules: { healAfterBattle: 1 }, about: 'Raised on the high fells. 4 more maximum health, and recover 1 health after every fight.' },
  { id: 'hunter', name: 'Hunter', gift: { attack: 1 }, rules: { bleedPlus: 1 }, about: 'Knows where to put the knife. Your strikes deal 1 more, and Bleed you apply is 1 deeper.' },
  { id: 'soldier', name: 'Soldier', gift: { defense: 1 }, rules: { blockPlus: 1 }, about: 'Has stood in a line before. 1 more defence, and block cards give 1 more block.' },
  { id: 'wardenTaught', name: 'Warden-taught', gift: { focus: 2 }, rules: { spellHush: 1 }, about: 'Learned the marks as a child. Your spells deal 2 more and wake the land 1 less.' },
  { id: 'wayfinder', name: 'Wayfinder', gift: { sight: 2 }, rules: { firstQuick: 1 }, about: 'Reads the land from far off. You see 2 hexes further, and your first card each fight doesn’t count towards the two a turn.' },
].map((b) => Object.freeze({ ...b, gift: Object.freeze(b.gift), rules: Object.freeze(b.rules) })));

/** A new game's wanderer. */
export const DEFAULT_WANDERER = Object.freeze({ cloak: 'moss', lantern: 'amber', background: 'hardy' });

const byId = (list) => Object.freeze(Object.fromEntries(list.map((x) => [x.id, x])));
export const CLOAK_BY_ID = byId(CLOAKS);
export const LANTERN_BY_ID = byId(LANTERNS);
export const BACKGROUND_BY_ID = byId(BACKGROUNDS);

/** The gift of background `id` (nothing for none or an unknown id). */
export const giftOf = (id) => BACKGROUND_BY_ID[id]?.gift ?? {};

/** The signature battle rules of background `id` (nothing for none or an unknown id). */
export const backgroundRulesOf = (id) => BACKGROUND_BY_ID[id]?.rules ?? {};
