/**
 * A worker thread of the fight pool (tools/sim/pool.mjs): plays the fights
 * it is sent, `{ from, jobs }` with each job `[bot, player, tier, foes,
 * seed]` as battleBots.mjs `fight` takes them, and sends back `{ from, out }`
 * (the results, in order) or `{ from, error }`.
 */
import { parentPort } from 'node:worker_threads';
import { fight } from './battleBots.mjs';

parentPort.on('message', ({ from, jobs }) => {
  try {
    parentPort.postMessage({ from, out: jobs.map((j) => fight(...j)) });
  } catch (err) {
    parentPort.postMessage({ from, error: String(err?.stack ?? err) });
  }
});
