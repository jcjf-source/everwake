import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { hexDistance, hexEquals, hexNeighbor, hexNeighbors } from '../src/world/hex.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { TIERS, WORLD } from '../src/data/expeditionTuning.js';
import { SONG_COUNTRIES, WILDSONGS, WONDERS } from '../src/data/wildsongs.js';
import { countryDef } from '../src/data/countries.js';
import { glassPanes, peal } from '../src/systems/wonders.js';
import { planRoute } from '../src/systems/movement.js';
import { planningCost } from '../src/systems/wake.js';
import { atlasPlaces, createTrail, placesIn } from '../src/ui/atlas.js';
import { decideTap, nextLegTowards } from '../src/ui/moveIntent.js';
import { songbook, battleSongPills, wonderCard, wonderName, wonderNote } from '../src/ui/wildsongText.js';
import { journalText } from '../src/ui/poiText.js';
import { momentOf, pealSounds, songSounds, worldSounds } from '../src/ui/worldFx.js';
import { mapFxFromEvents } from '../src/render/mapFxArt.js';
import { wonderView, wonderFigure, hindLeap, hindPose } from '../src/render/wonderView.js';
import { bellHit, bellPoints, wonderStepHit } from '../src/render/wonderArt.js';
import { createCamera, wonderCamera } from '../src/render/camera.js';
import { hexToScreen, screenToHex } from '../src/render/gridView.js';
import * as tilt from '../src/render/tiltView.js';
import { nextWonderAction } from './helpers/wonders.js';

const world = createWorld('everwake', WORLD.radius);
const turns = createTurnSystem();
const first = (country) => world.wonders.find((w) => w.country === country);
function play(g, action) {
  const result = turns.perform(g, action);
  assert.ok(result.ok, result.reason);
  return result;
}

test('walk from home, hear a first call before each border, follow its bearing through real fog and answer it', () => {
  for (const country of SONG_COUNTRIES) {
    const g = createGame(world);
    const w = first(country);
    assert.equal(wonderView(g), null);
    assert.ok(songbook(g).entries.every((e) => e.hidden && !e.country && !e.name));
    assert.equal(wonderName(g, w.at), null);
    assert.ok(!atlasPlaces(g).some((p) => p.kind === 'wonder'));

    // The test knows which direction to set out. From the call on, every
    // leg below is planned with only the information available on screen.
    const route = planRoute(world, world.sanctuary, w.at, { avoid: g.enemies.at, stepCost: planningCost(g) });
    const tier = TIERS.find((t) => t.id === countryDef(country).tier);
    let found;
    for (const to of route.path) {
      const r = play(g, { type: 'move', to });
      found = r.events.find((e) => e.type === 'songHeard' && hexEquals(e.at, w.at));
      if (!found) continue;
      assert.equal(r.interrupt.reason, 'wonder');
      assert.ok(found.first);
      assert.equal(hexDistance(world.sanctuary, to), tier.from - WONDERS.hear);
      break;
    }
    assert.ok(found);
    assert.equal(wonderName(g, w.at), WILDSONGS[country].wonder);
    assert.equal(wonderNote(g, w.at), ' · Wildsong');
    const entry = songbook(g).entries.find((e) => e.country === country);
    assert.equal(entry.next.id, w.id);
    assert.equal(entry.land, tier.name);
    assert.equal(entry.sing, null);
    assert.equal(songbook(g).unheard, '');
    assert.equal(wonderView(g).grounds.find((p) => p.id === w.id).known, false);
    const trail = createTrail();
    const place = placesIn(atlasPlaces(g), 'journey').find((p) => p.id === `wonder/${w.id}`);
    assert.equal(place.mapped, false);
    trail.set(g, place);
    assert.equal(trail.resolve(g).label, entry.wonder);
    assert.ok(!g.memory.isKnown(w.at));
    const view = () => ({
      position: g.player.position, knows: g.memory.isKnown, maxReach: Infinity,
      enemyAt: (h) => g.memory.isVisible(h) && g.enemies.at(h), sightedAt: (h) => wonderName(g, h), stepCost: planningCost(g),
    });
    const preview = decideTap(world, view(), w.at).action;
    assert.equal(preview.kind, 'towards');
    const start = decideTap(world, { ...view(), preview: preview.preview }, w.at).action;
    assert.equal(start.kind, 'travel');
    let leg = start.preview;
    while (leg) {
      const before = hexDistance(g.player.position, w.at);
      assert.ok(leg.path.every(g.memory.isKnown));
      for (const to of leg.path) play(g, { type: 'move', to });
      assert.ok(hexDistance(g.player.position, w.at) < before);
      leg = nextLegTowards(world, view(), w.at);
    }
    assert.equal(hexDistance(g.player.position, w.at), 1);
    assert.ok(wonderCard(g).approach);
    play(g, { type: 'move', to: w.at });
    assert.equal(trail.resolve(g), null);
    assert.equal(wonderCard(g).approach, false);
    let win;
    for (let step = 0; !win && step < 12; step++) {
      const r = play(g, nextWonderAction(w, g.expedition.wonder, g.player.position));
      win = r.events.find((e) => e.type === 'wonderAnswered');
    }
    assert.ok(win);
    assert.match(journalText(win), /shelter/);
    assert.match(wonderNote(g, w.at), /shelter/);
    assert.ok(placesIn(atlasPlaces(g), 'sites').some((p) => p.id === `refuge/${w.id}`));
    assert.ok(!atlasPlaces(g).some((p) => p.id === place.id));
    const earned = songbook(g);
    const song = earned.entries.find((e) => e.country === country);
    assert.equal(song.rank, 1);
    assert.ok(song.upgrade && song.next && song.next.id !== w.id && !song.sing.disabled);
    assert.equal(earned.left, tier.id === 'deep' ? 2 : 1);
    assert.ok(earned.unheard.includes(tier.name));
    play(g, song.sing.action);
    assert.equal(songbook(g).left, earned.left - 1);
  }
});

