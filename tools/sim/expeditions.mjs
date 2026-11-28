/**
 * Expedition simulation (G15): plays seeded runs of several expeditions
 * through the real turn pipeline with simple strategies (tools/sim/policy.mjs)
 * and reports how the loop plays: nights survived, hexes mapped, new hexes
 * per day, the deepest tier reached, defeats and their causes, charges left,
 * insight, and the G15 targets (docs/gameplay/G15-playtest-tuning.md).
 *
 *   npm run sim                       50 seeds × 6 expeditions × every strategy
 *   npm run sim -- --seeds 10 --expeditions 4 --strategy cautious
 *   npm run sim -- --json out.json    also write every expedition's record
 *   npm run sim -- --spend free       charged cards played whenever they land
 *
 * Node only (no browser). The output is repeatable: the worlds are seeded
 * (`sim-1` … `sim-N`), the game's own rolls are seeded, and the policy has
 * no randomness of its own; the run time goes to stderr only.
 */
import { writeFileSync } from 'node:fs';
import { createWorld } from '../../src/world/world.js';
import { createGame, createTurnSystem, setOut } from '../../src/core/game.js';
import { createCombatReactions } from '../../src/systems/battleFlow.js';
import { lastReport } from '../../src/systems/expedition.js';
import { STRATEGIES, createExplorer, battleChoice, sceneChoice, prepare, chargesOf } from './policy.mjs';

const WORLD_RADIUS = 40; // as src/main.js
/** Safety caps: actions per expedition and nights per expedition (a stuck policy is reported, not looped forever). */
const MAX_ACTIONS = 6000;
const MAX_NIGHTS = 30;

function args(argv) {
  const out = { seeds: 50, expeditions: 6, strategies: Object.keys(STRATEGIES), json: null, spend: 'frugal' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const v = argv[i + 1];
    if (a === '--seeds') { out.seeds = Number(v); i++; }
    else if (a === '--expeditions') { out.expeditions = Number(v); i++; }
    else if (a === '--strategy') { out.strategies = v.split(','); i++; }
    else if (a === '--json') { out.json = v; i++; }
    else if (a === '--spend') { out.spend = v; i++; }
    else throw new Error(`unknown argument ${a}`);
  }
  for (const s of out.strategies) if (!STRATEGIES[s]) throw new Error(`unknown strategy ${s}`);
  if (!['frugal', 'free'].includes(out.spend)) throw new Error(`--spend must be frugal or free, not ${out.spend}`);
  return out;
}

/** Play one expedition (the game is between expeditions, or at the start of the first). Returns its record. */
function playExpedition(game, turns, strategy, spend) {
  const explorer = createExplorer(STRATEGIES[strategy]);
  const x = game.expedition;
  const rec = {
    number: x.number, chargesStart: chargesOf(game), pouchStart: game.player.pouch.length,
    day1: null, chargesDay3: null, battles: [], stuck: false, refused: {},
  };
  let battle = null;
  let actions = 0;
  const knownAt = () => game.memory.knownCount - x.knownAtStart;
  while (game.expedition.status === 'active') {
    if (++actions > MAX_ACTIONS || game.expedition.nights > MAX_NIGHTS) { rec.stuck = true; break; }
    if (game.battle && !battle) {
      battle = {
        night: game.expedition.nights, health: game.player.health, maxHealth: game.player.maxHealth,
        pouch: chargesOf(game), enemies: game.battle.enemies().map((e) => e.type), tier: null,
        ambush: game.expedition.dawnPending !== null,
      };
    }
    const scene = !game.battle && game.scene;
    const action = game.battle ? battleChoice(game, { spend }) : scene ? sceneChoice(game) : explorer.next(game);
    const r = turns.perform(game, action);
    if (!r.ok) {
      rec.refused[r.reason] = (rec.refused[r.reason] ?? 0) + 1;
      if (game.battle) throw new Error(`battle action refused: ${r.reason}`);
      if (scene) throw new Error(`scene option refused: ${r.reason}`);
    } else {
      for (const e of r.events) {
        if (e.type === 'camped' && e.night === 1) rec.day1 = { mapped: knownAt(), farthest: game.expedition.tally.farthest };
        if (e.type === 'dawn' && e.day === 3) rec.chargesDay3 = chargesOf(game);
        if (e.type === 'battleEnded' && battle) {
          rec.battles.push({ ...battle, outcome: e.outcome, used: Object.values(e.chargesUsed ?? {}).reduce((a, b) => a + b, 0) });
          battle = null;
        }
      }
    }
    if (!game.battle && !scene) explorer.note(game, action, r);
  }
  if (game.expedition.status === 'active') return { ...rec, outcome: 'stuck' };
  const rep = lastReport(game);
  if (!rec.day1) rec.day1 = { mapped: rep.mapped, farthest: rep.farthest };
  return {
    ...rec, outcome: rep.outcome, cause: rep.cause, nights: rep.nights, mapped: rep.mapped,
    perDay: rep.mapped / (rep.nights + 1), deepest: rep.deepest, farthest: rep.farthest, insight: rep.insight.total,
    chargesLeft: chargesOf(game), turnedAt: explorer.turnedAt, ambushes: rep.ambushes,
    stamina: rep.stamina, cardsFound: Object.values(rep.cardsFound).reduce((a, b) => a + b, 0),
  };
}

