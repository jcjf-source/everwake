/**
 * Battle lab: single fights, played many times by two bots, to see whether
 * reading the enemies' intents is worth anything.
 *
 *   npm run sim:battles                 every matchup × 200 seeds
 *   npm run sim:battles -- --seeds 50
 *   npm run sim:battles -- --styles     the attacker, neutral and defender bots instead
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
 * `--styles` plays the same matchups with the three styled bots
 * (attacker, neutral, defender): how a fight goes for someone who races,
 * someone who turtles and someone between. If one style wins everything
 * at no cost, the fights favour it.
 *
 * Fighters carry healing items (KIT and more for the later decks) and the
 * bots use them (tools/sim/battleBots.mjs); `items` is how many a fight
 * used. `--no-items`: they carry nothing, as before.
 *
 * Node only. Repeatable: battles are seeded and the bots have no
 * randomness of their own.
 */
import { fight, STYLES } from './battleBots.mjs';

/** What each fighter carries to heal with (`--no-items`: nothing). The starter's is the expedition's starting kit. */
const KIT = Object.freeze({ rations: 2, healingPotion: 1 });

/** A new wanderer: knife and jerkin, nothing learned. */
const STARTER = Object.freeze({
  name: 'starter', health: 24, attack: 4, defense: 1, pack: KIT,
  cards: { slash: 4, lunge: 1, brace: 4, sidestep: 1 },
});
/** A few sites into a run: the same gear and four techniques, and some herbs found. */
const SEASONED = Object.freeze({
  name: 'seasoned', health: 24, attack: 4, defense: 1, pack: { ...KIT, herbs: 1 },
  cards: { slash: 4, lunge: 1, brace: 4, sidestep: 1, rend: 1, findGap: 1, steadyBreath: 1, riposte: 1 },
});
/** Mid Wilds: sword and mail, two levels of Survivor, six techniques. */
const GEARED = Object.freeze({
  name: 'geared', health: 32, attack: 5, defense: 2, pack: { rations: 2, healingPotion: 2, herbs: 2 },
  cards: { slash: 4, lunge: 1, cleave: 1, brace: 4, holdFast: 1, sidestep: 1, rend: 1, findGap: 1, steadyBreath: 1, riposte: 1, hamstring: 1, twistBlade: 1 },
});

/** Deep Frontier: a deck someone has built, with spells, reach and a few rares, some of it honed. */
const BUILT = Object.freeze({
  name: 'built', health: 36, attack: 5, defense: 2, honed: ['slash', 'brace', 'cinder'], pack: { rations: 2, healingPotion: 3, herbs: 2 },
  cards: {
    slash: 4, lunge: 1, cleave: 1, brace: 4, holdFast: 1, sidestep: 1,
    rend: 1, findGap: 1, cinder: 2, stoneSign: 1, longReach: 1, guardBreak: 1, hollowLight: 1, siphon: 1, setTheEdge: 1, plantFeet: 1,
  },
});

