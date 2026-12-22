import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { hexDistance, hexesInRange } from '../src/world/hex.js';
import { songRanks } from '../src/systems/wildsongs.js';
import { STRATEGIES, createExplorer, battleChoice, sceneChoice, songChoice, wonderWorth } from '../tools/sim/policy.mjs';

const world = createWorld('everwake', 85);
const at = (country, index = 0) => world.wonders.filter((w) => w.country === country)[index];

test('the expedition bot walks to a wonder it has heard, plays it by its answer, and learns the song', () => {
  const g = createGame(world);
  const w = at('emberwood');
  // Set it down near the hind's ground, in full health, with the call heard.
  const start = hexesInRange(w.at, 6).find((h) => hexDistance(h, w.at) === 6 && world.isWalkable(h) && !g.enemies.at(h));
  g.player.position = { ...start };
  g.memory.observe(start, 4);
  g.memory.markSighted(w.at);
  for (const e of g.enemies.list) if (hexDistance(e.position, w.at) <= 10) e.health = 0;
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const explorer = createExplorer(STRATEGIES.rusher);
  for (let i = 0; i < 200 && !songRanks(g).emberwood; i++) {
    const action = g.battle ? battleChoice(g) : g.scene ? sceneChoice(g) : explorer.next(g);
    const r = turns.perform(g, action);
    if (!g.battle && !g.scene) explorer.note(g, action, r);
  }
  assert.equal(songRanks(g).emberwood, 1);
  assert.ok(!wonderWorth(g, w), 'an answered wonder is not walked to again');
  assert.ok(wonderWorth(g, at('emberwood', 1)), 'the second still raises the song');
});

test('songs: a road song only with a voice to spare beyond one kept for a fight; never indoors or without a voice', () => {
  const g = createGame(world);
  g.zoneProgress.wonders = [at('emberwood').id];
  assert.deepEqual(songChoice(g, { type: 'move' }, { mode: 'home', pathLength: 12 }), { type: 'sing', country: 'emberwood', recall: false });
  assert.equal(songChoice(g, { type: 'move' }, { mode: 'home', pathLength: 4 }), null, 'a short way home needs no song');
  assert.equal(songChoice(g, { type: 'move' }, { mode: 'explore', pathLength: 12 }), null);
  // With a fight song known and one voice, the voice is kept for a fight.
  g.zoneProgress.wonders = [at('emberwood').id, at('ashlands').id];
  const two = songChoice(g, { type: 'move' }, { mode: 'home', pathLength: 12 });
  assert.deepEqual(two, { type: 'sing', country: 'emberwood', recall: false }, 'a deep song gives a second voice: one to spare');
  g.expedition.songs = { spent: 1 };
  assert.equal(songChoice(g, { type: 'move' }, { mode: 'home', pathLength: 12 }), null);
  g.expedition.songs = { spent: 2 };
  assert.equal(songChoice(g, { type: 'move' }, { mode: 'home', pathLength: 12 }), null, 'no voice left');
});
