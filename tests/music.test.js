import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moodOf, scaleOf, tempoOf, barPlan, frequencyOf, ROOT, BEATS, MELODY_TOP } from '../src/audio/score.js';
import { readdirSync, statSync } from 'node:fs';
import { createMusic, battleTrackOf, TRACKS } from '../src/audio/music.js';
import { musicRow, MUSIC_LIST } from '../src/ui/musicPanel.js';
import { recordings } from '../src/audio/recordings.js';
import { COUNTRY_IDS } from '../src/data/countries.js';
import { ENEMY_TYPES, KEEPER_IDS, LORD_IDS } from '../src/data/enemies.js';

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

// ---- Recorded tracks, with stand-ins for the browser's audio (Node has none).
/** Anything: every property is another, every call returns another, and what is set is kept. */
function anything() {
  const kept = new Map();
  return new Proxy(function () {}, {
    get(_, k) { if (typeof k === 'symbol') return undefined; if (!kept.has(k)) kept.set(k, anything()); return kept.get(k); },
    set(_, k, v) { kept.set(k, v); return true; },
    apply: () => anything(),
  });
}
/** An audio context that makes anything, and an Audio element that only keeps what it is told. */
function fakeAudio(battle = {}) {
  const made = [];
  const voices = [];
  let latest = null;
  class Ctx {
    constructor() {
      latest = this;
      const own = { currentTime: 0, createBufferSource: () => {
        const v = { start(at, from) { v.at = at; v.from = from; voices.push(v); }, stop(at = 0) { v.until = at; }, connect: () => anything(), disconnect() {} };
        return v;
      },
      // A stream's first gain node sets its level before the shared volume slider.
      createMediaElementSource: (el) => ({ connect(node) {
        node.gain.linearRampToValueAtTime = (target, at) => { el.ramp = { target, at }; };
        return node;
      } }),
      // The bytes stand for the URL. A real loop has a quarter-second of tail past its join.
      decodeAudioData: async (url) => {
        const track = Object.values(battle).find((tr) => tr.url === url);
        const duration = track?.loopEnd ? track.loopEnd + 0.25 : 16;
        return { url, duration, length: Math.round(duration * 4000), numberOfChannels: 2 };
      },
      sampleRate: 4000, state: 'running', destination: anything(), resume() {}, suspend() {},
        createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }) };
      this.own = own;
      return new Proxy(own, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : () => anything()) });
    }
  }
  class El {
    constructor() { this.paused = true; this.loop = false; this.currentTime = 0; this.duration = 100; this.on = {}; made.push(this); }
    addEventListener(type, fn) { (this.on[type] ??= []).push(fn); }
    emit(type) { for (const fn of this.on[type] ?? []) fn(); }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
  }
  return {
    Ctx, El, voices, made,
    el: (url) => made.findLast((e) => e.src === url), // (the latest engine's)
    /** Move the context's clock on. */
    pass: (seconds) => { latest.own.currentTime += seconds; },
    /** The voices of a decoded track that have not been told to stop by now. */
    sounding: (url) => voices.filter((v) => v.buffer.url === url && !(v.until <= latest.own.currentTime)),
  };
}

test('the title enters on the swell at its old level, then hands the same stream back to Gloamwood', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { Ctx, El, el, made, pass } = fakeAudio();
  const before = { AudioContext: globalThis.AudioContext, Audio: globalThis.Audio };
  Object.assign(globalThis, { AudioContext: Ctx, Audio: El });
  t.after(() => Object.assign(globalThis, before));
  const tracks = recordings((name) => name);
  const m = createMusic({ tracks });
  m.setMap({ country: 'gloamwood' });
  m.setTitle(true);
  assert.equal(made.length, 0, 'wait for the first gesture');
  m.unlock();
  const theme = el(tracks.title.url);
  theme.emit('playing');
  assert.equal(theme.currentTime, 3.5);
  assert.equal(theme.ramp.at, 0.35);
  const menuGain = theme.ramp.target;
  assert.ok(Math.abs(TRACKS.title.lufs + 20 * Math.log10(menuGain) + 17) < 0.01);
  pass(1);
  theme.currentTime = 4.5;
  m.audition(theme.src);
  assert.equal(theme.currentTime, 0, 'the music list still plays the whole recording');
  assert.equal(theme.ramp.target, tracks.title.gain);
  m.audition(null);
  assert.equal(theme.currentTime, 4.5);
  assert.equal(theme.ramp.target, menuGain);
  m.setTitle(false);
  assert.equal(made.filter((e) => e.src === theme.src).length, 1);
  assert.deepEqual([theme.currentTime, theme.paused, theme.loop], [4.5, false, false]);
  assert.equal(theme.ramp.target, tracks.lands.gloamwood.gain);
  assert.ok(theme.ramp.at > 1, 'the level changes smoothly');
});

