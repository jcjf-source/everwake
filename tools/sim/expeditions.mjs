/**
 * Expedition simulation (G15): plays seeded runs of several expeditions
 * through the real turn pipeline with simple strategies (tools/sim/policy.mjs)
 * and reports how the loop plays: the peak Wake (W06), sites visited, hexes
 * mapped, the deepest tier reached, defeats and their causes, charges left
 * and insight. W14 extends it for the targets of docs/EXPLORATION_REWORK.md §14.
 *
 *   npm run sim                       50 seeds × 6 expeditions × cautious, greedy and rusher
 *   npm run sim -- --strategy greedy,bleeder,caster   the build bots (policy.mjs), against greedy
 *   npm run sim -- --seeds 10 --expeditions 4 --strategy cautious
 *   npm run sim -- --json out.json    also write every expedition's record
 *   npm run sim -- --spend free       charged cards played whenever they land
 *   npm run sim -- --no-mastery       the bots decline every mastery pick (systems/deck.js), to compare
 *   npm run sim -- --no-endgame       the bots only explore: they never set out for a keeper or the stair
 *   npm run sim -- --threads 4        on 4 threads (default: every core up to 8). The report is the same on any number
 *   npm run sim -- --set HOLD.turns=8 with a tuning value changed for this run (tools/sim/overrides.mjs; `--set ?` lists them)
 *   npm run sim -- --baseline out.json   after the report, the headline numbers beside those of an earlier `--json` run
 *
 * **The campaign.** Each expedition sets out for the game's own goal once the
 * bot dares it (policy.mjs `campaignGoal`): a keeper of the stair's seals, then
 * the stair and its warden. The report says how far each strategy gets and in
 * how many expeditions; the default 6 are rarely enough to finish, so ask for
 * more (`--expeditions 20`) to see a whole game.
 *
 * **Tuning.** Save a baseline once (`--json base.json`), then try a value:
 * `npm run sim -- --set WAKE.perStep=2 --baseline base.json` (same seeds,
 * expeditions and strategies as the baseline, or the comparison means little).
 *
 * Between expeditions the bots buy upgrades, study and research in the
 * Workshop and craft (policy.mjs `prepare`). In a fight they keep charged
 * cards for hard fights (policy.mjs `hardFight`) unless `--spend free`.
 *
 * Node only (no browser). The output is repeatable: the worlds are seeded
 * (`sim-1` … `sim-N`), the game's own rolls are seeded, and the policy has
 * no randomness of its own; the run time goes to stderr only.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { BASE_STRATEGIES, STRATEGIES } from './policy.mjs';
import { playRun } from './expeditionRun.mjs';
import { threadsArg } from './pool.mjs';
import { isKeeper } from '../../src/systems/keepers.js';
import { ENEMY_TYPES } from '../../src/data/enemies.js';
import { overridesGiven } from './overrides.mjs';

function args(argv) {
  const out = { seeds: 50, expeditions: 6, strategies: [...BASE_STRATEGIES], json: null, spend: 'frugal', mastery: true, endgame: true, baseline: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const v = argv[i + 1];
    if (a === '--seeds') { out.seeds = Number(v); i++; }
    else if (a === '--expeditions') { out.expeditions = Number(v); i++; }
    else if (a === '--strategy') { out.strategies = v.split(','); i++; }
    else if (a === '--json') { out.json = v; i++; }
    else if (a === '--spend') { out.spend = v; i++; }
    else if (a === '--no-mastery') out.mastery = false;
    else if (a === '--no-endgame') out.endgame = false;
    else if (a === '--baseline') { out.baseline = v; i++; }
    else if (a === '--threads') i++; // read by pool.mjs threadsArg
    else throw new Error(`unknown argument ${a}`);
  }
  for (const s of out.strategies) if (!STRATEGIES[s]) throw new Error(`unknown strategy ${s}`);
  if (!['frugal', 'free'].includes(out.spend)) throw new Error(`--spend must be frugal or free, not ${out.spend}`);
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
  if (overridesGiven().length) lines.push(`with ${overridesGiven().join(' · ')}`);
  lines.push(`Everwake expedition sim · ${opts.seeds} seeds × ${opts.expeditions} expeditions · strategies: ${opts.strategies.join(', ')} · charged cards: ${opts.spend}${opts.mastery ? '' : ' · no mastery'}${opts.endgame ? '' : ' · no endgame'}`);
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
    lines.push(`sanctuary prep: salvaged ${all.reduce((n, r) => n + (r.salvaged?.length ?? 0), 0)}, tempered ${all.reduce((n, r) => n + (r.tempered?.length ?? 0), 0)}; relics slotted at end: ${tally(lasts.flatMap((r) => r.slottedRelics ?? []))}; Heart socketed at end: ${tally(lasts.map((r) => r.heartSocket ?? 'none'))}`);
    lines.push(`requisitioned: packed for a keeper or the stair ${tally(all.flatMap((r) => r.packed ?? []))} (before ${count(all, (r) => r.packed?.length)} expeditions); supplies ${all.reduce((n, r) => n + (r.supplies ?? 0), 0)}; Keen Oil, Sleep Dust or Ward Stone spent (packed or crafted) in ${count(battles, (b) => b.packedUsed?.length)} fights, ${count(battles, (b) => b.packedUsed?.length && b.enemies.some((t) => isKeeper(t) || ENEMY_TYPES[t]?.guardian))} of them a keeper's or the Stair-warden's`);
    lines.push(`tactics: camped in ${pct(count(done, (r) => r.camped), done.length)} of expeditions; Hearts lifted ${done.reduce((n, r) => n + (r.heartsLifted ?? 0), 0)}; warden doors solved ${done.reduce((n, r) => n + (r.doorsSolved ?? 0), 0)}; cards cut ${done.reduce((n, r) => n + (r.cardsCut ?? 0), 0)}, set aside ${done.reduce((n, r) => n + (r.cardsAside ?? 0), 0)}, carried on return ${done.reduce((n, r) => n + (r.carried?.length ?? 0), 0)}, pouch swaps ${done.reduce((n, r) => n + (r.cardsSwapped ?? 0), 0)}`);
    lines.push(`leads: found ${done.reduce((n, r) => n + (r.leadsFound ?? 0), 0)}, sites searched ${done.reduce((n, r) => n + (r.leadsSearched ?? 0), 0)} (in ${count(done, (r) => r.leadsSearched > 0)} expeditions); still open at the end ${tally(lasts.map((r) => r.leadsOpen ?? 0))}; lore read at the end ${tally(lasts.map((r) => r.lore ?? 0))}`);
    lines.push(`researched by the end (of ${lasts.length} runs): ${tally(lasts.flatMap((r) => Object.entries(r.research ?? {}).map(([k, v]) => `${k}${v}`)))}`);
    const first = {};
    for (const r of all) for (const p of r.researched ?? []) { const id = p.split(':')[0]; if (p.endsWith(':1')) (first[id] ??= []).push(r.number); }
    lines.push(`first researched before expedition (median): ${Object.entries(first).map(([id, ns]) => `${id} ${median(ns)} (${ns.length} runs)`).join(', ') || 'none'}`);
    lines.push(`studied: ${tally(all.flatMap((r) => r.studied ?? []))}`);
    // What lasts: the kinds kept for good, and how many ledger steps a run passes by each expedition.
    lines.push(`kept for good: ${tally(done.flatMap((r) => r.keptKinds ?? []))}`);
    // Mastery ranks and disciplines at the end of each run (systems/deck.js).
    lines.push(`mastery at the end (of ${lasts.length} runs): ranks ${tally(lasts.flatMap((r) => (r.ranks ?? []).map((k) => `${['', 'I', 'II', 'III'][k]}`)))}; disciplines held ${tally(lasts.flatMap((r) => r.disciplines ?? []))}`);
    // How focused each run's last starting deck was (the build bots commit to bleed or spell).
    const focused = lasts.filter((r) => r.focus?.total);
    if (focused.length) lines.push(`starting deck at the last set-out (median of ${focused.length} runs): ${median(focused.map((r) => r.focus.total))} technique cards; bleed ${pct(median(focused.map((r) => r.focus.bleed / r.focus.total)) * 100, 100)}, spell ${pct(median(focused.map((r) => r.focus.spell / r.focus.total)) * 100, 100)}`);
    const drained = focused.filter((r) => r.focus.favoured !== undefined);
    if (drained.length) lines.push(`  favoured (Siphon, Hollow Out, Focus): ${pct(median(drained.map((r) => r.focus.favoured / r.focus.total)) * 100, 100)} of technique cards (median); weapon worn ${tally(drained.map((r) => r.focus.weapon ?? 'none'))}`);
    const byNumber = [...new Set(all.map((r) => r.number))].sort((a, b) => a - b);
    const stepsBy = byNumber.map((n) => {
      const runs = [...new Set(all.map((r) => r.seed))].map((seed) => all.filter((r) => r.seed === seed && r.number <= n).reduce((m, r) => m + (r.ledgerSteps?.length ?? 0), 0));
      return `${n}: ${median(runs)}`;
    });
    lines.push(`ledger steps passed by expedition (median of runs): ${stepsBy.join(', ')}; expeditions passing none: ${pct(count(done, (r) => !(r.ledgerSteps?.length)), done.length)}`);
    // The campaign (policy.mjs campaignGoal): what the expeditions set out for, the seals, the keepers and the stair.
    const runs = [...new Set(all.map((r) => r.seed))].map((seed) => all.filter((r) => r.seed === seed));
    const firstAt = (f) => runs.map((run) => run.find(f)?.number ?? null).filter((n) => n !== null);
    const needed = Math.max(0, ...done.map((r) => r.sealsNeeded ?? 0));
    const sealed = firstAt((r) => r.sealsNeeded > 0 && r.seals >= r.sealsNeeded);
    const opened = firstAt((r) => r.stairOpen);
    lines.push(`set out for: ${tally(done.map((r) => (!r.goal ? 'nothing' : r.goal.kind === 'stair' ? 'the stair' : r.goal.enemy)))}`);
    lines.push(`the stair's seals by expedition (mean of runs): ${byNumber.map((n) => `${n}: ${mean(done.filter((r) => r.number === n).map((r) => r.seals ?? 0))}`).join(', ')}; `
      + `the ${needed} it needs were broken in ${sealed.length} of ${runs.length} runs (by expedition ${median(sealed)}, median)`);
    const keeperFights = battles.filter((b) => b.enemies.some(isKeeper));
    const keepers = [...new Set(keeperFights.flatMap((b) => b.enemies.filter(isKeeper)))].sort();
    lines.push(`keeper fights: ${keepers.map((t) => `${t} ${count(keeperFights, (b) => b.enemies.includes(t))} (${tally(keeperFights.filter((b) => b.enemies.includes(t)).map((b) => b.outcome))})`).join('; ') || 'none'}`
      + (keeperFights.length ? `; health at their start ${median(keeperFights.map((b) => b.health))} of ${median(keeperFights.map((b) => b.maxHealth))}, Wake ${median(keeperFights.map((b) => b.wake))} (medians)` : ''));
    // How close the keeper fights were: of those won, the lowest health in the fight and the health after (as a share
    // of the most), the health healed by items in it, and the wins that fell to a quarter or less of the most.
    const closeness = (fights) => {
      const won = fights.filter((b) => b.outcome === 'won' && b.lowest !== undefined);
      if (!won.length) return 'no wins recorded';
      const share = (v, b) => Math.round((100 * v) / b.maxHealth);
      return `of ${won.length} won: lowest ${median(won.map((b) => share(b.lowest, b)))}%, after ${median(won.map((b) => share(b.healthAfter, b)))}%, `
        + `healed ${median(won.map((b) => b.healed))}, lost ${median(won.map((b) => b.health - b.lowest))} (medians); at a quarter or less ${count(won, (b) => b.lowest <= b.maxHealth / 4)}`;
    };
    for (const t of keepers) lines.push(`  ${t}: ${closeness(keeperFights.filter((b) => b.enemies.includes(t)))}`);
    const wardenFights = battles.filter((b) => b.enemies.some((t) => ENEMY_TYPES[t]?.guardian));
    // Wildsongs: the wonders answered, songs and voices by expedition, what was sung, and the pieces the land made.
    const songsBy = byNumber.map((n) => `${n}: ${median(done.filter((r) => r.number === n).map((r) => r.songs?.length ?? 0))}`);
    const firstSong = firstAt((r) => (r.songs?.length ?? 0) > 0);
    const firstII = firstAt((r) => (r.songsII?.length ?? 0) > 0);
    lines.push(`Wildsongs: wonders answered an expedition ${mean(done.map((r) => r.answered ?? 0))} (mean); songs known by expedition (median): ${songsBy.join(', ')}; `
      + `a first song in ${firstSong.length} of ${runs.length} runs (by expedition ${median(firstSong)}), a rank II in ${firstII.length} (by ${median(firstII)}); voices at the end ${tally(lasts.map((r) => r.voices ?? 0))}`);
    lines.push(`songs sung: ${tally(done.flatMap((r) => Object.entries(r.sung ?? {}).flatMap(([c, k]) => Array(k).fill(c))))}; fights under a fight song ${count(battles, (b) => b.song)} of ${battles.length} (${tally(battles.filter((b) => b.song).map((b) => b.outcome))})`);
    lines.push(`left by the wonders: ${tally(done.flatMap((r) => r.gifts ?? []))}; worn at the end of a run: ${tally(lasts.flatMap((r) => r.wornGifts ?? []))}`);
    lines.push(`the stair: open in ${opened.length} of ${runs.length} runs (from expedition ${median(opened)}, median); Stair-warden fights ${wardenFights.length} (${tally(wardenFights.map((b) => b.outcome))})`
      + (wardenFights.length ? `; health at their start ${median(wardenFights.map((b) => b.health))} of ${median(wardenFights.map((b) => b.maxHealth))}, Wake ${median(wardenFights.map((b) => b.wake))} (medians)` : ''));
    if (wardenFights.length) lines.push(`  stairWarden: ${closeness(wardenFights)}`);
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------- against a baseline

/** The numbers to watch for one strategy's records: `[[name, value]]` (null where there is nothing to measure). */
function headline(all) {
  const done = all.filter((r) => r.outcome !== 'stuck');
  const nums = (xs) => xs.filter((v) => Number.isFinite(v));
  const mid = (xs) => { const v = nums(xs).sort((a, b) => a - b); return v.length ? (v.length % 2 ? v[v.length >> 1] : (v[(v.length >> 1) - 1] + v[v.length >> 1]) / 2) : null; };
  const avg = (xs) => { const v = nums(xs); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const share = (xs, f) => (xs.length ? (100 * xs.filter(f).length) / xs.length : null);
  const battles = done.flatMap((r) => r.battles);
  const holds = battles.filter((b) => b.hold);
  const runs = [...new Set(all.map((r) => r.seed))].map((seed) => all.filter((r) => r.seed === seed));
  return [
    ['peak Wake (median)', mid(done.map((r) => r.peakWake))],
    ['reached Breaking, % of expeditions', share(done, (r) => r.peakWake >= 100)],
    ['sites an expedition (median)', mid(done.map((r) => r.sites))],
    ['turns an expedition (median)', mid(done.map((r) => r.turns))],
    ['defeated, % of expeditions', share(done, (r) => r.outcome === 'defeated')],
    ['turned home for harm or health, %', share(done, (r) => ['harm', 'health'].includes(r.turnedAt?.reason))],
    ['insight banked (mean)', avg(done.map((r) => r.insight))],
    ['battles lost, %', share(battles, (b) => b.outcome === 'defeated')],
    ['waystone holds won, %', share(holds, (b) => b.outcome === 'won')],
    ['seals broken at the end (mean of runs)', avg(runs.map((run) => run.at(-1)?.seals ?? 0))],
    ['stair open at the end, % of runs', share(runs, (run) => !!run.at(-1)?.stairOpen)],
    ['expedition the stair opened (median)', mid(runs.map((run) => run.find((r) => r.stairOpen)?.number ?? NaN))],
    ['wonders answered an expedition (mean)', avg(done.map((r) => r.answered ?? 0))],
    ['lore read at the end (mean of runs)', avg(runs.map((run) => run.at(-1)?.lore ?? NaN))],
    ['lead sites searched an expedition (mean)', avg(done.map((r) => r.leadsSearched ?? NaN))],
    ['songs known at the end (mean of runs)', avg(runs.map((run) => run.at(-1)?.songs?.length ?? 0))],
  ];
}

/** This run's headline numbers beside the baseline's (records from an earlier `--json`), strategy by strategy. */
function compare(records, baseline, opts) {
  const show = (v) => (v === null ? '–' : Number.isInteger(v) ? String(v) : v.toFixed(1));
  const lines = ['', `== against the baseline (${opts.baseline})`];
  for (const s of opts.strategies) {
    const now = headline(records.filter((r) => r.strategy === s));
    const base = baseline.filter((r) => r.strategy === s);
    if (!base.length) { lines.push('', `${s}: not in the baseline`); continue; }
    const was = headline(base);
    const n = count(records, (r) => r.strategy === s);
    lines.push('', `${s}${n !== base.length ? ` (the baseline has ${base.length} expeditions, this run ${n}: not like for like)` : ''}`);
    lines.push(table([['', 'baseline', 'now', 'change'], ...now.map(([name, v], i) => {
      const w = was[i][1];
      const d = v === null || w === null ? '–' : `${v - w >= 0 ? '+' : ''}${show(Math.round((v - w) * 10) / 10)}`;
      return [name, show(w), show(v), d];
    })]));
  }
  return lines.join('\n');
}

/**
 * Play every seed's runs on `threads` threads, returning all records in `[strategy, seed]` order.
 * When there are at least as many seeds as threads, all strategies for a seed run together on the
 * same worker so the immutable world is generated once per seed instead of once per strategy.
 */
function playRuns(opts, threads) {
  const runOpts = { expeditions: opts.expeditions, spend: opts.spend, mastery: opts.mastery, endgame: opts.endgame };
  const seeds = Array.from({ length: opts.seeds }, (_, i) => `sim-${i + 1}`);
  if (threads <= 1) {
    const byStrategy = Object.fromEntries(opts.strategies.map((s) => [s, []]));
    for (const seed of seeds) for (const s of opts.strategies) byStrategy[s].push(...playRun(seed, s, runOpts));
    return Promise.resolve(opts.strategies.flatMap((s) => byStrategy[s]));
  }
  const groupBySeed = opts.strategies.length > 1 && seeds.length >= threads;
  const tasks = groupBySeed
    ? seeds.map((seed) => ({ batch: opts.strategies.map((s) => [seed, s, runOpts]) }))
    : opts.strategies.flatMap((s) => seeds.map((seed) => ({ job: [seed, s, runOpts] })));
  const results = new Array(tasks.length);
  let next = 0;
  let done = 0;
  return new Promise((resolve, reject) => {
    const ws = Array.from({ length: Math.min(threads, tasks.length) }, () => new Worker(new URL('./runWorker.mjs', import.meta.url)));
    const stop = () => { for (const w of ws) w.terminate(); };
    for (const w of ws) {
      const send = () => { if (next < tasks.length) { const at = next++; w.postMessage({ at, ...tasks[at] }); } };
      w.on('message', ({ at, out, error }) => {
        if (error) { stop(); reject(new Error(error)); return; }
        results[at] = out;
        done += 1;
        if (done === tasks.length) {
          stop();
          if (groupBySeed) {
            const ordered = [];
            for (let si = 0; si < opts.strategies.length; si++) {
              for (let i = 0; i < results.length; i++) ordered.push(...results[i][si]);
            }
            resolve(ordered);
          } else {
            resolve(results.flat());
          }
        } else send();
      });
      w.on('error', (err) => { stop(); reject(err); });
      send();
    }
  });
}

async function main() {
  const opts = args(process.argv.slice(2));
  const baseline = opts.baseline ? JSON.parse(readFileSync(opts.baseline, 'utf8')) : null;
  const started = Date.now();
  const threads = threadsArg();
  const records = await playRuns(opts, threads);
  const usedThreads = Math.min(threads, opts.seeds * opts.strategies.length);
  console.log(report(records, opts));
  if (baseline) console.log(compare(records, baseline, opts));
  if (opts.json) writeFileSync(opts.json, `${JSON.stringify(records, null, 1)}\n`);
  console.error(`(${((Date.now() - started) / 1000).toFixed(1)} s on ${usedThreads} thread${usedThreads === 1 ? '' : 's'})`);
}

await main();
