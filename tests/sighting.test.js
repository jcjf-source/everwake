/**
 * W05: sighting sites from afar (systems/sighting.js, data/sighting.js),
 * pinned in map memory, their hints (ui/poiText.js), travel towards them
 * (systems/movement.js planTowards, ui/moveIntent.js), and saves.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexLine, hexDistance } from '../src/world/hex.js';
import { SIGHTING, MAX_SIGHTING } from '../src/data/sighting.js';
import { lineOfSight, sightingRange, siteInSight } from '../src/systems/sighting.js';
import { planTowards } from '../src/systems/movement.js';
import { decideTap } from '../src/ui/moveIntent.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { createWorld } from '../src/world/world.js';
import { restoreGame } from '../src/systems/persistence.js';
import { EVENTS } from '../src/data/events.js';
import * as P from '../src/ui/poiText.js';
import * as clockText from '../src/ui/clockText.js';
import { asciiGame, asciiWorld } from './helpers/asciiMap.js';
import { saveGame } from './helpers/stamina.js';

test('hexLine runs from end to end, one hex per step, and never wobbles', () => {
  const a = hex(0, 0);
  const b = hex(7, -3);
  const line = hexLine(a, b);
  assert.equal(line.length, hexDistance(a, b) + 1);
  assert.deepEqual(line[0], a);
  assert.deepEqual(line.at(-1), b);
  for (let i = 1; i < line.length; i++) assert.equal(hexDistance(line[i - 1], line[i]), 1);
  assert.deepEqual(hexLine(a, a), [a]);
  assert.deepEqual(hexLine(a, hex(2, 0)), [a, hex(1, 0), hex(2, 0)]);
});

test('sighting ranges: ruins 8 (10 from hills), camps and shrines 6, caves 5, chests never', () => {
  assert.equal(MAX_SIGHTING, 10);
  assert.equal(sightingRange('ruins', { terrain: 'grassland' }), 8);
  assert.equal(sightingRange('ruins', { terrain: 'hills' }), 10);
  assert.equal(sightingRange('camp', { terrain: 'hills' }), 6);
  assert.equal(sightingRange('shrine', null), 6);
  assert.equal(sightingRange('cave', null), 5);
  assert.equal(sightingRange('chest', null), null);
  assert.equal(SIGHTING.chest, undefined);
});

test('line of sight: dense forest and mountains between hide a site; forest, water and hills do not', () => {
  const { world } = asciiWorld([
    '. . . . . . . . . .',
    '. . . d . . . . . .',
    '. . . M . . . . . .',
    '. . . f ~ ^ . . . .',
  ]);
  assert.equal(lineOfSight(world, hex(0, 0), hex(9, 0)), true);
  assert.equal(lineOfSight(world, hex(0, 1), hex(6, 1)), false, 'dense forest');
  assert.equal(lineOfSight(world, hex(0, 2), hex(6, 2)), false, 'mountains');
  assert.equal(lineOfSight(world, hex(0, 3), hex(8, 3)), true, 'forest, shallows and hills');
  assert.equal(lineOfSight(world, hex(0, 1), hex(3, 1)), true, 'a site on the blocking hex itself is seen');
});

const OPEN = [
  'S . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . .',
];

test('a ruins is sighted from 8 hexes with a clear line, pinned, discovered once, and its event drawn for its hint', () => {
  const { game, world } = asciiGame(OPEN);
  const turns = createTurnSystem();
  world.setPoi(hex(12, 0), 'ruins', 2, 'Broken chapel');
  world.setPoi(hex(11, 2), 'chest', 1, 'Mossy strongbox');
  for (let q = 1; q <= 3; q++) assert.equal(turns.perform(game, { type: 'move', to: hex(q, 0) }).interrupt, null, `step ${q}`);
  const r = turns.perform(game, { type: 'move', to: hex(4, 0) });
  assert.equal(r.events.length, 1);
  const e = r.events[0];
  assert.equal(e.type, 'discovered');
  assert.equal(e.sighted, true);
  assert.deepEqual(e.at, hex(12, 0));
  assert.ok(EVENTS.byId[e.event], 'its event is drawn now');
  assert.deepEqual(game.changes.siteEvent(hex(12, 0)), { id: e.event, expedition: 1 });
  assert.equal(game.changes.poiUsesTaken(hex(12, 0)), 0, 'and it is not used');
  assert.deepEqual(r.interrupt, { reason: 'discovery' });
  assert.equal(game.memory.isSighted(hex(12, 0)), true);
  assert.equal(game.memory.isKnown(hex(12, 0)), false, 'the ground there stays unknown');
  assert.equal(game.memory.isKnown(hex(11, 0)), false);
  assert.equal(clockText.describeEvents(r.events), `Sighted Broken chapel (ruins) · 8 hexes east · ${EVENTS.byId[e.event].hint}`);
  assert.equal(P.journalText(game.journal.entries.at(-1)), 'Sighted Broken chapel (ruins) at q 12, r 0');
  // Seeing its hex later finds nothing new; the chest is found only when its hex is seen.
  for (let q = 5; q <= 9; q++) {
    const s = turns.perform(game, { type: 'move', to: hex(q, 0) });
    assert.ok(!s.events.some((x) => x.type === 'discovered' && x.poi === 'ruins'));
  }
  assert.equal(game.memory.isKnown(hex(11, 2)), true);
  assert.ok(game.journal.entries.some((x) => x.poi === 'chest' && !x.sighted));
  assert.equal(game.journal.entries.filter((x) => x.poi === 'ruins').length, 1);
  // Using it opens the event its hint was from.
  for (let q = 10; q <= 11; q++) turns.perform(game, { type: 'move', to: hex(q, 0) });
  const used = turns.perform(game, { type: 'interact', at: hex(12, 0) });
  assert.equal(used.ok, true, used.reason);
  assert.equal(used.events[0].event, e.event);
  assert.equal(game.scene.id, e.event);
});

test('hills see ruins further; dense forest in the way hides them', () => {
  const { game, world } = asciiGame([
    'S . ^ . . . . . . . . . . . .',
    '. . . d . . . . . . . . . . .',
    '. . . . . . . . . . . . . . .',
  ]);
  world.setPoi(hex(12, 0), 'ruins', 2);
  world.setPoi(hex(4, 2), 'ruins', 2, 'Hidden'); // the line from (2, 0) runs through the dense forest at (3, 1)
  game.player.position = hex(2, 0);
  assert.deepEqual(siteInSight(game).map((p) => p.name), ['Test ruins'], '10 from the hills; the other is behind dense forest');
  game.player.position = hex(1, 0);
  assert.deepEqual(siteInSight(game), [], '11 hexes on grassland: too far');
});

test('travelling towards a sighted site: the route runs to the mapped hex nearest it; tap it again to go', () => {
  const { game, world } = asciiGame(OPEN);
  const turns = createTurnSystem();
  world.setPoi(hex(12, 0), 'ruins', 2);
  for (let q = 1; q <= 4; q++) turns.perform(game, { type: 'move', to: hex(q, 0) });
  assert.equal(game.memory.isSighted(hex(12, 0)), true);
  const knows = game.memory.isKnown;
  const way = planTowards(world, game.player.position, hex(12, 0), { knows });
  assert.equal(way.status, 'ok');
  assert.deepEqual(way.destination, hex(8, 0), 'the edge of the map nearest it');
  assert.ok(way.path.every(knows), 'only mapped ground');
  const sightedAt = (h) => game.memory.isSighted(h) && !knows(h);
  const state = { position: game.player.position, preview: null, travelling: null, knows, sightedAt };
  const first = decideTap(world, state, hex(12, 0)).action;
  assert.equal(first.kind, 'towards');
  assert.deepEqual(first.preview.target, hex(12, 0));
  const again = decideTap(world, { ...state, preview: first.preview }, hex(12, 0)).action;
  assert.equal(again.kind, 'travel');
  // An unmapped hex with nothing sighted on it is still just unexplored.
  assert.equal(decideTap(world, state, hex(12, 1)).action.kind, 'unexplored');
  // As near as the map goes: nothing to route.
  game.player.position = hex(8, 0);
  assert.equal(planTowards(world, hex(8, 0), hex(12, 0), { knows }).status, 'here');
  assert.equal(decideTap(world, { ...state, position: hex(8, 0) }, hex(12, 0)).action.kind, 'sighted');
});

test('the readout of a sighted site says what it is and its hint, never the land', () => {
  const s = { at: hex(12, 0), poi: { type: 'ruins', name: 'Broken chapel', uses: 2 }, left: 2, event: 'ruinsSentry' };
  assert.equal(P.describeSightedSite(s, '4 steps to the edge of your map nearest it'),
    'Sighted Broken chapel (ruins) · Something stands very still in the gateway. · 4 steps to the edge of your map nearest it');
  assert.equal(P.describeSightedSite({ ...s, poi: { ...s.poi, type: 'cave', name: 'Dark hollow' }, event: null }, null), 'Sighted Dark hollow (cave) · A dark mouth in the rock.');
});

test('saves: sighted sites and events drawn on discovery round-trip; a sighted hex with no site is refused', () => {
  const world = createWorld('everwake', 40);
  const game = createGame(world);
  assert.ok(game.memory.sightedHexes().length > 0, 'the everwake start sights something');
  const opts = { radius: 40, makeWorld: () => world };
  const base = JSON.stringify(saveGame(game, { savedAt: 'x' }));
  const back = restoreGame(JSON.parse(base), opts);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.memory.sightedHexes(), game.memory.sightedHexes());
  assert.deepEqual(back.game.changes.siteEvents(), game.changes.siteEvents());
  const d = JSON.parse(base);
  const empty = world.pois.length ? { q: world.sanctuary.q + 1, r: world.sanctuary.r } : null;
  d.memory.sighted.push([empty.q, empty.r]);
  const r = restoreGame(d, opts);
  assert.equal(r.ok, false);
  assert.match(r.error, /sighted/);
  // A save from before W05 (map memory version 2) loads with nothing sighted.
  const old = JSON.parse(base);
  old.memory = { version: 2, radius: 40, known: old.memory.known, walked: old.memory.walked };
  old.changes.events = old.changes.events.filter(([q, r]) => old.changes.pois.some(([pq, pr]) => pq === q && pr === r));
  old.log = old.log.filter((e) => !e.sighted);
  old.journal.entries = old.journal.entries.filter((e) => !e.sighted);
  const o = restoreGame(old, opts);
  assert.ok(o.ok, o.error);
  assert.deepEqual(o.game.memory.sightedHexes(), []);
});