test('a creature on a clearing takes the place of Step in until the way is clear', () => {
  const g = createGame(world);
  const w = first('emberwood');
  g.player.position = hexNeighbor(w.at, 0);
  g.memory.observe(g.player.position, 2);
  const wolf = g.enemies.add('wolf', w.at, undefined, { transient: true });
  assert.ok(wonderCard(g).blocked);
  assert.match(wonderCard(g).hint, /blocks the centre/);
  g.enemies.remove(wolf);
  assert.ok(wonderCard(g).approach);
});

test('the songbook explains capacity and active verses, including a snowprint over a shelter', () => {
  const g = createGame(world);
  const w = first('palereach');
  g.player.position = { ...w.at };
  g.memory.observe(w.at, 2);
  g.zoneProgress.wonders = SONG_COUNTRIES.map((id) => first(id).id);
  assert.equal(songbook(g).left, 3);
  assert.equal(songbook(g).unheard, '');
  const page = (id) => songbook(g).entries.find((e) => e.country === id);
  for (const id of ['barrowdowns', 'ashlands', 'palereach']) play(g, page(id).sing.action);
  assert.deepEqual(battleSongPills(g).map((p) => p.text), ['Graveguard', 'Starfire']);
  assert.ok(battleSongPills(g).every((p) => p.good && p.note.includes('This fight')));
  assert.equal(page('gloamwood').sing.label, 'No voice left');
  assert.ok(page(w.country).sing.disabled);
  assert.equal(atlasPlaces(g).filter((p) => hexEquals(p.at, w.at)).length, 2);
  play(g, { type: 'move', to: hexNeighbor(w.at, 1) });
  const back = page(w.country).sing;
  assert.ok(back.action.recall && !back.disabled);
  play(g, back.action);
  assert.ok(!atlasPlaces(g).some((p) => p.kind === 'print'));
});

