/**
 * Expedition simulation (G15): plays seeded runs of several expeditions
 * through the real turn pipeline with simple strategies (tools/sim/policy.mjs)
 * and reports how the loop plays: the peak Wake (W06), sites visited, hexes
 * mapped, the deepest tier reached, defeats and their causes, charges left
 * and insight. W14 extends it for the targets of docs/EXPLORATION_REWORK.md §14.
 *
 *   npm run sim                       50 seeds × 6 expeditions × every strategy
 *   npm run sim -- --seeds 10 --expeditions 4 --strategy cautious
 *   npm run sim -- --json out.json    also write every expedition's record
 *   npm run sim -- --spend free       charged cards played whenever they land
 *   npm run sim -- --no-mastery       the bots decline every mastery pick (systems/deck.js), to compare
 *
 * Between expeditions the bots buy upgrades, study and research in the
 * Workshop and craft (policy.mjs `prepare`). In a fight they keep charged
 * cards for hard fights (policy.mjs `hardFight`) unless `--spend free`.
 *
 * Node only (no browser). The output is repeatable: the worlds are seeded
 * (`sim-1` … `sim-N`), the game's own rolls are seeded, and the policy has
 * no randomness of its own; the run time goes to stderr only.
 */
import { writeFileSync } from 'node:fs';
import { createWorld } from '../../src/world/world.js';
import { WORLD } from '../../src/data/expeditionTuning.js';
import { createGame, createTurnSystem, setOut } from '../../src/core/game.js';
import { createCombatReactions } from '../../src/systems/battleFlow.js';
import { lastReport } from '../../src/systems/expedition.js';
import { STRATEGIES, createExplorer, battleChoice, sceneChoice, prepare, chargesOf, masteryRank, disciplinesOf, setOutFrom } from './policy.mjs';
import { tierOf } from '../../src/world/tiers.js';
import { sceneEvent, LEAVE_HINT } from '../../src/systems/sites.js';

const WORLD_RADIUS = WORLD.radius; // as src/main.js
/** Safety cap: actions per expedition (a stuck policy is reported, not looped forever). */
const MAX_ACTIONS = 6000;

function args(argv) {
  const out = { seeds: 50, expeditions: 6, strategies: Object.keys(STRATEGIES), json: null, spend: 'frugal', mastery: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const v = argv[i + 1];
    if (a === '--seeds') { out.seeds = Number(v); i++; }
    else if (a === '--expeditions') { out.expeditions = Number(v); i++; }
    else if (a === '--strategy') { out.strategies = v.split(','); i++; }
    else if (a === '--json') { out.json = v; i++; }
    else if (a === '--spend') { out.spend = v; i++; }
    else if (a === '--no-mastery') out.mastery = false;
    else throw new Error(`unknown argument ${a}`);
  }
  for (const s of out.strategies) if (!STRATEGIES[s]) throw new Error(`unknown strategy ${s}`);
  if (!['frugal', 'free'].includes(out.spend)) throw new Error(`--spend must be frugal or free, not ${out.spend}`);
  return out;
}

