import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COUNTRY_IDS } from '../src/data/countries.js';
import { ambienceLevels, thunderDelayMs, createAmbience } from '../src/audio/ambience.js';
import { quake, quakeFor, QUAKES, rumble, rumbleOf, stormFlash, FLASH_MS } from '../src/ui/quake.js';
import { WEATHER_KINDS } from '../src/data/weather.js';

test('the sanctuary remembers wind and rain from the highest Wake, away from the map weather', () => {
  let previous = 0;
  for (const sanctuary of [0, 1, 2, 3, 4]) {
    const air = ambienceLevels('clear', null, { sanctuary });
    assert.deepEqual(air, ambienceLevels('wakestorm', { left: 1, warn: 5 }, { sanctuary, country: 'drownmoor', inside: 'cave' }));
    assert.ok(air.wind > previous);
    assert.equal(air.wash > 0, sanctuary >= 3);
    assert.equal(air.patter > 0, sanctuary >= 3);
    assert.equal(air.drip + air.air + air.breath + air.drone, 0);
    previous = air.wind;
  }
  assert.equal(ambienceLevels('clear').wind, 0);
});

test('the beds: silent when clear, heavier rain sounds heavier, a storm has the most wind', () => {
  assert.deepEqual(
    Object.values(ambienceLevels('clear')).slice(0, 5),
    [0, 0, 0, 0, 0],
    'clear is silent',
  );
  for (const kind of WEATHER_KINDS) assert.ok(ambienceLevels(kind), kind);
  const [d, r, s] = ['drizzle', 'rain', 'storm'].map((k) => ambienceLevels(k));
  assert.ok(d.patter > d.wash, 'a drizzle is mostly single drops');
  assert.ok(d.wash < r.wash && r.wash < s.wash, 'the wash grows');
  assert.ok(d.washCut < r.washCut && r.washCut < s.washCut, 'and brightens');
  assert.ok(d.wind < r.wind && r.wind < s.wind, 'the wind rises');
  const fog = ambienceLevels('fog');
  assert.equal(fog.wash + fog.patter, 0, 'fog has no rain, only a low air');
  assert.ok(fog.wind > 0);
  assert.equal(ambienceLevels('nonsense').wash, 0);
  // Nothing of the Wakestorm in ordinary weather.
  for (const kind of WEATHER_KINDS) assert.equal(ambienceLevels(kind).drone + ambienceLevels(kind).breath, 0, kind);
});

test('a Wakestorm coming: the drone and the breath swell as the warning counts down', () => {
  const at = (left) => ambienceLevels('wakestorm', { left, warn: 12 });
  assert.ok(at(12).drone > 0 && at(12).breath > 0, 'felt from the first turn');
  assert.ok(at(12).drone < at(6).drone && at(6).drone < at(0).drone);
  assert.ok(at(12).breath < at(1).breath);
  assert.equal(at(12).wash, 0, 'no rain falls from a red sky');
  assert.ok(at(0).drone <= 1 && at(-3).drone === at(0).drone && at(40).drone === at(12).drone, 'held in range');
  assert.equal(ambienceLevels('wakestorm', null).drone, 0, 'without a countdown, nothing');
});

test('thunder comes later from further off', () => {
  assert.ok(thunderDelayMs(0) < thunderDelayMs(0.5) && thunderDelayMs(0.5) < thunderDelayMs(1));
  assert.equal(thunderDelayMs(-1), thunderDelayMs(0));
  assert.equal(thunderDelayMs(5), thunderDelayMs(1));
});

/** A stand-in audio context that records what is started and every level set. */
function fakeContext() {
  const started = [];
  const targets = [];
  const param = () => ({
    value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {},
    setTargetAtTime(v) { targets.push(v); },
  });
  const node = () => ({
    connect(to) { return to; }, gain: param(), frequency: param(), Q: param(), playbackRate: param(),
    type: '', buffer: null, loop: false, start(t) { started.push(t); }, stop() {},
  });
  return {
    started, targets,
    context: {
      currentTime: 1, sampleRate: 4000, state: 'running', destination: {},
      createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node,
      createBuffer: (_c, n) => ({ getChannelData: () => new Float32Array(n) }),
    },
  };
}

test('the ambience: nothing until unlocked, silent when sound is off, and every one-shot schedules sound', () => {
  let on = false;
  const f = fakeContext();
  const a = createAmbience({ isOn: () => on, context: f.context });
  assert.equal(a.thunder(0.2), false, 'off: no thunder');
  assert.equal(a.inhale(), false);
  a.set({ weather: 'storm' });
  // Off: the master is held at 0.
  assert.equal(f.targets[0], 0, 'the master level, first set, is silent');
  on = true;
  const before = f.started.length;
  assert.equal(a.thunder(0.1, 400), true);
  assert.equal(a.thunder(0.9), true);
  assert.equal(a.inhale(), true);
  assert.equal(a.near(3), true);
  assert.equal(a.near(1), true);
  assert.equal(a.exhale(false), true);
  assert.equal(a.exhale(true), true);
  assert.ok(f.started.length > before + 20, 'each made several sounds');
  assert.ok(f.started.slice(before).some((t) => t >= 1.4), 'a delayed thunder is scheduled later');
  // Without a context or Web Audio, it quietly does nothing.
  const none = createAmbience();
  none.unlock();
  none.set({ weather: 'rain' });
  assert.equal(none.thunder(), false);
});

