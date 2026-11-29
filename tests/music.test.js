import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moodOf, scaleOf, tempoOf, barPlan, frequencyOf, ROOT, BEATS, MELODY_TOP } from '../src/audio/score.js';
import { createMusic } from '../src/audio/music.js';

const MOODS = [
  { id: 'sanctuary', intensity: 0 },
  { id: 'wild', intensity: 0 }, { id: 'wild', intensity: 0.5 }, { id: 'wild', intensity: 0.75 }, { id: 'wild', intensity: 1 },
  { id: 'battle', intensity: 0.5 },
];

test('the mood follows the sanctuary, the Wake’s band and battles', () => {
  assert.deepEqual(moodOf({ status: 'ended' }), { id: 'sanctuary', intensity: 0 });
  assert.deepEqual(moodOf({ status: 'active', band: 0, ward: true }), { id: 'sanctuary', intensity: 0 });
  assert.deepEqual(moodOf({ status: 'active', band: 0 }), { id: 'wild', intensity: 0 });
  assert.deepEqual(moodOf({ status: 'active', band: 2, ward: true }), { id: 'wild', intensity: 0.5 }, 'a Wake carried home keeps the wild mood');
  assert.deepEqual(moodOf({ status: 'active', band: 4 }), { id: 'wild', intensity: 1 });
  assert.equal(moodOf({ status: 'active', band: 1, battle: true }).id, 'battle');
  // The key darkens and the tempo rises with the Wake.
  assert.notDeepEqual(scaleOf(MOODS[1]), scaleOf(MOODS[4]));
  assert.ok(scaleOf(MOODS[4]).includes(1), 'Breaking is Phrygian (a flat second)');
  assert.ok(tempoOf(MOODS[4]) > tempoOf(MOODS[1]));
  assert.ok(tempoOf(MOODS[5]) > tempoOf(MOODS[4]));
  assert.ok(Math.abs(frequencyOf(69) - 440) < 1e-9);
});

test('each bar is seeded, in key, within the bar, and phrases resolve', () => {
  for (const mood of MOODS) {
    const scale = new Set(scaleOf(mood));
    let notes = 0;
    for (let bar = 0; bar < 32; bar++) {
      const a = barPlan(mood, bar, 1234);
      assert.deepEqual(a, barPlan(mood, bar, 1234), 'deterministic');
      assert.equal(a.chord.length, 3);
      assert.ok(a.seconds > 1 && a.seconds < 6);
      for (const n of a.melody) {
        notes++;
        assert.ok(scale.has((((n.midi - ROOT) % 12) + 12) % 12) || a.chord.some((c) => (c - n.midi) % 12 === 0), `${mood.id} note ${n.midi} in key`);
        assert.ok(n.beat >= 0 && n.beat < BEATS && n.dur > 0 && n.beat + n.dur <= BEATS + 1e-9);
        assert.ok(n.midi <= MELODY_TOP, `${mood.id} note ${n.midi} is not shrill`);
      }
      if (bar % 4 === 3) {
        const last = a.melody.at(-1);
        assert.ok(a.chord.some((c) => (c - last.midi) % 12 === 0), `${mood.id} bar ${bar}: the answer ends on a chord tone`);
      }
    }
    assert.ok(notes > 20, `${mood.id} has a melody (${notes} notes)`);
  }
  // Different worlds, different tunes.
  const tune = (seed) => [0, 1, 2, 3].flatMap((b) => barPlan(MOODS[1], b, seed).melody.map((n) => n.midi));
  assert.notDeepEqual(tune(1), tune(2));
  // A pulse only from Surging, and drums in a battle.
  assert.equal(barPlan(MOODS[2], 0).pulse.length, 0);
  assert.ok(barPlan(MOODS[3], 0).pulse.length > 0);
  assert.ok(barPlan(MOODS[5], 0).hats.length > 0);
});

test('the engine remembers on or off, and makes no sound without the Web Audio API', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const m = createMusic({ storage });
  assert.equal(m.on, true, 'on by default');
  assert.equal(createMusic({ storage, prefersReducedMotion: true }).on, false, 'off by default with reduced motion');
  m.unlock(); // no AudioContext in Node: nothing happens, nothing throws
  assert.equal(m.toggle(), false);
  assert.equal(store.get('everwake-music'), 'off');
  assert.equal(createMusic({ storage }).on, false, 'remembered');
  m.setMood({ id: 'battle', intensity: 0.5 });
  assert.equal(m.mood.id, 'battle');
  assert.ok(m.tempo > 90);
});

test('the volume is full until set, is kept within 0 to 1, and is remembered', () => {
  const kept = new Map();
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  const m = createMusic({ storage });
  assert.equal(m.volume, 1);
  assert.equal(m.setVolume(0.35), 0.35);
  assert.equal(m.setVolume(7), 1);
  assert.equal(m.setVolume(-2), 0);
  assert.equal(m.setVolume('x'), 0, 'nonsense changes nothing');
  m.setVolume(0.6);
  assert.equal(createMusic({ storage }).volume, 0.6);
  kept.set('everwake-volume', 'loud');
  assert.equal(createMusic({ storage }).volume, 1, 'a saved value that is not a volume is ignored');
});
