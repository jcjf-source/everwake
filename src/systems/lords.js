/**
 * The lords of the countries (data/countries.js `lord`, `lair`) and the
 * countries as the wanderer comes to know them.
 *
 *   game.zoneProgress.countries = [id…]  every country ever set foot in, in order
 *   game.progress.trophies = [type…] the lords beaten, in order (data/trophies.js)
 *   game.expedition.lands = [id…]    the countries entered this expedition
 *
 *  - **Crossing into a country** for the first time on an expedition is told
 *    (`countryEntered { country, name, first }`; `first`: never before).
 *  - **Its lord** holds its lair as a guard holds a site, and is met once:
 *    beaten, it stays fallen. What it leaves is a trophy that works at once
 *    and for good, and insight banked at once (`lordSlain`). The country is
 *    calm from then on: a step there stirs the land CALM percent less
 *    (systems/wake.js).
 *  - **Finding the lair**: the green country's is known from the first day
 *    (core/game.js), a first thing to hunt. The others are found by coming
 *    within sight of them, or pinned on the map from one of the country's
 *    lookouts (`sightLair`, systems/pois.js; systems/sites.js `reveal`).
 *
 * Simulation only (no DOM).
 */
import { COUNTRIES, COUNTRY_IDS, countryDef, countryOfLord } from '../data/countries.js';
import { TROPHIES, LORD_INSIGHT, CALM, heldTrophies, trophyEffects } from '../data/trophies.js';
import { sealedCountries } from './keepers.js';
export { heldTrophies };

/** The countries ever set foot in (a game without progress, as in some tests, has none). */
export const countriesKnown = (game) => game?.zoneProgress?.countries ?? [];

/** The lords beaten. */
export const trophiesOf = (game) => game?.progress?.trophies ?? [];

/** Has the lord of country `id` fallen? */
export const isCalm = (game, id) => trophiesOf(game).includes(countryDef(id)?.lord);

/** The percent off a step's Wake at each hex: `(h) => CALM | 0`, or null where no country is calm yet. */
export function calmOf(game) {
  if (!trophiesOf(game).length || !game.world.countryAt) return null;
  const calm = new Set(COUNTRY_IDS.filter((id) => isCalm(game, id)));
  return (h) => (calm.has(game.world.countryAt(h)) ? CALM : 0);
}

/**
 * The country the player stands in, noted: a `countryEntered` event if this
 * expedition has not been in it before, else null. Called as an expedition
 * begins (the country it starts in is not news: the event is dropped) and
 * after every step. `sealed`: a keeper's seal holds it (systems/keepers.js).
 */
export function enterCountry(game) {
  const id = game.world.countryAt?.(game.player.position) ?? null;
  const lands = (game.expedition.lands ??= []);
  if (!id || lands.includes(id)) return null;
  lands.push(id);
  const known = (game.zoneProgress.countries ??= []);
  const first = !known.includes(id);
  if (first) known.push(id);
  return { type: 'countryEntered', country: id, name: countryDef(id).name, first, ...(sealedCountries(game).has(id) ? { sealed: true } : {}) };
}

/**
 * A lord has fallen (systems/battleFlow.js): its trophy is won and takes
 * effect, and its insight is banked. Returns the `lordSlain { enemy,
 * country, at, insight, won, of }` event, or null if its trophy is held already.
 */
export function claimTrophy(game, type, at) {
  const country = countryOfLord(type);
  if (!country || trophiesOf(game).includes(type)) return null;
  (game.progress.trophies ??= []).push(type);
  game.player.trophies = heldTrophies(game.progress);
  const more = trophyEffects([type]).maxHealth ?? 0;
  game.player.maxHealth += more;
  game.player.health += more;
  const insight = LORD_INSIGHT[country.tier];
  game.progress.insight += insight;
  return { type: 'lordSlain', enemy: type, country: country.id, at: { q: at.q, r: at.r }, insight, won: game.progress.trophies.length, of: COUNTRIES.length };
}

/** The lair of country `id` as the world's own site, or null (a small map has none). */
export const lairOf = (game, id) => game.world.lairs?.find((l) => l.country === id) ?? null;

/** Problem with the saved countries and trophies, or null. */
export function lordsProblem(progress, zoneProgress) {
  const list = (x, ids) => Array.isArray(x) && x.every((id) => ids.includes(id)) && new Set(x).size === x.length;
  if (!list(zoneProgress.countries, COUNTRY_IDS)) return 'countries seen must be a list of countries, each once';
  if (!list(progress.trophies, Object.keys(TROPHIES))) return 'trophies must be a list of lords, each once';
  return null;
}
