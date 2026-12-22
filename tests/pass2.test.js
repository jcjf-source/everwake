/**
 * Tests for Pass 2 exploration choices and world systems:
 *  - Terrain sight modifiers & terrain battle cover/vantage rules;
 *  - Weather forecast, drizzle herb bonus, fog Hound slowdown, storm anomaly boost;
 *  - Still Flask Workshop project (stillwaterSample) & rewarding anomaly heart study;
 *  - Stone probe enemy lure + lead dowsing ping;
 *  - Shelter/rain-aware camping, campfire warm meal, and relic/lore event options;
 *  - Visible Stirred Land Shift sites and hot/cold directional Lead tracking.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { sightRadiusOf, terrainSightOf } from '../src/systems/expedition.js';
import { battleRulesOf, terrainBattleRules, createCombatReactions } from '../src/systems/battleFlow.js';
import { bandSpawns, detectRangeOf } from '../src/systems/bands.js';
import { BAND_EFFECTS } from '../src/data/expeditionTuning.js';
import { weatherAt, weatherForecast } from '../src/systems/weather.js';
import { weatherLine } from '../src/ui/weatherText.js';
import { terrainNote } from '../src/ui/fieldNote.js';
import { gatherFrom } from '../src/systems/gathering.js';
import { rewardTierOf } from '../src/systems/sites.js';
import { doResearch, checkResearch } from '../src/systems/research.js';
import { chargeOf } from '../src/systems/wake.js';
import { siteGuards } from '../src/systems/enemies.js';
import { probe } from '../src/systems/anomalies.js';
import { campWakeOf } from '../src/systems/camp.js';
import { turnLand, stirredOf, isStirred, turnsOver } from '../src/systems/landShift.js';
import { trackNearLeads } from '../src/systems/leads.js';
import { describeLeadEvent } from '../src/ui/leadText.js';
import { describeAnomalyEvent } from '../src/ui/anomalyText.js';
import { agendaOf } from '../src/ui/journalAgenda.js';
import { addItem } from '../src/systems/inventory.js';
import { EVENTS } from '../src/data/events.js';
import { missingFor, eventContextOf } from '../src/systems/events.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { asciiGame } from './helpers/asciiMap.js';

const world = createWorld('pass2-seed', 40);

function turnOf(seed, kind) {
  for (let t = 0; t < 4000; t++) if (weatherAt(seed, t) === kind) return t;
  throw new Error(`never ${kind}`);
}

test('terrain sight modifiers and terrain battle cover/vantage rules apply cleanly', () => {
  const { game } = asciiGame([
    'S . f d ^ M',
  ]);
  // Ensure clear weather so sight tests are exact.
  game.clock.turn = turnOf(game.world.seedNumber, 'clear');

  game.player.position = hex(1, 0); // grassland
  // A hover/long press describes the inspected tile, even when standing elsewhere.
  const noteAt = (h) => terrainNote(terrainBattleRules(game.world, h), terrainSightOf(game, h));
  assert.equal(noteAt(hex(1, 0)), '');
  assert.equal(noteAt(hex(2, 0)), ' · Cover (+2 starting Ward)');
  assert.equal(noteAt(hex(3, 0)), ' · −1 sight · Cover (+4 starting Ward)');
  assert.equal(noteAt(hex(4, 0)), ' · +1 sight · High ground (+1 card play per fight)');
  assert.equal(noteAt(hex(5, 0)), ' · +2 sight · High ground (+1 card play per fight)');
  assert.equal(terrainSightOf(game), 0);
  assert.equal(sightRadiusOf(game), SIGHT_RADIUS);
  assert.deepEqual(terrainBattleRules(game.world, hex(1, 0)), {});

  game.player.position = hex(2, 0); // forest (cover 1)
  assert.equal(terrainSightOf(game), 0);
  assert.equal(battleRulesOf(game).startWard, 2);

  game.player.position = hex(3, 0); // denseForest (cover 2, sight -1)
  assert.equal(terrainSightOf(game), -1);
  assert.equal(sightRadiusOf(game), SIGHT_RADIUS - 1);
  assert.equal(battleRulesOf(game).startWard, 4);

  game.player.position = hex(4, 0); // hills (sight +1, firstQuick +1)
  assert.equal(terrainSightOf(game), 1);
  assert.equal(sightRadiusOf(game), SIGHT_RADIUS + 1);
  assert.equal(battleRulesOf(game).firstQuick, 1);
});

test('enemy detection and new groups use the same terrain-adjusted sight as the map', () => {
  const { game, world } = asciiGame(['S' + '.'.repeat(24), ...Array(22).fill('.'.repeat(25))]);
  game.clock.turn = turnOf(world.seedNumber, 'clear');
  game.expedition.wake = 50;
  const at = hex(12, 11);
  game.player.position = at;
  world.set(at, 'denseForest');
  assert.equal(detectRangeOf(game, { type: 'wolf' }), sightRadiusOf(game));
  world.set(at, 'hills');
  assert.equal(detectRangeOf(game, { type: 'wolf' }), sightRadiusOf(game));
  for (let i = 0; i < 6; i++) {
    game.expedition.tally.explored = i;
    const lead = bandSpawns(game).find(e => !e.pair);
    assert.ok(lead);
    const distance = hexDistance(at, lead.at) - sightRadiusOf(game);
    assert.ok(distance >= 1 && distance <= BAND_EFFECTS.spawnBeyondSight, 'the group starts beyond sight');
  }
});

test('weatherForecast looks ahead, drizzle boosts herb gathers, and storm charges anomaly hearts', () => {
  const game = createGame(world);
  const seed = world.seedNumber;
  // Find a turn right before a weather transition.
  let tChange = 1;
  while (weatherAt(seed, tChange) === weatherAt(seed, tChange - 1)) tChange++;
  game.clock.turn = Math.max(0, tChange - 3);
  const fc = weatherForecast(game, 10);
  assert.ok(fc);
  assert.equal(fc.kind, weatherAt(seed, tChange));
  assert.equal(fc.inTurns, tChange - game.clock.turn);
  assert.match(weatherLine(weatherAt(seed, game.clock.turn), fc).text, /in ~\d+ turns?/);

  // Drizzle gives +1 herb on herb gather out in the wilds.
  const herbNode = world.resourceNodes.find((n) => n.resource === 'herbs' && hexDistance(n, world.sanctuary) > 3);
  assert.ok(herbNode);
  game.player.position = { q: herbNode.q, r: herbNode.r };
  game.clock.turn = turnOf(seed, 'drizzle');
  const gDrizzle = gatherFrom(game, herbNode);
  game.clock.turn = turnOf(seed, 'clear');
  const gClear = gatherFrom(game, herbNode);
  assert.equal(gDrizzle.amount, gClear.amount + 1, 'drizzle yields 1 extra herb');

  // Storm boosts anomaly site reward tier by +1.
  const innerAnomaly = world.pois.find((p) => p.type === 'anomaly' && hexDistance(p, world.sanctuary) < 35);
  if (innerAnomaly) {
    game.clock.turn = turnOf(seed, 'clear');
    assert.equal(rewardTierOf(game, { at: innerAnomaly }), 'inner');
    game.clock.turn = turnOf(seed, 'storm');
    assert.equal(rewardTierOf(game, { at: innerAnomaly }), 'mid');
  }
});

test('Still Flask Workshop project uses stillwaterSample and reduces site opening Wake', () => {
  const game = createGame(world);
  game.expedition.status = 'ended';
  addItem(game.player.inventory, 'stone', 4);
  assert.equal(checkResearch(game, 'stillFlask').ok, false, 'needs stillwaterSample');
  addItem(game.player.inventory, 'stillwaterSample', 1);
  assert.equal(checkResearch(game, 'stillFlask').ok, true);
  const r = doResearch(game, 'stillFlask');
  assert.equal(r.ok, true);
  game.expedition.status = 'active';
  const site = world.pois.find((p) => p.type === 'ruins' && hexDistance(p, world.sanctuary) > 3 && siteGuards(game, p).length === 0);
  assert.ok(site);
  game.player.position = { q: site.q, r: site.r };
  const cost = chargeOf(game, { type: 'interact', at: site });
  assert.equal(cost.whole, 1, 'Still Flask lowers site opening Wake from 3 to 1');
});

test('stone probe lures a nearby roaming enemy and pings an unrevealed lead within 2 hexes', () => {
  const { game } = asciiGame([
    'S . . . . . . .',
    '. . . . . . . .',
  ]);
  game.player.position = hex(2, 0);
  addItem(game.player.inventory, 'stone', 2);
  const wolf = game.enemies.add('wolf', hex(6, 0));
  game.zoneProgress.leads = [{ id: 'companyCache', at: hex(5, 1), centre: hex(4, 1), radius: 3, found: 1, revealed: false, done: false }];

  const events = probe(game, hex(4, 0));
  assert.equal(events[0].type, 'probed');
  const lured = events.find((e) => e.type === 'enemyLured');
  assert.ok(lured, 'wolf within 4 hexes is lured toward stone');
  assert.equal(hexDistance(wolf.position, hex(4, 0)), 1);
  assert.match(describeAnomalyEvent(lured), /draws the wolf/);
  const ping = events.find((e) => e.type === 'leadPinged');
  assert.ok(ping, 'unrevealed lead within 2 hexes is pinged');
  assert.match(describeAnomalyEvent(ping), /hollow|buried/);
});

test('camping costs less Wake in shelter or rain, and relic/lore options unlock cleanly', () => {
  const { game } = asciiGame([
    'S . . . .',
  ]);
  const seed = game.world.seedNumber;
  game.player.position = hex(3, 0);
  game.clock.turn = turnOf(seed, 'clear');
  assert.equal(campWakeOf(game), 5);
  game.clock.turn = turnOf(seed, 'rain');
  assert.equal(campWakeOf(game), 2, 'rain halves campfire Wake');

  // Shelter lowers camp Wake too.
  const g2 = createGame(world);
  const ruin = world.pois.find((p) => p.type === 'ruins' && hexDistance(p, world.sanctuary) > 3);
  g2.player.position = { q: ruin.q, r: ruin.r };
  g2.clock.turn = turnOf(world.seedNumber, 'clear');
  assert.equal(campWakeOf(g2), 2, 'sheltered camp costs 2 Wake');
  g2.clock.turn = turnOf(world.seedNumber, 'rain');
  assert.equal(campWakeOf(g2), 1, 'sheltered + rain costs 1 Wake');

  // Relic and lore options exist and unlock with matching knowledge/relics.
  const humOpt = EVENTS.byId.shrineHummingStone.options.find((o) => o.requires?.knowledge === 'orderVow');
  assert.ok(humOpt);
  assert.equal(missingFor(humOpt, eventContextOf(g2)).length, 1);
  g2.progress.lore = ['orderVow'];
  assert.equal(missingFor(humOpt, eventContextOf(g2)).length, 0);

  const wallOpt = EVENTS.byId.shrineNames.options.find((o) => o.requires?.relic === 'weepingStone');
  assert.ok(wallOpt);
  assert.equal(missingFor(wallOpt, eventContextOf(g2)).length, 1);
  g2.player.relics = [{ id: 'weepingStone', slotted: true }];
  assert.equal(missingFor(wallOpt, eventContextOf(g2)).length, 0);
});

test('turnLand tracks stirred sites and trackNearLeads emits hot/cold directional cues', () => {
  const game = createGame(world);
  const ruins = world.pois.filter((p) => p.type === 'ruins' && !game.changes.siteEvent(p)).slice(0, 12);
  for (const r of ruins) {
    game.changes.recordSiteEvent(r, 'ruinsCellarStair', 1);
    game.changes.recordPoiUse(r, r.uses);
  }
  const expected = ruins.filter((r) => turnsOver(game, r, 'ruinsCellarStair', 2));
  const ev = turnLand(game, 2);
  assert.equal(stirredOf(game).length, expected.length);
  if (expected.length > 0) {
    assert.equal(ev[0].type, 'landTurned');
    assert.equal(isStirred(game, expected[0]), true);
    const ag = agendaOf([{ at: expected[0], poi: expected[0], left: 1, stirred: true }], world.sanctuary);
    assert.equal(ag.rows[0].note, 'stirred');
  }

  // Hot/cold lead tracking inside the search circle.
  game.zoneProgress.leads = [{ id: 'companyCache', at: hex(10, 0), centre: hex(9, 0), radius: 3, found: 1, revealed: false, done: false }];
  game.player.position = hex(8, 0); // distance 2 from lead, inside radius 3
  const trails = trackNearLeads(game);
  assert.equal(trails.length, 1);
  assert.equal(trails[0].type, 'leadTrail');
  assert.equal(trails[0].distance, 2);
  assert.match(describeLeadEvent(trails[0]), /Very close.*east/);
});