test('continuing on the cliff stair carries the menu through to the ocean without starting another stream', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { Ctx, El, el, made } = fakeAudio();
  const before = { AudioContext: globalThis.AudioContext, Audio: globalThis.Audio };
  Object.assign(globalThis, { AudioContext: Ctx, Audio: El });
  t.after(() => Object.assign(globalThis, before));
  const tracks = recordings(name => name);
  const m = createMusic({ tracks });
  m.setTitle(true);
  m.setMap({ descent: true, country: 'ashlands' });
  m.unlock();
  const theme = el(tracks.title.url);
  theme.emit('playing');
  theme.currentTime = 18;
  m.setTitle(false);
  assert.equal(m.track, tracks.title.url);
  assert.equal(theme.currentTime, 18);
  assert.equal(theme.ramp.target, tracks.title.menu.gain);
  assert.ok(theme.loop);
  m.setMap({ country: 'ashlands' });
  assert.equal(m.track, tracks.lands.ashlands.url);
  t.mock.timers.tick(5000);
  assert.equal(theme.paused, true);
  m.setMap({ country: 'ashlands', descent: true });
  assert.equal(theme.currentTime, tracks.title.menu.start);
  assert.equal(theme.ramp.target, tracks.title.menu.gain);
  assert.equal(made.filter(e => e.src === theme.src).length, 1);
});

test('into a new world the title plays through to the first rest, otherwise it gives way at once', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { Ctx, El, el, pass } = fakeAudio();
  const before = { AudioContext: globalThis.AudioContext, Audio: globalThis.Audio };
  Object.assign(globalThis, { AudioContext: Ctx, Audio: El });
  t.after(() => Object.assign(globalThis, before));
  const tracks = { calm: ['calm-a', 'calm-b'], high: ['high-1'], title: 'title' };
  const atMenu = () => {
    const m = createMusic({ tracks, seed: 0 });
    m.setTitle(true);
    m.unlock();
    el('title').emit('playing');
    assert.equal(m.track, 'title');
    assert.equal(el('title').loop, true, 'it loops while the menu is up');
    el('title').currentTime = 40;
    return m;
  };

  // A new world: it is not cut off and not started again.
  let m = atMenu();
  m.setTitle(false, { linger: true });
  assert.equal(m.track, 'title');
  assert.deepEqual([el('title').paused, el('title').currentTime, el('title').loop], [false, 40, false], 'playing on from where it was, once through');
  assert.equal(el('calm-a').paused, true);
  // Leave space for the landscape between pieces.
  el('title').currentTime = 96;
  el('title').emit('ended');
  assert.equal(m.track, null);
  t.mock.timers.tick(8000);
  pass(68);
  t.mock.timers.tick(100);
  assert.equal(m.track, 'calm-a');
  assert.equal(el('calm-a').paused, false);
  // And the calm ones take turns from there as they always did.
  el('calm-a').currentTime = 96;
  el('calm-a').emit('ended');
  assert.equal(m.track, null);
  pass(68);
  t.mock.timers.tick(100);
  assert.equal(m.track, 'calm-b');
  // Shown again, the menu's track loops again.
  m.setTitle(true);
  assert.deepEqual([m.track, el('title').loop], ['title', true]);

  // A saved world continued: the calm track at once.
  m = atMenu();
  m.setTitle(false);
  assert.equal(m.track, 'calm-a');

  // Ordinary Wake changes leave the opening song intact.
  m = atMenu();
  m.setTitle(false, { linger: true });
  m.setTense(1);
  assert.equal(m.track, 'title');

  // With the music off there is nothing to carry on: turned on later, the world's own music plays.
  m = atMenu();
  m.toggle(false);
  m.setTitle(false, { linger: true });
  m.toggle(true);
  assert.equal(m.track, 'calm-a');
});

