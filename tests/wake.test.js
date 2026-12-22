/**
 * The Wake (W06, systems/wake.js): what raises it, its bands, the health
 * cost past Breaking and a defeat by it, what Breaking doubles, and the
 * extra spawns after a site. Route estimates: wakeRoute.test.js; what each
 * band does to enemies: bands.test.js.
 */
import { findsOnly } from './helpers/findsOnly.js';
import { openNextChamber } from './helpers/interior.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { WAKE, WAKE_BANDS } from '../src/data/expeditionTuning.js';
import {
  bandAt, bandIndexAt, hurtRate, raiseWake, settleWake, wakeFloor, wakeOf, BREAKING, WAKE_UNITS,
} from '../src/systems/wake.js';
import { sceneEvent, canLeaveBe, LEAVE_OPTION, LEAVE_HINT } from '../src/systems/sites.js';
import { EVENTS } from '../src/data/events.js';
import { lastReport } from '../src/systems/expedition.js';
import { describeEvents } from '../src/ui/clockText.js';
import * as WT from '../src/ui/wakeText.js';
import { asciiGame } from './helpers/asciiMap.js';
import { winBattle, fleeBattle } from './helpers/battle.js';
import { ITEMS } from '../src/data/items.js';

const MAP = [
  'S . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . .',
];

