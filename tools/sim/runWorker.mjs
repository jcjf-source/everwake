/**
 * A worker thread of the expedition sim (tools/sim/expeditions.mjs): plays
 * the runs it is sent, `{ at, job }` with `job` as expeditionRun.mjs `playRun`
 * takes its arguments, and sends back `{ at, out }` (the run's records) or
 * `{ at, error }`.
 */
import { parentPort } from 'node:worker_threads';
import { playRun } from './expeditionRun.mjs';

parentPort.on('message', ({ at, job, batch }) => {
  try {
    if (batch) {
      parentPort.postMessage({ at, out: batch.map((j) => playRun(...j)) });
    } else {
      parentPort.postMessage({ at, out: playRun(...job) });
    }
  } catch (err) {
    const label = batch ? `seed ${batch[0]?.[0]}` : `seed ${job[0]}, strategy ${job[1]}`;
    parentPort.postMessage({ at, error: `${label}: ${String(err?.stack ?? err)}` });
  }
});