// ---- The battle's tracks: decoded, looping, changing on the bar.
const BATTLE = Object.fromEntries(['fight', 'keeper', 'boss1', 'boss2', 'boss3'].map((name) => [name, { url: name, bpm: 120, beatsPerBar: 4, loopStart: 0, loopEnd: 16 }]));
/** An engine on the stand-ins, unlocked, its calm track sounding; `gone`: URLs the server does not have. */
function engine(t, { gone = [], offline = [], storage = null, battle = BATTLE } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const fake = fakeAudio(battle);
  const before = { AudioContext: globalThis.AudioContext, Audio: globalThis.Audio, fetch: globalThis.fetch };
  const fetched = [];
  Object.assign(globalThis, {
    AudioContext: fake.Ctx, Audio: fake.El,
    fetch: async (url) => {
      fetched.push(url);
      if (offline.includes(url)) throw new TypeError('Failed to fetch');
      return { ok: !gone.includes(url), arrayBuffer: async () => url };
    },
  });
  t.after(() => Object.assign(globalThis, before));
  const m = createMusic({ storage, seed: 0, tracks: { calm: ['calm-a', 'calm-b', { url: 'set-out', first: true }], high: ['high-1'], title: 'title', hound: 'hound', wayDown: 'way-down', battle } });
  m.unlock();
  fake.el('calm-a').emit('playing');
  assert.equal(m.track, 'calm-a');
  return { m, ...fake, fetched, gone, offline, settled: async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); } };
}

test('who is in a fight decides its track, and the warden’s health its phase', () => {
  const full = { health: 10, maxHealth: 10 };
  assert.equal(battleTrackOf([]), null);
  assert.equal(battleTrackOf([{ type: 'wolf', ...full, affixes: [] }, { type: 'boar', ...full }]), 'fight');
  assert.equal(battleTrackOf([{ type: 'wolf', ...full }, { type: 'wolf', ...full, affixes: ['warded'] }]), 'keeper', 'an elite, in a battle');
  assert.equal(battleTrackOf([{ type: 'wolf', health: 5, elite: ['warded'] }]), 'keeper', 'an elite, on the map');
  for (const type of ['hound', ...KEEPER_IDS, ...LORD_IDS]) assert.equal(battleTrackOf([{ type, ...full }]), 'keeper', type);
  assert.equal(battleTrackOf([{ type: 'hound', health: 0, maxHealth: 10 }, { type: 'wolf', ...full }]), 'keeper', 'it does not change as one falls');
  const { phases } = ENEMY_TYPES.stairWarden;
  const warden = (share) => battleTrackOf([{ type: 'stairWarden', health: share * 1000, maxHealth: 1000 }]);
  assert.equal(battleTrackOf([{ type: 'stairWarden' }]), 'boss1');
  assert.equal(warden(1), 'boss1');
  phases.forEach((ph, i) => assert.equal(warden(ph.below - 0.01), `boss${i + 2}`));
});

test('each country has a distinct theme, and the menu and game share the same levelled recordings', () => {
  const r = recordings((name) => name);
  assert.deepEqual(Object.keys(r.lands).sort(), [...COUNTRY_IDS].sort());
  const tracks = [...r.calm, ...r.high, ...Object.values(r.lands), r.fallback, r.title, r.home, r.hound, ...Object.values(r.battle), r.wayDown];
  assert.deepEqual([...new Set(tracks.map((t) => t.url))].sort(), MUSIC_LIST.flatMap((g) => g.tracks.map(([name]) => name)).sort());
  assert.equal(new Set(Object.values(r.lands).map((t) => t.url)).size, COUNTRY_IDS.length);
  assert.ok(tracks.every((t) => t.gain > 0 && t.gain <= 1));
  assert.equal(r.title.url, 'Awakening of the Deep');
  assert.equal(r.hound.url, 'Deep Terror');
  for (const t of tracks) {
    const original = Object.values(TRACKS).find((tr) => tr.name === t.url);
    assert.ok(Math.abs(original.lufs + 20 * Math.log10(t.gain) + 21) < 0.1, t.url);
  }
});

