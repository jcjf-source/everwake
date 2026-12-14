/**
 * Weather kinds (systems/weather.js says which is out when; render/weatherArt.js
 * draws them; ui/weatherText.js tells them).
 *
 * Effects are light and only ever take away, so the map stays readable:
 *  - `sight`: hexes less sight (never below MIN_SIGHT);
 *  - `hush`: hexes closer an enemy must be to notice you (rain and wind
 *    cover your steps; never below 1, as before);
 *  - `sighting`: hexes closer a site must be to be sighted from afar (never
 *    below MIN_SIGHTING).
 *
 * Data only.
 */

export const WEATHER_KINDS = Object.freeze(['clear', 'drizzle', 'rain', 'fog', 'storm']);

export const WEATHER = Object.freeze({
  clear: Object.freeze({ name: 'Clear', sight: 0, hush: 0, sighting: 0 }),
  drizzle: Object.freeze({ name: 'Drizzle', sight: 0, hush: 0, sighting: 0 }),
  rain: Object.freeze({ name: 'Rain', sight: 1, hush: 1, sighting: 1 }),
  fog: Object.freeze({ name: 'Fog', sight: 2, hush: 1, sighting: 3 }),
  storm: Object.freeze({ name: 'Storm', sight: 1, hush: 2, sighting: 2 }),
});

/** Weather never takes sight below this, nor a site's sighting range below MIN_SIGHTING. */
export const MIN_SIGHT = 2;
export const MIN_SIGHTING = 2;

/**
 * How the weather moves (systems/weather.js): two slow, smooth values over
 * world turns, `wet` and `murk`, each set afresh every KNOT turns and eased
 * between. Wet enough is drizzle, then rain, then storm; murky (and not
 * raining) is fog. The bounds were set so that, over many turns (40 seeds
 * of 3000), it is clear about 41% of the time, rain 20%, drizzle and fog
 * 15% each and storm 9%, and the weather changes about every 14 turns: a
 * storm lasts some 14 turns, fog 17, a drizzle 6.
 *
 * `calmUntil`: before this world turn no weather that takes anything away is out: what would be rain or a
 * storm is a drizzle, and what would be fog is clear. A new world's first steps are in plain sight.
 */
export const WEATHER_TUNING = Object.freeze({
  KNOT: 20,
  calmUntil: 50,
  drizzle: 0.56,
  rain: 0.68,
  storm: 0.86,
  fog: 0.68,
});