test('the ground shakes for the Wakestorm, harder when it strikes in the open', () => {
  assert.equal(quakeFor({ type: 'wakestormWarned', left: 12 }), 'warn');
  assert.equal(quakeFor({ type: 'wakestormNear', left: 3 }), 'near');
  assert.equal(quakeFor({ type: 'wakestormStruck', shelter: null }), 'strike');
  assert.equal(quakeFor({ type: 'wakestormStruck', shelter: 'cave' }), 'sheltered');
  assert.equal(quakeFor({ type: 'moved' }), null);
  assert.ok(QUAKES.strike > QUAKES.sheltered && QUAKES.warn > QUAKES.near);

  const el = { dataset: {}, offsetWidth: 0 };
  const buzzes = [];
  const vibrate = (p) => buzzes.push(p);
  assert.equal(quake(el, 'strike', { vibrate }), true);
  assert.equal(el.dataset.quake, 'strike');
  assert.equal(buzzes.length, 1, 'a phone buzzes on a strike in the open');
  assert.equal(quake(el, 'near', { vibrate }), false, 'a milder shake does not cut a stronger one short');
  assert.equal(el.dataset.quake, 'strike');
  const calm = { dataset: {}, offsetWidth: 0 };
  quake(calm, 'strike', { motion: false, vibrate });
  assert.equal(buzzes.length, 1, 'no buzz with reduced motion');
  assert.equal(quake(calm, 'nonsense'), false);
  assert.equal(quake(null, 'strike'), false);
  clearTimeout(el._quakeTimer);
  clearTimeout(calm._quakeTimer);
});

test('from five turns out the ground shakes without a stop, harder each turn, until it strikes', () => {
  assert.deepEqual([12, 6, 5, 4, 3, 2, 1, 0].map((left) => rumbleOf(left, 5)), [0, 0, 1, 2, 3, 4, 5, 0]);
  assert.equal(rumbleOf(undefined, 5), 0, 'no Wakestorm coming');
  const app = { dataset: {} };
  rumble(app, 3);
  assert.equal(app.dataset.rumble, '3');
  rumble(app, 0);
  assert.equal('rumble' in app.dataset, false, 'still once it has struck');
});

test('the strike flashes for a couple of seconds, fainter under shelter, and not with reduced motion', () => {
  assert.ok(FLASH_MS >= 2000);
  const veil = { dataset: {}, hidden: true, offsetWidth: 0 };
  assert.equal(stormFlash(veil, { motion: false }), false);
  assert.equal(veil.hidden, true);
  assert.equal(stormFlash(veil, { sheltered: true }), true);
  assert.deepEqual([veil.hidden, veil.dataset.kind], [false, 'sheltered']);
  assert.equal(stormFlash(veil), true);
  assert.equal(veil.dataset.kind, 'strike');
  clearTimeout(veil._flashTimer);
});

test('each country has its own air, under the weather and never under a coming Wakestorm', () => {
  const calm = JSON.stringify(ambienceLevels('clear'));
  const heard = COUNTRY_IDS.map((id) => JSON.stringify(ambienceLevels('clear', null, { country: id })));
  assert.ok(!heard.includes(calm), 'even a clear day in the Greenwood has ambience');
  assert.equal(new Set(heard).size, COUNTRY_IDS.length, 'no two alike');
  assert.equal(ambienceLevels('storm', null, { country: 'palereach' }).wind, ambienceLevels('storm').wind, 'a storm’s wind is the stronger');
  const coming = { left: 3, warn: 8 };
  assert.deepEqual(ambienceLevels('wakestorm', coming, { country: 'palereach' }), ambienceLevels('wakestorm', coming));
  assert.deepEqual(ambienceLevels('clear', null, { inside: true, country: 'palereach' }), ambienceLevels('clear', null, { inside: true }));
});

test('wind stirs the canopy, birds fall silent in bad weather and indoor spaces have their own air', () => {
  const woodland = { country: 'greenwood', terrain: 'denseForest' };
  const open = ambienceLevels('clear', null, { ...woodland, terrain: 'grassland' });
  const forest = ambienceLevels('clear', null, woodland);
  assert.ok(open.wind > 0 && open.leaves > 0 && open.whistle > 0);
  assert.ok(forest.leaves > open.leaves && forest.whistle > open.whistle);
  assert.ok(forest.birds > 0);
  assert.equal(ambienceLevels('rain', null, woodland).birds, 0);
  for (const inside of ['cave', 'ruin']) {
    const room = ambienceLevels('clear', null, { ...woodland, inside });
    assert.equal(room.whistle + room.leaves + room.birds, 0);
    assert.ok(room.air > 0);
  }
  assert.equal(ambienceLevels('clear', null, { country: 'palereach' }).leaves, 0);
});