test('the first call points to the singer, the tune can be read on mute, and a victory has a distinct sound', () => {
  const tunes = new Set();
  for (const country of SONG_COUNTRIES) {
    const w = first(country);
    const call = { type: 'songHeard', country, at: w.at, from: world.sanctuary, first: true, name: WILDSONGS[country].wonder };
    assert.equal(momentOf([call]).title, call.name);
    const [wave] = mapFxFromEvents([call], 10);
    assert.deepEqual([wave.at, wave.from], [call.from, call.at]);
    assert.equal(momentOf([{ ...call, first: false }]), null);
    const win = { type: 'wonderAnswered', country, at: w.at, gained: true, rank: 1 };
    assert.equal(momentOf([call, win]).title, WILDSONGS[country].song);
    assert.ok(worldSounds(null, [win], { kept: 1 }).some((s) => s.name === 'choir'));
    tunes.add(songSounds(country).map((s) => s.variant).join());
    const g = createGame(world);
    g.player.position = { ...w.at };
    const r = play(g, nextWonderAction(w, null, w.at));
    const scene = wonderView(g);
    const active = scene.grounds.find((p) => p.active);
    assert.ok(active.known && !active.done && wonderFigure(active, scene.player).key);
    assert.ok(wonderCard(g).hint);
    if (country === 'barrowdowns') {
      assert.deepEqual(wonderCard(g).tune, peal(w));
      assert.deepEqual(worldSounds(r.action, r.events).filter((s) => s.name === 'peal'), pealSounds(wonderCard(g).tune));
    }
  }
  assert.equal(tunes.size, 6);
});

test('the last missing song brings the other five back once, in either travel order', () => {
  for (const order of [SONG_COUNTRIES, SONG_COUNTRIES.toReversed()]) {
    const g = createGame(world);
    g.zoneProgress.wonders = order.slice(0, 5).map((id) => first(id).id);
    const w = first(order.at(-1));
    g.player.position = { ...w.at };
    let win;
    for (let n = 0; !win && n < 12; n++) {
      const r = play(g, nextWonderAction(w, g.expedition.wonder, g.player.position));
      win = r.events.find((e) => e.type === 'wonderAnswered');
    }
    assert.ok(win.choir && win.extra && win.voices === 3);
    assert.match(momentOf([win]).kicker, /All six/);
    assert.ok(mapFxFromEvents([win], 0)[0].choir);
    const coda = worldSounds(null, [win]).filter((s) => s.name === 'wildNote' && s.at > 1000);
    assert.equal(coda.length, 6);
    assert.equal(songbook(g).max, 3);
  }
});

test('a leap is a single visual arc, even when waiting, and cannot advance the hind a second time', () => {
  const w = first('emberwood');
  const g = createGame(world);
  g.player.position = { ...w.at };
  play(g, nextWonderAction(w, null, w.at));
  const initial = wonderView(g);
  assert.equal(hindLeap(null, initial, null, 100), null);
  play(g, { type: 'wait' });
  const after = wonderView(g);
  const leap = hindLeap(initial, after, null, 100);
  assert.equal(hindPose(leap, 100).lift, 0);
  assert.equal(hindPose(leap, 100 + leap.duration / 2).lift, leap.hop);
  assert.equal(hindPose(leap, 100 + leap.duration), null);
  assert.equal(hindLeap(after, wonderView(g), leap, 700), leap);
  assert.deepEqual(wonderView(g), after);
});

test('the seal countdown follows only steps and waits, including the step that wins', () => {
  const w = first('palereach');
  const g = createGame(world);
  g.player.position = { ...w.at };
  const advance = () => play(g, nextWonderAction(w, g.expedition.wonder, g.player.position));
  const board = () => wonderView(g).grounds.find((w) => w.active);
  advance();
  assert.ok(board().forming && board().twin);
  assert.equal(board().arrival, null);
  advance();
  const a = g.player.position;
  assert.deepEqual(board().arrival, { at: a, beats: 3 });
  advance();
  assert.equal(board().arrival.beats, 2);
  assert.equal(advance().action.type, 'wait');
  assert.equal(board().forming, false);
  assert.equal(board().arrival.beats, 1);
  assert.match(wonderCard(g).progress, /1 beat$/);
  assert.ok(advance().events.some((e) => e.type === 'wonderAnswered'));
});

