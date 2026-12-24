import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../tools/previewReach.js?orders';
import { fakeAudio } from './helpers/fakeAudio.js';
import { createMusic, createSeaScore, recordings, battleTrackOf, TRACKS } from '../src/audio/music.js';
import { SEA_THEMES } from '../src/audio/recordings.js';
import { seaBattleTrack, SETTLED } from '../src/audio/seaMusic.js';
import { reachWeather, thundery } from '../src/audio/seaBed.js';
import { ambienceLevels } from '../src/audio/ambience.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { REGIONS } from '../src/data/archipelago.js';

const NAMES = Object.fromEntries(Object.entries(TRACKS).map(([key, t]) => [key, t.name]));
/** One port in each sea, along a line. */
const ports = REGIONS.map((ids, i) => ({ id: ids.at(-1), landing: { water: { q: 100 * i, r: 200 } } }));
const world = { islands: ports };
const ship = (sea, more = {}) => ({ shore: null, chains: 6, at: { q: 100 * sea, r: 200 }, wake: 10, miles: 40, battle: null, ...more });

test('each sea has its own song, the quay the home one, and where the sea should be heard there is none', () => {
  const at = (s) => createSeaScore()(s, world);
  assert.deepEqual(at(null), { theme: 'quay', hush: false, battle: null }, 'before there is a ship');
  assert.equal(at(ship(0, { shore: 'harbour' })).theme, 'quay');
  const songs = REGIONS.map((_, i) => SEA_THEMES[at(ship(i)).theme]);
  assert.deepEqual(songs, ['title', 'drownmoor', 'divinity', 'presence', 'emberwood', 'bell']);
  assert.equal(new Set(songs).size, 6);
  assert.deepEqual(at(ship(2, { shore: 'floe' })), { theme: 'sea2', hush: false, battle: null }, 'ashore: the sea’s own');
  for (const more of [{ storm: true }, { wake: 70 }, { dive: {} }, { below: {}, shore: 'floe' }]) {
    assert.deepEqual(at(ship(2, more)), { theme: 'sea2', hush: true, battle: null }, JSON.stringify(more));
  }
});

test('a sea battle’s track: guns, a guardian, and the Leviathan’s phases', () => {
  const fight = (b, more) => createSeaScore()(ship(1, { battle: { hp: 30, phase: 0, ...b }, ...more }), world);
  assert.equal(seaBattleTrack(ship(1)), null);
  assert.equal(fight({ kind: 'corsair', boss: false }).battle, 'fight');
  assert.equal(fight({ kind: 'queen', boss: true }).battle, 'keeper');
  assert.deepEqual([0, 1, 2, 3].map((phase) => fight({ kind: 'leviathan', boss: true, phase }).battle), ['boss1', 'boss2', 'boss3', 'boss3']);
  // Sunk, with the prize still to choose: the sea's song again, but silence before a chain breaks or the morning comes.
  assert.deepEqual(fight({ kind: 'corsair', hp: 0 }, { quarry: 'gulls' }), { theme: 'sea1', hush: false, battle: null });
  assert.deepEqual(fight({ kind: 'queen', boss: true, hp: 0 }, { quarry: 'guardian' }), { theme: 'sea1', hush: true, battle: null });
  assert.equal(fight({ kind: 'leviathan', boss: true, hp: 0 }, { quarry: 'abyss' }).hush, true);
});

test('sailing along a border does not swap the songs back and forth', () => {
  const score = createSeaScore();
  const s = ship(0);
  assert.equal(score(s, world).theme, 'sea0');
  const themes = [];
  for (const sea of [1, 0, 1, 1, 0, 0]) {
    s.miles++;
    s.at = { q: 100 * sea, r: 200 };
    themes.push(score(s, world).theme);
  }
  assert.deepEqual(new Set(themes), new Set(['sea0']));
  s.at = { q: 100, r: 200 };
  for (let i = 0; i <= SETTLED; i++, s.miles++) themes.push(score(s, world).theme);
  assert.equal(themes.at(-1), 'sea1');
  assert.equal(themes.at(-2), 'sea0');
  // In port there is no doubt.
  Object.assign(s, { at: { q: 300, r: 200 }, shore: 'flint' });
  assert.equal(score(s, world).theme, 'sea3');
});