test('country changes, late Wake, the Hound and missing streams respect map priority', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { Ctx, El, made, pass } = fakeAudio();
  const el = (name) => made.find((e) => e.src === name);
  const before = { AudioContext: globalThis.AudioContext, Audio: globalThis.Audio };
  Object.assign(globalThis, { AudioContext: Ctx, Audio: El });
  t.after(() => Object.assign(globalThis, before));
  const m = createMusic({ tracks: recordings((name) => name) });
  m.setTense(0, 'greenwood');
  m.unlock();
  el('The Dorian March').emit('playing');
  assert.equal(m.track, 'The Dorian March');
  const finish = () => {
    el(m.track).emit('ended');
    assert.equal(m.track, null);
    pass(61);
    t.mock.timers.tick(100);
  };
  m.setTense(2, 'drownmoor');
  m.setTense(3);
  assert.equal(m.track, 'The Dorian March');
  m.setMap({ hunting: true, band: 4, country: 'emberwood' });
  assert.equal(m.track, 'Deep Terror');
  m.setHound(false);
  assert.equal(m.track, 'The Dorian March');
  finish();
  assert.equal(m.track, 'The Ancient Presence Stirs');
  assert.equal(el(m.track).loop, false);
  el(m.track).emit('error');
  assert.equal(m.track, 'The Forbidden Divinity');
  m.setTense(1, 'emberwood');
  finish();
  assert.equal(m.track, 'Emberwood');
  el(m.track).emit('error');
  assert.equal(m.track, "The Bard's Oath");
  m.setMap({ sanctuary: true });
  assert.equal(m.track, "The Bard's Oath");
  finish();
  assert.equal(m.track, "The Elder's Lute");
  m.setMap({ band: 0 });
  assert.equal(m.track, "The Elder's Lute");
});

test('the music menu lists every shipped MP3 exactly once and the field recordings are separate', () => {
  const listed = MUSIC_LIST.flatMap((g) => g.tracks.map(([name]) => name + '.mp3')).sort();
  const assets = new URL('../src/audio/assets/', import.meta.url);
  assert.equal(new Set(listed).size, listed.length);
  assert.deepEqual(listed, readdirSync(assets).filter((f) => f.endsWith('.mp3')).sort());
  assert.deepEqual(listed, Object.values(TRACKS).map((t) => t.file).sort());
  for (const name of listed) assert.ok(statSync(new URL(name, assets)).size > 100000, name);
  for (const name of ['wind', 'birds']) {
    assert.ok(statSync(new URL(`../src/audio/field/${name}.mp3`, import.meta.url)).size > 10000);
  }
});

for (const name of Object.keys(BATTLE)) {
  test(`the full-length ${name} stream enters at its cue, with the complete piece in the menu`, (t) => {
    const { battle } = recordings((file) => file);
    const { m, made, fetched } = engine(t, { battle });
    const { url, entry } = battle[name];
    const active = () => made.find((e) => e.src === url && !e.paused);
    m.prepare(name);
    assert.equal(active(), undefined);
    m.setBattle(name);
    assert.equal(m.track, url);
    assert.deepEqual([active().currentTime, active().loop], [entry, true]);
    assert.deepEqual(fetched, [], 'no full-song PCM buffers');
    m.setBattle(null);
    t.mock.timers.tick(4000);
    assert.equal(m.audition(url), true);
    assert.deepEqual([active().currentTime, active().loop], [0, false]);
    active().emit('ended');
    assert.equal(m.track, null);
    m.audition(null);
    assert.equal(m.track, 'calm-a');
  });
}

test('the map clears for the first hit but can still be heard as a fight resumes', async (t) => {
  const { m, el, pass, settled } = engine(t);
  m.setBattle('fight');
  await settled();
  t.mock.timers.tick(300); // Includes the 150 ms grace period before pausing a stream.
  assert.equal(el('calm-a').paused, true);
  pass(5);
  m.setBattle(null);
  pass(5);
  m.setBattle('fight');
  t.mock.timers.tick(300);
  assert.equal(el('calm-a').paused, false);
  t.mock.timers.tick(600);
  assert.equal(el('calm-a').paused, true);
});

test('timed battle loops still hand over on the first downbeat after a loop', async (t) => {
  const battle = BATTLE;
  const { m, pass, settled, voices } = engine(t, { battle });
  m.setBattle('boss1');
  await settled();
  const { loopEnd, beatsPerBar, bpm } = battle.boss1;
  pass(loopEnd + 0.2);
  m.setBattle('boss2');
  assert.equal(voices.at(-1).buffer.url, battle.boss2.url);
  assert.equal(voices.at(-1).from, 0);
  assert.ok(Math.abs(voices.at(-1).at - (loopEnd + beatsPerBar * 60 / bpm)) < 1 / 44100);
});