/** Everything permanent and nothing built this run: every level of Survivor, good gear, and only the gear's cards. */
const UPGRADED = Object.freeze({
  name: 'upgraded', health: 40, attack: 5, defense: 2, pack: { rations: 2, healingPotion: 3, herbs: 2 },
  cards: { slash: 4, lunge: 1, cleave: 1, brace: 4, holdFast: 1, sidestep: 1 },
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
  // Elites (data/elites.js): each affix should cost one way of playing more than another.
  [SEASONED, 'inner', ['wolf!enraged']],
  [SEASONED, 'inner', ['skeleton!vengeful']],
  [SEASONED, 'inner', ['boar!warded']],
  [GEARED, 'mid', ['bear!enraged']],
  [GEARED, 'mid', ['husk!warded']],
  [GEARED, 'mid', ['wolf!vengeful', 'wolf']],
  [GEARED, 'mid', ['skeleton!wakeful']],
  [GEARED, 'mid', ['wolf!rallying', 'wolf:half', 'wolf:half']],
  [GEARED, 'mid', ['skeleton!rallying', 'skeleton:half', 'skeleton:half']],
  // Champions: twice the health and two affixes.
  [GEARED, 'mid', ['wolf!enraged!warded']],
  [GEARED, 'mid', ['skeleton!vengeful!wakeful']],
  [GEARED, 'mid', ['bear!enraged!vengeful']],
  [GEARED, 'mid', ['adder!hushed!rallying', 'adder:half', 'adder:half']],
  // …and against a deck built for them: a few rares, spells for what answers, a blow with reach.
  [BUILT, 'deep', ['skeleton!vengeful!wakeful']],
  [BUILT, 'deep', ['bear!enraged!vengeful']],
  [BUILT, 'deep', ['bear!warded!wakeful']],
  [BUILT, 'deep', ['wolf!enraged!rallying', 'wolf:half', 'wolf:half']],
  // Site guards (data/guards.js): stronger than the roaming ones of their kind, and fought by choice. Near home they
  // should cost a new wanderer something real, and a bear that holds a cave should be out of reach.
  [STARTER, 'inner', ['wolf:guard']],
  [STARTER, 'inner', ['skeleton:guard']],
  [STARTER, 'inner', ['crows:guard']],
  [STARTER, 'inner', ['bear:guard']],
  [STARTER, 'mid', ['skeleton:guard']],
  [GEARED, 'mid', ['skeleton:guard']],
  [GEARED, 'mid', ['bear:guard']],
  [GEARED, 'deep', ['skeleton:guard']],
  [BUILT, 'deep', ['skeleton:guard']],
  [BUILT, 'deep', ['husk:guard!warded']],
  [BUILT, 'deep', ['bear:guard']],
  // The Stair-warden (data/enemies.js): a guardian keeps its own numbers, and gains attack with the Wake's band.
  // Neither a new wanderer nor upgrades alone should beat it; a built deck should, and less surely the later it comes.
  [STARTER, 'deep', ['stairWarden']],
  [UPGRADED, 'deep', ['stairWarden']],
  [GEARED, 'deep', ['stairWarden']],
  [BUILT, 'deep', ['stairWarden']],
  [BUILT, 'deep', ['stairWarden:band2']],
  [BUILT, 'deep', ['stairWarden:band4']],
];

function main() {
  const at = process.argv.indexOf('--seeds');
  const seeds = at > 0 ? Number(process.argv[at + 1]) : 200;
  const styles = process.argv.includes('--styles');
  const items = !process.argv.includes('--no-items');
  const bots = styles ? Object.keys(STYLES) : ['spam', 'reader'];
  const pad = (s, n) => String(s).padEnd(n);
  const num = (n) => n.toFixed(1).padStart(5);
  console.log(`Everwake battle lab · ${seeds} seeds a matchup · health lost is of the fights won, net of healing${items ? ' · items: healing items used a fight' : ' · no healing items'}`);
  console.log(styles
    ? `${pad('player', 9)}${pad('enemies', 26)}${bots.map((b) => pad(`${b}: won  lost turns items`, 34)).join('')}`
    : `${pad('player', 9)}${pad('enemies', 26)}${pad('spam: won  lost turns items', 32)}${pad('reader: won  lost turns items', 34)}gap`);
  for (const [base, tier, foes] of MATCHUPS) {
    const player = items ? base : { ...base, pack: {} };
    const row = {};
    for (const bot of bots) {
      const runs = [];
      for (let s = 1; s <= seeds; s++) runs.push(fight(bot, player, tier, foes, s * 7919));
      const won = runs.filter((r) => r.outcome === 'won');
      const mean = (f) => (won.length ? won.reduce((n, r) => n + f(r), 0) / won.length : NaN);
      const usedOf = (r) => Object.values(r.used).reduce((n, k) => n + k, 0);
      row[bot] = { won: (100 * won.length) / runs.length, lost: mean((r) => r.lost), turns: mean((r) => r.turns), items: runs.reduce((n, r) => n + usedOf(r), 0) / runs.length };
    }
    const cell = (x) => `${x.won.toFixed(0).padStart(4)}% ${num(x.lost)} ${num(x.turns)} ${x.items.toFixed(2).padStart(5)}`;
    if (styles) {
      console.log(`${pad(player.name, 9)}${pad(`${foes.join('+')} (${tier})`, 26)}${bots.map((b) => pad(`${' '.repeat(b.length - 2)}${cell(row[b])}`, 34)).join('')}`);
      continue;
    }
    const gap = row.spam.lost - row.reader.lost;
    console.log(`${pad(player.name, 9)}${pad(`${foes.join('+')} (${tier})`, 26)}${pad(`     ${cell(row.spam)}`, 32)}${pad(`       ${cell(row.reader)}`, 34)}${Number.isNaN(gap) ? '   —' : num(gap)}`);
  }
}

main();