test('an island captain has the great foes’ track, his men the ordinary one', () => {
  const captains = Object.keys(ENEMY_TYPES).filter((id) => ENEMY_TYPES[id].staged && !ENEMY_TYPES[id].guardian);
  assert.equal(captains.length, 6);
  for (const type of captains) assert.equal(battleTrackOf([{ type }]), 'keeper', type);
  assert.equal(battleTrackOf([{ type: 'saltHook' }]), 'fight');
});

/** The real engine and the real tracks on stand-in audio. `at`: what the game would tell it. */
function play(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const fake = fakeAudio();
  const before = { AudioContext: globalThis.AudioContext, Audio: globalThis.Audio };
  Object.assign(globalThis, { AudioContext: fake.Ctx, Audio: fake.El });
  t.after(() => Object.assign(globalThis, before));
  const m = createMusic({ tracks: recordings((name) => name) });
  const score = createSeaScore();
  const at = (s) => {
    const { theme, hush, battle } = score(s, world);
    m.setMap({ theme, hush });
    m.setBattle(battle);
    return m.track;
  };
  const wait = (seconds) => { fake.pass(seconds); t.mock.timers.tick(Math.min(seconds, 10) * 1000); };
  return { m, at, wait, ...fake };
}
/** The stream sounding (the map's and the battle's players of one recording are two). */
const heard = (made) => made.filter((e) => !e.paused && e.ramp?.target > 0);

test('a voyage: the quay, two seas, a fight, a squall and a rest', (t) => {
  const { m, at, wait, made } = play(t);
  const s = ship(0, { shore: 'harbour' });
  at(s);
  m.unlock();
  made.find((e) => e.src === NAMES.lute).emit('playing');
  assert.equal(m.track, NAMES.lute);
  s.shore = null;
  assert.equal(at(s), NAMES.title);
  const [first] = heard(made);
  assert.equal(first.ramp.at, 6, 'a gentle crossfade');
  first.currentTime = 60;
  wait(8);
  // The map, the Waterline and the dock ask again and again: nothing starts over.
  const streams = made.length;
  for (const shore of ['crown', null, 'crown', null]) { s.shore = shore; at(s); }
  assert.deepEqual([m.track, first.currentTime, first.paused, made.length], [NAMES.title, 60, false, streams]);
  // A fight, and back to the same place in the song.
  s.battle = { kind: 'corsair', hp: 20, boss: false };
  assert.equal(at(s), NAMES.anvil);
  assert.equal(heard(made)[0].currentTime, 41);
  wait(8);
  s.battle = { kind: 'kraken', hp: 20, boss: true };
  assert.equal(at(s), NAMES.presence);
  assert.equal(heard(made)[0].currentTime, 91);
  wait(8);
  s.battle = null;
  assert.equal(at(s), NAMES.title);
  assert.equal(first.currentTime, 60);
  // A squall is heard alone.
  s.storm = true;
  assert.equal(at(s), null);
  wait(8);
  assert.equal(first.paused, true);
  s.storm = false;
  assert.equal(at(s), NAMES.title);
  assert.equal(first.currentTime, 60);
  // The song ends: the sea alone for 35 to 60 seconds, through a dive too, and then the same sea's song.
  first.emit('ended');
  assert.equal(m.track, null);
  wait(20);
  s.dive = {};
  at(s);
  s.dive = null;
  assert.equal(at(s), null, 'still resting');
  wait(14);
  assert.equal(m.track, null);
  wait(27);
  assert.equal(m.track, NAMES.title);
  // The next sea has its own at once. Back in the first, its song goes on from where it was.
  first.currentTime = 30;
  Object.assign(s, { at: { q: 100, r: 200 }, shore: 'court' });
  assert.equal(at(s), NAMES.drownmoor);
  wait(8);
  Object.assign(s, { at: { q: 0, r: 200 }, shore: 'crown' });
  assert.equal(at(s), NAMES.title);
  assert.equal(first.currentTime, 30);
});

