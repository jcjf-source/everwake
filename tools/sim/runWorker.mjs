/**
 * A worker thread of the expedition sim (tools/sim/expeditions.mjs): plays
 * the runs it is sent, `{ at, job }` with `job` as expeditionRun.mjs `playRun`
 * takes its arguments, and sends back `{ at, out }` (the run's records) or
 * `{ at, error }`.
 */
import { parentPort } from 'node:worker_threads';
import { playRun } from './expeditionRun.mjs';

parentPort.on('message', ({ at, job }) => {
  try {
    parentPort.postMessage({ at, out: playRun(...job) });
  } catch (err) {
    parentPort.postMessage({ at, error: `seed ${job[0]}, strategy ${job[1]}: ${String(err?.stack ?? err)}` });
  }
});
