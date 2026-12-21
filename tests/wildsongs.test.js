import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, floodWalkable } from '../src/world/world.js';
import { keepersOf } from '../src/systems/keepers.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { hexDistance, hexEquals, hexKey, hexNeighbor, hexNeighbors, hexesInRange } from '../src/world/hex.js';
import { tierOf } from '../src/world/tiers.js';
import { countryDef } from '../src/data/countries.js';
import { SONG_COUNTRIES, WILDSONGS, WONDERS } from '../src/data/wildsongs.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { songRanks, voices, answered } from '../src/systems/wildsongs.js';
import { BLOOM, capsAtStart, chainLength, glassPanes, hearWonders, peal, pulse } from '../src/systems/wonders.js';
import { createCombatReactions, battleRulesOf, startBattle } from '../src/systems/battleFlow.js';
import { defeat } from '../src/systems/combat.js';
import { finishExpedition } from '../src/systems/expedition.js';
import { createEnemyReaction } from '../src/systems/enemies.js';
import { nearestShelter, createWakestormReaction } from '../src/systems/wakestorm.js';
import { routeEstimate, wakeFloor } from '../src/systems/wake.js';
import { keptChips } from '../src/ui/expeditionText.js';
import { nextWonderAction, growAll } from './helpers/wonders.js';
import { winBattle } from './helpers/battle.js';
import { singleWorldSave } from './helpers/saves.js';

const world = createWorld('everwake', 85);
const at = (country, index = 0) => world.wonders.filter((w) => w.country === country)[index];
const plain = createTurnSystem();
const live = createTurnSystem({ reactions: createCombatReactions() });
const act = (game, action, turns = plain) => {
  const r = turns.perform(game, action);
  assert.ok(r.ok, JSON.stringify({ action, reason: r.reason }));
  return r.events;
};
const sing = (country, recall = false) => ({ type: 'sing', country, recall });
const save = (g) => serializeGame(g, { savedAt: 'test' });
const load = (data) => restoreGame(JSON.parse(JSON.stringify(data)), { radius: 85, makeWorld: () => world });
function roundTrip(g) {
  const data = save(g);
  const got = load(data);
  assert.equal(got.ok, true, got.error);
  assert.deepEqual(save(got.game), data);
  return got.game;
}
function stand(game, h) {
  game.player.position = { ...h };
  game.memory.observe(h, 4);
  game.memory.markWalked(h);
}
function begin(g, w) {
  stand(g, w.at);
  act(g, nextWonderAction(w, null, w.at));
}
function solve(g, w, reload = false) {
  begin(g, w);
  for (let i = 0; i < 12; i++) {
    const action = nextWonderAction(w, g.expedition.wonder, g.player.position);
    if (reload) g = roundTrip(g);
    const result = act(g, action);
    const done = result.find((e) => e.type === 'wonderAnswered');
    if (done) {
      assert.ok(!g.scene && !g.interior && !g.expedition.wonder);
      assert.ok(answered(g, w.id));
      assert.equal(done.country, w.country);
      assert.equal(g.journal.entries.filter((e) => e.type === 'wonderAnswered' && hexEquals(e.at, w.at)).length, 1);
      return g;
    }
  }
  assert.fail(w.country);
}

