/**
 * Battle lab: single fights, played many times by two bots, to see whether
 * reading the enemies' intents is worth anything.
 *
 *   npm run sim:battles                 every matchup × 200 seeds
 *   npm run sim:battles -- --seeds 50
 *
 * The bots:
 *  - **spam** plays the way a bored player does: every attack it can pay
 *    for (the hardest-hitting first, on the weakest enemy), then whatever
 *    block is left in hand with the energy left over, then the basic
 *    Strike, then End turn. It never looks at an intent.
 *  - **reader** tries every order of play its energy allows this turn,
 *    lets the enemies answer, and keeps the line that trades best (damage
 *    dealt against health lost, health counting double). It sees one turn
 *    ahead and no further.
 *
 * The number to watch is the gap between them: if spam does as well as
 * reader, the fight has no decision in it.
 *
 * Node only. Repeatable: battles are seeded and the bots have no
 * randomness of their own.
 */
import { createBattle, restoreBattle } from '../../src/systems/battle.js';
import { ENEMY_TYPES } from '../../src/data/enemies.js';
import { TIERS } from '../../src/data/expeditionTuning.js';

const MAX_ACTIONS = 400;
/** What a point of your own health is worth to the reader, in points of enemy health. */
const HEALTH_WEIGHT = 2;

/** A new wanderer: knife and jerkin, nothing learned. */
const STARTER = Object.freeze({
  name: 'starter', health: 24, attack: 4, defense: 1,
  cards: { slash: 4, lunge: 1, brace: 4, sidestep: 1 },
});
/** A few sites into a run: the same gear and four techniques. */
const SEASONED = Object.freeze({
  name: 'seasoned', health: 24, attack: 4, defense: 1,
  cards: { slash: 4, lunge: 1, brace: 4, sidestep: 1, rend: 1, findGap: 1, steadyBreath: 1, riposte: 1 },
});
/** Mid Wilds: sword and mail, two levels of Survivor, six techniques. */
const GEARED = Object.freeze({
  name: 'geared', health: 32, attack: 5, defense: 2,
  cards: { slash: 4, lunge: 1, cleave: 1, brace: 4, holdFast: 1, sidestep: 1, rend: 1, findGap: 1, steadyBreath: 1, riposte: 1, hamstring: 1, twistBlade: 1 },
});

const MATCHUPS = [
  [STARTER, 'inner', ['wolf']],
  [STARTER, 'inner', ['boar']],
  [STARTER, 'inner', ['skeleton']],
  [STARTER, 'inner', ['adder']],
  [STARTER, 'inner', ['crows']],
  [SEASONED, 'inner', ['wolf', 'wolf']],
  [SEASONED, 'inner', ['skeleton', 'adder']],
  [SEASONED, 'inner', ['boar', 'crows']],
  [GEARED, 'mid', ['bear']],
  [GEARED, 'mid', ['wisp']],
  [GEARED, 'mid', ['husk', 'skeleton']],
  [GEARED, 'mid', ['wolf', 'wolf', 'boar']],
  [GEARED, 'mid', ['hound']],
];

function start(player, tier, foes, seed) {
  const t = TIERS.find((x) => x.id === tier);
  return createBattle({
    seedNumber: seed, origin: { q: seed % 97, r: (seed * 7) % 89 },
    player: { health: player.health, maxHealth: player.health, attack: player.attack, defense: player.defense, cards: { ...player.cards } },
    enemies: foes.map((type, i) => ({
      id: i + 1, type, home: { q: i, r: seed % 13 },
      maxHealth: ENEMY_TYPES[type].health + t.health, attack: ENEMY_TYPES[type].attack + t.damage,
    })),
  });
}

const living = (b) => b.enemies().filter((e) => e.health > 0);

/** Every attack first, then leftover block, then End turn. */
function spam(b) {
  const opts = b.options();
  const foes = living(b);
  const healthOf = (id) => foes.find((e) => e.id === id)?.health ?? 0;
  const attacks = opts.filter((a) => a.type === 'card' && b.cardAt(a.index).attack)
    .map((a) => ({ a, damage: a.target === undefined ? foes.reduce((n, e) => n + (b.previewOn(a, e.id)?.damage ?? 0), 0) : b.previewOn(a, a.target)?.damage ?? 0 }))
    .sort((x, y) => y.damage - x.damage || healthOf(x.a.target) - healthOf(y.a.target));
  if (attacks[0]) return attacks[0].a;
  const other = opts.find((a) => a.type === 'card');
  if (other) return other;
  const strikes = opts.filter((a) => a.type === 'strike').sort((x, y) => healthOf(x.target) - healthOf(y.target));
  return strikes[0] ?? { type: 'endTurn' };
}