test('each second verse shows its new rule on the same hexes the turn system reads', () => {
  for (const country of SONG_COUNTRIES) {
    const w = world.wonders.filter((p) => p.country === country)[1];
    const g = createGame(world);
    g.player.position = { ...w.at };
    g.zoneProgress.wonders = [first(country).id];
    const advance = () => play(g, nextWonderAction(w, g.expedition.wonder, g.player.position));
    const board = () => wonderView(g).grounds.find((p) => p.active);
    advance();
    assert.equal(g.expedition.wonder.second, true);
    const initial = board();
    if (country === 'emberwood') {
      assert.ok(initial.mate && !hexEquals(initial.next, initial.mateNext));
      const before = wonderView(g);
      advance();
      const pair = hindLeap(before, wonderView(g), null, 100);
      assert.deepEqual(pair.mateFrom, initial.mate);
      assert.deepEqual(board().next, board().mateNext);
      assert.deepEqual(advance().action.to, board().hind);
      assert.equal(g.expedition.wonder.met, 1);
    } else if (country === 'drownmoor') {
      assert.deepEqual([initial.raised, initial.right], [0, 0]);
      advance();
      assert.deepEqual([board().raised, board().right], [1 / 3, 0]);
      advance();
      assert.deepEqual([board().raised, board().right], [1 / 3, 1 / 2]);
      assert.equal(wonderCard(g).chain.bite, WONDERS.bite);
    } else if (country === 'barrowdowns') {
      assert.ok(wonderCard(g).reverse);
      assert.deepEqual(initial.bells, wonderCard(g).tune.toReversed());
      assert.equal(advance().action.note, initial.bells[0]);
    } else if (country === 'ashlands') {
      assert.equal(initial.panes.filter((p) => p.spark).length, 1);
      for (let n = 0; !g.expedition.wonder.crossed.length && n < 2; n++) advance();
      assert.deepEqual(g.player.position, initial.panes.find((p) => p.spark).at);
      assert.ok(!board().panes.some((p) => p.spark));
      for (let i = 1; i < initial.panes.length; i++) advance();
      assert.ok(board().home && board().panes.every((p) => p.lit));
      assert.deepEqual(advance().action.to, w.at);
    } else if (country === 'palereach') {
      assert.equal(initial.seals.length, 3);
      assert.ok(initial.waking && initial.forming);
      for (let i = 0; i < WONDERS.lag * 2; i++) advance();
      assert.ok(!board().waking && !board().forming);
      assert.equal(board().arrival.beats, 1);
      assert.ok(advance().events.some((e) => e.type === 'wonderAnswered'));
    } else if (country === 'gloamwood') {
      assert.ok(initial.crossed);
      const foot = advance().action.to;
      board().caps.forEach((c, i) => {
        const stable = initial.caps[i].lit === c.lit;
        assert.equal(stable, hexEquals(initial.caps[(i + 3) % 6].at, foot));
      });
    }
  }
});

test('a turned clearing leaves its steps and chimes reachable between the panels', () => {
  const heightAt = tilt.makeHeightAt(world.has, world.tileAt, null);
  for (const [width, height, free] of [
    [320, 568, { left: 0, right: 262, top: 108, bottom: 270 }],
    [568, 320, { left: 202, right: 466, top: 83, bottom: 231 }],
    [568, 320, { left: 202, right: 413, top: 60, bottom: 231 }],
    [390, 844, { left: 0, right: 333, top: 108, bottom: 533 }],
    [1280, 800, { left: 0, right: 1200, top: 170, bottom: 540 }],
  ]) {
    const inside = (p) => p.x >= free.left && p.x < free.right && p.y >= free.top && p.y < free.bottom;
    for (const w of world.wonders) for (let i = 0; i < 6; i++) {
      const c = wonderCamera(tilt, createCamera({ angle: i * Math.PI / 3 }), width, height, { ...w, free, heightAt });
      const v = tilt.createTiltView(c, width, height, heightAt, world.has);
      const panes = w.country === 'ashlands' ? glassPanes(w).map((at) => ({ at })) : null;
      const board = { ...w, panes, bells: w.country === 'barrowdowns', teeth: w.country === 'drownmoor' };
      const steps = board.bells || board.teeth ? [] : panes ? panes.map((p) => p.at) : hexNeighbors(w.at);
      for (const h of [w.at, ...steps]) {
        const p = hexToScreen(v, h);
        assert.ok(inside(p), `${width}x${height} ${w.country} ${w.id} rotated ${i} at ${p.x},${p.y}`);
        const picked = wonderStepHit(v, board, p) ?? screenToHex(v, p.x, p.y);
        assert.ok(hexEquals(picked, h));
      }
      if (w.country === 'barrowdowns') {
        for (const b of bellPoints(v, w.at)) {
          assert.ok(inside(b));
          assert.equal(bellHit(v, w.at, b), b.note);
        }
        assert.equal(bellHit(v, w.at, hexToScreen(v, w.at)), null);
      }
    }
  }
});
