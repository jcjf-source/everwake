/**
 * W05: sighting sites from afar (systems/sighting.js, data/sighting.js),
 * pinned in map memory, their hints (ui/poiText.js), travel towards them
 * (systems/movement.js planTowards, ui/moveIntent.js), and saves.
 */
import { test } from 'node:test';
import { useSite } from './helpers/interior.js';
import assert from 'node:assert/strict';
import { hex, hexLine, hexDistance } from '../src/world/hex.js';
import { SIGHTING, MAX_SIGHTING } from '../src/data/sighting.js';
import { lineOfSight, sightingRange, siteInSight } from '../src/systems/sighting.js';
import { planTowards } from '../src/systems/movement.js';
import { decideTap } from '../src/ui/moveIntent.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { createWorld } from '../src/world/world.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { EVENTS } from '../src/data/events.js';
import * as P from '../src/ui/poiText.js';
import * as clockText from '../src/ui/clockText.js';
import { asciiGame, asciiWorld } from './helpers/asciiMap.js';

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
  assert.equal(MAX_SIGHTING, 15);
  assert.equal(sightingRange('ruins', { terrain: 'grassland' }), 8);
  assert.equal(sightingRange('ruins', { terrain: 'hills' }), 10);
  assert.equal(sightingRange('lair', { terrain: 'grassland' }), 11);
  assert.equal(sightingRange('lair', { terrain: 'hills' }), 15);
  assert.equal(sightingRange('lookout', { terrain: 'hills' }), 13);
  assert.equal(sightingRange('camp', { terrain: 'hills' }), 6);
  assert.equal(sightingRange('shrine', null), 6);
  assert.equal(sightingRange('cave', null), 5);
  assert.equal(sightingRange('chest', null), null);
  assert.equal(SIGHTING.chest, undefined);
});

test('Cartographer: sites are sighted 3 hexes further a level, past the usual furthest; blocked lines and chests stay hidden', () => {
  assert.equal(sightingRange('chest', null, 4), null);
  for (const [level, range] of [[0, 8], [1, 11], [2, 14]]) {
    for (const q of [range, range + 1]) {
      const { game, world } = asciiGame(['S' + ' .'.repeat(20)]);
      game.progress.upgrades = { cartographer: level };
      world.setPoi(hex(q, 0), 'ruins', 2, 'Broken chapel');
      assert.equal(siteInSight(game).length, q === range ? 1 : 0, `level ${level}, ${q} hexes`);
    }
  }
  const far = asciiGame(['S' + ' .'.repeat(24)]);
  far.game.progress.upgrades = { cartographer: 2 };
  far.world.setPoi(hex(17, 0), 'lair', 1, 'Lair');
  assert.equal(siteInSight(far.game).length, 1, 'a lair at 11 + 6');
  const hidden = asciiGame(['S . . . . . . M . . . . .']);
  hidden.game.progress.upgrades = { cartographer: 2 };
  hidden.world.setPoi(hex(11, 0), 'ruins', 2, 'Broken chapel');
  assert.equal(siteInSight(hidden.game).length, 0, 'mountains still hide it');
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
  assert.deepEqual(r.events.map((x) => x.type), ['discovered', 'insightEarned']);
  const e = r.events[0];
  assert.equal(e.type, 'discovered');
  assert.equal(e.sighted, true);
  assert.deepEqual(e.at, hex(12, 0));
  assert.ok(EVENTS.byId[e.event], 'its event is drawn now');
  assert.deepEqual(game.changes.siteEvent(hex(12, 0)), { id: e.event, expedition: 1 });
  assert.equal(game.changes.poiUsesTaken(hex(12, 0)), 0, 'and it is not used');
  assert.equal(r.interrupt, null, 'a sighting does not stop a walk');
  assert.equal(game.memory.isSighted(hex(12, 0)), true);
  assert.equal(game.memory.isKnown(hex(12, 0)), false, 'the ground there stays unknown');
  assert.equal(game.memory.isKnown(hex(11, 0)), false);
  // Ruins are not yet familiar: only what any ruins look like from afar. Once two have been opened, its own hint.
  assert.equal(e.familiar, false);
  assert.equal(clockText.describeEvents(r.events), 'Sighted Broken chapel (ruins) · 8 hexes east · Broken walls on the skyline. · +5 insight');
  assert.equal(clockText.describeEvents([{ ...e, familiar: undefined }]), `Sighted Broken chapel (ruins) · 8 hexes east · ${EVENTS.byId[e.event].hint}`);
  assert.equal(P.journalText(game.journal.entries.at(-1)), 'Sighted Broken chapel (ruins)');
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
  // (Ruins are walked into: the event is in the first room come to.)
  const used = useSite(turns, game, hex(12, 0));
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
  // An unmapped hex with nothing sighted on it previews a plain route to the nearest mapped hex (not a sighted `towards` preview).
  const plainFog = decideTap(world, state, hex(12, 1)).action;
  assert.equal(plainFog.kind, 'preview');
  assert.equal(plainFog.preview.towards, undefined);
  assert.equal(plainFog.preview.target, undefined);
  // As near as the map goes: nothing to route.
  game.player.position = hex(8, 0);
  assert.equal(planTowards(world, hex(8, 0), hex(12, 0), { knows }).status, 'here');
  assert.equal(decideTap(world, { ...state, position: hex(8, 0) }, hex(12, 0)).action.kind, 'sighted');
});

test('the readout of a sighted site says what it is and its hint, never the land', () => {
  const s = { at: hex(12, 0), poi: { type: 'ruins', name: 'Broken chapel', uses: 2 }, left: 2, event: 'ruinsSentry' };
  assert.equal(P.describeSightedSite(s, '4 steps to the edge of your map nearest it'),
    'Sighted Broken chapel (ruins) · A spear stands upright under the arch. · 4 steps to the edge of your map nearest it');
  assert.equal(P.describeSightedSite({ ...s, poi: { ...s.poi, type: 'cave', name: 'Dark hollow' }, event: null }, null), 'Sighted Dark hollow (cave) · A dark mouth in the rock.');
});

test('saves: sighted sites and events drawn on discovery round-trip', () => {
  const world = createWorld('everwake', 40);
  const game = createGame(world);
  assert.ok(game.memory.sightedHexes().length > 0, 'the everwake start sights something');
  const opts = { radius: 40, makeWorld: () => world };
  const base = JSON.stringify(serializeGame(game, { savedAt: 'x' }));
  const back = restoreGame(JSON.parse(base), opts);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.memory.sightedHexes(), game.memory.sightedHexes());
  assert.deepEqual(back.game.changes.siteEvents(), game.changes.siteEvents());
});
