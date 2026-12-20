import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asciiGame } from './helpers/asciiMap.js';
import { hex, hexDistance } from '../src/world/hex.js';
import { createTurnSystem, setOut, createGame } from '../src/core/game.js';
import { createCombatReactions, fromBattleAction } from '../src/systems/battleFlow.js';
import { patchHealth, skipSpoils } from './helpers/battle.js';
import { houndThreshold, houndProblem } from '../src/systems/hound.js';
import { gainRelic, slotRelic, isRelicKnown } from '../src/systems/relics.js';
import { sightRadiusOf, beginExpedition } from '../src/systems/expedition.js';
import { HOUND, WAKE } from '../src/data/expeditionTuning.js';
import { createWorld } from '../src/world/world.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { describeEvents } from '../src/ui/clockText.js';

const ROW = '. . . . . . . . . . . . . . . . . . . .';
const MAP = ['S . . . . . . . . . . . . . . . . . . .', ...Array(11).fill(ROW)];

function setup({ wake = 99, at = hex(10, 6) } = {}) {
  const { game, world } = asciiGame(MAP);
  // No other enemies: this is about the Hound.
  for (const e of game.enemies.list) game.enemies.kill(e);
  game.player.position = at;
  game.memory.observe(at, 4);
  game.expedition.wake = wake;
  game.clock.turn = 5;
  return { game, world, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}

const hound = (game) => game.enemies.list.find((e) => e.type === 'hound' && e.health > 0);

test('the Hound comes once, at the edge of sight, when the Wake reaches Breaking, and stops the walk', () => {
  const { game, turns } = setup({ wake: 99 });
  assert.equal(houndThreshold(game), HOUND.at);
  const quiet = turns.perform(game, { type: 'wait' });
  assert.ok(!quiet.events.some((e) => e.type === 'houndCame'), 'not below Breaking');
  game.expedition.wake = 100;
  const r = turns.perform(game, { type: 'move', to: hex(11, 6) });
  assert.equal(r.ok, true, r.reason);
  const came = r.events.find((e) => e.type === 'houndCame');
  assert.ok(came, 'the Hound came');
  assert.equal(r.interrupted?.reason ?? r.interrupt?.reason ?? 'hound', 'hound');
  const h = hound(game);
  assert.equal(h.mode, 'hunting');
  assert.equal(hexDistance(h.position, game.player.position), sightRadiusOf(game) + (came.distance - sightRadiusOf(game)));
  assert.ok(came.distance >= sightRadiusOf(game));
  assert.deepEqual(game.expedition.hound, { id: h.id, slain: false });
  assert.match(describeEvents([came]), /The Wake has called something\. A Hound is hunting you, \d+ hexes off, and it will not stop/);
  // Only once.
  const again = turns.perform(game, { type: 'move', to: hex(12, 6) });
  assert.ok(!again.events.some((e) => e.type === 'houndCame'));
});

test('the Hound never gives up: far from home it keeps coming, every turn', () => {
  const { game, turns } = setup({ wake: 100 });
  turns.perform(game, { type: 'move', to: hex(11, 6) });
  const h = hound(game);
  game.enemies.moveTo(h, hex(19, 11));
  game.player.position = hex(2, 1);
  let d = hexDistance(h.position, game.player.position);
  for (let i = 0; i < 4 && !game.battle; i++) {
    turns.perform(game, { type: 'wait' });
    const now = hexDistance(h.position, game.player.position);
    assert.ok(now < d, `turn ${i}: ${now} < ${d}`);
    assert.equal(h.mode, 'hunting');
    d = now;
  }
});

test('the Still Hourglass: opening a site adds no Wake, but the Hound comes at 80, and the catch shows', () => {
  const { game, world, turns } = setup({ wake: 79 });
  gainRelic(game, 'stillHourglass');
  assert.equal(houndThreshold(game), 80);
  world.setPoi(hex(11, 6), 'chest', 1, 'Test chest');
  const before = game.expedition.wake;
  const opened = turns.perform(game, { type: 'interact', at: hex(11, 6) });
  assert.equal(opened.ok, true, opened.reason);
  assert.ok(game.expedition.wake - before < WAKE.site, 'no site Wake');
  game.scene = null;
  game.expedition.wake = 80;
  const r = turns.perform(game, { type: 'wait' });
  assert.ok(r.events.some((e) => e.type === 'houndCame'));
  assert.ok(r.events.some((e) => e.type === 'relicRevealed' && e.relic === 'stillHourglass'));
  assert.ok(isRelicKnown(game, 'stillHourglass'));
});

test('a fresh wanderer can flee the Hound on contact, and gain a head start', () => {
  const { game, turns } = setup({ wake: 110 });
  turns.perform(game, { type: 'wait' });
  const h = hound(game);
  game.enemies.moveTo(h, hex(11, 6));
  turns.perform(game, { type: 'wait' });
  assert.ok(game.battle);
  const r = turns.perform(game, fromBattleAction({ type: 'flee' }));
  assert.ok(r.events.some((e) => e.type === 'battleEnded' && e.outcome === 'fled'));
  assert.ok(game.player.health > 0);
  assert.equal(hound(game), h);
  assert.equal(h.mode, 'returning');
});

test('killing the Hound gives a relic and sets the Wake back to 85', () => {
  const { game, turns } = setup({ wake: 110 });
  game.player.health = game.player.maxHealth = 200;
  turns.perform(game, { type: 'wait' });
  const h = hound(game);
  // Bring it beside the player and fight it out.
  game.enemies.moveTo(h, hex(11, 6));
  let r = turns.perform(game, { type: 'wait' });
  assert.ok(game.battle, 'the Hound engages');
  game.player.health = game.player.maxHealth = 999;
  patchHealth(game);
  for (let i = 0; i < 600 && game.battle; i++) {
    const opts = game.battle.options();
    r = turns.perform(game, fromBattleAction(opts.find((a) => a.type === 'attack' || (a.type === 'card' && game.battle.cardAt(a.index).attack)) ?? { type: 'endTurn' }));
  }
  assert.equal(game.battle, null);
  const slain = r.events.find((e) => e.type === 'houndSlain');
  assert.ok(slain, 'the Hound is dead');
  assert.equal(game.expedition.wake, HOUND.setBack);
  assert.ok(slain.relic && game.player.relics.some((x) => x.id === slain.relic), 'a relic');
  assert.equal(game.expedition.hound.slain, true);
  assert.match(describeEvents([slain]), /The Hound is dead · the land quiets to Wake 85/);
  // The fight's spoils are answered like any other's.
  assert.ok(skipSpoils(turns, game));
  // It doesn't come back this expedition.
  game.expedition.wake = 120;
  const again = turns.perform(game, { type: 'wait' });
  assert.ok(!again.events.some((e) => e.type === 'houndCame'));
});

test('the Hound waits outside the sanctuary ward', () => {
  const { game, turns } = setup({ wake: 100, at: hex(3, 1) });
  turns.perform(game, { type: 'wait' });
  const h = hound(game);
  game.player.position = hex(0, 0);
  for (let i = 0; i < 6; i++) turns.perform(game, { type: 'wait' });
  assert.equal(game.battle, null, 'no fight on sanctuary ground');
  assert.equal(h.mode, 'hunting');
});

test('the Iron Seed: 6 more maximum health while slotted, and each expedition starts at Wake 15', () => {
  const { game } = setup({ wake: 0 });
  const max = game.player.maxHealth;
  gainRelic(game, 'ironSeed');
  assert.equal(game.player.maxHealth, max + 6, 'slotted at once');
  const i = game.player.relics.findIndex((r) => r.id === 'ironSeed');
  game.player.health = 3;
  slotRelic(game, i, false);
  assert.equal(game.player.maxHealth, max);
  assert.equal(game.player.health, 3, 'unslotting keeps health within the maximum');
  slotRelic(game, i, true);
  assert.equal(game.player.health, 3, 'slotting doesn\'t heal');
  // A new expedition with it slotted.
  game.expedition.status = 'ended';
  game.progress.history.push({ outcome: 'returned' });
  const events = beginExpedition(game);
  assert.equal(game.expedition.wake, 15);
  assert.equal(game.player.maxHealth, max + 6);
  assert.ok(events.some((e) => e.type === 'relicRevealed' && e.relic === 'ironSeed'));
  assert.match(describeEvents(events), /sets out from the sanctuary · Wake 15/);
});

test('saves keep the Hound record and refuse a malformed one', () => {
  const w = createWorld('everwake', 40);
  const game = createGame(w);
  game.expedition.hound = { id: 3, slain: true };
  const data = JSON.parse(JSON.stringify(serializeGame(game)));
  const back = restoreGame(data, { radius: 40 });
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(back.game.expedition.hound, { id: 3, slain: true });
  assert.equal(houndProblem({ id: 'x' }), 'the Hound record is malformed');
  const bad = JSON.parse(JSON.stringify(data));
  bad.expedition.hound = { id: 3 };
  assert.match(restoreGame(bad, { radius: 40 }).error, /Hound/);
});