test('a fight’s track takes over once it is ready, the map’s waits where it was, and the next fight takes it up at the bar', async (t) => {
  const { m, el, sounding, pass, settled, fetched } = engine(t);
  el('calm-a').currentTime = 30;
  m.setBattle('fight');
  assert.equal(m.track, 'calm-a', 'until it is ready the map’s plays on');
  await settled();
  assert.equal(m.track, 'fight');
  const [v] = sounding('fight');
  assert.deepEqual([v.from, v.loop, v.loopStart, v.loopEnd], [0, true, 0, 16]);
  t.mock.timers.tick(2000);
  assert.equal(el('calm-a').paused, true);
  pass(5);
  m.setBattle(null);
  assert.deepEqual([m.track, el('calm-a').paused, el('calm-a').currentTime], ['calm-a', false, 30]);
  pass(20);
  assert.equal(sounding('fight').length, 0);
  // Another fight, soon: from the bar the last was in (five seconds in: the one at four).
  m.setBattle('fight');
  assert.deepEqual(sounding('fight').map((x) => x.from), [4]);
  assert.equal(fetched.length, 1);
  m.setBattle(null);
  // Long after, it has been let go, and starts from its top.
  t.mock.timers.tick(91000);
  assert.deepEqual(m.decoded, []);
  pass(100);
  m.setBattle('fight');
  await settled();
  assert.equal(sounding('fight').at(-1).from, 0);
});

test('a fight over before its track is ready never sounds it', async (t) => {
  const { m, voices, settled } = engine(t);
  m.setBattle('fight');
  m.setBattle(null);
  await settled();
  assert.deepEqual([m.track, voices.length], ['calm-a', 0]);
});

test('the warden’s phases change on the bar line, and a change during a change is safe', async (t) => {
  const { m, sounding, voices, pass, settled } = engine(t);
  m.setBattle('boss1');
  await settled();
  assert.deepEqual(m.decoded.map((d) => d.name), ['boss1', 'boss2'], 'the next one is ready');
  pass(4.5);
  m.setBattle('boss2');
  assert.equal(voices.at(-1).buffer.url, 'boss2');
  assert.ok(Math.abs(voices.at(-1).at - 6) < 1e-6, 'bars are two seconds');
  assert.ok(sounding('boss1')[0].until > 6, 'the first plays up to the line');
  // Back, and on to the third, before the line: what waited is never heard, and the first goes on.
  m.setBattle('boss1');
  assert.equal(m.track, 'boss1');
  assert.equal(sounding('boss2').length, 0);
  assert.ok(sounding('boss1')[0].until > 1000);
  assert.equal(sounding('boss1').length, 1, 'not started again');
  m.setBattle('boss2');
  m.setBattle('boss3');
  assert.equal(m.track, 'boss2', 'the third is not ready: the second comes in meanwhile');
  await settled();
  assert.equal(m.track, 'boss3');
  assert.ok(Math.abs(voices.at(-1).at - 6) < 1e-6);
  assert.equal(sounding('boss2').length, 0, 'and now it is not needed');
  pass(3);
  t.mock.timers.tick(3000);
  assert.equal(sounding('boss1').length, 0);
  assert.equal(sounding('boss3').length, 1);
  assert.ok(m.decoded.length <= 2, 'no more than two are held');
  // It falls: the Way Down once, over the map's and whatever the Wake does, then the map's.
  m.playWayDown();
  m.setBattle(null);
  m.setTense(1);
  assert.equal(m.track, 'way-down');
});

test('after the Way Down the map’s music; a new fight ends it', async (t) => {
  const { m, el, settled } = engine(t);
  m.playWayDown();
  assert.equal(m.track, 'way-down');
  assert.equal(el('way-down').loop, false);
  el('way-down').emit('ended');
  assert.equal(m.track, 'calm-a');
  m.playWayDown();
  m.setBattle('fight');
  await settled();
  assert.equal(m.track, 'fight');
  m.setBattle(null);
  assert.equal(m.track, 'calm-a');
});

