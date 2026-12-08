/**
 * The fight pool: battleBots.mjs fights played on every core. A fight is
 * seeded and the bots have no randomness of their own, so where a fight is
 * played changes nothing: `runFights` gives the same results, in the same
 * order, as playing them one after another, only sooner.
 *
 *   const results = await runFights([[bot, player, tier, foes, seed], …]);
 *
 * `--threads n` sets how many worker threads (default: every core the
 * machine offers; `--threads 1` plays on the main thread, with no workers).
 * The workers start on first use and are kept for the next call; an idle
 * one doesn't keep the process alive.
 */
import { Worker } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { fight } from './battleBots.mjs';

const WORKER = new URL('./fightWorker.mjs', import.meta.url);

/**
 * Past 8 threads a run gets no faster, on 16 logical cores at least: the fights
 * allocate hard, and the workers' garbage collectors share the memory system.
 */
const MOST_THREADS = 8;

/** How many threads to play on: `--threads n`, else every core up to MOST_THREADS. */
export function threadsArg(argv = process.argv) {
  const at = argv.indexOf('--threads');
  const n = at > 0 ? Number(argv[at + 1]) : Math.min(MOST_THREADS, availableParallelism());
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`--threads must be a whole number of 1 or more, got ${argv[at + 1]}`);
  return n;
}

const pool = [];
/** `n` workers, started if they aren't yet. */
function workers(n) {
  while (pool.length < n) {
    const w = new Worker(WORKER);
    w.unref();
    pool.push(w);
  }
  return pool.slice(0, n);
}

/**
 * Play `jobs` (each `[bot, player, tier, foes, seed]`) on `threads` threads: their results, in order.
 * Rejects with the first fight that throws.
 */
export function runFights(jobs, threads = threadsArg()) {
  if (threads <= 1 || jobs.length <= 1) return Promise.resolve(jobs.map((j) => fight(...j)));
  const ws = workers(Math.min(threads, jobs.length));
  const results = new Array(jobs.length);
  // Small batches, handed out as workers come free: a slow fight (a long Stair-warden) doesn't hold the rest up.
  const batch = Math.max(1, Math.min(16, Math.ceil(jobs.length / (ws.length * 8))));
  let next = 0;
  let done = 0;
  return new Promise((resolve, reject) => {
    let failed = false;
    for (const w of ws) {
      const stop = () => { w.off('message', onMessage); w.off('error', onError); w.unref(); };
      const send = () => {
        if (failed || next >= jobs.length) { stop(); return; }
        const from = next;
        next = Math.min(jobs.length, next + batch);
        w.postMessage({ from, jobs: jobs.slice(from, next) });
      };
      const onMessage = ({ from, out, error }) => {
        if (error) { failed = true; stop(); reject(new Error(error)); return; }
        for (let i = 0; i < out.length; i++) results[from + i] = out[i];
        done += out.length;
        if (done === jobs.length) resolve(results);
        send();
      };
      const onError = (err) => { failed = true; stop(); reject(err); };
      w.on('message', onMessage);
      w.on('error', onError);
      w.ref();
      send();
    }
  });
}