test('wonders respect the actual distance tier, accessible ground, sites, enemies and even growing fields', () => {
  assert.deepEqual(world.wonders, createWorld(world.seed, 85).wonders);
  const reach = new Set(floodWalkable(world.sanctuary, world.isWalkable).map(hexKey));
  const spawns = new Set(world.enemySpawns.map(hexKey));
  for (const country of SONG_COUNTRIES) {
    const list = world.wonders.filter((w) => w.country === country);
    const { tier } = countryDef(country);
    assert.equal(list.length, WONDERS.perCountry[tier]);
    for (const w of list) {
      assert.ok(w.id === hexKey(w.at) && reach.has(w.id));
      assert.equal(tierOf(world, w.at), tier);
      assert.ok(world.wonders.every((other) => other === w || hexDistance(w.at, other.at) >= 7));
      for (const h of hexesInRange(w.at, country === 'ashlands' ? 2 : 1)) {
        assert.equal(world.countryAt(h), country);
        assert.ok(world.isWalkable(h) && !world.poiAt(h) && !world.ruinRingAt(h));
        assert.ok(!world.resourceAt(h) && !spawns.has(hexKey(h)));
        assert.ok([h, ...hexNeighbors(h)].every((n) => !world.anomalyFieldAt(n)));
      }
    }
  }
  assert.deepEqual(createWorld('tiny', 12).wonders, []);
});

test('the first Pale Reach clearing on sim-11 has a short walking route despite a long detour at the border', () => {
  const w = createWorld('sim-11', 85);
  const site = w.wonders.find((p) => p.country === 'palereach');
  const steps = [];
  const reached = floodWalkable(w.sanctuary, w.isWalkable, steps);
  const i = reached.findIndex((h) => hexEquals(h, site.at));
  assert.ok(steps[i] >= hexDistance(w.sanctuary, site.at) && steps[i] <= 92);
});

test('a call pins a bearing, reveals no ground, and does not keep interrupting the same walk', () => {
  const g = createGame(world);
  assert.deepEqual(hearWonders(g), []);
  const w = at('emberwood');
  const h = hexesInRange(w.at, 7).find((p) => world.isWalkable(p) && hexDistance(w.at, p) === 7 && world.countryAt(p) === w.country);
  stand(g, h);
  const known = g.memory.knownCount;
  const events = hearWonders(g);
  assert.ok(events.some((e) => e.first && e.country === w.country));
  assert.equal(g.memory.knownCount, known);
  assert.ok(g.memory.isSighted(w.at) && !g.memory.isKnown(w.at));
  assert.deepEqual(hearWonders(g), []);
  assert.deepEqual(hearWonders(roundTrip(g)), []);
});

test('all six encounters can be won with normal actions, saving on every turn, and answered only once', () => {
  let g = createGame(world);
  for (const [i, country] of SONG_COUNTRIES.entries()) {
    const w = at(country);
    g = solve(g, w, true);
    assert.equal(songRanks(g)[country], 1);
    assert.equal(voices(g).max, i === 5 ? 3 : i >= 3 ? 2 : 1);
    stand(g, w.at);
    assert.equal(nearestShelter(g).kind, 'wonder');
    assert.ok(!plain.perform(g, nextWonderAction(w, null, w.at)).ok);
  }
  assert.deepEqual(voices(g), { max: 3, left: 3 });
  roundTrip(g);
});

test('all rotations of glass and all garden openings are legal and solvable', () => {
  const origin = { q: 0, r: 0 };
  for (let seed = 0; seed < 500; seed++) {
    const w = { at: origin, seed };
    const panes = glassPanes(w);
    assert.equal(new Set(panes.map(hexKey)).size, panes.length);
    panes.forEach((p, i) => {
      assert.equal(hexDistance(panes[i - 1] ?? origin, p), 1);
      assert.ok(hexDistance(origin, p) <= 2 && !hexEquals(p, origin));
    });
    const mask = capsAtStart(w);
    assert.notEqual(mask, BLOOM);
    assert.ok(growAll(mask).length >= 2);
    assert.equal(growAll(mask).reduce((m, i) => pulse(m, i), mask), BLOOM);
    const crossed = capsAtStart(w, true);
    assert.equal(growAll(crossed, true).length, 3);
    assert.equal(growAll(crossed, true).reduce((m, i) => pulse(m, i, true), crossed), BLOOM);
  }
});

