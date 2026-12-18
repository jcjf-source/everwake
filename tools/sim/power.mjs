/**
 * The power curve: what a wanderer holds as the expeditions go by, and what its fights cost.
 *
 *   npm run sim:power -- --strategy greedy --seeds 1-8 --expeditions 8 --out power-greedy.json
 *   npm run sim:power -- --report power-cautious.json power-greedy.json power-rusher.json
 *
 * It plays the expedition sim's own policy (tools/sim/policy.mjs), choosing the rarest technique a pick
 * offers (`--picks first` for the first, as `npm run sim` does), and records:
 *  - **each fight**: where (distance tier), what (plain, a site's guard, an elite, a lord, a keeper), the threat
 *    word it showed, how it ended, and its **cost**: health lost plus healing used in it, as a share of
 *    maximum health (what the battle lab counts). Charged cards spent are counted beside it;
 *  - **each expedition's end**: how it ended and why, the fights fought, the potions drunk, the build, the
 *    insight in hand and the techniques proven and waiting to be mastered for it;
 *  - **the first step into each country**: the build then.
 * One strategy and a range of seeded worlds a run, written as it goes (a run stopped keeps what it played),
 * so several can be played side by side. `--report` reads any number of those files and prints the tables.
 *
 * Node only. Repeatable: the worlds are seeded and the policy has no randomness of its own.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createWorld } from '../../src/world/world.js';
import { WORLD } from '../../src/data/expeditionTuning.js';
import { createGame, createTurnSystem, setOut } from '../../src/core/game.js';
import { createCombatReactions } from '../../src/systems/battleFlow.js';
import { STRATEGIES, createExplorer, battleChoice, sceneChoice, prepare, setOutFrom, campaignGoal, strengthOf, chargesOf } from './policy.mjs';
import { playerStats } from '../../src/systems/combat.js';
import { equippedIn } from '../../src/systems/inventory.js';
import { rarityOf, SLOTS } from '../../src/data/items.js';
import { slottedRelics } from '../../src/systems/relics.js';
import { battleCardDef, RARITIES } from '../../src/data/battleCards.js';
import { tierOf } from '../../src/world/tiers.js';
import { threatOf } from '../../src/systems/threat.js';
import { bandIndexOf } from '../../src/systems/wake.js';
import { ENEMY_TYPES } from '../../src/data/enemies.js';

const MAX_ACTIONS = 6000;
const arg = (name, fallback = null) => { const at = process.argv.indexOf(name); return at > 0 ? process.argv[at + 1] : fallback; };

const rarities = (ids) => { const o = {}; for (const id of ids) { const r = battleCardDef(id)?.rarity ?? '?'; o[r] = (o[r] ?? 0) + 1; } return o; };
/** The build now: its numbers, what is worn (by rarity), the relics slotted, and the techniques held and mastered. */
function buildOf(game) {
  const s = playerStats(game.player);
  const gear = {};
  for (const slot of SLOTS) { const id = equippedIn(game.player.inventory, slot); gear[slot] = id ? rarityOf(id) : null; }
  const deck = game.player.deck ?? { techniques: [], honed: [] };
  return {
    expedition: game.expedition.number, health: game.player.maxHealth, attack: s.attack, defense: s.defense, focus: s.focus, strength: strengthOf(game),
    gear, relics: slottedRelics(game), techniques: deck.techniques.length, techRarity: rarities(deck.techniques), honed: (deck.honed ?? []).length,
    mastered: (game.progress.mastered ?? []).length, masteredRarity: rarities(game.progress.mastered ?? []), honedMastery: (game.progress.honedMastery ?? []).length,
    // Insight in hand (at an expedition's end: banked, before the sanctuary spends it) and the techniques proven and waiting for it.
    insight: game.progress.insight ?? 0, proven: (game.progress.proven ?? []).length,
  };
}
const kindOf = (f) => (f.keeper ? 'keeper' : f.lord ? 'lord' : f.elite ? 'elite' : f.guard ? 'guard' : 'plain');

