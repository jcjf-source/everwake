/**
 * The sanctuary as a place (Sanctuary A): the scene (render/sanctuaryScene.js)
 * and its words (ui/sanctuaryText.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { STATIONS, STATION_IDS, TOOL_LAYERS, VIEW, sanctuarySceneMarkup, coverPoint } from '../src/render/sanctuaryScene.js';
import { TOOL_IDS } from '../src/data/research.js';
import { arrivalLine, arrivalTiles, stationName, stationStatus, storesOf, sceneLabel } from '../src/ui/sanctuaryText.js';
import { reportTiles, reportBests } from '../src/ui/expeditionText.js';

test('the six stations stand inside the scene, each with its own frame', () => {
  assert.deepEqual(STATION_IDS, ['tent', 'workbench', 'stone', 'armoury', 'hearth', 'gate']);
  for (const s of Object.values(STATIONS)) {
    const [x, y] = s.at;
    assert.ok(x > 0 && x < VIEW.w && y > 0 && y < VIEW.h, `${s.id} at ${s.at}`);
    const [fx, fy, fw, fh] = s.frame;
    assert.ok(fx >= 0 && fy >= 0 && fx + fw <= VIEW.w && fy + fh <= VIEW.h, `${s.id} frame`);
  }
});

test('every tool has a layer, and only the tools built are drawn', () => {
  assert.deepEqual(Object.keys(TOOL_LAYERS).sort(), [...TOOL_IDS].sort());
  const none = sanctuarySceneMarkup({ band: 0, tools: [] });
  assert.ok(!none.includes('data-tool='));
  const some = sanctuarySceneMarkup({ band: 2, tools: ['rope', 'lantern', 'bogus'] });
  assert.ok(some.includes('data-tool="rope"') && some.includes('data-tool="lantern"'));
  assert.ok(!some.includes('data-tool="raft"') && !some.includes('bogus'));
  assert.ok(some.includes('Built: Climbing rope'));
  for (const id of STATION_IDS) assert.ok(none.includes(`data-station="${id}"`), id);
});

test('the sky follows the Wake, and ids take the prefix given', () => {
  const quiet = sanctuarySceneMarkup({ band: 0, idPrefix: 'a' });
  const breaking = sanctuarySceneMarkup({ band: 4, idPrefix: 'a' });
  assert.notEqual(quiet, breaking);
  assert.ok(quiet.includes('id="a-sky"') && quiet.includes('id="a-root"'));
  assert.equal(sanctuarySceneMarkup({ band: 9 }), sanctuarySceneMarkup({ band: 4 }), 'past Breaking is Breaking');
});

test('coverPoint agrees with xMidYMid slice: the middle stays the middle, the box fills the screen', () => {
  assert.deepEqual(coverPoint([800, 500], 1280, 800), [0.5, 0.5]);
  assert.deepEqual(coverPoint([0, 0], 1600, 1000), [0, 0]);
  // A wide screen crops the top and bottom, never the sides.
  const [x, y] = coverPoint([0, 0], 1920, 1000);
  assert.equal(x, 0);
  assert.ok(y < 0);
});

test('the arrival card: one line, and four tiles with a new best brought forward', () => {
  const r = { number: 2, outcome: 'returned', turns: 120, farthest: 20, steps: 90, passNearest: 40, peakWake: 30, explored: 6, places: 8, mapped: 300, battlesWon: 4, battlesFled: 0, deepest: 1, insight: { total: 30, banked: 30 } };
  assert.equal(arrivalLine(r), 'You came back after 120 turns, with everything you carried.');
  assert.match(arrivalLine({ ...r, outcome: 'defeated', turns: 1 }), /^You fell after 1 turn\./);
  const earlier = [{ ...r, farthest: 30, explored: 2, battlesWon: 9, passNearest: 30, insight: { total: 50, banked: 50 } }];
  const all = reportTiles(r, earlier);
  const four = arrivalTiles(all, reportBests(r, earlier));
  assert.deepEqual(four.map((t) => t.key), ['farthest', 'pass', 'places', 'insight']);
  const plain = arrivalTiles(all, new Set());
  assert.deepEqual(plain.map((t) => t.key), ['farthest', 'pass', 'wake', 'insight']);
});

test('each station says what is ready there', () => {
  const v = { insight: 40, next: 3, pouch: [{}, {}], capacity: 4 };
  assert.equal(stationName('stone'), 'Insight stone');
  assert.equal(stationStatus('workbench', v, { research: 2, craft: 1 }), '2 to research · 1 to craft');
  assert.equal(stationStatus('workbench', v, {}), 'Nothing ready yet');
  assert.equal(stationStatus('stone', v, { learn: 3 }), '40 insight · 3 to learn');
  assert.equal(stationStatus('stone', v, {}), '40 insight');
  assert.equal(stationStatus('armoury', v, { temper: 1 }), 'Pouch 2 of 4 · 1 to temper');
  assert.equal(stationStatus('gate', v), 'Expedition 3');
  assert.deepEqual(storesOf({ stores: { wood: 3, lore: 2 } }).map((s) => `${s.key}:${s.count}`), ['wood:3', 'stone:0', 'herbs:0', 'lore:2']);
  assert.equal(sceneLabel(['Lantern']), 'The sanctuary: standing stones at dusk. Built here: Lantern.');
});
