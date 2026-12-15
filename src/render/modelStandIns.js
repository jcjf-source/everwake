/**
 * Models drawn as another's until their own are built: `key → the model shown
 * for it`. Everything that asks for a model by key (figureModels.js: its
 * geometry, size, idle and poses; figurePlace.js: how tall it stands) goes
 * through `standIn`, so a key listed here works everywhere, and stops being a
 * stand-in by being taken off this list. A key here is not in the GLB pack.
 */
export const STAND_INS = Object.freeze({
  // The countries' beasts and lords (data/enemies/countryTypes.js).
  rustantler: 'boar', mirelurk: 'bear', wight: 'skeleton', cinderling: 'hound', rimewolf: 'wolf', gloamcap: 'wisp',
  greymane: 'wolf', redHart: 'boar', oldSallow: 'bear', barrowKing: 'skeleton', kilnheart: 'husk', oldWinter: 'bear', paleMoth: 'wisp',
  // A lord's lair, and a lookout (data/pois.js).
  lair: 'cave', lookout: 'shrine',
});

/** The key whose model is drawn for `key`. */
export const standIn = (key) => STAND_INS[key] ?? key;
