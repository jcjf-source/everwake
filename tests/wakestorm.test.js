/**
 * The Wakestorm (systems/wakestorm.js, ui/wakestormText.js).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WAKESTORM } from '../src/data/expeditionTuning.js';
import { createWorld } from '../src/world/world.js';
import { hexDistance, hexesInRange } from '../src/world/hex.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { inSanctuaryWard } from '../src/systems/enemies.js';
import { addTransient } from '../src/systems/spawns.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import {
  wakestormThreshold, shelterAt, nearestShelter, wakestormOf, createWakestormReaction, wakestormProblem,
} from '../src/systems/wakestorm.js';
import { describeEvent } from '../src/ui/clockText.js';
import { wakestormLine } from '../src/ui/wakestormText.js';
import { reportSummary } from '../src/ui/expeditionText.js';

const R = 40;
const world = createWorld('everwake', R);

/** A game out in the open: on dry, known ground well away from the sanctuary and any shelter, no enemies about. */
function inTheOpen() {
  const game = createGame(world);
  for (const e of game.enemies.list) if (e.health > 0) game.enemies.kill(e);
  const spot = hexesInRange(world.sanctuary, 9)
    .filter((h) => hexDistance(h, world.sanctuary) >= 7 && world.isWalkable(h) && !world.poiAt?.(h) && !inSanctuaryWard(world, h))
    .sort((a, b) => a.r - b.r || a.q - b.q)[0];
  game.player.position = { ...spot };
  game.memory.observe(spot, 4);
  return game;
}

const waits = (turns, game, n) => {
  const all = [];
  for (let i = 0; i < n; i++) {
    const r = turns.perform(game, { type: 'wait' });
    assert.ok(r.ok, r.reason);
    all.push(r);
  }
  return all;
};
const types = (r) => r.events.map((e) => e.type);

test('it comes at Surging, or now and then earlier in Restless, fixed by the world and the expedition', () => {
  const game = createGame(world);
  let early = 0;
  for (let n = 1; n <= 400; n++) {
    game.expedition.number = n;
    const at = wakestormThreshold(game);
    assert.equal(at, wakestormThreshold(game));
    if (at === WAKESTORM.at) continue;
    early += 1;
    assert.ok(at >= WAKESTORM.earlyFrom && at <= WAKESTORM.earlyTo, `${at}`);
  }
  assert.ok(early > 80 && early < 160, `early ${early} of 400`);
});

test('warning, countdown, and a strike in the open: most of your health, the Wake settles, once only', () => {
  const game = inTheOpen();
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const x = game.expedition;
  x.wake = wakestormThreshold(game) - 1;
  assert.ok(!types(waits(turns, game, 1)[0]).includes('wakestormWarned'), 'not yet');
  x.wake = wakestormThreshold(game);
  const [warned] = waits(turns, game, 1);
  assert.ok(types(warned).includes('wakestormWarned'));
  assert.equal(warned.interrupt?.reason, 'wakestorm', 'it stops travel');
  assert.deepEqual(x.wakestorm, { left: WAKESTORM.warn, struck: false });
  assert.equal(wakestormOf(game).left, WAKESTORM.warn);
  const ticks = waits(turns, game, WAKESTORM.warn - 1);
  assert.deepEqual(ticks.flatMap((r) => r.events.filter((e) => e.type === 'wakestormNear').map((e) => e.left)), [WAKESTORM.shake, 3, 1]);
  assert.equal(x.wakestorm.left, 1);
  const health = game.player.health;
  const wake = x.wake;
  const [struck] = waits(turns, game, 1);
  const e = struck.events.find((ev) => ev.type === 'wakestormStruck');
  assert.equal(e.shelter, null);
  assert.equal(e.damage, Math.ceil(WAKESTORM.harm * game.player.maxHealth));
  assert.equal(game.player.health, health - e.damage);
  assert.equal(x.wake, wake - WAKESTORM.settle, 'the Wake settles');
  assert.equal(x.wakestorm.struck, true);
  assert.equal(wakestormOf(game), null);
  assert.match(describeEvent(e), /catches you in the open · −\d+ health/);
  // Never again this expedition, however high the Wake goes.
  x.wake = 90;
  assert.ok(waits(turns, game, 5).every((r) => !types(r).some((t) => t.startsWith('wakestorm'))));
});