test('the cliff stair ends the victory cue and holds the theme until the wanderer leaves', (t) => {
  const { m, el } = engine(t);
  el('calm-a').currentTime = 23;
  m.playWayDown();
  assert.equal(m.track, 'way-down');
  m.setMap({ descent: true });
  assert.equal(m.track, 'title');
  assert.ok(el('title').loop);
  assert.equal(el('way-down').ramp.target, 0);
  el('title').currentTime = 45;
  m.setMap({ descent: true, hunting: true, wakestorm: true });
  assert.equal(m.track, 'title');
  assert.equal(el('title').currentTime, 45);
  m.setMap({ hunting: true });
  assert.equal(m.track, 'hound');
  m.setMap({});
  assert.equal(m.track, 'calm-a');
  assert.equal(el('calm-a').currentTime, 23);
});

test('a track that is missing is passed over, and the recorded music goes on', async (t) => {
  const { m, el, settled, fetched, offline } = engine(t, { gone: ['fight', 'boss2', 'boss3'], offline: ['keeper'] });
  m.setBattle('fight');
  await settled();
  assert.equal(m.track, 'calm-a');
  assert.equal(m.isMissing('fight'), true);
  m.setBattle(null);
  // The warden's second can't be had: its first plays on; nor the third.
  m.setBattle('boss1');
  await settled();
  m.setBattle('boss2');
  await settled();
  assert.equal(m.track, 'boss1');
  m.setBattle('boss3');
  await settled();
  assert.equal(m.track, 'boss1');
  m.setBattle(null);
  // No connection: tried again at the next fight.
  m.setBattle('keeper');
  await settled();
  assert.equal(m.track, 'calm-a');
  m.setBattle(null);
  offline.length = 0;
  m.setBattle('keeper');
  await settled();
  assert.equal(m.track, 'keeper');
  m.setBattle(null);
  assert.equal(fetched.filter((u) => u === 'fight').length, 1, 'not asked for again');
  // The streamed ones the same; only with no calm track left is it the score's turn.
  m.playWayDown();
  el('way-down').emit('error');
  assert.equal(m.track, 'calm-a');
  el('calm-a').emit('error');
  assert.equal(m.track, 'calm-b');
  el('calm-b').emit('error');
  el('set-out').emit('error');
  assert.equal(m.track, null);
});

test('a new world’s first calm track is the one marked so', (t) => {
  const { m, el, pass } = engine(t);
  el('set-out').currentTime = 50;
  m.newWorld();
  assert.deepEqual([m.track, el('set-out').currentTime], ['set-out', 0]);
  // While the title track lingers, it is the next.
  m.setTitle(true);
  m.newWorld();
  m.setTitle(false, { linger: true });
  assert.equal(m.track, 'title');
  el('title').currentTime = 96;
  el('title').emit('ended');
  assert.equal(m.track, null);
  pass(68);
  t.mock.timers.tick(100);
  assert.equal(m.track, 'set-out');
});

test('only a natural ending starts the 35–60 second rest', (t) => {
  const { m, el, pass } = engine(t);
  t.mock.timers.tick(100);
  pass(240);
  const song = el('calm-a');
  song.currentTime = song.duration - 1;
  song.emit('timeupdate');
  t.mock.timers.tick(100);
  assert.equal(m.track, 'calm-a');
  song.emit('ended');
  pass(34);
  t.mock.timers.tick(100);
  assert.equal(m.track, null);
  pass(27);
  t.mock.timers.tick(100);
  assert.equal(m.track, 'calm-b');
});

test('battle over hunt over Wakestorm, then resume the original song', async (t) => {
  const { m, el, settled } = engine(t);
  el('calm-a').currentTime = 48;
  m.setMap({ wakestorm: true, band: 1 });
  t.mock.timers.tick(2000);
  assert.equal(m.track, null);
  assert.equal(el('calm-a').paused, true);
  m.setHound(true);
  assert.equal(m.track, 'hound');
  m.setBattle('fight');
  await settled();
  assert.equal(m.track, 'fight');
  m.setBattle(null);
  assert.equal(m.track, 'hound');
  m.setHound(false);
  assert.equal(m.track, null);
  m.setMap({ band: 1 });
  assert.deepEqual([m.track, el('calm-a').currentTime], ['calm-a', 48]);
});

test('a song finishing during the battle fade is not replayed on return', async (t) => {
  const { m, el, settled } = engine(t);
  m.setBattle('fight');
  await settled();
  el('calm-a').emit('ended');
  assert.equal(m.track, 'fight');
  m.setBattle(null);
  assert.equal(m.track, 'calm-b');
});