test('all six second verses can be learned and saved between every pair of turns', () => {
  let g = createGame(world);
  for (const country of SONG_COUNTRIES) {
    g = solve(g, at(country));
    g = solve(g, at(country, 1), true);
    assert.equal(songRanks(g)[country], 2);
  }
  assert.equal(roundTrip(g).zoneProgress.wonders.length, 12);
});

test('a saved garden must still be possible to finish under its own rules', () => {
  for (const second of [false, true]) {
    const g = createGame(world);
    if (second) g.zoneProgress.wonders = [at('gloamwood').id];
    begin(g, at('gloamwood', 1));
    const data = save(g);
    // A single dark cap is reachable only after the roots cross.
    data.expedition.wonder.caps = BLOOM - 1;
    assert.equal(load(data).ok, second);
    data.expedition.wonder.caps = BLOOM;
    assert.equal(load(data).ok, false);
  }
});

test('an attack on the Listen turn and a saved fight leave the snow echoes on their first beat', () => {
  let g = createGame(world);
  // (The seals broken, so the wolf is a plain one: sealed ground is tests/sealedGround.test.js's.)
  for (const k of keepersOf(g)) k.health = 0;
  g.progress.quests = ['keeper'];
  const w = at('palereach', 1);
  g.zoneProgress.wonders = [at(w.country).id];
  stand(g, w.at);
  g.enemies.add('wolf', hexNeighbor(w.at, 0), undefined, { mode: 'hunting', transient: true });
  act(g, nextWonderAction(w, null, w.at), live);
  assert.ok(g.battle);
  const first = { id: w.id, second: true, tracks: [w.at] };
  assert.deepEqual(g.expedition.wonder, first);
  g = roundTrip(g);
  winBattle(live, g, { sturdy: false });
  assert.deepEqual(g.expedition.wonder, first);
  g = roundTrip(g);
  for (let i = 0; i < 7; i++) act(g, nextWonderAction(w, g.expedition.wonder, g.player.position));
  assert.equal(songRanks(g).palereach, 2);
});

test('the paired bells slip out of balance, cannot be hauled past the lip, and recover on the same attempt', () => {
  const g = createGame(world);
  const w = at('drownmoor', 1);
  g.zoneProgress.wonders = [at(w.country).id];
  begin(g, w);
  const pull = (act) => ({ type: 'wonder', id: w.id, act });
  const left = pull('haul');
  const right = pull('haulRight');
  const toll = pull('toll');
  act(g, left);
  assert.ok(act(g, left).some((e) => e.type === 'bellHauled' && e.slipped && e.links === 0));
  assert.equal(g.expedition.wonder.teeth, 1);
  for (const action of [toll, left, right, toll, left, left]) act(g, action);
  const before = save(g);
  assert.equal(plain.perform(g, left).reason, 'bellUp');
  assert.deepEqual(before, save(g));
  g.player.health = WONDERS.bite;
  assert.equal(plain.perform(g, right).reason, 'fatalBite');
  act(g, toll);
  assert.ok(act(g, right).some((e) => e.type === 'wonderAnswered' && e.rank === 2));
  assert.equal(g.player.health, WONDERS.bite);
});

test('the second peal takes exactly the heard tune backwards, even after a wrong note', () => {
  const g = createGame(world);
  const w = at('barrowdowns', 1);
  g.zoneProgress.wonders = [at(w.country).id];
  stand(g, w.at);
  const [{ tune }] = act(g, { type: 'wonder', act: 'listen', id: w.id });
  const ring = (note) => act(g, { type: 'wonder', act: 'ring', id: w.id, note });
  for (const note of tune) ring(note);
  assert.ok(!answered(g, w.id));
  ring((tune.at(-1 - g.expedition.wonder.rung) + 1) % 3);
  ring(tune.at(-1));
  assert.equal(g.expedition.wonder.rung, 1);
  ring(tune.at(-1));
  assert.equal(g.expedition.wonder.rung, 0);
  for (const note of tune.toReversed()) ring(note);
  assert.ok(answered(g, w.id));
});

