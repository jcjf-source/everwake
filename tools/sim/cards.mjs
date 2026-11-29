/**
 * Card lab: what is each card worth? Every gear card and technique is
 * added to a plain deck, two copies, and the same fights are played with
 * and without it by the planner bot (tools/sim/battleBots.mjs).
 *
 *   npm run sim:cards                    every card × 24 seeds a matchup
 *   npm run sim:cards -- --seeds 60
 *   npm run sim:cards -- --only cinder,stoneSign
 *   npm run sim:cards -- --honed         the honed forms
 *   npm run sim:cards -- --part 1/4      a quarter of the cards (to run in parallel)
 *
 * **worth** is the health the card saves a fight, against the same deck
 * without it (a defeat counts as all your health and 8 more). It is the
 * number to compare within a rarity: a common worth more than a rare is
 * mispriced. **turns** is how much sooner the fight ends; **noise** what
 * the card adds to the Wake a fight. A bot that sees one turn ahead
 * undervalues slow cards, so read a low score on a setup card with care.
 *
 * Node only. Repeatable.
 */
import { BATTLE_CARDS, BATTLE_CARD_IDS, RARITIES, isChargedCard } from '../../src/data/battleCards.js';
import { fight } from './battleBots.mjs';

const COPIES = 2;
const DEFEAT = 8;

const STARTER = Object.freeze({ name: 'starter', health: 24, attack: 4, defense: 1, cards: { slash: 4, lunge: 1, brace: 4, sidestep: 1 } });
const GEARED = Object.freeze({ name: 'geared', health: 32, attack: 5, defense: 2, cards: { slash: 4, lunge: 1, cleave: 1, brace: 4, holdFast: 1, sidestep: 1, rend: 1, findGap: 1 } });

const MATCHUPS = [
  [STARTER, 'inner', ['boar']],
  [STARTER, 'inner', ['skeleton']],
  [STARTER, 'inner', ['wolf', 'wolf']],
  [STARTER, 'inner', ['skeleton', 'adder']],
  [GEARED, 'mid', ['bear']],
  [GEARED, 'mid', ['husk', 'skeleton']],
  [GEARED, 'mid', ['wolf', 'wolf', 'boar']],
  [GEARED, 'mid', ['hound']],
];

const arg = (name) => { const at = process.argv.indexOf(`--${name}`); return at > 0 ? process.argv[at + 1] ?? '' : null; };

/** The mean cost, turns and noise of every matchup played with `extra` cards added (`honed`: as honed). */
function play(extra, seeds, honed) {
  let cost = 0; let turns = 0; let noise = 0; let won = 0; let n = 0;
  for (const [base, tier, foes] of MATCHUPS) {
    const player = { ...base, cards: { ...base.cards } };
    for (const [id, k] of Object.entries(extra)) player.cards[id] = (player.cards[id] ?? 0) + k;
    if (honed) player.honed = Object.keys(extra);
    for (let s = 1; s <= seeds; s++) {
      const r = fight('planner', player, tier, foes, s * 7919);
      cost += r.outcome === 'won' ? r.lost : base.health + DEFEAT;
      turns += r.turns; noise += r.noise; won += r.outcome === 'won' ? 1 : 0; n += 1;
    }
  }
  return { cost: cost / n, turns: turns / n, noise: noise / n, won: (100 * won) / n };
}

function main() {
  const seeds = Number(arg('seeds') ?? 24);
  const only = arg('only')?.split(',').filter(Boolean) ?? null;
  const honed = process.argv.includes('--honed');
  const [part, parts] = (arg('part') ?? '1/1').split('/').map(Number);
  let ids = BATTLE_CARD_IDS.filter((id) => !isChargedCard(id) && (!only || only.includes(id)));
  ids = ids.filter((_, i) => i % parts === part - 1);
  const base = play({}, seeds, false);
  const rows = ids.map((id) => {
    const r = play({ [id]: COPIES }, seeds, honed);
    return { id, def: BATTLE_CARDS[id], worth: base.cost - r.cost, turns: base.turns - r.turns, noise: r.noise, won: r.won };
  });
  const rank = (d) => RARITIES.indexOf(d.rarity);
  rows.sort((a, b) => rank(a.def) - rank(b.def) || b.worth - a.worth);
  const pad = (s, k) => String(s).padEnd(k);
  const num = (v) => (v >= 0 ? '+' : '') + v.toFixed(1);
  console.log(`Everwake card lab · ${COPIES} copies${honed ? ', honed' : ''} · ${seeds} seeds × ${MATCHUPS.length} matchups · without: ${base.won.toFixed(0)}% won, ${base.cost.toFixed(1)} health a fight`);
  console.log(`${pad('rarity', 11)}${pad('card', 20)}${pad('cost', 5)}${pad('worth', 7)}${pad('turns', 7)}${pad('noise', 6)}won`);
  for (const r of rows) {
    console.log(`${pad(r.def.rarity, 11)}${pad(r.id, 20)}${pad(r.def.cost, 5)}${pad(num(r.worth), 7)}${pad(num(r.turns), 7)}${pad(r.noise.toFixed(1), 6)}${r.won.toFixed(0)}%`);
  }
}

main();