/** A run: `expeditions` expeditions on world `seed`, buying and crafting between them. */
function playRun(seed, strategy, expeditions, spend) {
  const game = createGame(createWorld(seed, WORLD_RADIUS));
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const out = [];
  for (let i = 0; i < expeditions; i++) {
    if (i > 0) {
      const prep = prepare(game);
      const v = setOut(game);
      if (!v.ok) throw new Error(`could not set out: ${v.reason}`);
      const rec = playExpedition(game, turns, strategy, spend);
      out.push({ seed, strategy, ...rec, bought: prep.bought, crafted: prep.crafted, upgrades: { ...game.progress.upgrades } });
    } else {
      out.push({ seed, strategy, ...playExpedition(game, turns, strategy, spend), bought: [], crafted: [], upgrades: {} });
    }
    if (out.at(-1).outcome === 'stuck') break;
  }
  return out;
}

// ---------------------------------------------------------------- the report

const median = (xs) => {
  const s = xs.filter((v) => v !== null && v !== undefined && Number.isFinite(v)).sort((a, b) => a - b);
  if (!s.length) return '–';
  const m = s.length >> 1;
  const v = s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
};
const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : '–');
const count = (xs, f) => xs.filter(f).length;
const tally = (xs) => {
  const t = {};
  for (const x of xs) t[x] = (t[x] ?? 0) + 1;
  return Object.entries(t).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([k, n]) => `${k} ${n}`).join(', ') || 'none';
};

function table(rows) {
  const w = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i]).length)));
  return rows.map((r) => r.map((c, i) => (i === 0 ? String(c).padEnd(w[i]) : String(c).padStart(w[i]))).join('  ')).join('\n');
}

function report(records, opts) {
  const lines = [];
  lines.push(`Everwake expedition sim · ${opts.seeds} seeds × ${opts.expeditions} expeditions · strategies: ${opts.strategies.join(', ')} · charged cards: ${opts.spend}`);
  for (const s of opts.strategies) {
    const all = records.filter((r) => r.strategy === s);
    const done = all.filter((r) => r.outcome !== 'stuck');
    lines.push('', `== ${s} (${done.length} expeditions${all.length !== done.length ? `, ${all.length - done.length} stuck` : ''})`);
    const rows = [['expedition', 'n', 'nights', 'turn night', 'mapped', 'new/day', 'day-1 mapped', 'day-1 far', 'far', 'mid+', 'deep', 'defeats', 'charges set out', 'day 3', 'left', 'used', 'insight']];
    const groups = [...new Set(done.map((r) => r.number))].sort((a, b) => a - b).map((n) => [String(n), done.filter((r) => r.number === n)]);
    groups.push(['all', done]);
    for (const [name, g] of groups) {
      const returned = g.filter((r) => r.outcome === 'returned');
      rows.push([
        name, g.length, median(g.map((r) => r.nights)), median(g.map((r) => r.turnedAt?.night ?? null)),
        median(g.map((r) => r.mapped)), median(g.map((r) => r.perDay)), median(g.map((r) => r.day1.mapped)),
        median(g.map((r) => r.day1.farthest)), median(g.map((r) => r.farthest)),
        pct(count(g, (r) => r.deepest >= 1), g.length), pct(count(g, (r) => r.deepest >= 2), g.length),
        pct(count(g, (r) => r.outcome === 'defeated'), g.length),
        median(g.map((r) => r.chargesStart)), median(g.map((r) => r.chargesDay3)), median(returned.map((r) => r.chargesLeft)),
        (g.reduce((n, r) => n + r.battles.reduce((m, b) => m + b.used, 0), 0) / (g.length || 1)).toFixed(1),
        median(g.map((r) => r.insight)),
      ]);
    }
    lines.push(table(rows));
    const defeats = done.filter((r) => r.outcome === 'defeated');
    lines.push(`defeat causes: ${tally(defeats.map((r) => r.cause ?? 'unknown'))}`);
    lines.push(`why it turned home: ${tally(done.map((r) => r.turnedAt?.reason ?? 'never'))}`);
    const battles = done.flatMap((r) => r.battles);
    const bare = battles.filter((b) => b.pouch === 0);
    lines.push(`battles: ${battles.length} (${tally(battles.map((b) => b.outcome))}); ambushes ${count(battles, (b) => b.ambush)}; `
      + `with an empty pouch ${bare.length} (${tally(bare.map((b) => b.outcome))}); charges used per battle ${median(battles.map((b) => b.used))}`);
    const lost = battles.filter((b) => b.outcome === 'defeated');
    if (lost.length) lines.push(`battles lost: started at health ${median(lost.map((b) => b.health))} (median), night ${median(lost.map((b) => b.night))}; foes ${tally(lost.map((b) => b.enemies.join('+')))}`);
    lines.push(`upgrades after the run: ${tally(all.filter((r, i, a) => i === a.length - 1 || a[i + 1].seed !== r.seed).flatMap((r) => Object.entries(r.upgrades).map(([k, v]) => `${k}${v}`)))}`);
    lines.push(`crafted: ${tally(done.flatMap((r) => r.crafted))}; cards found ${done.reduce((n, r) => n + (r.cardsFound ?? 0), 0)}`);
  }
  return lines.join('\n');
}

function main() {
  const opts = args(process.argv.slice(2));
  const started = Date.now();
  const records = [];
  for (const s of opts.strategies) {
    for (let i = 1; i <= opts.seeds; i++) {
      try {
        records.push(...playRun(`sim-${i}`, s, opts.expeditions, opts.spend));
      } catch (err) {
        err.message = `seed sim-${i}, strategy ${s}: ${err.message}`;
        throw err;
      }
    }
  }
  console.log(report(records, opts));
  if (opts.json) writeFileSync(opts.json, `${JSON.stringify(records, null, 1)}\n`);
  console.error(`(${((Date.now() - started) / 1000).toFixed(1)} s)`);
}

main();