test('a quiet stretch survives travel and previews, but yields promptly to danger', async (t) => {
  const { m, el, pass, settled } = engine(t);
  const quiet = () => {
    t.mock.timers.tick(100);
    el(m.track).emit('ended');
    t.mock.timers.tick(100);
    assert.equal(m.track, null);
  };
  quiet();
  m.setTense(1, 'emberwood');
  assert.equal(m.track, null);
  m.audition('high-1');
  assert.equal(m.track, 'high-1');
  m.audition(null);
  assert.equal(m.track, null);
  m.setHound(true);
  assert.deepEqual([m.track, el('hound').loop], ['hound', true]);
  pass(200);
  t.mock.timers.tick(100);
  assert.equal(m.track, 'hound');
  m.setHound(false);
  quiet();
  m.setBattle('fight');
  await settled();
  assert.equal(m.track, 'fight');
  m.setBattle(null);
  assert.equal(m.track, 'high-1');
});

test('a country can replay its theme and Surging waits for the gap to end', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { Ctx, El, el, pass } = fakeAudio();
  const before = { AudioContext: globalThis.AudioContext, Audio: globalThis.Audio };
  Object.assign(globalThis, { AudioContext: Ctx, Audio: El });
  t.after(() => Object.assign(globalThis, before));
  const m = createMusic({ tracks: recordings((name) => name) });
  m.setMap({ country: 'drownmoor' });
  m.unlock();
  const stream = el('Drownmoor');
  stream.emit('playing');
  assert.equal(stream.loop, false);
  stream.currentTime = 95;
  stream.emit('ended');
  assert.equal(m.track, null);
  t.mock.timers.tick(8000);
  assert.deepEqual([stream.paused, stream.currentTime], [true, 0]);
  pass(68);
  t.mock.timers.tick(100);
  assert.deepEqual([m.track, stream.paused], ['Drownmoor', false]);
  stream.emit('ended');
  m.setTense(3);
  assert.equal(m.track, null);
  pass(61);
  t.mock.timers.tick(100);
  assert.equal(m.track, "The Bell's Last Chime");
});

test('a fall takes the music down, and it comes back after', async (t) => {
  const { m, el, sounding, settled, pass } = engine(t);
  m.setBattle('keeper');
  await settled();
  t.mock.timers.tick(2000);
  m.setFalling(4.6);
  m.setBattle(null);
  assert.equal(m.track, null);
  assert.ok(sounding('keeper')[0].until > 4.6, 'fading, not cut');
  assert.equal(el('calm-a').paused, true, 'nothing under it');
  pass(5);
  m.setFalling(0);
  assert.equal(m.track, 'calm-a');
  assert.equal(el('calm-a').paused, false);
});

test('music off and on in a fight goes on with it, or with what the game has come to', async (t) => {
  const { m, sounding, settled } = engine(t);
  m.setBattle('boss1');
  await settled();
  m.toggle(false);
  t.mock.timers.tick(2000);
  m.toggle(true);
  assert.equal(m.track, 'boss1');
  assert.equal(sounding('boss1').length, 1);
  m.toggle(false);
  m.setBattle(null);
  m.toggle(true);
  assert.equal(m.track, 'calm-a');
});

test('listening from the Menu: any track from its top, then the game’s own where it was', async (t) => {
  const { m, el, voices, pass, settled } = engine(t);
  el('calm-a').currentTime = 30;
  // The one playing, from its top; stopped, it is quiet.
  assert.equal(m.audition('calm-a'), true);
  assert.equal(el('calm-a').currentTime, 0);
  m.audition('');
  assert.equal(m.track, null);
  t.mock.timers.tick(1000);
  assert.deepEqual([el('calm-a').paused, el('calm-a').currentTime], [true, 30]);
  // The warden's, one after another, on the bar.
  m.audition('boss1');
  assert.deepEqual(m.auditioning, { url: 'boss1', ready: false });
  await settled();
  assert.deepEqual(m.auditioning, { url: 'boss1', ready: true });
  pass(3);
  m.audition('boss2');
  assert.equal(m.auditioning.ready, false, 'it waits for the line');
  assert.ok(Math.abs(voices.at(-1).at - 4) < 1e-6);
  pass(1.5);
  assert.equal(m.auditioning.ready, true);
  // One that plays once is over when it ends; what the game does meanwhile is not heard.
  m.audition('way-down');
  m.setTense(1);
  assert.equal(m.track, 'way-down');
  el('way-down').emit('ended');
  assert.deepEqual([m.track, m.auditioning.url], [null, '']);
  m.setTense(0);
  m.audition(null);
  assert.deepEqual([m.track, m.auditioning, el('calm-a').currentTime], ['calm-a', null, 30]);
  assert.equal(m.audition('nothing'), false);
  m.toggle(false);
  assert.equal(m.audition('boss1'), false, 'not with the music off');
});