function setup() {
  const s = asciiGame(MAP);
  s.game.memory.observe(hex(6, 1), 12);
  return { ...s, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}
function setWake(game, wake) {
  game.expedition.wake = wake;
  game.expedition.tally.peakWake = Math.max(game.expedition.tally.peakWake, wake);
}
/** A hunting wolf beside the player: the next turn starts a battle. */
function wolfBeside(game, at) {
  return game.enemies.add('wolf', at, game.enemies.nextId, { transient: true, mode: 'hunting' });
}

test('the bands: Quiet, Stirring, Restless, Surging and Breaking, from 0, 25, 50, 75 and 100', () => {
  assert.deepEqual(WAKE_BANDS.map((b) => [b.id, b.from]), [['quiet', 0], ['stirring', 25], ['restless', 50], ['surging', 75], ['breaking', 100]]);
  assert.deepEqual([0, 24, 25, 49, 50, 99, 100, 250].map(bandIndexAt), [0, 0, 1, 1, 2, 3, 4, 4]);
  assert.equal(bandAt(74).name, 'Restless');
  assert.equal(BREAKING, 100);
  // Past Breaking: 1 health per 4 move-cost, 1 more per 10 Wake above it.
  assert.deepEqual([99, 100, 109, 110, 130].map(hurtRate), [0, 1, 1, 2, 4]);
  assert.equal(WT.describeWake(32), 'Stirring');
  assert.equal(WT.describeWakeLabel(104), 'The Wake: Breaking');
});

test('raiseWake: a whole amount with its event and band crossings; never below 0; the peak is kept; nothing between expeditions', () => {
  const { game } = setup();
  const up = raiseWake(game, 60, 'event');
  assert.deepEqual(up.map((e) => e.type), ['wake', 'wakeBand', 'wakeBand']);
  assert.deepEqual(up.slice(1).map((e) => e.band), ['stirring', 'restless']);
  assert.deepEqual(raiseWake(game, -100, 'event'), [{ type: 'wake', amount: -60, wake: 0, source: 'event' }]);
  assert.equal(game.expedition.wake, 0);
  assert.equal(game.expedition.tally.peakWake, 60);
  assert.deepEqual(raiseWake(game, 0, 'event'), []);
  game.expedition.status = 'ended';
  assert.deepEqual(raiseWake(game, 5, 'event'), []);
  assert.equal(wakeOf(game), 0);
});

test('travel: ward steps are free, new ground costs twice walked ground, the rest carries in units', () => {
  const { game, turns } = setup();
  turns.perform(game, { type: 'move', to: hex(1, 0) });
  assert.deepEqual([game.expedition.wake, game.expedition.wakeCarry], [0, 0], 'sanctuary ground');
  for (let q = 2; q <= 5; q++) turns.perform(game, { type: 'move', to: hex(q, 0) }); // 4 new grass hexes: 80 units
  assert.deepEqual([game.expedition.wake, game.expedition.wakeCarry], [2, 0]);
  for (let q = 4; q >= 2; q--) turns.perform(game, { type: 'move', to: hex(q, 0) }); // 3 walked: 30 units
  assert.deepEqual([game.expedition.wake, game.expedition.wakeCarry], [2, 30]);
  assert.equal(WAKE.newGroundCost * 2, WAKE.walkedCost);
  assert.equal(WAKE_UNITS, 40);
});

test('opening a site raises the Wake by 3; leaving it be then settles it, never below two thirds of the peak', () => {
  const open = (wake) => {
    const { game, world, turns } = setup();
    world.setPoi(hex(4, 1), 'ruins', 2, 'Broken chapel');
    game.changes.recordSiteEvent(hex(4, 1), 'ruinsCellarStair', 1);
    game.player.position = hex(3, 1);
    setWake(game, wake);
    const r = turns.perform(game, { type: 'interact', at: hex(4, 1) });
    assert.ok(r.ok, r.reason);
    assert.equal(game.expedition.wake - wake, WAKE.site);
    assert.ok(r.events.some((e) => e.type === 'wake' && e.source === 'site' && e.amount === WAKE.site));
    // (Ruins are walked into: the scene is in the first room come to, which costs nothing more.)
    openNextChamber(turns, game);
    assert.equal(game.expedition.wake - wake, WAKE.site);
    return { game, turns };
  };
  {
    const { game, turns } = open(30);
    // The event's own way of walking away (its third option) is leaving it be, and says the land settles.
    const option = sceneEvent(game).options[2];
    assert.equal(option.risk, LEAVE_HINT);
    assert.equal(sceneEvent(game).options.length, EVENTS.byId.ruinsCellarStair.options.length, 'no second way out');
    const leave = turns.perform(game, { type: 'eventChoose', option: 2 });
    assert.ok(leave.ok, leave.reason);
    assert.equal(game.expedition.wake, 30 + WAKE.site - WAKE.leaveSettle);
    assert.ok(leave.events.some((e) => e.type === 'wake' && e.source === 'leave' && e.amount === -WAKE.leaveSettle));
    assert.match(describeEvents(leave.events), /The land settles \(leaving it be\)/);
    assert.equal(game.scene, null);
  }
  {
    // Fresh out: 0 → 3, the floor is 2 (two thirds of the peak, rounded up).
    const { game, turns } = open(0);
    assert.equal(wakeFloor(game), 2);
    turns.perform(game, { type: 'eventChoose', option: 2 });
    assert.equal(game.expedition.wake, 2);
  }
});

test('leaving it be: only a site’s first choice, and an event with no way of walking away gets one', () => {
  const { game, world } = setup();
  world.setPoi(hex(4, 1), 'ruins', 2, 'Walled garden');
  game.player.position = hex(3, 1);
  game.scene = { at: hex(4, 1), id: 'ruinsWalledGarden', step: 0, stage: 'choose', after: null, pick: null };
  const own = EVENTS.byId.ruinsWalledGarden.options.length;
  assert.equal(sceneEvent(game).options.length, own + 1);
  assert.equal(sceneEvent(game).options[own], LEAVE_OPTION);
  game.scene.step = 1;
  assert.equal(sceneEvent(game).options.length, own, 'not after a first choice');
  game.scene = { at: hex(3, 1), travel: true, key: 1, id: 'ruinsWalledGarden', step: 0, stage: 'choose', after: null, pick: null };
  assert.equal(canLeaveBe(game, game.scene), false, 'not on the way');
});

test('settleWake: down by the amount, never below the floor, never up', () => {
  const { game } = setup();
  setWake(game, 90);
  raiseWake(game, -30, 'event'); // 60, peak 90: floor 60
  assert.equal(wakeFloor(game), 60);
  assert.deepEqual(settleWake(game, 5, 'slain'), []);
  assert.equal(game.expedition.wake, 60);
  raiseWake(game, -10, 'event'); // below the floor already: it stays
  assert.deepEqual(settleWake(game, 5, 'slain'), []);
  assert.equal(game.expedition.wake, 50);
  raiseWake(game, 20, 'event'); // 70
  assert.deepEqual(settleWake(game, 100, 'leave'), [{ type: 'wake', amount: -10, wake: 60, source: 'leave' }]);
});

test('a battle won raises the Wake by 2, a battle fled by 4', () => {
  for (const [outcome, gain] of [['won', WAKE.battleWon], ['fled', WAKE.battleFled]]) {
    const { game, turns } = setup();
    game.player.position = hex(6, 1);
    game.enemies.add('wolf', hex(7, 1), game.enemies.nextId, { mode: 'hunting' }); // the world's own, not the Wake's
    turns.perform(game, { type: 'wait' });
    assert.ok(game.battle, 'a battle starts');
    const before = game.expedition.wake;
    const r = outcome === 'won' ? winBattle(turns, game) : fleeBattle(turns, game);
    assert.equal(r.events.find((e) => e.type === 'battleEnded').outcome, outcome);
    assert.equal(game.expedition.wake - before, gain, outcome);
    assert.ok(r.events.some((e) => e.type === 'wake' && e.source === 'battle'));
  }
});

test('slaying the beasts the Wake brought settles it: the fight counted first, never below the floor', () => {
  const { game, turns } = setup();
  game.player.position = hex(6, 1);
  setWake(game, 60);
  wolfBeside(game, hex(7, 1));
  turns.perform(game, { type: 'wait' });
  assert.ok(game.battle);
  const r = winBattle(turns, game);
  assert.equal(game.expedition.wake, 60 + WAKE.battleWon - WAKE.slainSettle);
  assert.ok(r.events.some((e) => e.type === 'wake' && e.source === 'slain'));
  assert.ok(!r.events.some((e) => e.type === 'wake' && e.source === 'battle'));
  // At the floor (two thirds of the peak) the fight costs nothing, and settles nothing.
  setWake(game, 90);
  raiseWake(game, -30, 'event');
  game.scene = null;
  wolfBeside(game, hex(7, 1));
  turns.perform(game, { type: 'wait' });
  winBattle(turns, game);
  assert.equal(game.expedition.wake, 60);
});

test('past Breaking the land hurts: travel costs health, and at 0 the Wake brings you down', () => {
  const { game, turns } = setup();
  game.player.position = hex(5, 1);
  setWake(game, 130); // 4 health per 4 move-cost: 1 per grass hex
  const health = game.player.health;
  const r = turns.perform(game, { type: 'move', to: hex(6, 1) });
  assert.ok(r.ok);
  const hurt = r.events.find((e) => e.type === 'wakeHurt');
  assert.deepEqual([hurt.damage, game.player.health], [1, health - 1]);
  assert.match(describeEvents(r.events), /The land bites: −1 health/);
  // The last of your health: a defeat by the Wake, filed with its cause.
  game.player.health = 1;
  const pack = { ...game.player.inventory.items };
  const last = turns.perform(game, { type: 'move', to: hex(7, 1) });
  const fell = last.events.find((e) => e.type === 'defeated');
  assert.ok(fell, 'defeated');
  assert.equal(fell.wake, true);
  assert.equal(last.interrupt.reason, 'defeat');
  const report = lastReport(game);
  assert.deepEqual([report.outcome, report.cause, report.peakWake], ['defeated', 'wake', 131], 'the two steps added 1');
  assert.deepEqual(report.pack.items, pack, 'the report records what was lost');
  assert.equal(game.expedition.wake, 0, 'the ending settles the Wake');
  assert.match(describeEvents(last.events), /The Wake takes the last of your strength/);
  // Below Breaking a step costs no health.
  assert.ok(setOut(game).ok);
  setWake(game, 99);
  game.player.position = hex(5, 1);
  const calm = turns.perform(game, { type: 'move', to: hex(6, 1) });
  assert.equal(calm.events.some((e) => e.type === 'wakeHurt'), false);
});

test('at Breaking a find table gives twice as much (up to what can be carried)', () => {
  const found = (wake) => {
    const { game, world, turns } = setup();
    findsOnly(game); // the find table, not the chest's event (W08)
    world.setPoi(hex(4, 1), 'chest', 1, 'Old chest');
    game.player.position = hex(3, 1);
    game.memory.observe(game.player.position, 8);
    setWake(game, wake);
    game.player.inventory.items = {}; // an empty pack, so nothing is left behind (data/items.js carry)
    const r = turns.perform(game, { type: 'interact', at: hex(4, 1) });
    assert.ok(r.ok, r.reason);
    const left = r.events.find((e) => e.type === 'packFull')?.left ?? {};
    const got = { ...r.events.find((e) => e.type === 'interacted').found };
    for (const [id, n] of Object.entries(left)) got[id] = (got[id] ?? 0) + n;
    return got;
  };
  const plain = found(99);
  const doubled = found(100);
  assert.ok(Object.keys(plain).length > 0, 'the chest holds something');
  // (Never past a healing item's carry: no more potions than the pack holds.)
  const carry = (id) => ITEMS[id]?.carry ?? Infinity;
  assert.deepEqual(doubled, Object.fromEntries(Object.entries(plain).map(([id, n]) => [id, Math.max(n, Math.min(2 * n, carry(id)))])));
  assert.ok(Object.entries(doubled).every(([id, n]) => n <= Math.max(carry(id), plain[id])), 'nothing past what can be carried');
});

test('from Restless (counting the site\'s own Wake), opening a site brings an extra enemy beyond sight', () => {
  const big = [];
  for (let r = 0; r < 24; r++) big.push(Array.from({ length: 28 }, (_, q) => (q === 0 && r === 0 ? 'S' : '.')).join(' '));
  for (const [wake, spawns] of [[46, false], [47, true]]) { // + WAKE.site: 49 and 50
    const { game, world } = asciiGame(big);
    const turns = createTurnSystem({ reactions: createCombatReactions() });
    world.setPoi(hex(12, 12), 'chest', 1, 'Old chest');
    game.player.position = hex(11, 12);
    game.memory.observe(game.player.position, 8);
    setWake(game, wake);
    const r = turns.perform(game, { type: 'interact', at: hex(12, 12) });
    assert.ok(r.ok, r.reason);
    assert.equal(r.events.some((e) => e.type === 'enemySpawned' && e.transient), spawns, `Wake ${wake}`);
  }
});

test('waiting raises no Wake and lowers none', () => {
  const { game, turns } = setup();
  game.player.position = hex(5, 1);
  setWake(game, 40);
  for (let i = 0; i < 20; i++) turns.perform(game, { type: 'wait' });
  assert.equal(game.expedition.wake, 40, 'no waiting it out, and no rise either');
});
