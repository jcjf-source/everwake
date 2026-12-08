/**
 * Card lab: what is each card worth? Every gear card and technique is
 * added to a plain deck, two copies, and the same fights are played with
 * and without it by three bots (tools/sim/battleBots.mjs STYLES): an
 * attacker, a defender and a neutral one.
 *
 *   npm run sim:cards                    every card × 24 seeds a matchup
 *   npm run sim:cards -- --seeds 60
 *   npm run sim:cards -- --only cinder,stoneSign
 *   npm run sim:cards -- --honed         the honed forms
 *   npm run sim:cards -- --part 1/4      a quarter of the cards
 *   npm run sim:cards -- --threads 4     on 4 threads (default: every core up to 8; tools/sim/pool.mjs)
 *   npm run sim:cards -- --bots neutral  one style only (a third of the time)
 *
 * For each style, **worth** is the health the card saves a fight, against
 * the same deck without it in the same bot's hands (a defeat counts as all
 * your health and 8 more), and **turns** how much sooner the fight ends.
 * An attack card earns its keep in turns and in the attacker's worth, a
 * block card in the defender's; a card every style rates is strong, and
 * within a rarity a common that beats a rare on all three is mispriced.
 * **noise** is what the card adds to the Wake a fight (the neutral bot's,
 * or the first style asked for). A bot that sees one turn ahead
 * undervalues slow cards, so read a low score on a setup card with care.
 *
 * The fighters carry the expedition's starting kit (KIT) and the bots use
 * it when they must; what the items healed still counts as health lost,
 * so a card's worth is the damage it saves, and an item only changes it
 * by turning a defeat into a win. `--no-items`: they carry nothing.
 *
 * Node only. Repeatable.
 */
import { BATTLE_CARDS, BATTLE_CARD_IDS, RARITIES, isChargedCard } from '../../src/data/battleCards.js';
import { STYLES } from './battleBots.mjs';
import { runFights } from './pool.mjs';

const COPIES = 2;
const DEFEAT = 8;
/** The healing items each fighter carries into a fight: the starting kit's potion (rations are eaten on the road, not in a fight). */
const KIT = Object.freeze({ healingPotion: 1 });
/** Ring mail's rule (data/items.js): its Guard gives 1 more block. */
const RING_MAIL = Object.freeze({ guardPlus: 1 });

const STARTER = Object.freeze({ name: 'starter', health: 24, attack: 6, defense: 1, weapon: 'huntingKnife', pack: KIT, cards: { slash: 3, lunge: 1, brace: 3, sidestep: 1 } });
const GEARED = Object.freeze({ name: 'geared', health: 32, attack: 7, defense: 2, weapon: 'shortSword', rules: RING_MAIL, pack: KIT, cards: { slash: 3, lunge: 1, brace: 3, holdFast: 1, sidestep: 1, rend: 1, findGap: 1 } });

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

/** `--no-items`: the fighters carry nothing to heal with. */
const ITEMS = !process.argv.includes('--no-items');

const arg = (name) => { const at = process.argv.indexOf(`--${name}`); return at > 0 ? process.argv[at + 1] ?? '' : null; };

/** The fights of every matchup played by `bot` with `extra` cards added (`honed`: as honed): pool.mjs jobs. */
function jobsOf(bot, extra, seeds, honed) {
  return MATCHUPS.flatMap(([base, tier, foes]) => {
    const player = { ...base, cards: { ...base.cards }, pack: ITEMS ? base.pack : {} };
    for (const [id, k] of Object.entries(extra)) player.cards[id] = (player.cards[id] ?? 0) + k;
    if (honed) player.honed = Object.keys(extra);
    return Array.from({ length: seeds }, (_, i) => [bot, player, tier, foes, (i + 1) * 7919]);
  });
}

/** The mean cost, turns and noise of `jobs` (jobsOf), from their `results`. */
function summary(jobs, results) {
  let cost = 0; let turns = 0; let noise = 0; let won = 0;
  results.forEach((r, i) => {
    cost += r.outcome === 'won' ? r.lost + r.healed : jobs[i][1].health + DEFEAT; // items' healing still counts as damage taken
    turns += r.turns; noise += r.noise; won += r.outcome === 'won' ? 1 : 0;
  });
  const n = results.length;
  return { cost: cost / n, turns: turns / n, noise: noise / n, won: (100 * won) / n };
}

/** Every `[bot, extra]` set played at once, on every core: a summary for each, in order. */
async function playAll(sets, seeds, honed) {
  const jobs = sets.map(([bot, extra]) => jobsOf(bot, extra, seeds, honed));
  const results = await runFights(jobs.flat());
  let at = 0;
  return jobs.map((j) => summary(j, results.slice(at, (at += j.length))));
}

async function main() {
  const seeds = Number(arg('seeds') ?? 24);
  const only = arg('only')?.split(',').filter(Boolean) ?? null;
  const honed = process.argv.includes('--honed');
  const [part, parts] = (arg('part') ?? '1/1').split('/').map(Number);
  let ids = BATTLE_CARD_IDS.filter((id) => !isChargedCard(id) && (!only || only.includes(id)));
  ids = ids.filter((_, i) => i % parts === part - 1);
  const bots = (arg('bots')?.split(',').filter(Boolean) ?? Object.keys(STYLES));
  for (const b of bots) if (!STYLES[b]) throw new RangeError(`no style ${b}: ${Object.keys(STYLES).join(', ')}`);
  const lead = bots.includes('neutral') ? 'neutral' : bots[0];
  // (The plain decks are never honed: `honed` only changes the cards added.)
  const plain = await playAll(bots.map((b) => [b, {}]), seeds, false);
  const base = Object.fromEntries(bots.map((b, i) => [b, plain[i]]));
  const played = await playAll(ids.flatMap((id) => bots.map((b) => [b, { [id]: COPIES }])), seeds, honed);
  let at = 0;
  const rows = ids.map((id) => {
    const by = Object.fromEntries(bots.map((b) => {
      const r = played[at++];
      return [b, { worth: base[b].cost - r.cost, turns: base[b].turns - r.turns, noise: r.noise }];
    }));
    return { id, def: BATTLE_CARDS[id], by, mean: bots.reduce((n, b) => n + by[b].worth, 0) / bots.length };
  });
  const rank = (d) => RARITIES.indexOf(d.rarity);
  rows.sort((a, b) => rank(a.def) - rank(b.def) || b.mean - a.mean);
  const pad = (s, k) => String(s).padEnd(k);
  const num = (v) => (v >= 0 ? '+' : '') + v.toFixed(1);
  console.log(`Everwake card lab · ${COPIES} copies${honed ? ', honed' : ''} · ${seeds} seeds × ${MATCHUPS.length} matchups · worth and turns saved, by style`);
  console.log(`without: ${bots.map((b) => `${b} ${base[b].won.toFixed(0)}% won, ${base[b].cost.toFixed(1)} health and ${base[b].turns.toFixed(1)} turns a fight`).join(' · ')}`);
  console.log(`${pad('rarity', 11)}${pad('card', 20)}${pad('cost', 5)}${bots.map((b) => pad(b, 14)).join('')}${pad('mean', 7)}noise`);
  for (const r of rows) {
    const cells = bots.map((b) => pad(`${num(r.by[b].worth)} ${num(r.by[b].turns)}t`, 14)).join('');
    console.log(`${pad(r.def.rarity, 11)}${pad(r.id, 20)}${pad(r.def.cost, 5)}${cells}${pad(num(r.mean), 7)}${r.by[lead].noise.toFixed(1)}`);
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