function play(strategy, from, to, expeditions, picks, out) {
  const recs = { strategy, picks, countries: [], fights: [], ends: [] };
  for (let n = from; n <= to; n++) {
    const seed = `sim-${n}`;
    const game = createGame(createWorld(seed, WORLD.radius));
    const turns = createTurnSystem({ reactions: createCombatReactions() });
    const lost = {};
    for (let i = 0; i < expeditions; i++) {
      if (i > 0) prepare(game);
      const goal = campaignGoal(game, STRATEGIES[strategy], game.world.sanctuary, lost);
      if (i > 0 && !setOut(game, { from: setOutFrom(game, goal) }).ok) throw new Error('could not set out');
      const explorer = createExplorer(STRATEGIES[strategy], { goal });
      const number = game.expedition.number;
      const used = {};
      let actions = 0; let fight = null; let fights = 0; let harm = 0;
      while (game.expedition.status === 'active' && ++actions < MAX_ACTIONS) {
        if (game.battle && !fight) {
          const es = game.battle.enemies();
          const live = es.map((e) => game.enemies.list.find((x) => x.id === e.id)).filter(Boolean);
          const flags = { lord: es.some((e) => ENEMY_TYPES[e.type]?.lord), keeper: es.some((e) => ENEMY_TYPES[e.type]?.keeper), elite: es.some((e) => (e.affixes ?? []).length > 0), guard: live.some((x) => !!x.site) };
          fight = { seed, strategy, expedition: number, tier: tierOf(game.world, game.player.position), kind: kindOf(flags), enemies: es.map((e) => e.type), band: bandIndexOf(game),
            word: live.length ? live.map((x) => threatOf(game, x)).sort((a, b) => ['beneath', 'fair', 'dangerous', 'beyond'].indexOf(b) - ['beneath', 'fair', 'dangerous', 'beyond'].indexOf(a))[0] : null,
            health: game.player.health, maxHealth: game.player.maxHealth, healed: 0, charges: chargesOf(game) };
        }
        const scene = !game.battle && game.scene;
        const action = game.battle ? battleChoice(game, { spend: 'frugal' }) : scene ? sceneChoice(game, { mastery: true, strategy: STRATEGIES[strategy], picks }) : explorer.next(game);
        const r = turns.perform(game, action);
        if (!r.ok) { if (game.battle || scene) throw new Error(`refused: ${r.reason}`); } else {
          for (const e of r.events) {
            if (e.type === 'countryEntered' && e.first) recs.countries.push({ seed, strategy, country: e.country, ...buildOf(game) });
            if ((e.type === 'battleUsed' || e.type === 'battleHeal') && fight) fight.healed += e.healed ?? 0;
            if (e.type === 'used' || e.type === 'battleUsed') used[e.item] = (used[e.item] ?? 0) + 1;
            if ((e.type === 'battleEnded' || e.type === 'defeated') && fight) {
              const outcome = e.type === 'defeated' ? 'defeated' : e.outcome;
              const after = e.type === 'defeated' ? 0 : game.player.health;
              const cost = Math.max(0, fight.health - after + fight.healed) / fight.maxHealth;
              recs.fights.push({ ...fight, outcome, after, cost, spent: Math.max(0, fight.charges - chargesOf(game)) });
              fights += 1; harm += cost; fight = null;
            }
          }
        }
        if (!game.battle && !scene) explorer.note(game, action, r);
      }
      if (game.expedition.status === 'active') break; // (stuck: reported by its absence)
      const rep = game.progress.history.at(-1);
      recs.ends.push({ seed, strategy, number, outcome: rep.outcome, cause: rep.cause, deepest: rep.deepest ?? 0, peakWake: rep.peakWake, turns: rep.turns, fights, harm, used, ...buildOf(game) });
      for (const f of recs.fights) if (f.seed === seed && f.expedition === number && f.outcome !== 'won' && f.kind === 'keeper') for (const t of f.enemies) lost[t] = strengthOf(game);
    }
    writeFileSync(out, JSON.stringify(recs));
    process.stderr.write(`${strategy} ${seed} done\n`);
  }
}