test('a lost wandering spark returns to its original pane, and the last step has to bring it home', () => {
  const g = createGame(world);
  const w = at('ashlands', 1);
  g.zoneProgress.wonders = [at(w.country).id];
  begin(g, w);
  const step = (to) => act(g, { type: 'move', to });
  const path = glassPanes(w).reverse();
  if (hexDistance(path[0], w.at) > 1) step(hexNeighbors(w.at).find((h) => hexDistance(h, path[0]) === 1));
  assert.deepEqual(g.expedition.wonder.crossed, []);
  step(path[0]);
  step(path[1]);
  step(path[0]);
  assert.equal(g.expedition.wonder.broken, true);
  step(path[1]);
  assert.deepEqual(g.expedition.wonder.crossed, []);
  for (const h of path) step(h);
  assert.equal(g.expedition.wonder.crossed.length, path.length);
  assert.ok(!answered(g, w.id));
  step(w.at);
  assert.ok(answered(g, w.id));
});

test('the bell offers a real risk, a safe toll, and no fatal or stale presses', () => {
  const g = createGame(world);
  const w = at('drownmoor');
  const haul = { type: 'wonder', act: 'haul', id: w.id };
  const toll = { ...haul, act: 'toll' };
  begin(g, w);
  assert.equal(plain.perform(g, toll).ok, false);
  act(g, haul); act(g, haul);
  g.player.health = WONDERS.bite;
  const before = save(g);
  assert.equal(plain.perform(g, haul).reason, 'fatalBite');
  assert.deepEqual(save(g), before);
  act(g, toll);
  assert.equal(g.expedition.wake, WONDERS.tollWake);
  assert.equal(g.expedition.wonder.teeth, 3);
  const h = createGame(world);
  begin(h, w);
  const hp = h.player.health;
  for (let i = 0; i < chainLength(w) / 2; i++) act(h, haul);
  assert.equal(h.player.health, hp - WONDERS.bite);
  assert.ok(answered(h, w.id));
  assert.equal(plain.perform(h, haul).ok, false);
});

test('a wrong peal can be retried, broken glass resets at the middle, leaving never traps the traveller', () => {
  const g = createGame(world);
  const w = at('barrowdowns');
  begin(g, w);
  const note = (n) => ({ type: 'wonder', act: 'ring', id: w.id, note: n });
  act(g, note(peal(w)[0]));
  assert.equal(g.expedition.wonder.rung, 1);
  assert.equal(plain.perform(g, note(3)).ok, false);
  act(g, note((peal(w)[1] + 1) % 3));
  assert.equal(g.expedition.wonder.rung, 0);
  act(g, { type: 'move', to: hexNeighbor(w.at, 1) });
  assert.ok(!g.expedition.wonder && !g.zoneProgress.wonders);
  const a = at('ashlands');
  begin(g, a);
  const panes = glassPanes(a);
  for (const to of [panes[0], panes[1], panes[0]]) act(g, { type: 'move', to });
  assert.equal(g.expedition.wonder.broken, true);
  act(g, { type: 'move', to: a.at });
  for (const to of panes) act(g, { type: 'move', to });
  assert.ok(answered(g, a.id));
});

test('the second answer strengthens a song, later ones renew a voice and shelters persist through a fall', () => {
  const g = createGame(world);
  solve(g, at('emberwood'));
  act(g, sing('emberwood'));
  assert.equal(voices(g).left, 0);
  solve(g, at('emberwood', 1));
  assert.equal(songRanks(g).emberwood, 2);
  assert.equal(voices(g).left, 1);
  solve(g, at('emberwood', 2));
  assert.equal(voices(g).left, 1);
  assert.equal(g.expedition.tally.kept.filter((k) => k.kind === 'wildsong').length, 2);
  const report = finishExpedition(g, defeat(g));
  assert.ok(JSON.stringify(keptChips(report)).includes('Hartstride II'));
  const back = roundTrip(g);
  assert.ok(setOut(back).ok);
  assert.deepEqual(voices(back), { max: 1, left: 1 });
  assert.ok(!back.expedition.songs);
  act(back, sing('emberwood'));
  assert.equal(back.expedition.songs.stride, WILDSONGS.emberwood.steps[1]);
  stand(back, at('emberwood').at);
  back.expedition.wakestorm = { left: 1, struck: false };
  const events = act(back, { type: 'wait' }, createTurnSystem({ reactions: [createWakestormReaction()] }));
  assert.ok(events.some((e) => e.type === 'wakestormStruck' && e.damage === 0 && e.shelter === 'wonder'));
});

