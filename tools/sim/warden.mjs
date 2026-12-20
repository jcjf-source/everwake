/**
 * The Stair-warden against the wanderers who really reached it.
 *
 *   npm run sim -- --seeds 10 --expeditions 25 --json full.json   (records each Warden fight's `arrival`)
 *   node tools/sim/warden.mjs full.json --seeds 40
 *
 * The expedition sim (expeditionRun.mjs) keeps, for every fight with a guardian, what the wanderer brought to it:
 * the battle player (systems/battle.js battlePlayerFrom), the rules worn and held (battleFlow.js battleRulesOf),
 * and the guardian as it stood (health, attack for the Wake's band, the seals cracked on it). This plays each of
 * those again, from fresh seeds, by the lab's reader bot: so a retune of data/enemies is measured against the
 * decks players actually bring, not the lab's fixed ones (tools/sim/battles.mjs BUILT, SEALED).
 *
 * The Warden's health and attack are the data's now (data/enemies), its attack raised for the Wake's band it was met in,
 * so a change to the data is measured at once. `--health 1.2` and `--attack 2` try 20% more health and 2 more attack
 * on top, without touching the data.
 */
import { readFileSync } from 'node:fs';
import { createBattle, NO_RULES } from '../../src/systems/battle.js';
import { ENEMY_TYPES } from '../../src/data/enemies.js';
import { BATTLE_CARDS } from '../../src/data/battleCards.js';
import { GUARDIAN } from '../../src/data/expeditionTuning.js';
import { BOTS, deckShape } from './battleBots.mjs';

const MAX_ACTIONS = 4000;
const TURN_LIMIT = 60;
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? Number(process.argv[i + 1]) : fallback; };
const file = process.argv[2];
if (!file || file.startsWith('--')) { console.error('usage: node tools/sim/warden.mjs full.json [--seeds 40] [--health 1.2] [--attack 2]'); process.exit(1); }
const seeds = arg('--seeds', 40);
const healthTimes = arg('--health', 1);
const attackMore = arg('--attack', 0);

const recs = JSON.parse(readFileSync(file, 'utf8'));
const arrivals = recs.flatMap((r) => r.battles.filter((b) => b.arrival).map((b) => ({ strategy: r.strategy, seed: r.seed, number: r.number, wake: b.wake, ...b.arrival })));
if (!arrivals.length) { console.error(`${file} has no recorded arrivals: rerun the expedition sim on a build that records them`); process.exit(1); }

// The Wake's band as the lab counts it (tools/sim/battles.mjs `stairWarden:bandN`): 0 Quiet, 1 Stirring … 4 Breaking.
const band = (w) => (w >= 100 ? 4 : w >= 75 ? 3 : w >= 50 ? 2 : w >= 25 ? 1 : 0);

/** The guardian as recorded, but with the data's health and attack now (and the trial's), at the Wake's band it was met in. */
function foeOf(e, recorded, wake) {
  const def = ENEMY_TYPES[e.type];
  if (!def?.guardian) return { ...e };
  const was = recorded.maxHealth;
  const maxHealth = Math.round(def.health * healthTimes);
  // A health already taken off (all seals broken: a fifth) is kept in proportion.
  const health = Math.round(maxHealth * (e.health / was));
  return { ...e, maxHealth, health, attack: def.attack + band(wake) * GUARDIAN.attackPerBand + attackMore, cracked: [...e.cracked], affixes: [...e.affixes] };
}

function play(a, seed) {
  const player = { ...a.player, cards: { ...a.player.cards }, honed: [...a.player.honed], pack: { ...a.player.pack }, // (A smoke bomb is left behind: the reader would throw it in a fight it is winning.)
    pouch: a.player.pouch.filter((c) => !BATTLE_CARDS[c.id]?.fleeAnywhere).map((c) => ({ ...c })) };
  const b = createBattle({
    seedNumber: seed, origin: { q: seed % 97, r: (seed * 7) % 89 },
    player, rules: { ...NO_RULES, ...a.rules },
    enemies: a.enemies.map((e) => foeOf(e, e, a.wake)),
  });
  const ctx = deckShape(player.cards);
  let items = 0;
  for (let i = 0; i < MAX_ACTIONS && !b.outcome() && b.turn() < TURN_LIMIT; i++) {
    const act = BOTS.reader(b, ctx);
    const r = b.act(act);
    if (!r.ok) throw new Error(`the reader chose a refused action: ${r.reason}`);
    for (const e of r.events) if (e.type === 'battleUsed') items += 1;
  }
  return { outcome: b.outcome() ?? (b.turn() >= TURN_LIMIT ? 'outlasted' : 'stuck'), left: b.player().health, max: a.player.maxHealth, turns: b.turn(), items };
}

const pct = (n, d) => `${Math.round((100 * n) / d)}%`.padStart(4);
const median = (xs) => { const s = [...xs].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
console.log(`The Stair-warden against ${arrivals.length} wanderers who reached it · ${seeds} seeds each · the reader bot` +
  `${healthTimes !== 1 ? ` · health ×${healthTimes}` : ''}${attackMore ? ` · attack +${attackMore}` : ''} · Warden health ${Math.round(ENEMY_TYPES.stairWarden.health * healthTimes)}`);
console.log('bot       run      exp  Wake band  health  cards  won   health left (won)  turns  items');
const all = [];
for (const a of arrivals) {
  const runs = Array.from({ length: seeds }, (_, i) => play(a, 7919 * (i + 1) + 13));
  const won = runs.filter((r) => r.outcome === 'won');
  all.push(...runs.map((r) => ({ ...r, band: band(a.wake) })));
  const cards = Object.values(a.player.cards).reduce((n, k) => n + k, 0);
  console.log(`${a.strategy.padEnd(9)} ${a.seed.padEnd(8)} ${String(a.number).padStart(3)}  ${String(a.wake).padStart(4)}  ${band(a.wake)}    ${`${a.player.health}/${a.player.maxHealth}`.padStart(6)}  ${String(cards).padStart(5)}  ${pct(won.length, runs.length)}  ${String(median(won.map((r) => r.left))).padStart(6)} of ${a.player.maxHealth}        ${String(median(runs.map((r) => r.turns))).padStart(5)}  ${(runs.reduce((n, r) => n + r.items, 0) / runs.length).toFixed(1).padStart(5)}`);
}
const wonAll = all.filter((r) => r.outcome === 'won');
const outcomes = {};
for (const r of all) outcomes[r.outcome] = (outcomes[r.outcome] ?? 0) + 1;
console.log(`outcomes: ${Object.entries(outcomes).map(([k, n]) => `${k} ${n}`).join(', ')}`);
console.log(`all: won ${pct(wonAll.length, all.length)} · health left when won ${Math.round(100 * median(wonAll.map((r) => r.left / r.max)))}% (median) · items a fight ${(all.reduce((n, r) => n + r.items, 0) / all.length).toFixed(1)}`);
for (const k of [0, 1, 2, 3, 4]) {
  const at = all.filter((r) => r.band === k);
  if (at.length) console.log(`  Wake band ${k}: won ${pct(at.filter((r) => r.outcome === 'won').length, at.length)} of ${at.length}`);
}
