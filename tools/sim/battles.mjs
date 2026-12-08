/**
 * Battle lab: single fights, played many times by two bots, to see whether
 * reading the enemies' intents is worth anything.
 *
 *   npm run sim:battles                 every matchup × 200 seeds
 *   npm run sim:battles -- --seeds 50
 *   npm run sim:battles -- --styles     the attacker, neutral and defender bots instead
 *   npm run sim:battles -- --mastery    what mastered techniques are worth (see MASTERY_FOES)
 *   npm run sim:battles -- --gear       what rolled gear is worth (see GEAR_KITS), then step 4's rows (--riders)
 *   npm run sim:battles -- --riders     only step 4's rows: each weapon, rider, link and legendary, a bleedPlus
 *                                       kit, a Rend deck and the Kindled cards, against a plain kit (RIDER_ROWS)
 *
 * The bots:
 *  - **spam** plays the way a bored player does: the bar's Attack (on the
 *    weakest enemy), then every attack card it may play (the
 *    hardest-hitting first), then whatever else is in hand, until its two
 *    cards are played, then End turn. It never Guards and never looks at
 *    an intent.
 *  - **reader** tries every order of play its turn allows (the bar, two
 *    cards, the quick ones), lets the enemies answer, and keeps the line
 *    that trades best (damage dealt against health lost, health counting
 *    double). It sees one turn ahead and no further.
 *
 * The number to watch is the gap between them: if spam does as well as
 * reader, the fight has no decision in it.
 *
 * `--styles` plays the same matchups with the three styled bots
 * (attacker, neutral, defender): how a fight goes for someone who races,
 * someone who turtles and someone between. If one style wins everything
 * at no cost, the fights favour it.
 *
 * `--mastery` asks what mastery (systems/deck.js) is worth: a new wanderer's
 * deck with 0, 2, 4 and 8 mastered techniques in it, against guards and
 * the Stair-warden, played by the neutral bot. `plain` masters the common
 * techniques a first few expeditions offer; `chosen` is eight picked to
 * work together, rarer ones among them. Each is played plain and honed (a
 * mastered technique keeps its hone). The cost of a fight is the health
 * lost plus what its healing items gave back, as a share of starting
 * health (a fight lost counts as 150%).
 *
 * Fighters carry healing items (KIT and more for the later decks) and the
 * bots use them (tools/sim/battleBots.mjs); `items` is how many a fight
 * used. `--no-items`: they carry nothing, as before.
 *
 * Node only. Repeatable: battles are seeded and the bots have no
 * randomness of their own.
 */
import { fight, STYLES } from './battleBots.mjs';
import { canHone } from '../../src/data/battleCards.js';
import { itemDef } from '../../src/data/items.js';
import { rollGear } from '../../src/data/gearLoot.js';
import { GEAR_AFFIXES, GEAR_AFFIX_IDS, ONCE_RULES } from '../../src/data/gearAffixes.js';
import { LEGENDARY_IDS } from '../../src/data/items.js';
import { PLAYER_BASE } from '../../src/entities/player.js';
import { MAX_RULE } from '../../src/systems/battle.js';
import { hashInts } from '../../src/core/rng.js';

/** What each fighter carries to heal with (`--no-items`: nothing). The starter's is the expedition's starting kit. */
/** What of the starting kit comes into a fight: the potion (rations are eaten on the road; systems/battle.js battlePackFor). */
const KIT = Object.freeze({ healingPotion: 1 });

/** A new wanderer: knife and jerkin, nothing learned. */
const STARTER = Object.freeze({
  name: 'starter', health: 24, attack: 6, defense: 1, weapon: 'huntingKnife', pack: KIT,
  cards: { slash: 3, lunge: 1, brace: 3, sidestep: 1 },
});
/** A few sites into a run: the same gear and four techniques. */
const SEASONED = Object.freeze({
  name: 'seasoned', health: 24, attack: 6, defense: 1, weapon: 'huntingKnife', pack: KIT,
  cards: { slash: 3, lunge: 1, brace: 3, sidestep: 1, rend: 1, findGap: 1, steadyBreath: 1, riposte: 1 },
});
/** Mid Wilds: sword and mail, two levels of Survivor, six techniques. */
const GEARED = Object.freeze({
  name: 'geared', health: 32, attack: 7, defense: 2, weapon: 'shortSword', pack: { healingPotion: 2 },
  cards: { slash: 3, lunge: 1, brace: 3, holdFast: 1, sidestep: 1, rend: 1, findGap: 1, steadyBreath: 1, riposte: 1, hamstring: 1, twistBlade: 1 },
});

