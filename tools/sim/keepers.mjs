/**
 * The keepers of the stair's seals against the wanderers who really reached them.
 *
 *   npm run sim -- --expeditions 20 --json full.json      (records each keeper fight's `arrival`)
 *   npm run sim:keepers -- full.json --seeds 12
 *   npm run sim:keepers -- full.json --set ENEMY_TYPES.thornKeeper.health=170
 *
 * The expedition sim (expeditionRun.mjs) keeps, for every fight with a keeper, what the wanderer brought to it: the
 * battle player, the rules worn and held, and the keeper as it stood (its Rage for the seals already broken). This
 * plays each again from fresh seeds, by the lab's reader bot, with the keeper's health and attack the data's now
 * (and the band's extra damage at Surging and above), so a retune of data/enemies is measured against the decks
 * players actually bring, not only the lab's fixed ones (`npm run sim:battles -- --keepers`).
 *
 * Each keeper's line: the fights won, the lowest health in a fight won and the health left (each as a share of the
 * wanderer's most, medians), the wins that fell to a quarter or less, the turns a win took, and the cost (health lost
 * plus healing used, as a share of the health brought; a loss counts 150%, as in the lab). Then the same by strategy,
 * and by how far into the campaign the keeper was met.
 *
 * The reader is not the expedition sim's own fighter (policy.mjs battleChoice): it spends charged cards freely and
 * looks one turn ahead. Compare a retune with the data's numbers, not the absolute numbers with the campaign's.
 */
import { readFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { createBattle, NO_RULES } from '../../src/systems/battle.js';
import { ENEMY_TYPES } from '../../src/data/enemies.js';
import { BAND_EFFECTS } from '../../src/data/expeditionTuning.js';
import { BATTLE_CARDS } from '../../src/data/battleCards.js';
import { BOTS, deckShape } from './battleBots.mjs';
import { threadsArg } from './pool.mjs';

const MAX_ACTIONS = 4000;
const TURN_LIMIT = 60;

/** The keeper as recorded, with the data's health and attack now (and the band's extra damage at Restless+). */
function foeOf(e, wake) {
  const def = ENEMY_TYPES[e.type];
  if (!def?.keeper) return { ...e };
  return { ...e, maxHealth: def.health, health: def.health, attack: def.attack + (wake >= 75 ? BAND_EFFECTS.damage.surging : wake >= 50 ? BAND_EFFECTS.damage.restless : 0), affixes: [...e.affixes] };
}

function play(a, seed) {
  // (A smoke bomb is left behind: the reader would throw it in a fight it is winning.)
  const player = { ...a.player, cards: { ...a.player.cards }, honed: [...a.player.honed], pack: { ...a.player.pack },
    pouch: a.player.pouch.filter((c) => !BATTLE_CARDS[c.id]?.fleeAnywhere).map((c) => ({ ...c })) };
  const b = createBattle({
    seedNumber: seed, origin: { q: seed % 97, r: (seed * 7) % 89 },
    player, rules: { ...NO_RULES, ...a.rules },
    enemies: a.enemies.map((e) => foeOf(e, a.wake)),
  });
  const ctx = deckShape(player.cards);
  let healed = 0;
  let lowest = b.player().health;
  for (let i = 0; i < MAX_ACTIONS && !b.outcome() && b.turn() < TURN_LIMIT; i++) {
    const r = b.act(BOTS.reader(b, ctx));
    if (!r.ok) throw new Error(`the reader chose a refused action: ${r.reason}`);
    for (const e of r.events) if (e.type === 'battleUsed') healed += e.healed ?? 0;
    lowest = Math.min(lowest, b.player().health);
  }
  const outcome = b.outcome() ?? (b.turn() >= TURN_LIMIT ? 'outlasted' : 'stuck');
  const left = b.player().health;
  return { outcome, left, lowest, start: a.player.health, max: a.player.maxHealth, turns: b.turn(),
    cost: outcome === 'won' ? (a.player.health - left + healed) / a.player.health : 1.5 };
}

if (!isMainThread) {
  parentPort.on('message', ({ from, jobs }) => {
    try { parentPort.postMessage({ from, out: jobs.map(([a, seed]) => play(a, seed)) }); }
    catch (err) { parentPort.postMessage({ from, error: String(err?.stack ?? err) }); }
  });
} else {
  await main();
}

/** Play `jobs` ([arrival, seed]) on `threads` workers: their results, in order. */
function runAll(jobs, threads) {
  if (threads <= 1) return Promise.resolve(jobs.map(([a, s]) => play(a, s)));
  const results = new Array(jobs.length);
  const batch = 8;
  let next = 0;
  let done = 0;
  return new Promise((resolve, reject) => {
    const ws = Array.from({ length: Math.min(threads, Math.ceil(jobs.length / batch)) }, () => new Worker(new URL(import.meta.url)));
    const send = (w) => {
      if (next >= jobs.length) { w.terminate(); return; }
      const from = next;
      next += batch;
      w.postMessage({ from, jobs: jobs.slice(from, from + batch) });
    };
    for (const w of ws) {
      w.on('message', ({ from, out, error }) => {
        if (error) { for (const x of ws) x.terminate(); reject(new Error(error)); return; }
        out.forEach((r, i) => { results[from + i] = r; });
        done += out.length;
        if (done >= jobs.length) resolve(results);
        send(w);
      });
      w.on('error', reject);
      send(w);
    }
  });
}

async function main() {
  const argv = process.argv.slice(2);
  const file = argv.find((x, i) => !x.startsWith('--') && !['--seeds', '--threads', '--set'].includes(argv[i - 1]));
  if (!file) { console.error('usage: npm run sim:keepers -- full.json [--seeds 12] [--set …]'); process.exit(1); }
  const at = argv.indexOf('--seeds');
  const seeds = at >= 0 ? Number(argv[at + 1]) : 12;
  const recs = JSON.parse(readFileSync(file, 'utf8'));
  const arrivals = recs.flatMap((r) => r.battles.filter((b) => b.arrival?.enemies.some((e) => ENEMY_TYPES[e.type]?.keeper))
    .map((b) => ({ strategy: r.strategy, seed: r.seed, number: r.number, wake: b.wake, keeper: b.arrival.enemies.find((e) => ENEMY_TYPES[e.type]?.keeper).type, ...b.arrival })));
  if (!arrivals.length) { console.error(`${file} has no recorded keeper arrivals: rerun the expedition sim on a build that records them`); process.exit(1); }

  const jobs = arrivals.flatMap((a) => Array.from({ length: seeds }, (_, i) => [a, 7919 * (i + 1) + 13]));
  const t0 = Date.now();
  const out = await runAll(jobs, threadsArg());
  const rows = out.map((r, i) => ({ ...r, a: jobs[i][0] }));

  const median = (xs) => { const s = [...xs].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
  const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : '–');
  const line = (label, rs) => {
    const won = rs.filter((r) => r.outcome === 'won');
    const share = (f) => pct(median(won.map(f)), 1);
    const cost = rs.reduce((n, r) => n + r.cost, 0) / (rs.length || 1);
    return `${label.padEnd(22)} ${String(rs.length).padStart(5)}  won ${pct(won.length, rs.length).padStart(4)}  lowest ${share((r) => r.lowest / r.max).padStart(4)}  left ${share((r) => r.left / r.max).padStart(4)}  `
      + `≤¼ ${pct(won.filter((r) => r.lowest <= r.max / 4).length, won.length).padStart(4)}  untouched ${pct(won.filter((r) => r.lowest >= r.start).length, won.length).padStart(4)}  `
      + `turns ${String(median(won.map((r) => r.turns))).padStart(3)}  cost ${pct(cost, 1).padStart(4)}`;
  };
  const keepers = [...new Set(arrivals.map((a) => a.keeper))].sort();
  console.log(`The keepers against ${arrivals.length} wanderers who reached them · ${seeds} seeds each · the reader bot`);
  console.log(`  ${keepers.map((k) => `${k} health ${ENEMY_TYPES[k].health} attack ${ENEMY_TYPES[k].attack}`).join(' · ')}`);
  console.log(line('all', rows));
  for (const k of keepers) console.log(line(k, rows.filter((r) => r.a.keeper === k)));
  console.log('by strategy');
  for (const s of [...new Set(arrivals.map((a) => a.strategy))]) {
    console.log(line(`  ${s}`, rows.filter((r) => r.a.strategy === s)));
    for (const k of keepers) console.log(line(`    ${k}`, rows.filter((r) => r.a.strategy === s && r.a.keeper === k)));
  }
  console.log('by expedition');
  for (const [lo, hi] of [[1, 6], [7, 10], [11, 15], [16, 99]]) {
    const rs = rows.filter((r) => r.a.number >= lo && r.a.number <= hi);
    if (rs.length) console.log(line(`  ${lo}–${hi === 99 ? '' : hi}`, rs));
  }
  console.error(`(${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}