test('the Menu’s choice wins at sea, and gives the sea’s song back where it was', (t) => {
  const { m, at, made } = play(t);
  const s = ship(1);
  at(s);
  m.unlock();
  const [song] = heard(made);
  song.emit('playing');
  song.currentTime = 33;
  assert.ok(m.audition(NAMES.hound));
  assert.equal(m.track, NAMES.hound);
  s.storm = true;
  at(s);
  Object.assign(s, { at: { q: 200, r: 200 }, shore: 'floe', storm: false });
  at(s);
  s.battle = { kind: 'corsair', hp: 9 };
  at(s);
  assert.equal(m.track, NAMES.hound, 'whatever the ship does');
  s.battle = null;
  Object.assign(s, { at: { q: 100, r: 200 }, shore: 'court' });
  at(s);
  m.audition(null);
  assert.deepEqual([m.track, song.currentTime], [NAMES.drownmoor, 33]);
});

test('a chain breaks in silence, then the bell once from its start, then the sea', (t) => {
  const { m, at, wait, made } = play(t);
  const s = ship(5, { battle: { kind: 'admiral', hp: 20, boss: true }, quarry: 'guardian' });
  at(s);
  m.unlock();
  heard(made)[0].emit('playing');
  assert.equal(m.track, NAMES.presence);
  s.battle.hp = 0;
  assert.equal(at(s), null, 'the guardian is down');
  s.battle = null;
  s.quarry = null;
  at(s);
  assert.equal(m.playOnce('chain', 5), true);
  assert.equal(m.track, null);
  wait(4);
  assert.equal(m.track, null);
  wait(1.1);
  assert.equal(m.track, NAMES.bell);
  const [bell] = heard(made);
  assert.deepEqual([bell.currentTime, bell.loop], [0, false]);
  at(s);
  assert.equal(m.playOnce('chain', 5), true, 'replaying the view does not start it again');
  assert.equal(heard(made)[0], bell);
  bell.emit('ended');
  assert.equal(m.track, null, 'a rest');
  wait(62);
  assert.equal(m.track, NAMES.bell);
  assert.notEqual(heard(made)[0], bell, 'the Mourning Sea’s own stream of it');
  // Another fight ends the piece for good.
  m.playOnce('dawn', 0);
  assert.equal(m.track, NAMES.title);
  assert.equal(heard(made)[0].currentTime, 0);
  s.battle = { kind: 'ghost', hp: 20 };
  assert.equal(at(s), NAMES.anvil);
  s.battle = null;
  assert.equal(at(s), NAMES.bell);
  // With the music off there is nothing to play, and nothing is kept for later.
  m.toggle(false);
  assert.equal(m.playOnce('chain', 0), false);
});

test('down in a vault the surf is far off, and a squall at sea thunders', () => {
  assert.equal(reachWeather(ship(0, { shore: 'gulls', below: {} }), world), 'vault');
  assert.equal(reachWeather(ship(0, { shore: 'gulls' }), world), 'coast');
  const [vault, coast] = ['vault', 'coast'].map((k) => ambienceLevels(k));
  assert.ok(vault.drip > 0 && vault.air > 0 && vault.surf < coast.surf / 2 && vault.muffle < 1000);
  assert.equal(thundery(ship(0, { storm: true }), world), true);
  assert.equal(thundery(ship(0, { wake: 80 }), world), true);
  assert.equal(thundery(ship(0), world), false);
  assert.equal(thundery(ship(0, { storm: true, shore: 'gulls' }), world), false);
  assert.equal(thundery(null, world), false, 'before there is a ship');
});