/** Play one expedition (the game is between expeditions, or at the start of the first). Returns its record. */
function playExpedition(game, turns, strategy, spend, mastery = true, from = null) {
  const explorer = createExplorer(STRATEGIES[strategy]);
  const x = game.expedition;
  const rec = {
    number: x.number, chargesStart: chargesOf(game), pouchStart: game.player.pouch.length,
    atRestless: null, battles: [], stuck: false, refused: {}, used: {}, wakestorm: null,
    // Where it set out from (the sanctuary or a waystone's tier), how it came home, what it left be and took back.
    from: from ? `waystone (${tierOf(game.world, from)})` : 'sanctuary', via: null, leftBe: 0, recovered: false,
    // Mastery (systems/deck.js): how many techniques this expedition's deck started with.
    mastered: (game.progress.mastered ?? []).length,
  };
  let battle = null;
  let actions = 0;
  let holding = false; // a waystone's hold has just begun
  while (game.expedition.status === 'active') {
    if (++actions > MAX_ACTIONS) { rec.stuck = true; break; }
    if (game.battle && !battle) {
      battle = {
        wake: game.expedition.wake, health: game.player.health, maxHealth: game.player.maxHealth,
        pouch: chargesOf(game), enemies: game.battle.enemies().map((e) => e.type), tier: null,
        // Was it a fight for a held site (data/guards.js)?
        guard: game.battle.enemies().some((e) => !!game.enemies.list.find((x) => x.id === e.id)?.site),
        hold: holding,
      };
      holding = false;
    }
    const scene = !game.battle && game.scene;
    const action = game.battle ? battleChoice(game, { spend }) : scene ? sceneChoice(game, { mastery, strategy: STRATEGIES[strategy] }) : explorer.next(game);
    if (scene && action.type === 'eventChoose' && sceneEvent(game)?.options[action.option]?.risk === LEAVE_HINT) rec.leftBe += 1;
    const r = turns.perform(game, action);
    if (!r.ok) {
      rec.refused[r.reason] = (rec.refused[r.reason] ?? 0) + 1;
      if (game.battle) throw new Error(`battle action refused: ${r.reason}`);
      if (scene) throw new Error(`scene option refused: ${r.reason}`);
    } else {
      for (const e of r.events) {
        if (e.type === 'wakeBand' && e.band === 'restless' && !rec.atRestless) {
          rec.atRestless = { sites: game.expedition.tally.explored, farthest: game.expedition.tally.farthest, charges: chargesOf(game) };
        }
        if (e.type === 'used' || e.type === 'battleUsed') rec.used[e.item] = (rec.used[e.item] ?? 0) + 1;
        if (e.type === 'wakestormStruck') rec.wakestorm = e.shelter ? 'sheltered' : 'caught';
        if (e.type === 'returned') rec.via = e.via ?? 'sanctuary';
        if (e.type === 'holdStarted') holding = true;
        if (e.type === 'remainsRecovered') rec.recovered = true;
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
  return {
    ...rec, outcome: rep.outcome, cause: rep.cause, peakWake: rep.peakWake, sites: rep.explored, mapped: rep.mapped,
    turns: rep.turns, deepest: rep.deepest, farthest: rep.farthest, passNearest: rep.passNearest, insight: rep.insight.banked,
    // Insight (systems/expedition.js finishExpedition): earned, left with the remains or lost on a defeat, taken back from remains.
    earned: rep.insight.total, insightLeft: rep.insight.left ?? 0, insightLost: rep.insight.lost ?? 0, insightRecovered: rep.insight.recovered ?? 0,
    // The Wake boost's share of what was earned, and what a waystone had made safe.
    insightWake: rep.insight.wake ?? 0, insightSecured: rep.insight.secured ?? 0,
    chargesLeft: chargesOf(game), turnedAt: explorer.turnedAt,
    cardsFound: Object.values(rep.cardsFound).reduce((a, b) => a + b, 0),
    // What lasts: things kept for good, and the Company's Ledger after this expedition (systems/ledger.js).
    kept: (rep.kept ?? []).length, keptKinds: (rep.kept ?? []).map((k) => k.kind),
    ledger: rep.ledger?.after ?? 0, ledgerSteps: (rep.ledger?.steps ?? []).map((e) => e.step),
  };
}

/** A run: `expeditions` expeditions on world `seed`, buying and crafting between them. */
function playRun(seed, strategy, expeditions, spend, mastery = true) {
  const game = createGame(createWorld(seed, WORLD_RADIUS));
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const out = [];
  for (let i = 0; i < expeditions; i++) {
    if (i > 0) {
      const prep = prepare(game);
      const from = setOutFrom(game);
      const v = setOut(game, { from });
      if (!v.ok) throw new Error(`could not set out: ${v.reason}`);
      const rec = playExpedition(game, turns, strategy, spend, mastery, from);
      out.push({
        seed, strategy, ...rec, bought: prep.bought, crafted: prep.crafted, researched: prep.researched, studied: prep.studied,
        upgrades: { ...game.progress.upgrades }, research: { ...(game.progress.research ?? {}) },
        ranks: (game.progress.mastered ?? []).map((id) => masteryRank(game, id)), disciplines: disciplinesOf(game).filter((d) => d.held).map((d) => d.tag),
      });
    } else {
      out.push({ seed, strategy, ...playExpedition(game, turns, strategy, spend, mastery), bought: [], crafted: [], researched: [], studied: [], upgrades: {}, research: {} });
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
  lines.push(`Everwake expedition sim · ${opts.seeds} seeds × ${opts.expeditions} expeditions · strategies: ${opts.strategies.join(', ')} · charged cards: ${opts.spend}${opts.mastery ? '' : ' · no mastery'}`);
  for (const s of opts.strategies) {
    const all = records.filter((r) => r.strategy === s);
    const done = all.filter((r) => r.outcome !== 'stuck');
    lines.push('', `== ${s} (${done.length} expeditions${all.length !== done.length ? `, ${all.length - done.length} stuck` : ''})`);
    const rows = [['expedition', 'n', 'peak Wake', 'turned at', 'breaking', 'sites', 'mapped', 'turns', 'far', 'to pass', 'mid+', 'deep', 'defeats', 'charges set out', 'at Restless', 'left', 'used', 'insight', 'mastered', 'guards', 'research', 'kept', 'ledger']];
    const groups = [...new Set(done.map((r) => r.number))].sort((a, b) => a - b).map((n) => [String(n), done.filter((r) => r.number === n)]);
    groups.push(['all', done]);
    for (const [name, g] of groups) {
      const returned = g.filter((r) => r.outcome === 'returned');
      rows.push([
        name, g.length, median(g.map((r) => r.peakWake)), median(g.map((r) => r.turnedAt?.wake ?? null)),
        pct(count(g, (r) => r.peakWake >= 100), g.length), median(g.map((r) => r.sites)),
        median(g.map((r) => r.mapped)), median(g.map((r) => r.turns)), median(g.map((r) => r.farthest)), median(g.map((r) => r.passNearest)),
        pct(count(g, (r) => r.deepest >= 1), g.length), pct(count(g, (r) => r.deepest >= 2), g.length),
        pct(count(g, (r) => r.outcome === 'defeated'), g.length),
        median(g.map((r) => r.chargesStart)), median(g.map((r) => r.atRestless?.charges ?? null)), median(returned.map((r) => r.chargesLeft)),
        (g.reduce((n, r) => n + r.battles.reduce((m, b) => m + b.used, 0), 0) / (g.length || 1)).toFixed(1),
        median(g.map((r) => r.insight)),
        // The techniques the deck set out with (the mean), and the guards beaten on the expedition (the mean).
        (g.reduce((n, r) => n + r.mastered, 0) / (g.length || 1)).toFixed(1),
        (g.reduce((n, r) => n + count(r.battles, (b) => b.guard && b.outcome === 'won'), 0) / (g.length || 1)).toFixed(1),
        // Workshop levels done before this expedition set out (the mean; every project's levels counted).
        (g.reduce((n, r) => n + Object.values(r.research ?? {}).reduce((a, v) => a + v, 0), 0) / (g.length || 1)).toFixed(1),
        // Things kept for good on the expedition, and the ledger's lifetime insight after it (medians).
        median(g.map((r) => r.kept)), median(g.map((r) => r.ledger)),
      ]);
    }
    lines.push(table(rows));
    const defeats = done.filter((r) => r.outcome === 'defeated');
    lines.push(`defeat causes: ${tally(defeats.map((r) => r.cause ?? 'unknown'))}`);
    lines.push(`why it turned home: ${tally(done.map((r) => r.turnedAt?.reason ?? 'never'))}`);
    lines.push(`healing items used: ${tally(done.flatMap((r) => Object.entries(r.used).flatMap(([id, n]) => Array(n).fill(id))))}`);
    lines.push(`Wakestorm: ${tally(done.map((r) => r.wakestorm ?? 'none'))}`);
    lines.push(`set out from: ${tally(done.map((r) => r.from))}; came home by: ${tally(done.filter((r) => r.outcome === 'returned').map((r) => r.via ?? 'sanctuary'))}`);
    lines.push(`sites left be: ${done.reduce((n, r) => n + r.leftBe, 0)} (in ${count(done, (r) => r.leftBe > 0)} expeditions); remains recovered after ${count(done, (r) => r.recovered)} of ${count(all, (r, i) => r.outcome === 'defeated' && all[i + 1]?.seed === r.seed)} defeats followed by an expedition`);
    const per = (f) => (done.reduce((n, r) => n + (f(r) ?? 0), 0) / (done.length || 1)).toFixed(1);
    lines.push(`insight an expedition (means): earned ${per((r) => r.earned)}, banked ${per((r) => r.insight)}; left with remains ${per((r) => r.insightLeft)}, lost in the ward ${per((r) => r.insightLost)}, taken back from remains ${per((r) => r.insightRecovered)}; of what was earned, ${per((r) => r.insightWake)} was the Wake boost and ${per((r) => r.insightSecured)} was made safe at a waystone`);
    const battles = done.flatMap((r) => r.battles);
    const bare = battles.filter((b) => b.pouch === 0);
    lines.push(`battles: ${battles.length} (${tally(battles.map((b) => b.outcome))}); with an empty pouch ${bare.length} (${tally(bare.map((b) => b.outcome))})`);
    // Charges: how often a fight with something in the pouch spends one, and what becomes of an expedition's charges.
    const packed = battles.filter((b) => b.pouch > 0);
    const spent = packed.filter((b) => b.used > 0);
    const mean = (xs) => (xs.length ? (xs.reduce((a, v) => a + v, 0) / xs.length).toFixed(1) : '–');
    lines.push(`charges: spent in ${pct(spent.length, packed.length)} of the ${packed.length} fights with a pouch (${mean(spent.map((b) => b.used))} in those); `
      + `an expedition sets out with ${mean(done.map((r) => r.chargesStart))}, spends ${mean(done.map((r) => r.battles.reduce((m, b) => m + b.used, 0)))}, `
      + `brings home ${mean(done.filter((r) => r.outcome === 'returned').map((r) => r.chargesLeft))} (returns) and loses its pouch in ${pct(count(done, (r) => r.outcome === 'defeated' && r.chargesStart > 0), count(done, (r) => r.chargesStart > 0))} of those that set out with one`);
    const holds = battles.filter((b) => b.hold);
    lines.push(`waystone holds: ${holds.length} (${tally(holds.map((b) => b.outcome))}); health at their start ${median(holds.map((b) => b.health))}, Wake ${median(holds.map((b) => b.wake))} (medians)`);
    const held = battles.filter((b) => b.guard);
    lines.push(`fights for a held site: ${held.length} (${tally(held.map((b) => b.outcome))}); health at their start ${median(held.map((b) => b.health))} (median)`);
    const lost = battles.filter((b) => b.outcome === 'defeated');
    if (lost.length) lines.push(`battles lost: started at health ${median(lost.map((b) => b.health))} (median), Wake ${median(lost.map((b) => b.wake))}; foes ${tally(lost.map((b) => b.enemies.join('+')))}`);
    lines.push(`upgrades after the run: ${tally(all.filter((r, i, a) => i === a.length - 1 || a[i + 1].seed !== r.seed).flatMap((r) => Object.entries(r.upgrades).map(([k, v]) => `${k}${v}`)))}`);
    lines.push(`crafted: ${tally(done.flatMap((r) => r.crafted))}; cards found ${done.reduce((n, r) => n + (r.cardsFound ?? 0), 0)}`);
    // The Workshop: what was researched and studied, and by which expedition each project was first done.
    const lasts = all.filter((r, i, a) => i === a.length - 1 || a[i + 1].seed !== r.seed);
    lines.push(`researched by the end (of ${lasts.length} runs): ${tally(lasts.flatMap((r) => Object.entries(r.research ?? {}).map(([k, v]) => `${k}${v}`)))}`);
    const first = {};
    for (const r of all) for (const p of r.researched ?? []) { const id = p.split(':')[0]; if (p.endsWith(':1')) (first[id] ??= []).push(r.number); }
    lines.push(`first researched before expedition (median): ${Object.entries(first).map(([id, ns]) => `${id} ${median(ns)} (${ns.length} runs)`).join(', ') || 'none'}`);
    lines.push(`studied: ${tally(all.flatMap((r) => r.studied ?? []))}`);
    // What lasts: the kinds kept for good, and how many ledger steps a run passes by each expedition.
    lines.push(`kept for good: ${tally(done.flatMap((r) => r.keptKinds ?? []))}`);
    // Mastery ranks and disciplines at the end of each run (systems/deck.js).
    lines.push(`mastery at the end (of ${lasts.length} runs): ranks ${tally(lasts.flatMap((r) => (r.ranks ?? []).map((k) => `${['', 'I', 'II', 'III'][k]}`)))}; disciplines held ${tally(lasts.flatMap((r) => r.disciplines ?? []))}`);
    const byNumber = [...new Set(all.map((r) => r.number))].sort((a, b) => a - b);
    const stepsBy = byNumber.map((n) => {
      const runs = [...new Set(all.map((r) => r.seed))].map((seed) => all.filter((r) => r.seed === seed && r.number <= n).reduce((m, r) => m + (r.ledgerSteps?.length ?? 0), 0));
      return `${n}: ${median(runs)}`;
    });
    lines.push(`ledger steps passed by expedition (median of runs): ${stepsBy.join(', ')}; expeditions passing none: ${pct(count(done, (r) => !(r.ledgerSteps?.length)), done.length)}`);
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
        records.push(...playRun(`sim-${i}`, s, opts.expeditions, opts.spend, opts.mastery));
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