/** Deep Frontier: a deck someone has built, with spells, reach and a few rares, some of it honed. */
const BUILT = Object.freeze({
  name: 'built', health: 36, attack: 7, defense: 2, weapon: 'shortSword', honed: ['slash', 'brace', 'cinder'], pack: { healingPotion: 3 },
  cards: {
    slash: 3, lunge: 1, brace: 3, holdFast: 1, sidestep: 1,
    rend: 1, findGap: 1, cinder: 2, stoneSign: 1, longReach: 1, guardBreak: 1, hollowLight: 1, siphon: 1, setTheEdge: 1, plantFeet: 1,
  },
});

/** Everything permanent and nothing built this run: every level of Survivor, good gear, and only the gear's cards. */
const UPGRADED = Object.freeze({
  name: 'upgraded', health: 40, attack: 7, defense: 2, weapon: 'shortSword', pack: { healingPotion: 3 },
  cards: { slash: 3, lunge: 1, brace: 3, holdFast: 1, sidestep: 1 },
});

/** The geared wanderer with Follow-up techniques in place of the others: the bar's Attack sets them up. */
const CHAINED = Object.freeze({
  name: 'chained', health: 32, attack: 7, defense: 2, weapon: 'shortSword', pack: { healingPotion: 2 },
  cards: { slash: 3, lunge: 1, brace: 3, holdFast: 1, sidestep: 1, pressOn: 1, momentum: 1, flowingCut: 1, stepBack: 1, echo: 1, killingRhythm: 1 },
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
  // Follow-up cards (their numbers are set against the free Attack): read against the geared rows above.
  [CHAINED, 'mid', ['bear']],
  [CHAINED, 'mid', ['wolf', 'wolf', 'boar']],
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

/** The techniques mastered, in the order they would be: the first n of a line are a deck's. */
const MASTERY_LINES = Object.freeze({
  // What the first few expeditions have to offer: common techniques of the Inner Wilds.
  plain: Object.freeze(['rend', 'findGap', 'pressOn', 'steadyBreath', 'riposte', 'guardBreak', 'cinder', 'stoneSign']),
  // Eight picked to work together, some of them rare: bleed and its payoff, Might, Ward, reach, and healing.
  chosen: Object.freeze(['rend', 'twistBlade', 'pressOn', 'setTheEdge', 'stoneSign', 'siphon', 'longReach', 'deepBreath']),
});
/**
 * The decks of the mastery table: `[label, line, how many of it, honed?]`. A mastered technique keeps its hone
 * once it is honed (systems/deck.js), so each count is played plain and honed: the honed decks are what a
 * wanderer who has spent hones on their masteries sets out with.
 */
const MASTERY_DECKS = Object.freeze([
  ['none', 'plain', 0], ['2', 'plain', 2], ['2 honed', 'plain', 2, true], ['4', 'plain', 4], ['4 honed', 'plain', 4, true],
  ['8', 'plain', 8], ['8 honed', 'plain', 8, true], ['chosen 8', 'chosen', 8], ['chosen 8 honed', 'chosen', 8, true],
]);
/** What they fight: `[tier, foes]`. */
const MASTERY_FOES = Object.freeze([
  ['inner', ['wolf:guard']], ['inner', ['skeleton:guard']], ['inner', ['crows:guard']], ['inner', ['bear:guard']],
  ['mid', ['wolf', 'wolf']], ['mid', ['bear']], ['mid', ['skeleton:guard']], ['mid', ['bear:guard']],
  ['deep', ['skeleton:guard']], ['deep', ['stairWarden']],
]);

/** `--mastery`: a new wanderer with more and more mastered, against the same fights. */
function masteryTable(seeds, items) {
  const pad = (s, n) => String(s).padEnd(n);
  console.log(`Everwake battle lab · mastery · ${seeds} seeds a fight · the neutral bot · a new wanderer (24 health, knife and jerkin) with techniques mastered`);
  console.log('each cell: fights won, then what a fight cost (health lost plus healing used, as a share of starting health; a loss counts 150%)');
  console.log(`${pad('enemies', 24)}${MASTERY_DECKS.map(([label]) => pad(label, 16)).join('')}`);
  const totals = MASTERY_DECKS.map(() => 0);
  for (const [tier, foes] of MASTERY_FOES) {
    const cells = MASTERY_DECKS.map(([, line, n, honed = false], i) => {
      const cards = { ...STARTER.cards };
      const mastered = MASTERY_LINES[line].slice(0, n);
      for (const id of mastered) cards[id] = (cards[id] ?? 0) + 1;
      const player = { ...STARTER, cards, honed: honed ? mastered.filter((id) => canHone(id)) : [], pack: items ? STARTER.pack : {} };
      const runs = [];
      for (let s = 1; s <= seeds; s++) runs.push(fight('neutral', player, tier, foes, s * 7919));
      const won = runs.filter((r) => r.outcome === 'won').length;
      const cost = runs.reduce((sum, r) => sum + (r.outcome === 'won' ? (r.lost + r.healed) / player.health : 1.5), 0) / runs.length;
      totals[i] += cost;
      return pad(`${String(Math.round((100 * won) / runs.length)).padStart(3)}%  ${String(Math.round(100 * cost)).padStart(3)}%`, 16);
    });
    console.log(`${pad(`${foes.join('+')} (${tier})`, 24)}${cells.join('')}`);
  }
  console.log(`${pad('mean cost', 24)}${totals.map((t) => pad(`      ${String(Math.round((100 * t) / MASTERY_FOES.length)).padStart(3)}%`, 16)).join('')}`);
}

/**
 * `--gear`: a new wanderer (24 health, nothing learned) in different gear, against the mastery fights. Each
 * kit is `[label, (seed) => [weapon, armor]]`: the starting kit, the plain sword and mail the tables used to give,
 * then a weapon and an armor rolled for each tier (data/gearLoot.js), a new pair each seed, and a champion's
 * pair (deep, at least two affixes each). The deck is the two bases' cards, and the gear's rules apply.
 * `… +2`: the same tier's weapon and armor, and an off-hand piece and a charm rolled for it too.
 */
const GEAR_KITS = Object.freeze([
  ['kit', () => ['huntingKnife', 'paddedJerkin']],
  ['sword+mail', () => ['shortSword', 'ringMail']],
  ...['inner', 'mid', 'deep'].map((tier) => [tier, (s) => [rollGear(hashInts(s, 1, 41), tier, { slot: 'weapon' }), rollGear(hashInts(s, 2, 41), tier, { slot: 'armor' })]]),
  ['champion', (s) => [rollGear(hashInts(s, 1, 43), 'deep', { slot: 'weapon', atLeast: 2 }), rollGear(hashInts(s, 2, 43), 'deep', { slot: 'armor', atLeast: 2 })]],
  ...['inner', 'mid', 'deep'].map((tier) => [`${tier} +2`, (s) => [
    rollGear(hashInts(s, 1, 41), tier, { slot: 'weapon' }), rollGear(hashInts(s, 2, 41), tier, { slot: 'armor' }),
    rollGear(hashInts(s, 3, 41), tier, { slot: 'offhand' }), rollGear(hashInts(s, 4, 41), tier, { slot: 'charm' }),
  ]]),
]);

/** The lab's wanderer wearing `pieces` (item ids): stats, the bases' cards, the rules the gear sets and the weapon in hand. */
function wearing(pieces, items) {
  const defs = pieces.map(itemDef);
  const cards = {};
  const rules = {};
  for (const d of defs) {
    for (const [id, n] of Object.entries(d.battleCards ?? {})) cards[id] = (cards[id] ?? 0) + n;
    // (A rider's, link's or legendary's rule counts once: its highest, as systems/inventory.js gearRule.)
    for (const [k, n] of Object.entries(d.rules ?? {})) rules[k] = Math.min(MAX_RULE, ONCE_RULES.includes(k) ? Math.max(rules[k] ?? 0, n) : (rules[k] ?? 0) + n);
  }
  return {
    ...STARTER, cards, rules, pack: items ? STARTER.pack : {}, weapon: defs.find((d) => d.kind === 'weapon')?.id ?? null,
    attack: PLAYER_BASE.attack + defs.reduce((n, d) => n + (d.attack ?? 0), 0),
    defense: PLAYER_BASE.defense + defs.reduce((n, d) => n + (d.defense ?? 0), 0),
  };
}

function gearTable(seeds, items) {
  const pad = (s, n) => String(s).padEnd(n);
  console.log(`Everwake battle lab · gear · ${seeds} seeds a fight · the neutral bot · a new wanderer (24 health, nothing learned) in a weapon and an armor (+2: an off-hand piece and a charm too)`);
  console.log('each cell: fights won, then what a fight cost (health lost plus healing used, as a share of starting health; a loss counts 150%)');
  console.log(`${pad('enemies', 24)}${GEAR_KITS.map(([label]) => pad(label, 14)).join('')}`);
  const totals = GEAR_KITS.map(() => 0);
  for (const [tier, foes] of MASTERY_FOES) {
    const cells = GEAR_KITS.map(([, kit], i) => {
      const runs = [];
      for (let s = 1; s <= seeds; s++) {
        const player = wearing(kit(s), items);
        const r = fight('neutral', player, tier, foes, s * 7919);
        runs.push({ ...r, cost: r.outcome === 'won' ? (r.lost + r.healed) / player.health : 1.5 });
      }
      const won = runs.filter((r) => r.outcome === 'won').length;
      const cost = runs.reduce((sum, r) => sum + r.cost, 0) / runs.length;
      totals[i] += cost;
      return pad(`${String(Math.round((100 * won) / runs.length)).padStart(3)}% ${String(Math.round(100 * cost)).padStart(4)}%`, 14);
    });
    console.log(`${pad(`${foes.join('+')} (${tier})`, 24)}${cells.join('')}`);
  }
  console.log(`${pad('mean cost', 24)}${totals.map((t) => pad(`     ${String(Math.round((100 * t) / MASTERY_FOES.length)).padStart(4)}%`, 14)).join('')}`);
  // What the rolled kits are, on average: attack, defense, and how many rule points.
  const sample = (kit) => Array.from({ length: seeds }, (_, i) => wearing(kit(i + 1), items));
  const avg = (list, f) => (list.reduce((n, p) => n + f(p), 0) / list.length).toFixed(1);
  console.log(`${pad('attack · defense · rules', 24)}${GEAR_KITS.map(([, kit]) => { const l = sample(kit); return pad(`${avg(l, (p) => p.attack)} ${avg(l, (p) => p.defense)} ${avg(l, (p) => Object.values(p.rules).reduce((a, b) => a + b, 0))}`, 14); }).join('')}`);
}

/**
 * Step 4's rows (`--riders`): a wanderer in plain sword, mail, buckler and iron ring (`plain`), then that kit
 * with one piece changed. Each row's `cut` is the plain kit's mean cost less its own, in points: what the
 * change buys (the band: a rider 2–6, a link 3–8, a legendary 6–15). A link is measured against the same
 * piece with its rider alone. `weapon:` rows put each weapon in the sword's place (its cards, its Attack
 * and its Skill); `bleedPlus` kit and `rend deck` are the plain kit with two levels of Serrated, and with
 * three Rends; `kindled X` puts two of a Kindled card in the deck against `base X`, two of its base card.
 */
const PLAIN_KIT = Object.freeze(['shortSword', 'ringMail', 'buckler', 'ironRing']);
const SLOT_AT = Object.freeze({ weapon: 0, armor: 1, offhand: 2, charm: 3 });
/** The plain kit with the piece in `slot` changed to `id`. */
const swapped = (slot, id) => PLAIN_KIT.map((p, i) => (i === SLOT_AT[slot] ? id : p));
/** A base piece of `slot` with affix ids added, as an item id. */
const withAffixes = (slot, ...ids) => [PLAIN_KIT[SLOT_AT[slot]], ...ids].join('+');
/** Each link's measuring rider (one that fits the same slot and changes the least about the link's own play). */
const LINK_RIDER = Object.freeze({ vigil: 'hallowed', opening: 'bright', embers: 'bright', reckoning: 'bright' });
const KINDLED_BASE = Object.freeze({ kindledRend: 'rend', kindledBulwark: 'bulwark', kindledCinder: 'cinder' });
const RIDER_ROWS = Object.freeze([
  ['plain', { pieces: PLAIN_KIT }],
  ...['huntingKnife', 'hatchet', 'spear', 'ashStaff'].map((w) => [`weapon: ${w}`, { pieces: swapped('weapon', w) }]),
  ...GEAR_AFFIX_IDS.filter((id) => GEAR_AFFIXES[id].kind === 'rider').map((id) => [`rider: ${id}`, { pieces: swapped(GEAR_AFFIXES[id].slots[0], withAffixes(GEAR_AFFIXES[id].slots[0], id)), kind: 'rider' }]),
  ...GEAR_AFFIX_IDS.filter((id) => GEAR_AFFIXES[id].kind === 'link').flatMap((id) => {
    const slot = GEAR_AFFIXES[id].slots[0];
    const rider = LINK_RIDER[id];
    return [
      [`  (${rider} on ${slot})`, { pieces: swapped(slot, withAffixes(slot, rider)) }],
      [`link: ${id}`, { pieces: swapped(slot, withAffixes(slot, rider, id)), kind: 'link', against: `  (${rider} on ${slot})` }],
    ];
  }),
  ...LEGENDARY_IDS.map((id) => [`legendary: ${id}`, { pieces: swapped(itemDef(id).kind, id), kind: 'legendary' }]),
  ['rend deck', { pieces: PLAIN_KIT, cards: { rend: 3 } }],
  ['bleedPlus kit', { pieces: swapped('weapon', 'shortSword+serrated:2'), cards: { rend: 3 }, against: 'rend deck' }],
  ...Object.entries(KINDLED_BASE).flatMap(([k, base]) => [
    [`base ${base}`, { pieces: PLAIN_KIT, cards: { [base]: 2 } }],
    [`kindled ${k}`, { pieces: PLAIN_KIT, cards: { [k]: 2 }, kind: 'kindled', against: `base ${base}` }],
  ]),
]);
const BANDS = Object.freeze({ rider: [2, 6], link: [3, 8], legendary: [6, 15] });
/**
 * The bot for step 4's rows: the plain reader (health counts double), not the neutral style. The neutral style
 * prices its own health at 1.3 and races: an Attack rider (Rending, Heavy, the opening) led it into trading blows
 * with bears, so pure bonuses measured as harmful (Rending −2 points, the opening −5); the reader rates them as gains.
 */
const RIDER_BOT = 'reader';

/** `--riders`: step 4's rows, played by RIDER_BOT against the mastery fights. */
function riderTable(seeds, items) {
  const pad = (s, n) => String(s).padEnd(n);
  console.log(`Everwake battle lab · riders, links, legendaries · ${seeds} seeds a fight · the ${RIDER_BOT} bot · a new wanderer (24 health) in ${PLAIN_KIT.join(', ')}, one piece changed`);
  console.log('cost: health lost plus healing used, as a share of starting health (a loss counts 150%), the mean over the mastery fights; cut: what the row saves against the plain kit (a link: against its rider alone; kindled: against two of its base), in points');
  console.log(`${pad('row', 32)}${pad('won', 7)}${pad('cost', 8)}${pad('cut', 8)}${pad('band', 9)}skill/turn  guard/turn  kept/turn  energy left  kindled/fight`);
  const costs = {};
  for (const [label, row] of RIDER_ROWS) {
    let cost = 0; let won = 0; let n = 0;
    const bar = { skill: 0, guard: 0, kept: 0, ends: 0, energyLeft: 0, kindled: 0, fights: 0 };
    for (const [tier, foes] of MASTERY_FOES) {
      for (let s = 1; s <= seeds; s++) {
        const player = wearing(row.pieces, items);
        if (row.cards) for (const [id, k] of Object.entries(row.cards)) player.cards[id] = (player.cards[id] ?? 0) + k;
        const r = fight(RIDER_BOT, player, tier, foes, s * 7919);
        cost += r.outcome === 'won' ? (r.lost + r.healed) / player.health : 1.5;
        won += r.outcome === 'won' ? 1 : 0;
        n += 1;
        for (const k of ['skill', 'guard', 'kept', 'ends', 'energyLeft', 'kindled']) bar[k] += r.bar[k];
        bar.fights += 1;
      }
    }
    costs[label] = (100 * cost) / n;
    const against = row.against ?? 'plain';
    const cut = label === 'plain' || label.startsWith('  (') ? null : costs[against] - costs[label];
    // A Kindled card's worth against its base's, both against the plain deck (the band: 1 to 1.6 times).
    const ratio = row.kind === 'kindled' ? (costs.plain - costs[label]) / (costs.plain - costs[against]) : null;
    const band = BANDS[row.kind];
    const ok = band && cut !== null ? (cut >= band[0] && cut <= band[1] ? 'ok' : cut < band[0] ? 'LOW' : 'HIGH') : '';
    const per = (k) => (bar.ends ? bar[k] / bar.ends : 0).toFixed(2);
    console.log(`${pad(label, 32)}${pad(`${Math.round((100 * won) / n)}%`, 7)}${pad(`${costs[label].toFixed(1)}%`, 8)}${pad(cut === null ? '' : `${cut >= 0 ? '+' : ''}${cut.toFixed(1)}`, 8)}${pad(band ? `${band[0]}–${band[1]} ${ok}` : '', 9)}${pad(per('skill'), 12)}${pad(per('guard'), 12)}${pad(per('kept'), 11)}${pad((bar.ends ? bar.energyLeft / bar.ends : 0).toFixed(2), 13)}${(bar.kindled / bar.fights).toFixed(2)}${ratio === null ? '' : `   worth ×${ratio.toFixed(2)} its base (1–1.6)`}`);
  }
}

function main() {
  const at = process.argv.indexOf('--seeds');
  const seeds = at > 0 ? Number(process.argv[at + 1]) : 200;
  if (process.argv.includes('--mastery')) { masteryTable(at > 0 ? seeds : 60, !process.argv.includes('--no-items')); return; }
  if (process.argv.includes('--riders')) { riderTable(at > 0 ? seeds : 30, !process.argv.includes('--no-items')); return; }
  if (process.argv.includes('--gear')) {
    gearTable(at > 0 ? seeds : 60, !process.argv.includes('--no-items'));
    console.log('');
    riderTable(at > 0 ? seeds : 30, !process.argv.includes('--no-items'));
    return;
  }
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
      const sum = (k) => runs.reduce((n, r) => n + r.bar[k], 0);
      const ends = sum('ends') || 1;
      row[bot] = {
        won: (100 * won.length) / runs.length, lost: mean((r) => r.lost), turns: mean((r) => r.turns), items: runs.reduce((n, r) => n + usedOf(r), 0) / runs.length,
        // A turn's worth: Skill presses, Guards, cards kept, and the energy left at End turn.
        skill: sum('skill') / ends, guard: sum('guard') / ends, kept: sum('kept') / ends, left: sum('energyLeft') / ends,
      };
    }
    const cell = (x) => `${x.won.toFixed(0).padStart(4)}% ${num(x.lost)} ${num(x.turns)} ${x.items.toFixed(2).padStart(5)}`;
    if (styles) {
      console.log(`${pad(player.name, 9)}${pad(`${foes.join('+')} (${tier})`, 26)}${bots.map((b) => pad(`${' '.repeat(b.length - 2)}${cell(row[b])}`, 34)).join('')}| neutral skill a turn ${row.neutral.skill.toFixed(2)}`);
      continue;
    }
    const gap = row.spam.lost - row.reader.lost;
    const r = row.reader;
    console.log(`${pad(player.name, 9)}${pad(`${foes.join('+')} (${tier})`, 26)}${pad(`     ${cell(row.spam)}`, 32)}${pad(`       ${cell(row.reader)}`, 34)}${pad(Number.isNaN(gap) ? '   —' : num(gap), 7)}| reader a turn: skill ${r.skill.toFixed(2)} guard ${r.guard.toFixed(2)} kept ${r.kept.toFixed(2)} energy left ${r.left.toFixed(2)}`);
  }
}

main();