test('Hartstride covers exactly its steps, including Breaking, with the same cost on the route preview', () => {
  const g = createGame(world);
  const w = at('emberwood');
  stand(g, w.at);
  g.zoneProgress.wonders = [w.id];
  act(g, sing(w.country));
  g.expedition.wake = 115;
  const path = Array.from({ length: 18 }, (_, i) => i % 2 ? w.at : hexNeighbor(w.at, 0));
  const preview = routeEstimate(g, path);
  const hp = g.player.health;
  for (const [i, to] of path.entries()) {
    act(g, { type: 'move', to });
    if (i < WILDSONGS.emberwood.steps[0]) {
      assert.equal(g.player.health, hp);
      assert.equal(g.expedition.wake, 115);
    }
  }
  assert.equal(g.player.health, preview.healthAfter);
  assert.equal(g.expedition.wake, preview.wakeAfter);
  assert.ok(preview.health > 0);
  assert.equal(plain.perform(g, sing(w.country)).reason, 'noVoice');
});

test('Reedveil turns back hunting beasts and protects the last step, never the Hound', () => {
  const g = createGame(world);
  const w = at('drownmoor');
  g.zoneProgress.wonders = [w.id];
  stand(g, w.at);
  const add = (type, dir) => g.enemies.add(type, hexNeighbor(w.at, dir), undefined, { mode: 'hunting', transient: true });
  const wolf = add('wolf', 0);
  const react = createTurnSystem({ reactions: [createEnemyReaction()] });
  act(g, sing(w.country), react);
  assert.equal(wolf.mode, 'returning');
  g.expedition.songs.veil = 1;
  const bear = add('bear', 2);
  const hound = add('hound', 4);
  const result = act(g, { type: 'move', to: hexNeighbor(w.at, 3) }, react);
  assert.equal(g.expedition.songs.veil, 0);
  assert.equal(bear.mode, 'returning');
  assert.equal(hound.mode, 'hunting');
  assert.ok(result.some((e) => e.type === 'songEnded'));
});

test('Graveguard and Starfire compose for one saved fight, and clear on victory', () => {
  let g = createGame(world);
  g.zoneProgress.wonders = [at('barrowdowns').id, at('ashlands').id, at('ashlands', 1).id];
  const base = battleRulesOf(g);
  act(g, sing('barrowdowns'));
  act(g, sing('ashlands'));
  const enemy = g.enemies.list.find((e) => !e.site && !e.pack && !e.elite && e.type === 'wolf');
  stand(g, hexNeighbors(enemy.position).find((h) => world.isWalkable(h) && !g.enemies.at(h)));
  const normal = battleRulesOf({ ...g, expedition: { ...g.expedition, songs: undefined } });
  startBattle(g, [enemy]);
  g = roundTrip(g);
  const rules = g.battle.rules();
  assert.equal(rules.startWard, Math.min(9, normal.startWard + 5));
  assert.equal(rules.thorns, base.thorns + 2);
  assert.equal(rules.cardsMore, base.cardsMore + 1);
  assert.equal(rules.energy, base.energy + 1);
  assert.equal(rules.draw, base.draw + 1);
  assert.equal(live.perform(g, sing('ashlands')).reason, 'inBattle');
  winBattle(live, g);
  assert.deepEqual(battleRulesOf(g), normal);
});