test('what a row of the Menu’s list says', () => {
  const at = { on: true, missing: false, chosen: false, ready: true, playing: false };
  assert.deepEqual(musicRow('Any fight', at), { note: 'Any fight', button: 'Play', disabled: false });
  assert.equal(musicRow('Any fight', { ...at, playing: true }).note, 'Any fight · playing');
  assert.deepEqual(musicRow('Any fight', { ...at, chosen: true, ready: false }), { note: 'Coming in…', button: 'Stop', disabled: false });
  assert.equal(musicRow('Any fight', { ...at, missing: true }).disabled, true);
  assert.equal(musicRow('Any fight', { ...at, on: false }).disabled, true);
});

test('the sounds have a volume of their own, at first the one that was saved for both', () => {
  const kept = new Map([['everwake-volume', '0.4']]);
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  let m = createMusic({ storage });
  assert.deepEqual([m.volume, m.soundVolume], [0.4, 0.4]);
  m.setVolume(0.9);
  m = createMusic({ storage });
  assert.deepEqual([m.volume, m.soundVolume], [0.9, 0.4], 'moving one leaves the other');
  m.setSoundVolume(0.2);
  assert.deepEqual([createMusic({ storage }).volume, createMusic({ storage }).soundVolume], [0.9, 0.2]);
  assert.equal(createMusic().soundVolume, 1);
});

test('ambience inherits the old sound level and keeps its own setting from then on', () => {
  const kept = new Map([['everwake-volume', '0.5'], ['everwake-sound-volume', '0.7']]);
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  const m = createMusic({ storage });
  assert.equal(m.ambienceVolume, 0.7);
  m.setSoundVolume(0.3);
  m.setVolume(0);
  assert.equal(createMusic({ storage }).ambienceVolume, 0.7);
  assert.equal(m.setAmbienceVolume(1.2), 1);
  assert.equal(m.setAmbienceVolume(-1), 0);
  m.setAmbienceVolume(0.55);
  const next = createMusic({ storage });
  assert.deepEqual([next.volume, next.soundVolume, next.ambienceVolume], [0, 0.3, 0.55]);
});

test('sound a phone has cut off (a call, Siri) comes back with the next tap, and its refusals are not errors', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { Ctx, El, el } = fakeAudio();
  const heard = {};
  let latest = null;
  class Phone extends Ctx { constructor() { super(); latest = this; } }
  const before = { AudioContext: globalThis.AudioContext, Audio: globalThis.Audio, addEventListener: globalThis.addEventListener, document: globalThis.document };
  Object.assign(globalThis, { AudioContext: Phone, Audio: El, addEventListener: (type, fn) => { (heard[type] ??= []).push(fn); },
    document: { hidden: false, addEventListener: (type, fn) => { (heard[type] ??= []).push(fn); } } });
  t.after(() => Object.assign(globalThis, before));
  const refused = [];
  const onRefusal = (err) => refused.push(err);
  process.on('unhandledRejection', onRefusal);
  t.after(() => process.off('unhandledRejection', onRefusal));
  const m = createMusic({ tracks: { calm: ['calm'], high: ['high'] } });
  const tap = () => { for (const fn of heard.pointerup ?? []) fn(); };
  tap();
  assert.equal(latest, null, 'nothing before it is unlocked');
  m.unlock();
  const own = latest ?? assert.fail('no context');
  let asked = 0;
  own.resume = () => { asked++; return Promise.reject(new Error('Failed to start the audio device')); };
  tap();
  assert.equal(asked, 0, 'while it runs a tap leaves it alone');
  own.state = 'interrupted';
  el('calm').pause();
  for (const fn of heard.visibilitychange) fn();
  await new Promise(setImmediate);
  own.resume = () => { asked++; own.state = 'running'; return Promise.resolve(); };
  el('calm').pause();
  tap();
  assert.deepEqual([own.state, el('calm').paused], ['running', false]);
  assert.equal(asked, 2);
  assert.deepEqual(refused, []);
});
