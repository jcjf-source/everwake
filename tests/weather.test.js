/**
 * The weather (systems/weather.js, data/weather.js, ui/weatherText.js).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEATHER, WEATHER_KINDS, WEATHER_TUNING, MIN_SIGHT, MIN_SIGHTING } from '../src/data/weather.js';
import { weatherAt, weatherOf, weatheredSight, weatheredSighting, createWeatherReaction } from '../src/systems/weather.js';
import { createWorld } from '../src/world/world.js';
import { createGame } from '../src/core/game.js';
import { sightRadiusOf } from '../src/systems/expedition.js';
import { detectRangeOf } from '../src/systems/bands.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { describeEvent } from '../src/ui/clockText.js';
import { weatherLine } from '../src/ui/weatherText.js';
import { WEATHER_LOOKS, drawWeather } from '../src/render/weatherArt.js';

/** The first world turn at or after `from` with weather `kind` in the world of `seed`. */
function turnOf(seed, kind, from = 0) {
  for (let t = from; t < from + 20000; t++) if (weatherAt(seed, t) === kind) return t;
  throw new Error(`no ${kind}`);
}

test('the weather is a pure function of the seed and the turn, with every kind and spells that last', () => {
  const seen = {};
  let changes = 0;
  for (let t = 0; t < 4000; t++) {
    const k = weatherAt(1234, t);
    assert.equal(k, weatherAt(1234, t));
    assert.ok(WEATHER_KINDS.includes(k));
    seen[k] = (seen[k] ?? 0) + 1;
    if (t > 0 && k !== weatherAt(1234, t - 1)) changes++;
  }
  for (const k of WEATHER_KINDS) assert.ok(seen[k] > 0, k);
  assert.ok(seen.clear > seen.storm, 'storms are rarer than clear skies');
  assert.ok(4000 / changes > 8, `weather holds for a while: a change every ${(4000 / changes).toFixed(1)} turns`);
  assert.notDeepEqual([...Array(200)].map((_, t) => weatherAt(1, t)), [...Array(200)].map((_, t) => weatherAt(2, t)), 'other worlds, other skies');
  // A storm builds through rain: never straight from clear.
  for (let t = 1; t < 4000; t++) if (weatherAt(1234, t) === 'storm') assert.notEqual(weatherAt(1234, t - 1), 'clear');
});

test('rain, fog and storm shorten sight and hide far sites, never below their floors', () => {
  assert.equal(weatheredSight({ world: { seedNumber: 9 }, clock: { turn: turnOf(9, 'clear') } }, SIGHT_RADIUS), SIGHT_RADIUS);
  for (const kind of ['drizzle', 'rain', 'fog', 'storm']) {
    const game = { world: { seedNumber: 9 }, clock: { turn: turnOf(9, kind) } };
    assert.equal(weatherOf(game).kind, kind);
    assert.equal(weatheredSight(game, SIGHT_RADIUS), Math.max(MIN_SIGHT, SIGHT_RADIUS - WEATHER[kind].sight), kind);
    assert.equal(weatheredSight(game, 1), 1, 'weather never adds sight');
    assert.equal(weatheredSighting(game, 8), Math.max(MIN_SIGHTING, 8 - WEATHER[kind].sighting), kind);
  }
});

test('the game reads the weather: sight and how close an enemy must be to notice you', () => {
  const world = createWorld('everwake', 40);
  const game = createGame(world);
  const seed = world.seedNumber;
  const wolf = { type: 'wolf' };
  game.clock.turn = turnOf(seed, 'clear');
  const clearSight = sightRadiusOf(game);
  const clearNotice = detectRangeOf(game, wolf);
  assert.equal(clearSight, SIGHT_RADIUS);
  assert.equal(clearNotice, Math.min(SIGHT_RADIUS, ENEMY_TYPES.wolf.detectRange));
  game.clock.turn = turnOf(seed, 'fog');
  assert.equal(sightRadiusOf(game), SIGHT_RADIUS - WEATHER.fog.sight);
  assert.ok(detectRangeOf(game, wolf) < clearNotice);
  game.clock.turn = turnOf(seed, 'storm');
  assert.equal(detectRangeOf(game, wolf), Math.max(1, Math.min(sightRadiusOf(game), ENEMY_TYPES.wolf.detectRange) - WEATHER.storm.hush));
});

test('a change of weather is told, out on an expedition only', () => {
  const react = createWeatherReaction();
  const seed = 77;
  let t = 1;
  while (weatherAt(seed, t) === weatherAt(seed, t - 1)) t++;
  const game = { world: { seedNumber: seed }, expedition: { status: 'active' } };
  const out = react(game, { turn: t });
  assert.deepEqual(out.events, [{ type: 'weatherChanged', from: weatherAt(seed, t - 1), to: weatherAt(seed, t) }]);
  assert.equal(out.interrupt, undefined, 'it does not stop travel');
  let same = 1;
  while (weatherAt(seed, same) !== weatherAt(seed, same - 1)) same++;
  assert.equal(react(game, { turn: same }), null);
  assert.equal(react({ ...game, expedition: { status: 'ended' } }, { turn: t }), null);
  assert.equal(describeEvent({ type: 'weatherChanged', from: 'clear', to: 'fog' }), 'Fog rolls in');
  assert.equal(describeEvent({ type: 'weatherChanged', from: 'fog', to: 'clear' }), 'The fog lifts');
  assert.equal(describeEvent({ type: 'weatherChanged', from: 'rain', to: 'storm' }), 'A storm breaks');
  for (const from of WEATHER_KINDS) for (const to of WEATHER_KINDS) if (from !== to) assert.ok(describeEvent({ type: 'weatherChanged', from, to }).length > 5);
});

test('the weather line, and every kind can be drawn', () => {
  assert.equal(weatherLine('drizzle').text, 'Drizzle');
  assert.match(weatherLine('fog').text, /^Fog · .*sight/);
  assert.equal(weatherLine('storm').kind, 'storm');
  assert.deepEqual([...WEATHER_LOOKS], [...WEATHER_KINDS]);
  const calls = [];
  const ctx = new Proxy({}, {
    get: (_, k) => (['createLinearGradient', 'createRadialGradient'].includes(k)
      ? () => ({ addColorStop: () => {} })
      : () => { calls.push(k); }),
    set: () => true,
  });
  globalThis.Path2D ??= class { moveTo() {} lineTo() {} };
  for (const kind of WEATHER_LOOKS) for (const motion of [true, false]) drawWeather(ctx, 900, 600, 12.3, kind, { motion });
  assert.ok(calls.includes('clearRect'));
  assert.ok(calls.includes('arc'), 'cloud shadows and moving fog have round bounds');
  assert.ok(!calls.includes('drawImage'), 'the weather never copies a transparent canvas');
});

test('a world\'s first turns are calm: nothing that takes anything away is out before turn 50', () => {
  assert.equal(WEATHER_TUNING.calmUntil, 50);
  let drizzles = 0;
  let later = 0;
  for (let seed = 1; seed <= 200; seed++) {
    for (let t = 0; t < WEATHER_TUNING.calmUntil; t++) {
      const w = WEATHER[weatherAt(seed, t)];
      assert.equal(w.sight + w.hush + w.sighting, 0, `seed ${seed}, turn ${t}: ${w.name}`);
      if (w.name === 'Drizzle') drizzles++;
    }
    for (let t = WEATHER_TUNING.calmUntil; t < 200; t++) if (WEATHER[weatherAt(seed, t)].sight > 0) later++;
  }
  assert.ok(drizzles > 0, 'a drizzle may still fall');
  assert.ok(later > 0, 'and the weather turns as before from then on');
});