// ---------------------------------------------------------------- the report

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const median = (xs) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : NaN; };
const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : '–').padStart(4);
const share = (x) => (Number.isFinite(x) ? `${Math.round(100 * x)}%` : '–').padStart(4);
const pad = (s, n) => String(s).padEnd(n);
const best = (gear) => Math.max(-1, ...Object.values(gear).filter(Boolean).map((r) => RARITIES.indexOf(r)));
const from = (o, at) => RARITIES.slice(at).reduce((n, r) => n + (o[r] ?? 0), 0);

function report(files) {
  const R = { countries: [], fights: [], ends: [] };
  for (const f of files) { const r = JSON.parse(readFileSync(f, 'utf8')); for (const k of Object.keys(R)) R[k].push(...r[k]); }
  const runs = new Set(R.ends.map((e) => `${e.strategy} ${e.seed}`)).size;
  console.log(`Everwake power curve · ${runs} runs · ${R.ends.length} expeditions · ${R.fights.length} fights`);
  console.log('cost: health lost plus healing used in the fight, as a share of maximum health (a fight lost counts what it took)');

  console.log(`\n${pad('fights', 14)}${pad('n', 6)}${pad('won', 6)}${pad('fled', 6)}${pad('lost', 6)}${pad('cost', 6)}${pad('under 10%', 11)}${pad('over 40%', 10)}charges`);
  for (const tier of ['inner', 'mid', 'deep']) for (const kind of ['plain', 'guard', 'elite', 'lord', 'keeper']) {
    const xs = R.fights.filter((f) => f.tier === tier && f.kind === kind);
    if (xs.length < 5) continue;
    const won = xs.filter((f) => f.outcome === 'won');
    console.log(`${pad(`${tier} ${kind}`, 14)}${pad(xs.length, 6)}${pad(pct(won.length, xs.length), 6)}${pad(pct(xs.filter((f) => f.outcome === 'fled').length, xs.length), 6)}${pad(pct(xs.filter((f) => f.outcome === 'defeated').length, xs.length), 6)}${pad(share(mean(won.map((f) => f.cost))), 6)}${pad(pct(won.filter((f) => f.cost < 0.1).length, won.length), 11)}${pad(pct(won.filter((f) => f.cost > 0.4).length, won.length), 10)}${mean(xs.map((f) => f.spent)).toFixed(2)}`);
  }

  console.log(`\n${pad('the word shown', 16)}${pad('n', 6)}${pad('won', 6)}${pad('fled', 6)}${pad('lost', 6)}cost of a win`);
  for (const w of ['beneath', 'fair', 'dangerous', 'beyond']) {
    const xs = R.fights.filter((f) => f.word === w); const won = xs.filter((f) => f.outcome === 'won');
    console.log(`${pad(w, 16)}${pad(xs.length, 6)}${pad(pct(won.length, xs.length), 6)}${pad(pct(xs.filter((f) => f.outcome === 'fled').length, xs.length), 6)}${pad(pct(xs.filter((f) => f.outcome === 'defeated').length, xs.length), 6)}${share(mean(won.map((f) => f.cost)))}`);
  }

  console.log(`\n${pad('expeditions', 20)}${pad('n', 5)}${pad('defeated', 10)}${pad('in a fight', 12)}${pad('fights', 8)}${pad('harm', 7)}${pad('potions', 9)}deepest`);
  const bandOfN = (n) => (n <= 2 ? '1-2' : n <= 4 ? '3-4' : n <= 8 ? '5-8' : '9+');
  for (const s of [...new Set(R.ends.map((e) => e.strategy))]) for (const b of ['1-2', '3-4', '5-8', '9+']) {
    const xs = R.ends.filter((e) => e.strategy === s && bandOfN(e.number) === b);
    if (!xs.length) continue;
    const dead = xs.filter((e) => e.outcome === 'defeated');
    console.log(`${pad(`${s} ${b}`, 20)}${pad(xs.length, 5)}${pad(pct(dead.length, xs.length), 10)}${pad(pct(dead.filter((e) => e.cause && !['wake', 'wakestorm', 'heartfall'].includes(e.cause)).length, xs.length), 12)}${pad(mean(xs.map((e) => e.fights)).toFixed(1), 8)}${pad(share(mean(xs.map((e) => e.harm))), 7)}${pad(mean(xs.map((e) => Object.entries(e.used).filter(([id]) => /otion/.test(id)).reduce((n, [, k]) => n + k, 0))).toFixed(1), 9)}${mean(xs.map((e) => e.deepest)).toFixed(2)}`);
  }

  console.log(`\n${pad('after expedition', 18)}${pad('insight in hand', 17)}${pad('proven, waiting', 17)}honed for good`);
  for (const n of [1, 2, 3, 4, 6, 8, 10, 12]) {
    const xs = R.ends.filter((e) => e.number === n);
    if (!xs.length) continue;
    console.log(`${pad(n, 18)}${pad(median(xs.map((e) => e.insight ?? NaN)), 17)}${pad(median(xs.map((e) => e.proven ?? NaN)), 17)}${median(xs.map((e) => e.honedMastery))}`);
  }

  console.log(`\n${pad('after expedition', 18)}${pad('health', 8)}${pad('atk', 5)}${pad('def', 5)}${pad('mastered', 10)}${pad('relics', 8)}${pad('gear rare+', 12)}${pad('epic+', 7)}${pad('legendary', 11)}${pad('rare+ technique', 17)}epic+ technique`);
  for (const n of [1, 2, 3, 4, 6, 8, 10, 12]) {
    const xs = R.ends.filter((e) => e.number === n);
    if (!xs.length) continue;
    console.log(`${pad(n, 18)}${pad(median(xs.map((e) => e.health)), 8)}${pad(median(xs.map((e) => e.attack)), 5)}${pad(median(xs.map((e) => e.defense)), 5)}${pad(median(xs.map((e) => e.mastered)), 10)}${pad(median(xs.map((e) => e.relics.length)), 8)}${pad(pct(xs.filter((e) => best(e.gear) >= 2).length, xs.length), 12)}${pad(pct(xs.filter((e) => best(e.gear) >= 3).length, xs.length), 7)}${pad(pct(xs.filter((e) => best(e.gear) >= 4).length, xs.length), 11)}${pad(pct(xs.filter((e) => from(e.masteredRarity, 2) > 0).length, xs.length), 17)}${pct(xs.filter((e) => from(e.masteredRarity, 3) > 0).length, xs.length)}`);
  }

  console.log(`\n${pad('first step into', 18)}${pad('n', 5)}${pad('expedition', 12)}${pad('health', 8)}${pad('mastered', 10)}${pad('gear epic+', 12)}${pad('legendary', 11)}epic+ technique held`);
  for (const c of [...new Set(R.countries.map((x) => x.country))]) {
    const xs = R.countries.filter((x) => x.country === c);
    console.log(`${pad(c, 18)}${pad(xs.length, 5)}${pad(median(xs.map((x) => x.expedition)), 12)}${pad(median(xs.map((x) => x.health)), 8)}${pad(median(xs.map((x) => x.mastered)), 10)}${pad(pct(xs.filter((x) => best(x.gear) >= 3).length, xs.length), 12)}${pad(pct(xs.filter((x) => best(x.gear) >= 4).length, xs.length), 11)}${pct(xs.filter((x) => from(x.techRarity, 3) + from(x.masteredRarity, 3) > 0).length, xs.length)}`);
  }
}

const at = process.argv.indexOf('--report');
if (at > 0) report(process.argv.slice(at + 1));
else {
  const strategy = arg('--strategy', 'greedy');
  if (!STRATEGIES[strategy]) throw new Error(`unknown strategy ${strategy}`);
  const [a, b] = String(arg('--seeds', '1-8')).split('-').map(Number);
  play(strategy, a, b ?? a, Number(arg('--expeditions', 8)), arg('--picks', 'rarest'), arg('--out', `power-${strategy}.json`));
}