const clone = (b) => restoreBattle(b.serialize(), b.seedNumber).battle;
const foeHealth = (b) => b.enemies().reduce((n, e) => n + e.health, 0);
const foeBleed = (b) => living(b).reduce((n, e) => n + e.bleed, 0);

/** The best line for this turn: every order of play, the enemies' answer, and the trade it makes. */
function reader(b) {
  const before = { foes: foeHealth(b), health: b.player().health };
  let best = { score: -Infinity, first: { type: 'endTurn' } };
  const seen = new Set();
  const value = (x) => {
    const o = x.outcome();
    return (before.foes - foeHealth(x)) + foeBleed(x) + (o === 'won' ? 40 : 0) - (o === 'defeated' ? 1000 : 0)
      - HEALTH_WEIGHT * (before.health - x.player().health) + 6 * (b.enemies().filter((e) => e.health > 0).length - living(x).length);
  };
  const walk = (x, first, depth) => {
    for (const a of x.options()) {
      if (a.type === 'flee' || a.type === 'use') continue;
      const y = clone(x);
      const r = y.act(a);
      if (!r.ok) continue;
      const f = first ?? a;
      if (a.type === 'endTurn' || y.outcome()) {
        const score = value(y);
        if (score > best.score) best = { score, first: f };
        continue;
      }
      // The same hand, energy and enemies reached another way is the same position.
      const key = JSON.stringify([y.hand().slice().sort(), y.player().energy, y.player().block, y.player().dodge, y.player().health, y.enemies().map((e) => [e.health, e.block, e.bleed, e.exposed, e.staggered])]);
      if (seen.has(key)) continue;
      seen.add(key);
      if (depth < 8) walk(y, f, depth + 1);
    }
  };
  walk(b, null, 0);
  return best.first;
}

const BOTS = { spam, reader };

function fight(bot, player, tier, foes, seed) {
  const b = start(player, tier, foes, seed);
  for (let i = 0; i < MAX_ACTIONS && !b.outcome(); i++) {
    const r = b.act(BOTS[bot](b));
    if (!r.ok) throw new Error(`${bot} chose a refused action: ${r.reason}`);
  }
  return { outcome: b.outcome() ?? 'stuck', lost: player.health - b.player().health, turns: b.turn() };
}

function main() {
  const at = process.argv.indexOf('--seeds');
  const seeds = at > 0 ? Number(process.argv[at + 1]) : 200;
  const pad = (s, n) => String(s).padEnd(n);
  const num = (n) => n.toFixed(1).padStart(5);
  console.log(`Everwake battle lab · ${seeds} seeds a matchup · health lost is of the fights won`);
  console.log(`${pad('player', 9)}${pad('enemies', 22)}${pad('spam: won  lost turns', 26)}${pad('reader: won  lost turns', 28)}gap`);
  for (const [player, tier, foes] of MATCHUPS) {
    const row = {};
    for (const bot of Object.keys(BOTS)) {
      const runs = [];
      for (let s = 1; s <= seeds; s++) runs.push(fight(bot, player, tier, foes, s * 7919));
      const won = runs.filter((r) => r.outcome === 'won');
      const mean = (f) => (won.length ? won.reduce((n, r) => n + f(r), 0) / won.length : NaN);
      row[bot] = { won: (100 * won.length) / runs.length, lost: mean((r) => r.lost), turns: mean((r) => r.turns) };
    }
    const cell = (x) => `${x.won.toFixed(0).padStart(4)}% ${num(x.lost)} ${num(x.turns)}`;
    const gap = row.spam.lost - row.reader.lost;
    console.log(`${pad(player.name, 9)}${pad(`${foes.join('+')} (${tier})`, 22)}${pad(`     ${cell(row.spam)}`, 26)}${pad(`       ${cell(row.reader)}`, 28)}${Number.isNaN(gap) ? '   —' : num(gap)}`);
  }
}

main();