test('sheltered: on sanctuary ground or at a cave, ruins or waystone you are safe; the Wake\'s beasts die either way', () => {
  const game = createGame(world); // at the sanctuary
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  assert.equal(shelterAt(game, game.player.position), 'sanctuary');
  assert.deepEqual(nearestShelter(game), { steps: 0, at: { ...game.player.position }, kind: 'sanctuary' });
  for (const e of game.enemies.list) if (e.health > 0) game.enemies.kill(e);
  const far = hexesInRange(world.sanctuary, 12).find((h) => hexDistance(h, world.sanctuary) >= 10 && world.isWalkable(h) && !world.poiAt?.(h));
  const beast = addTransient(game, 'wolf', far);
  game.expedition.wake = 75;
  waits(turns, game, WAKESTORM.warn);
  const [r] = waits(turns, game, 1);
  const struck = r.events.find((e) => e.type === 'wakestormStruck');
  assert.ok(struck, 'it struck');
  assert.equal(struck.damage, 0);
  assert.equal(struck.shelter, 'sanctuary');
  assert.equal(game.player.health, game.player.maxHealth);
  assert.equal(beast.health, 0, 'the beast the Wake brought died in it');
  assert.equal(struck.killed, 1);
  assert.match(describeEvent(struck), /you are safe in sanctuary ground · 1 beast the Wake brought dies in it/);
  for (const kind of WAKESTORM.shelters) {
    const site = [...hexesInRange(world.sanctuary, R)].find((h) => world.poiAt?.(h)?.type === kind);
    if (site) assert.equal(shelterAt(game, site), kind);
  }
});

test('caught in the open with little health left, it kills, and the report blames it', () => {
  const game = inTheOpen();
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  game.player.health = 3;
  game.expedition.wake = 75;
  waits(turns, game, WAKESTORM.warn);
  const [last] = waits(turns, game, 1);
  const defeated = last.events.find((e) => e.type === 'defeated');
  assert.ok(defeated, 'defeated');
  assert.equal(defeated.wakestorm, true);
  assert.match(describeEvent(defeated), /Wakestorm catches you in the open/);
  const report = game.progress.history.at(-1);
  assert.equal(report.cause, 'wakestorm');
  assert.match(reportSummary(report), /^The Wakestorm brought you down/);
});

test('battle turns don\'t count down, and the count is saved', () => {
  const react = createWakestormReaction();
  const game = inTheOpen();
  game.expedition.wake = 80;
  assert.equal(react(game).events[0].type, 'wakestormWarned');
  game.battle = {};
  for (let i = 0; i < 20; i++) assert.equal(react(game), undefined);
  assert.equal(game.expedition.wakestorm.left, WAKESTORM.warn);
  game.battle = null;
  react(game);
  assert.equal(game.expedition.wakestorm.left, WAKESTORM.warn - 1);
  const back = restoreGame(JSON.parse(JSON.stringify(serializeGame(game))), { radius: R });
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.expedition.wakestorm, { left: WAKESTORM.warn - 1, struck: false });
  assert.equal(wakestormProblem(null), null);
  assert.equal(wakestormProblem(undefined), null, 'a save from before it');
  assert.ok(wakestormProblem({ left: -1, struck: false }));
  assert.ok(wakestormProblem({ left: 3 }));
});

test('the HUD line names the nearest shelter, and urges when it is out of reach', () => {
  assert.equal(wakestormLine(null), null);
  const near = wakestormLine({ left: 8, shelter: { steps: 3, kind: 'cave' } });
  assert.equal(near.text, 'Wakestorm in 8 turns · nearest shelter: a cave, 3 steps');
  assert.equal(near.urgent, false);
  assert.equal(wakestormLine({ left: 2, shelter: { steps: 5, kind: 'ruins' } }).text, 'Wakestorm in 2 turns · nearest shelter: the ruins, 5 steps (too far)');
  assert.equal(wakestormLine({ left: 2, shelter: { steps: 5, kind: 'ruins' } }).urgent, true);
  assert.equal(wakestormLine({ left: 1, shelter: { steps: 0, kind: 'waystone' } }).urgent, false);
  assert.match(wakestormLine({ left: 6, shelter: null }).text, /no known shelter/);
  // nearestShelter walks mapped ground only.
  const game = inTheOpen();
  const s = nearestShelter(game);
  if (s) assert.ok(s.steps > 0 && game.memory.isKnown(s.at));
});

test('being inside a cave entered from an adjacent hex still shelters from a Wakestorm', () => {
  const game = inTheOpen();
  const cave = world.pois.find((p) => p.type === 'cave' || p.type === 'ruins');
  assert.ok(cave, 'world has a cave or ruins');
  // Simulate standing on the open hex beside the cave while inside it.
  game.interior = { at: { q: cave.q, r: cave.r } };
  assert.deepEqual(nearestShelter(game), { steps: 0, at: { q: cave.q, r: cave.r }, kind: cave.type });
  const health = game.player.health;
  game.expedition.wakestorm = { left: 1, struck: false };
  const r = createWakestormReaction()(game);
  const struck = r.events.find((e) => e.type === 'wakestormStruck');
  assert.ok(struck, 'it struck');
  assert.equal(struck.shelter, cave.type);
  assert.equal(struck.damage, 0);
  assert.equal(game.player.health, health);
});
