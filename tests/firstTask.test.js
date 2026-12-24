/** The compass card's first tasks (ui/firstTask.js): which place they point a new wanderer to, and when they stop. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/core/game.js';
import { createWorld } from '../src/world/world.js';
import { hexDistance, hexEquals } from '../src/world/hex.js';
import { siteGuards } from '../src/systems/enemies.js';
import { inKeep, unsealedKeeper } from '../src/systems/keepers.js';
import { threatOf } from '../src/systems/threat.js';
import { TASKS, TASK_HINTS, createFirstTask, guardToBeat } from '../src/ui/firstTask.js';

const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('a new wanderer is pointed to a site guard they can beat, in every world tried', () => {
  let fair = 0;
  for (let i = 0; i < 12; i++) {
    const game = createGame(createWorld(`task${i}`));
    const site = guardToBeat(game);
    assert.ok(site, `world ${i} has one`);
    const guards = siteGuards(game, site);
    assert.ok(guards.length && !guards.some(inKeep));
    assert.notEqual(threatOf(game, guards[0]), 'beyond', `world ${i}`);
    assert.ok(hexDistance(game.player.position, site) <= 50, `world ${i}: ${hexDistance(game.player.position, site)} hexes`);
    if (threatOf(game, guards[0]) === 'fair') fair++;
  }
  assert.ok(fair >= 8, `${fair} of 12 are a fair fight`);
});

test('the tasks come one after another, keep their place, and end with the first keeper', () => {
  const game = createGame(createWorld('everwake'));
  const task = createFirstTask(store());
  const first = task.resolve(game);
  assert.equal(first.quest, 'guard');
  assert.equal(first.label, 'Beat a site guard');
  assert.match(first.detail, /^\d+ hex(es)? (north|south|east|west)[a-z-]* · /);
  assert.equal(first.mapped, game.memory.isKnown(first.at));
  // Hurt, or a step away, the goal is the same one.
  game.player.health = 5;
  assert.deepEqual(task.resolve(game).at, first.at);
  // A guard beaten some other way: the next one is found.
  for (const e of siteGuards(game, first.at)) e.health = 0;
  assert.ok(!hexEquals(task.resolve(game).at, first.at));

  game.progress.quests = ['guard'];
  assert.equal(task.resolve(game), null, 'already at the sanctuary');
  game.player.position = { q: 5, r: 0 };
  const home = task.resolve(game);
  assert.equal(home.quest, 'home');
  assert.deepEqual(home.at, { q: game.world.sanctuary.q, r: game.world.sanctuary.r });

  game.progress.quests = ['guard', 'home'];
  const keeper = task.resolve(game);
  assert.equal(keeper.quest, 'keeper');
  assert.ok(hexEquals(keeper.at, unsealedKeeper(game).site));
  assert.match(keeper.detail, / · Beyond you yet$/);

  game.progress.quests = ['guard', 'home', 'keeper'];
  assert.equal(task.resolve(game), null);
  for (const id of TASKS) assert.ok(TASK_HINTS[id].onMap && TASK_HINTS[id].text);
});

test('a task put away stays away in that world, and the next one still comes', () => {
  const kept = store();
  const game = createGame(createWorld('everwake'));
  createFirstTask(kept).putAway(game, 'guard');
  const again = createFirstTask(kept);
  assert.equal(again.resolve(game), null);
  assert.ok(again.resolve(createGame(createWorld('hollow'))), 'another world has its own');
  game.progress.quests = ['guard'];
  game.player.position = { q: 5, r: 0 };
  assert.equal(again.resolve(game).quest, 'home');
});

test('nothing is shown between expeditions, and a damaged entry does no harm', () => {
  const game = createGame(createWorld('everwake'));
  const task = createFirstTask({ getItem: () => '{oops', setItem() { throw new Error('full'); } });
  assert.ok(task.resolve(game));
  task.putAway(game, 'guard');
  assert.equal(task.resolve(game), null);
  game.expedition.status = 'returned';
  assert.equal(createFirstTask().resolve(game), null);
});
