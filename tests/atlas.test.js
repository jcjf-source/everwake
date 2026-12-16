import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame } from '../src/core/game.js';
import { DIRECTIONS, hexKey } from '../src/world/hex.js';
import { keepersOf } from '../src/systems/keepers.js';
import { atlasBrief, atlasLands, atlasPlaces, createTrail } from '../src/ui/atlas.js';
import { chartHit, chartView } from '../src/render/atlasChart.js';
import { clearOf, layoutLabels } from '../src/render/mapMarks.js';
import { hexToScreen } from '../src/render/gridView.js';

const world = createWorld('everwake', 85);
const storage = () => {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => items.delete(key),
  };
};

test('the atlas knows about public journeys and keeps undiscovered countries and sites hidden', () => {
  const game = createGame(world);
  const before = game.memory.serialize();
  const places = atlasPlaces(game);
  const lands = atlasLands(game);
  assert.equal(lands.length, 7);
  assert.deepEqual(lands.filter(Boolean).map((c) => c.id), ['greenwood']);
  assert.equal(lands.find((c) => c?.here).mapped, game.memory.knownCount);
  assert.deepEqual(places.filter((p) => p.kind === 'lair').map((p) => p.label), ['Greymane']);
  assert.equal(places.filter((p) => p.kind === 'keep').length, 3);
  assert.equal(places[0].kind, 'sanctuary');
  assert.ok(places.some((p) => p.kind === 'pass' && !p.mapped));
  assert.ok(places.every((p, i) => !i || p.distance >= places[i - 1].distance));
  assert.equal(new Set(places.map((p) => hexKey(p.at))).size, places.length);
  assert.ok(places.every((p) => game.memory.isKnown(p.at) || game.memory.isSighted(p.at)));
  assert.deepEqual(game.memory.serialize(), before);
});

test('a lead points to the search circle until the site is revealed', () => {
  const game = createGame(world);
  const lead = { id: 'tornPage', centre: { q: 3, r: 4 }, at: { q: 4, r: 4 }, revealed: false };
  game.progress.leads = [lead];
  const entry = () => atlasPlaces(game).find((p) => p.kind === 'lead');
  assert.deepEqual(entry().at, lead.centre);
  assert.ok(!entry().id.includes(hexKey(lead.at)));
  const trail = createTrail();
  trail.set(game, entry());
  lead.revealed = true;
  assert.deepEqual(trail.resolve(game).at, lead.at);
  lead.done = true;
  assert.equal(entry(), undefined);
  assert.equal(trail.resolve(game), null);
});

test('the journey responds to the seals actually broken', () => {
  const game = createGame(world);
  assert.match(atlasBrief(game), /Break 2 seals/);
  const [first, second, third] = keepersOf(game);
  first.health = second.health = 0;
  assert.match(atlasBrief(game), /last keeper/);
  assert.equal(atlasPlaces(game).filter((p) => p.kind === 'keep').length, 1);
  third.health = 0;
  assert.match(atlasBrief(game), /weakened/);
  assert.ok(!atlasPlaces(game).some((p) => p.kind === 'keep'));
});

test('a bearing survives reload, takes no turn and clears on arrival', () => {
  const game = createGame(world);
  const saved = storage();
  const place = atlasPlaces(game).find((p) => p.kind === 'pass');
  createTrail(saved).set(game, place);
  const restored = createTrail(saved);
  assert.deepEqual(restored.resolve(game), place);
  assert.equal(restored.resolve({ world: { seed: 'another' } }), null);
  assert.equal(game.clock.turn, 0);
  assert.equal(game.memory.isKnown(place.at), false);
  game.player.position = place.at;
  assert.equal(restored.resolve(game), null);
  game.player.position = world.sanctuary;
  assert.equal(createTrail(saved).resolve(game), null);
});

test('a stored key cannot reveal a hidden, spent or otherwise invalid site', () => {
  const game = createGame(world);
  const saved = storage();
  const chest = world.pois.find((p) => p.type === 'chest' && !game.memory.isKnown(p) && !game.memory.isSighted(p));
  const id = 'chest/' + hexKey(chest);
  saved.setItem('everwake.bearing', JSON.stringify({ seed: world.seed, id }));
  assert.equal(createTrail(saved).resolve(game), null);
  assert.equal(saved.getItem('everwake.bearing'), null);
  game.memory.markSighted(chest);
  const place = atlasPlaces(game).find((p) => p.id === id);
  assert.equal(place.mapped, false);
  const trail = createTrail(saved);
  trail.set(game, place);
  game.changes.recordPoiUse(chest, chest.uses);
  assert.equal(trail.resolve(game), null);
  saved.setItem('everwake.bearing', '{');
  assert.equal(createTrail(saved).resolve(game), null);
});

test('a blocked storage area still allows in-session bearings', () => {
  const game = createGame(world);
  const blocked = () => { throw Error('unavailable'); };
  const trail = createTrail({ getItem: blocked, setItem: blocked, removeItem: blocked });
  const place = atlasPlaces(game).find((p) => p.kind === 'keep');
  trail.set(game, place);
  assert.deepEqual(trail.resolve(game), place);
  trail.set(game, null);
  assert.equal(trail.resolve(game), null);
});

test('the whole chart fits the six extreme hexes and the close chart fits search circles', () => {
  for (const [width, height] of [[295, 139], [372, 332], [516, 222], [815, 620]]) {
    const centre = { q: 13, r: -14 };
    const full = chartView({ realm: true, radius: 85 }, width, height);
    const close = chartView({ realm: false, known: [world.sanctuary], circles: [{ centre, radius: 3 }] }, width, height);
    assert.ok(close.size > full.size);
    for (const d of DIRECTIONS) {
      for (const p of [
        hexToScreen(full, { q: d.q * 85, r: d.r * 85 }),
        hexToScreen(close, { q: centre.q + d.q * 3, r: centre.r + d.r * 3 }),
      ]) assert.ok(p.x >= 20 && p.y >= 20 && p.x <= width - 20 && p.y <= height - 20);
    }
  }
});

test('touches prefer the nearest pin and can also select its caption', () => {
  const marks = [
    { x: 40, y: 60, place: 'first', caption: { x: 50, y: 90, w: 40 } },
    { x: 60, y: 60, place: 'second', caption: null },
  ];
  assert.equal(chartHit({ x: 55, y: 60 }, marks), 'second');
  assert.equal(chartHit({ x: 66, y: 91 }, marks), 'first');
  assert.equal(chartHit({ x: 100, y: 60 }, marks), null);
});

test('a small chart keeps place names, country names and the scale apart', () => {
  const rule = { x: 150, y: 160, w: 80, h: 24 };
  const [caption] = layoutLabels([{ x: 82, y: 160, inside: true }], [100], 300, 180, rule);
  assert.ok(caption && Math.abs(caption.y - rule.y) >= 23);
  const boxes = [rule, { ...caption, w: 108, h: 20 }];
  const name = { x: 150, y: 160 };
  const y = clearOf(boxes, name, 110, 16, 300, 180);
  assert.ok(y !== null && y < caption.y - 20);
  assert.equal(clearOf(boxes, name, 310, 16, 300, 180), null);
});
