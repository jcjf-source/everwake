import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asciiGame } from './helpers/asciiMap.js';
import { hex, hexDistance, hexEquals, hexNeighbors } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { tierOf } from '../src/world/tiers.js';
import { GUARDIAN, HOLD, WORLD } from '../src/data/expeditionTuning.js';
import { SIGHTING } from '../src/data/sighting.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions, fromBattleAction, battleFitProblem } from '../src/systems/battleFlow.js';
import { createBattle, restoreBattle } from '../src/systems/battle.js';
import { arrivalTurn, holdWaves, isAttuned, attunedOf, checkStartAt } from '../src/systems/waystones.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { describeEvents } from '../src/ui/clockText.js';
import { interactOptions } from '../src/systems/pois.js';
import { placeCard, interactButton, journalText, WAYSTONE_ATTUNE, WAYSTONE_HOLD } from '../src/ui/poiText.js';

const MAP = [
  'S . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . .',
];
const STONE = hex(8, 4);

function setup({ wake = 0, health = 80, attuned = true } = {}) {
  const { game, world } = asciiGame(MAP);
  world.setPoi(STONE, 'waystone', 1, 'Old waystone');
  // Most tests start at a stone already attuned (a first touch only attunes it).
  if (attuned) game.zoneProgress.attuned = [hex(STONE.q, STONE.r)];
  game.player.position = hex(7, 4);
  game.memory.observe(game.player.position, 8);
  game.player.maxHealth = health;
  game.player.health = health;
  game.expedition.wake = wake;
  // A long first step: the start turn can't be a return.
  game.clock.turn = 5;
  return { game, world, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}

/** Play the battle out: the bar's Attack, then the first cards, then End turn. */
function playOut(turns, game, limit = 40) {
  const results = [];
  for (let i = 0; i < limit && game.battle; i++) {
    const opts = game.battle.options().filter((a) => a.type !== 'flee');
    const a = opts.find((o) => o.type === 'attack') ?? opts.find((o) => o.type === 'card') ?? { type: 'endTurn' };
    const r = turns.perform(game, fromBattleAction(a));
    assert.equal(r.ok, true, r.reason);
    results.push(r);
  }
  return results;
}

test('waystones are placed in every tier, on high ground, spaced apart, and sighted from afar', () => {
  for (const seed of ['everwake', 'alder', 'brine', 'sim-9']) {
    const w = createWorld(seed, WORLD.radius);
    const stones = w.pois.filter((p) => p.type === 'waystone');
    for (const tier of ['inner', 'mid', 'deep']) {
      const n = stones.filter((p) => tierOf(w, p) === tier).length;
      // (One more may stand by the pass, in the Deep Frontier: world/poiPlacement.js passWaystone.)
      assert.ok(n >= 1 && n <= HOLD.perTier[tier] + (tier === 'deep' ? 1 : 0), `${seed} ${tier}: ${n}`);
    }
    for (const s of stones) {
      assert.ok(['hills', 'rocky', 'grassland', 'forest', 'sand'].includes(w.tileAt(s).terrain), `${seed}: ${w.tileAt(s).terrain}`);
      assert.ok(w.isWalkable(s));
      assert.ok(hexDistance(s, w.sanctuary) >= HOLD.innerFrom);
      const byPass = (x) => hexDistance(x, w.pass.at) <= GUARDIAN.waystoneWithin;
      for (const o of stones) if (o !== s && !byPass(o) && !byPass(s)) assert.ok(hexDistance(o, s) >= HOLD.spacing);
    }
    assert.ok(stones.some((s) => hexDistance(s, w.pass.at) <= GUARDIAN.waystoneWithin), `${seed}: a waystone stands by the pass`);
  }
  assert.deepEqual(SIGHTING.waystone, { range: 8, hills: 2 });
});

test('a hold has one wave in the Quiet, two from Restless and three at Breaking; waves are spread over its turns', () => {
  const { game } = setup();
  assert.equal(holdWaves(game), 1);
  game.expedition.wake = 30;
  assert.equal(holdWaves(game), 1);
  game.expedition.wake = 50;
  assert.equal(holdWaves(game), 2);
  game.expedition.wake = 80;
  assert.equal(holdWaves(game), 2);
  game.expedition.wake = 120;
  assert.equal(holdWaves(game), 3);
  assert.deepEqual([0, 1, 2].map((k) => arrivalTurn(k, 3, 6)), [1, 3, 5]);
  assert.deepEqual([0, 1, 2, 3, 4].map((k) => arrivalTurn(k, 5, 6)), [1, 2, 3, 4, 5]);
});

test('the battle rules of a hold: the reserve arrives on its turns, and living through the turns wins', () => {
  const player = { health: 200, maxHealth: 200, attack: 0, defense: 9, cards: { brace: 4 }, pack: {} };
  const b = createBattle({
    seedNumber: 3, origin: hex(0, 0), player,
    enemies: [{ id: 1, type: 'boar', home: hex(3, 0) }],
    hold: { turns: 4, reserve: [{ id: 2, type: 'wolf', home: hex(-3, 0), arrive: 3 }] },
  });
  assert.deepEqual(b.hold(), { turns: 4, left: 4, waiting: 1, next: 3 });
  const play = () => b.act({ type: 'endTurn' });
  let r = play();
  assert.equal(r.outcome, null);
  assert.equal(b.enemies().length, 1, 'turn 2: still one');
  r = play();
  assert.ok(r.events.some((e) => e.type === 'battleArrived' && e.enemies[0].enemy === 'wolf'), 'the wolf arrives on turn 3');
  assert.equal(b.hold().waiting, 0);
  assert.equal(b.enemies().find((e) => e.id === 2).intent.kind, 'attack', 'and shows what it will do');
  // Round trip mid-hold.
  const back = restoreBattle(JSON.parse(JSON.stringify(b.serialize())), 3);
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(back.battle.hold(), b.hold());
  play();
  r = play();
  assert.equal(r.outcome, 'won');
  assert.ok(r.events.some((e) => e.type === 'battleHeld' && e.turns === 4));
});

test('a hold with nobody standing brings the next group at once', () => {
  const b = createBattle({
    seedNumber: 3, origin: hex(0, 0),
    player: { health: 50, maxHealth: 50, attack: 99, defense: 0, cards: {}, pack: {} },
    enemies: [{ id: 1, type: 'boar', home: hex(1, 0) }],
    hold: { turns: 6, reserve: [{ id: 2, type: 'wolf', home: hex(-3, 0), arrive: 5 }] },
  });
  let r = b.act({ type: 'attack', target: 1 });
  assert.equal(r.outcome, null, 'not won while someone is still to come');
  assert.ok(r.events.some((e) => e.type === 'battleEnemyDown'));
  r = b.act({ type: 'endTurn' });
  assert.ok(r.events.some((e) => e.type === 'battleArrived'), 'the wolf comes at the end of the turn, not on turn 5');
  const r2 = b.act({ type: 'attack', target: 2 });
  assert.equal(r2.ok, true);
});

test('the first touch of a waystone attunes it: no fight, no Wake, and the expedition goes on', () => {
  const { game, turns } = setup({ attuned: false });
  const wake = game.expedition.wake;
  const at = { ...game.player.position };
  const r = turns.perform(game, { type: 'interact', at: STONE });
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(r.events.map((e) => e.type).slice(0, 2), ['interacted', 'attuned']);
  assert.ok(!r.events.some((e) => e.type === 'holdStarted' || e.type === 'battleStarted'));
  assert.equal(r.events[0].attune, true);
  assert.ok(isAttuned(game, STONE));
  assert.deepEqual(attunedOf(game), [STONE]);
  assert.equal(game.battle, null, 'no fight');
  assert.equal(game.expedition.status, 'active', 'the expedition goes on');
  assert.ok(hexEquals(game.player.position, at), 'and you stay where you stood');
  assert.equal(game.expedition.wake, wake, 'touching adds no Wake');
  assert.match(describeEvents(r.events), /^Old waystone hums under your hand and is attuned · later expeditions can set out from it/);
  assert.match(journalText(r.events[0]), /^Attuned Old waystone \(waystone\)$/, 'the journal says so');
  assert.ok(game.expedition.tally.kept.some((k) => k.kind === 'waystone'), 'the report keeps it');
  // Touched again, it is held.
  const again = turns.perform(game, { type: 'interact', at: STONE });
  assert.equal(again.ok, true, again.reason);
  assert.ok(!again.events.some((e) => e.type === 'attuned'));
  assert.ok(again.events.some((e) => e.type === 'holdStarted') && game.battle?.hold());
});

test('activating an attuned waystone starts a hold on the stone; living through it carries you home with everything', () => {
  const { game, turns } = setup();
  game.player.inventory.items.stone = 7;
  const wake = game.expedition.wake;
  const r = turns.perform(game, { type: 'interact', at: STONE });
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(r.events.map((e) => e.type).slice(0, 3), ['interacted', 'holdStarted', 'battleStarted']);
  assert.equal(r.events[0].hold, true);
  assert.deepEqual(attunedOf(game), [STONE]);
  assert.ok(hexEquals(game.player.position, STONE), 'the hold is fought on the stone');
  assert.ok(game.battle?.hold(), 'a hold');
  assert.equal(game.expedition.wake, wake, 'activating adds no Wake of its own');
  assert.match(describeEvents(r.events), /^The stone wakes under your hand · hold it for 6 turns against 1 wave/);

  const results = playOut(turns, game);
  const last = results.at(-1).events;
  assert.ok(last.some((e) => e.type === 'waystoneOpened'));
  assert.ok(last.some((e) => e.type === 'returned' && e.via === 'waystone'));
  assert.equal(game.battle, null);
  assert.equal(game.expedition.status, 'ended');
  assert.equal(game.progress.history.at(-1).outcome, 'returned');
  assert.ok(hexEquals(game.player.position, game.world.sanctuary));
  assert.equal(game.player.inventory.items.stone, 7, 'the pack is kept');
  assert.equal(game.enemies.list.filter((e) => e.transient && e.health > 0).length, 0, 'the hold\'s enemies are gone');
  assert.match(describeEvents(last), /The waystone carries you home/);
});

test('a waystone is never spent, and activating it again keeps it attuned once', () => {
  const { game, turns } = setup();
  turns.perform(game, { type: 'interact', at: STONE });
  playOut(turns, game);
  assert.equal(setOut(game).ok, true);
  game.player.position = hex(7, 4);
  game.player.health = 80;
  game.player.maxHealth = 80;
  const r = turns.perform(game, { type: 'interact', at: STONE });
  assert.equal(r.ok, true, r.reason);
  assert.ok(!r.events.some((e) => e.type === 'attuned'));
  assert.deepEqual(attunedOf(game), [STONE]);
});

test('an occupied waystone opens at the stone after a reload, even when held from beside it', () => {
  const world = createWorld('everwake', WORLD.radius);
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const stone = world.pois.find((p) => p.type === 'waystone' && tierOf(world, p) === 'inner');
  const at = hex(stone.q, stone.r);
  game.zoneProgress.attuned = [at];
  game.enemies.moveTo(game.enemies.list.find((e) => e.type === 'wolf' && !e.site), at);
  const beside = hexNeighbors(at).find((h) => world.isWalkable(h) && !game.enemies.at(h));
  game.player.position = beside;
  game.memory.observe(beside, 4);
  game.player.health = game.player.maxHealth = 100;
  const started = turns.perform(game, { type: 'interact', at });
  assert.ok(started.ok, started.reason);
  assert.deepEqual(game.battle.origin(), beside);
  const back = restoreGame(serializeGame(game), { radius: world.radius, makeWorld: () => world });
  assert.ok(back.ok, back.error);
  const events = playOut(turns, back.game).at(-1).events;
  assert.deepEqual(events.find((e) => e.type === 'waystoneOpened').at, at);
  assert.deepEqual(events.find((e) => e.type === 'returned').at, at);
  assert.deepEqual(events.find((e) => e.type === 'battleEnded').at, beside);
});

test('later bands bring more waves, waiting on the map until they arrive; fleeing sends them away', () => {
  const { game, turns } = setup({ wake: 50 });
  const r = turns.perform(game, { type: 'interact', at: STONE });
  assert.equal(r.ok, true, r.reason);
  const started = r.events.find((e) => e.type === 'holdStarted');
  assert.equal(started.waves, 2);
  assert.equal(started.enemies.length, 2);
  const waiting = game.battle.reserve();
  assert.equal(waiting.length, 1);
  for (const e of waiting) assert.ok(game.enemies.list.find((x) => x.id === e.id && x.health > 0), 'waiting on the map');
  // A save mid-hold restores and fits the game (the reserve is on the map).
  const back = restoreBattle(JSON.parse(JSON.stringify(game.battle.serialize())), game.world.seedNumber >>> 0);
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(back.battle.hold(), game.battle.hold());
  assert.equal(battleFitProblem(back.battle, game), null);
  // Walk to the rim and flee.
  for (let i = 0; i < 10 && game.battle && !game.battle.options().some((a) => a.type === 'flee'); i++) {
    const step = game.battle.options().filter((a) => a.type === 'step').sort((a, b) => hexDistance(b.to, STONE) - hexDistance(a.to, STONE))[0];
    turns.perform(game, fromBattleAction(step ?? game.battle.options()[0]));
  }
  const stillWaiting = game.battle ? game.battle.reserve() : [];
  if (game.battle) {
    const fled = turns.perform(game, { type: 'battleBasic', kind: 'flee' });
    assert.equal(fled.ok, true, fled.reason);
  }
  assert.equal(game.battle, null);
  assert.equal(game.expedition.status, 'active', 'fleeing does not extract');
  const { explored } = game.expedition.tally;
  if (game.scene) game.scene = null;
  const retry = turns.perform(game, { type: 'interact', at: STONE });
  assert.ok(retry.ok && game.battle?.hold(), retry.reason);
  assert.equal(game.expedition.tally.explored, explored, 'a hold begun again is not a place explored again');
  for (const e of stillWaiting) assert.ok(game.enemies.list.find((x) => x.id === e.id).health <= 0, 'those still waiting never came');
});

test('an attuned waystone survives a defeat, and an expedition can set out from it at Wake 10', () => {
  const { game, turns } = setup();
  turns.perform(game, { type: 'interact', at: STONE });
  playOut(turns, game);
  assert.deepEqual(checkStartAt(game, hex(3, 3)), { ok: false, reason: 'notWaystone' });
  const r = setOut(game, { from: STONE });
  assert.equal(r.ok, true, r.reason);
  assert.ok(hexEquals(game.player.position, STONE));
  assert.equal(game.expedition.wake, HOLD.setOutWake);
  assert.match(describeEvents(r.events), /^Expedition 2 sets out from Old waystone · Wake 10/);
  // A defeat keeps it attuned.
  game.player.health = 1;
  game.expedition.status = 'ended';
  game.progress.history.push({ ...game.progress.history.at(-1), outcome: 'defeated' });
  assert.ok(isAttuned(game, STONE));
});

test('a waystone not yet attuned can\'t be set out from', () => {
  const { game, turns } = setup();
  turns.perform(game, { type: 'interact', at: STONE });
  playOut(turns, game);
  game.zoneProgress.attuned = [];
  assert.deepEqual(setOut(game, { from: STONE }), { ok: false, reason: 'notAttuned' });
});

test('saves keep attuned waystones, and refuse one that names no waystone', async () => {
  const w = createWorld('everwake', WORLD.radius);
  const game = createGame(w);
  const stone = w.pois.find((p) => p.type === 'waystone');
  game.zoneProgress.attuned = [{ q: stone.q, r: stone.r }];
  const data = JSON.parse(JSON.stringify(serializeGame(game)));
  const back = restoreGame(data, { radius: WORLD.radius });
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(back.game.zoneProgress.attuned, [{ q: stone.q, r: stone.r }]);
  const bad = JSON.parse(JSON.stringify(data));
  bad.zones.firstLand.progress.attuned = [{ q: w.sanctuary.q, r: w.sanctuary.r }];
  assert.match(restoreGame(bad, { radius: WORLD.radius }).error, /no waystone/);
});

test('a waystone says what its button does: attune it (the expedition goes on), or hold it (won, it ends)', () => {
  const fresh = setup({ attuned: false }).game;
  const o = interactOptions(fresh).find((x) => hexEquals(x.at, STONE));
  assert.ok(o, 'the stone is in reach');
  assert.ok(placeCard(o).lines.some((l) => l.kind === 'hold' && l.text === WAYSTONE_ATTUNE), 'the place card says a touch attunes it');
  assert.equal(interactButton(o).text, 'Attune waystone');
  assert.match(interactButton(o).label, /no fight, the expedition goes on/);
  const { game } = setup();
  const held = interactOptions(game).find((x) => hexEquals(x.at, STONE));
  assert.ok(placeCard(held).lines.some((l) => l.kind === 'hold' && l.text === WAYSTONE_HOLD), 'the place card warns');
  assert.match(interactButton(held).label, /ending this expedition/, 'and so does the button');
  assert.equal(interactButton(held).text, 'Hold waystone');
});
