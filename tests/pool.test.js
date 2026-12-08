/**
 * The fight pool (tools/sim/pool.mjs): fights played on worker threads come
 * back as they would one after another, in the order they were asked for.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fight } from '../tools/sim/battleBots.mjs';
import { runFights, threadsArg } from '../tools/sim/pool.mjs';

const PLAYER = Object.freeze({
  name: 'starter', health: 24, attack: 6, defense: 1, weapon: 'huntingKnife', pack: { healingPotion: 1 },
  cards: { slash: 3, lunge: 1, brace: 3, sidestep: 1 },
});

test('runFights on worker threads gives what fight gives, in order', async () => {
  const jobs = [];
  for (const [bot, foes] of [['spam', ['wolf']], ['reader', ['skeleton']], ['neutral', ['wolf', 'wolf']]]) {
    for (let s = 1; s <= 4; s++) jobs.push([bot, PLAYER, 'inner', foes, s * 7919]);
  }
  const alone = jobs.map((j) => fight(...j));
  assert.deepEqual(await runFights(jobs, 3), alone);
  assert.deepEqual(await runFights(jobs, 1), alone, 'one thread: no workers, the same');
  assert.deepEqual(await runFights([], 3), []);
});

test('a fight that throws in a worker fails the run', async () => {
  await assert.rejects(runFights([['noSuchBot', PLAYER, 'inner', ['wolf'], 1], ['spam', PLAYER, 'inner', ['wolf'], 2]], 2));
});

test('--threads', () => {
  assert.equal(threadsArg(['node', 'x', '--threads', '3']), 3);
  const n = threadsArg(['node', 'x']);
  assert.ok(n >= 1 && n <= 8, 'every core up to 8 by default');
  assert.throws(() => threadsArg(['node', 'x', '--threads', '0']), RangeError);
});
