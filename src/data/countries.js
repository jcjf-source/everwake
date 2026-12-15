/**
 * The countries of the land: what makes one stretch of it a different place
 * from the next. The distance tiers (data/expeditionTuning.js TIERS) say how
 * dangerous ground is; a country says what it *is*: its ground and trees, its
 * light and air, what lives there, what happens there, and whose it is.
 *
 * The Inner Wilds are one country, the green one round the sanctuary. The
 * Mid Wilds are split into three and the Deep Frontier into three, every one
 * of them in every world; which lies where is the seed's
 * (world/countries.js).
 *
 * Gameplay data only. How a country looks is render/countryLook.js.
 *
 *  - `id`, `name`; `tier`: the distance tier it lies in;
 *  - `kicker`, `line`: said once as the wanderer crosses into it;
 *  - `fauna`: what roams there, a weight each (it multiplies the type's
 *    `habitat`, data/enemies.js). A type not named does not roam there;
 *  - `beast`: the creature met only there (null in the green country);
 *  - `holds`: the share (0…1) of its held sites whose guard is that beast
 *    instead of the one its kind of site would have (data/guards.js);
 *  - `lord`: the creature that rules it, met once, at its lair;
 *  - `lair`: the name of the place the lord holds;
 *  - `dress`: how world/countries.js changes the terrain there: a list of
 *    `[from, to, share]`, each share of the ground of one kind that is
 *    another here, in patches. Only between kinds that can be walked, so a
 *    country never opens or closes a way.
 */
export const COUNTRIES = Object.freeze([
  {
    id: 'greenwood', name: 'The Greenwood', tier: 'inner',
    kicker: 'The Inner Wilds', line: 'Deep grass and old trees, and birdsong that stops when you do.',
    fauna: { wolf: 1, boar: 1, adder: 1, crows: 1, wisp: 1 },
    beast: null, holds: 0, lord: 'greymane', lair: 'The Wolf Stones',
    dress: [],
  },
  {
    id: 'emberwood', name: 'The Emberwood', tier: 'mid',
    kicker: 'The Mid Wilds', line: 'It is always the last week of autumn here. The leaves come down and never run out.',
    fauna: { rustantler: 1.5, wolf: 0.8, boar: 0.9, bear: 0.8, crows: 0.5 },
    beast: 'rustantler', holds: 0.4, lord: 'redHart', lair: 'The Burning Oak',
    dress: [['grassland', 'forest', 0.3], ['denseForest', 'forest', 0.6]],
  },
  {
    id: 'drownmoor', name: 'The Drownmoor', tier: 'mid',
    kicker: 'The Mid Wilds', line: 'Black water and dead trees. Something under the moss breathes out.',
    fauna: { mirelurk: 1.6, adder: 1, wisp: 1, crows: 0.5 },
    beast: 'mirelurk', holds: 0.4, lord: 'oldSallow', lair: 'The Sunken Tree',
    dress: [['grassland', 'shallowWater', 0.2], ['forest', 'grassland', 0.45], ['denseForest', 'forest', 0.7], ['hills', 'grassland', 0.5]],
  },
  {
    id: 'barrowdowns', name: 'The Barrow Downs', tier: 'mid',
    kicker: 'The Mid Wilds', line: 'Heather, wind, and the long mounds. Every one of them has been opened from inside.',
    fauna: { wight: 1.6, crows: 1, wolf: 0.7, boar: 0.5, adder: 0.4 },
    beast: 'wight', holds: 0.45, lord: 'barrowKing', lair: 'The King’s Barrow',
    dress: [['forest', 'grassland', 0.75], ['denseForest', 'hills', 0.65], ['grassland', 'hills', 0.28]],
  },
  {
    id: 'ashlands', name: 'The Ashen Waste', tier: 'deep',
    kicker: 'The Deep Frontier', line: 'The fire went out long ago. The ground has not been told.',
    fauna: { cinderling: 1.7, adder: 0.7, boar: 0.5, crows: 0.6 },
    beast: 'cinderling', holds: 0.45, lord: 'kilnheart', lair: 'The Kiln',
    dress: [['grassland', 'rocky', 0.35], ['denseForest', 'forest', 0.8], ['forest', 'grassland', 0.35]],
  },
  {
    id: 'palereach', name: 'The Pale Reach', tier: 'deep',
    kicker: 'The Deep Frontier', line: 'Snow, and under it more snow. Nothing has crossed it since it fell, except the one set of tracks.',
    fauna: { rimewolf: 1.7, bear: 1, crows: 0.4, wisp: 0.5 },
    beast: 'rimewolf', holds: 0.45, lord: 'oldWinter', lair: 'The White Den',
    dress: [['grassland', 'hills', 0.25], ['forest', 'denseForest', 0.2], ['sand', 'grassland', 0.8]],
  },
  {
    id: 'gloamwood', name: 'The Gloamwood', tier: 'deep',
    kicker: 'The Deep Frontier', line: 'It is never quite day under the caps. Everything that grows here gives off its own light.',
    fauna: { gloamcap: 1.7, wisp: 1.1, adder: 0.5, bear: 0.4 },
    beast: 'gloamcap', holds: 0.45, lord: 'paleMoth', lair: 'The Lantern Hollow',
    dress: [['grassland', 'forest', 0.4], ['forest', 'denseForest', 0.25], ['hills', 'grassland', 0.3]],
  },
].map((c) => {
  Object.freeze(c.fauna);
  c.dress.forEach(Object.freeze);
  Object.freeze(c.dress);
  return Object.freeze(c);
}));

export const COUNTRY_IDS = Object.freeze(COUNTRIES.map((c) => c.id));

const BY_ID = Object.freeze(Object.fromEntries(COUNTRIES.map((c) => [c.id, c])));

/** The country with this id, or null. */
export const countryDef = (id) => BY_ID[id] ?? null;

/** The country whose lord is of enemy type `type`, or null. */
export const countryOfLord = (type) => COUNTRIES.find((c) => c.lord === type) ?? null;