test('Snowprint spends one voice for both halves, holds across a reload, and cannot carry a Heart or land on an enemy', () => {
  let g = createGame(world);
  const w = at('palereach');
  stand(g, w.at);
  g.zoneProgress.wonders = [w.id];
  act(g, sing(w.country));
  act(g, { type: 'move', to: hexNeighbor(w.at, 0) });
  g = roundTrip(g);
  assert.equal(plain.perform(g, sing(w.country)).reason, 'alreadySung');
  const back = sing(w.country, true);
  g.expedition.heart = {};
  assert.equal(plain.perform(g, back).reason, 'carryingHeart');
  g.expedition.heart = null;
  const wolf = g.enemies.add('wolf', w.at, undefined, { transient: true });
  assert.equal(plain.perform(g, back).reason, 'printBlocked');
  g.enemies.remove(wolf);
  act(g, back);
  assert.deepEqual(g.player.position, w.at);
  assert.equal(voices(g).left, 1);
  assert.equal(plain.perform(g, back).reason, 'noPrint');
  assert.ok(!roundTrip(g).expedition.songs.print);
});

test('Nightbloom maps through fog, discovers sites once, and respects the settling floor', () => {
  const g = createGame(world);
  const w = at('gloamwood');
  stand(g, w.at);
  g.zoneProgress.wonders = [w.id];
  g.expedition.wake = 35;
  g.expedition.tally.peakWake = 50;
  const before = g.memory.knownCount;
  const events = act(g, sing(w.country));
  assert.ok(g.memory.knownCount > before + 120);
  assert.ok(events.some((e) => e.type === 'discovered'));
  assert.equal(g.expedition.wake, wakeFloor(g));
  const h = hexesInRange(w.at, 8).find((p) => hexDistance(w.at, p) === 8);
  assert.ok(g.memory.isKnown(h) && !g.memory.isVisible(h));
  assert.equal(new Set(g.journal.entries.filter((e) => e.type === 'discovered').map((e) => hexKey(e.at))).size,
    g.journal.entries.filter((e) => e.type === 'discovered').length);
  roundTrip(g);
});

test('a format 52 save keeps answered grounds and the Wildsong in progress together', () => {
  const g = createGame(world);
  g.zoneProgress.wonders = [at('emberwood').id];
  begin(g, at('palereach'));
  const data = save(g);
  const migrated = load(singleWorldSave(data));
  assert.ok(migrated.ok, migrated.error);
  assert.deepEqual(save(migrated.game), data);
  assert.deepEqual(songRanks(migrated.game), { emberwood: 1 });
});

test('old saves load, malformed new state is rejected, bad requests cost nothing', () => {
  const g = roundTrip(createGame(world));
  const before = save(g);
  for (const action of [sing('emberwood'), sing('toString'), sing(null), sing('gloamwood', true),
    { type: 'wonder', id: 'bad', act: 'listen' }, { type: 'wonder', id: at('ashlands').id, act: 'listen' }]) {
    assert.equal(live.perform(g, action).ok, false);
  }
  assert.deepEqual(save(g), before);
  const id = at('emberwood').id;
  for (const ids of [[id, id], ['bad'], {}, 7, null]) {
    const data = save(g); data.zones.firstLand.progress.wonders = ids;
    assert.equal(load(data).ok, false);
  }
  for (const songs of [{ spent: -1 }, { spent: 1 }, { spent: 0, guard: 1 }, { spent: 0, print: { at: world.sanctuary, range: 40 } }]) {
    const data = save(g); data.expedition.songs = songs;
    assert.equal(load(data).ok, false);
  }
  begin(g, at('palereach'));
  const data = save(g);
  data.expedition.wonder.tracks.push({ q: 1, r: 'west' });
  assert.equal(load(data).ok, false);
});
