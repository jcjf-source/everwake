/**
 * The sanctuary as a place (Sanctuary A): the scene (render/sanctuaryScene.js)
 * and its words (ui/sanctuaryText.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { STATIONS, STATION_IDS, STONE_IDS, TOOL_LAYERS, VIEW, projectArt, sanctuarySceneMarkup, coverPoint } from '../src/render/sanctuaryScene.js';
import { PROJECTS, TOOL_IDS } from '../src/data/research.js';
import { arrivalLine, arrivalRewards, arrivalTiles, stationName, stationStatus, storesOf, sceneLabel } from '../src/ui/sanctuaryText.js';
import { reportTiles, reportBests } from '../src/ui/expeditionText.js';
import { heartSocketText } from '../src/ui/anomalyText.js';
import { heartView } from '../src/systems/hearts.js';

test('arrival locates the Heart and shows its current rank power and socket state', () => {
  const game = { progress: { hearts: { owned: { drift: 2 }, set: 'drift' } } };
  const hearts = heartSocketText(heartView(game));
  const heart = { kind: 'drift', gained: true, set: false };
  assert.match(arrivalRewards({ heart }, hearts), /Armoury › Hearts · Wind-knot II \(active\)\nGround you have walked before no longer wakes the land/);
  assert.match(stationStatus('armoury', { hearts }), /^1 Heart ·/);
  game.progress.hearts.set = null;
  assert.match(arrivalRewards({ heart }, heartSocketText(heartView(game))), /stored/);
  assert.match(arrivalRewards({ heart: { ...heart, gained: false, insight: 5 } }, hearts), /Duplicate Heart · \+5 insight/);
  assert.equal(arrivalRewards({ heart: { kind: 'drift', left: true } }, hearts), '');
});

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

test('the clearing shows each completed sanctuary building once, independently of the field tools', () => {
  const buildings = Object.values(PROJECTS).filter((p) => p.building).map((p) => p.id);
  assert.deepEqual(buildings.sort(), ['herbGarden', 'scribeDesk', 'stoneYard']);
  const empty = sanctuarySceneMarkup({ tools: TOOL_IDS });
  assert.ok(!empty.includes('data-building='));
  assert.equal(sanctuarySceneMarkup({ tools: TOOL_IDS, buildings: ['rope', 'bogus'] }), empty);
  for (const id of buildings) {
    const alone = sanctuarySceneMarkup({ buildings: [id, id] });
    assert.deepEqual(alone.match(/data-building="[^"]+"/g), [`data-building="${id}"`]);
    assert.ok(alone.includes(`Built: ${PROJECTS[id].name}`));
    assert.ok(!alone.includes('data-tool='));
  }
  const full = sanctuarySceneMarkup({ tools: TOOL_IDS, buildings });
  assert.equal(full, sanctuarySceneMarkup({ tools: TOOL_IDS, buildings: [...buildings].reverse() }));
  for (const id of buildings) assert.ok(full.includes(`data-building="${id}"`));
  for (const id of TOOL_IDS) assert.ok(full.includes(`data-tool="${id}"`));
});

test('the sky follows the Wake, and ids take the prefix given', () => {
  const quiet = sanctuarySceneMarkup({ band: 0, idPrefix: 'a' });
  const breaking = sanctuarySceneMarkup({ band: 4, idPrefix: 'a' });
  assert.notEqual(quiet, breaking);
  assert.ok(quiet.includes('id="a-sky"') && quiet.includes('id="a-root"'));
  assert.equal(sanctuarySceneMarkup({ band: 9 }), sanctuarySceneMarkup({ band: 4 }), 'past Breaking is Breaking');
});

test('the title shares the saved carving and props, with its own paint references and no station labels', () => {
  const buildings = Object.values(PROJECTS).filter((p) => p.building).map((p) => p.id);
  const progress = { tools: TOOL_IDS, buildings, saga: STONE_IDS.map((id) => ({ id, lit: id === 'home' })) };
  const title = sanctuarySceneMarkup({ ...progress, backdrop: true, idPrefix: 'title' });
  const camp = sanctuarySceneMarkup({ ...progress, idPrefix: 'camp' });
  assert.ok(!title.includes('Built:') && !title.includes('ss-mark-hit'));
  assert.ok(title.includes('ss-boughs') && !camp.includes('ss-boughs'));
  assert.equal(title.match(/ss-mark-cut/g).length, STONE_IDS.length - 1, 'no extra dark mark across the painted sun');
  assert.equal(camp.match(/ss-mark-hit/g).length, STONE_IDS.length - 1);
  assert.equal(title.match(/ss-stone-mark is-lit/g).length, 1);
  assert.deepEqual(title.match(/data-stone="[^"]+"/g), camp.match(/data-stone="[^"]+"/g));
  assert.equal(title.match(/clearing\.webp/g).length, 1);
  assert.equal(title.match(/href="#title-props"/g).length, TOOL_IDS.length + buildings.length);
  assert.ok(!sanctuarySceneMarkup({ backdrop: true }).includes('clearing.webp'));
  for (const id of [...TOOL_IDS, ...buildings]) assert.match(projectArt(id), /clearing\.webp/);
  assert.equal(projectArt('ward'), '');
  for (const [, id] of title.matchAll(/(?:url\(#|href="#)([\w-]+)/g)) {
    assert.ok(title.includes(`id="${id}"`) && !camp.includes(`id="${id}"`), id);
  }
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
  assert.equal(stationStatus('stone', v, { learn: 3 }), '3 to learn');
  assert.equal(stationStatus('stone', v, {}), '40 insight');
  assert.equal(stationStatus('armoury', v, { temper: 1 }), 'Pouch 2 of 4 · 1 to temper');
  assert.equal(stationStatus('gate', v), 'Expedition 3');
  assert.deepEqual(storesOf({ stores: { wood: 3, lore: 2 } }).map((s) => `${s.key}:${s.count}`), ['wood:3', 'stone:0', 'herbs:0', 'lore:2']);
  assert.equal(sceneLabel(['Lantern']), 'The sanctuary: standing stones at dusk. Built here: Lantern.');
});

test('the arrival explains quest insight without counting it again in the field report', () => {
  const first = { kept: [{ kind: 'quest', id: 'home', insight: 40 }], mapped: 20, insight: { total: 0, banked: 0 } };
  const all = reportTiles(first);
  assert.equal(arrivalRewards(first), 'First safe return · +40 insight');
  assert.equal(arrivalTiles(all, new Set(), first).at(-1).key, 'mapped');
  assert.equal(all.find((t) => t.key === 'insight').count, 0);
  assert.equal(arrivalRewards(null), '');
  const after = { kept: [{ kind: 'quest', id: 'guard', insight: 40 }], homeYield: { herbs: 2 } };
  assert.equal(arrivalRewards(after), 'From quests · +40 insight\nFrom your buildings · +2 herbs');
});
