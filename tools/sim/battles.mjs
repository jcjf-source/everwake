/**
 * Battle lab: single fights, played many times by two bots, to see whether
 * reading the enemies' intents is worth anything.
 *
 *   npm run sim:battles                 every matchup × 200 seeds
 *   npm run sim:battles -- --seeds 50
 *   npm run sim:battles -- --styles     the attacker, neutral and defender bots instead
 *   npm run sim:battles -- --mastery    what mastered techniques are worth (see MASTERY_FOES)
 *   npm run sim:battles -- --keepers    the keepers of the stair's seals against decks built round one kind of harm
 *                                       (see KEEPER_DECKS), by the neutral bot; --bot reader for another
 *   npm run sim:battles -- --wilds      the countries' beasts, packs and lords against the decks met where they live
 *                                       (see WILDS_ROWS), by the reader; --bot neutral for another; --only lords for one part
 *                                       (beasts, packs, lords); --decks built,playtest for those decks in every row
 *   npm run sim:battles -- --words      the threat word (systems/threat.js) against what each fight really costs; --all
 *                                       for every fight; --no-build for the word without the build; --save f / --load f to keep
 *                                       the fights' costs and refit the word against them without playing them again
 *   npm run sim:battles -- --gear       what rolled gear is worth (see GEAR_KITS), then step 4's rows (--riders)
 *   npm run sim:battles -- --riders     only step 4's rows: each weapon, rider, link and legendary (and the pieces the
 *                                       wonders leave, the fight songs and their verses: SONG_ROWS), a bleedPlus
 *                                       kit, a Rend deck, the Kindled cards against their bases, and combinations
 *                                       (RIDER_ROWS, COMBO_ROWS), with a standard error on each cut; 100 seeds
 *                                       unless --seeds; --bot neutral to play them with another bot; --adaptive
 *                                       to stop each row once its verdict is clear (a third less time;
 *                                       --seeds is then the most a row plays)
 *   npm run sim:battles -- --ab A B     two kits (comma-separated item ids) in the same fights, and B's cut ± its error
 *   npm run sim:battles -- --threads 4  on 4 threads (default: every core up to 8; tools/sim/pool.mjs). The tables are the
 *                                       same on any number: each fight is seeded, and its result goes back in its place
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
import { readFileSync, writeFileSync } from 'node:fs';
import { runFights } from './pool.mjs';
import { canHone } from '../../src/data/battleCards.js';
import { itemDef } from '../../src/data/items.js';
import { rollGear } from '../../src/data/gearLoot.js';
import { GEAR_AFFIXES, GEAR_AFFIX_IDS, ONCE_RULES } from '../../src/data/gearAffixes.js';
import { ITEMS, LEGENDARY_IDS } from '../../src/data/items.js';
import { WILDSONGS } from '../../src/data/wildsongs.js';
import { PLAYER_BASE } from '../../src/entities/player.js';
import { MAX_RULE } from '../../src/systems/battle.js';
import { hashInts } from '../../src/core/rng.js';
import { COUNTRIES } from '../../src/data/countries.js';
import { PACKS } from '../../src/data/encounters.js';
import { THREATS, packScore, threatWord } from '../../src/systems/threat.js';
import { STYLES, start } from './battleBots.mjs';

/** What each fighter carries to heal with (`--no-items`: nothing). The starter's is the expedition's starting kit. */
/** What of the starting kit comes into a fight: the potion (rations are eaten on the road; systems/battle.js battlePackFor). */
const KIT = Object.freeze({ healingPotion: 1 });
/** Ring mail's rule (data/items.js): its Guard gives 1 more block. */
const RING_MAIL = Object.freeze({ guardPlus: 1 });

/** A new wanderer: knife and jerkin, nothing learned. */
const STARTER = Object.freeze({
  name: 'starter', health: 24, attack: 6, defense: 1, weapon: 'huntingKnife', pack: KIT,
  cards: { slash: 3, lunge: 1, brace: 3, dodge: 1 },
});
/** A few sites into a run: the same gear and four techniques. */
const SEASONED = Object.freeze({
  name: 'seasoned', health: 24, attack: 6, defense: 1, weapon: 'huntingKnife', pack: KIT,
  cards: { slash: 3, lunge: 1, brace: 3, dodge: 1, rend: 1, findGap: 1, steadyBreath: 1, riposte: 1 },
});
/** Mid Wilds: sword and mail, two levels of Survivor, six techniques. */
const GEARED = Object.freeze({
  name: 'geared', health: 32, attack: 7, defense: 2, weapon: 'shortSword', rules: RING_MAIL, pack: { healingPotion: 2 },
  cards: { slash: 3, lunge: 1, brace: 3, holdFast: 1, dodge: 1, rend: 1, findGap: 1, steadyBreath: 1, riposte: 1, hamstring: 1, twistBlade: 1 },
});

/** Deep Frontier: a deck someone has built, with spells, reach and a few rares, some of it honed. */
const BUILT = Object.freeze({
  name: 'built', health: 36, attack: 7, defense: 2, weapon: 'shortSword', rules: RING_MAIL, honed: ['slash', 'brace', 'cinder'], pack: { healingPotion: 3 },
  cards: {
    slash: 3, lunge: 1, brace: 3, holdFast: 1, dodge: 1,
    rend: 1, findGap: 1, cinder: 2, stoneSign: 1, longReach: 1, guardBreak: 1, hollowLight: 1, siphon: 1, setTheEdge: 1, plantFeet: 1,
  },
});

/**
 * The built deck as it comes to the stair now: two keepers of its seals beaten on the way (data/enemies.js
 * `keeper`), so two epic techniques and two champion's pieces of gear the richer (here +1 attack and +1 armour).
 */
const SEALED = Object.freeze({
  ...BUILT, name: 'sealed', attack: BUILT.attack + 1, defense: BUILT.defense + 1,
  cards: { ...BUILT.cards, killingRhythm: 1, hollowOut: 1 },
});

/** Everything permanent and nothing built this run: every level of Survivor, good gear, and only the gear's cards. */
const UPGRADED = Object.freeze({
  name: 'upgraded', health: 40, attack: 7, defense: 2, weapon: 'shortSword', rules: RING_MAIL, pack: { healingPotion: 3 },
  cards: { slash: 3, lunge: 1, brace: 3, holdFast: 1, dodge: 1 },
});

/** The geared wanderer with Follow-up techniques in place of the others: the bar's Attack sets them up. */
const CHAINED = Object.freeze({
  name: 'chained', health: 32, attack: 7, defense: 2, weapon: 'shortSword', rules: RING_MAIL, pack: { healingPotion: 2 },
  cards: { slash: 3, lunge: 1, brace: 3, holdFast: 1, dodge: 1, pressOn: 1, momentum: 1, flowingCut: 1, stepBack: 1, echo: 1, killingRhythm: 1 },
});

const ALL_MATCHUPS = [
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
  [GEARED, 'mid', ['husk']],
  [GEARED, 'mid', ['husk', 'skeleton']],
  [GEARED, 'mid', ['husk', 'adder']],
  [GEARED, 'mid', ['wolf', 'wolf', 'boar']],
  [STARTER, 'inner', ['hound']],
  [SEASONED, 'inner', ['hound']],
  [GEARED, 'mid', ['hound']],
  [SEALED, 'deep', ['hound']],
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
  [GEARED, 'mid', ['husk:guard']],
  [BUILT, 'deep', ['husk:guard']],
  [BUILT, 'deep', ['husk:guard!warded']],
  [BUILT, 'deep', ['bear:guard']],
  // The Stair-warden (data/enemies.js): a guardian keeps its own numbers, and gains attack with the Wake's band.
  // Since 2026-12-20 it is the test of an endgame deck, so none of these mid-game decks should beat it: the decks
  // measured against it are the ones players really bring (tools/sim/warden.mjs). `--only stairWarden` plays these rows alone.
  [STARTER, 'deep', ['stairWarden']],
  [UPGRADED, 'deep', ['stairWarden']],
  [GEARED, 'deep', ['stairWarden']],
  [BUILT, 'deep', ['stairWarden']],
  [BUILT, 'deep', ['stairWarden:band2']],
  [BUILT, 'deep', ['stairWarden:band4']],
  [SEALED, 'deep', ['stairWarden']],
  [SEALED, 'deep', ['stairWarden:band4']],
  // (With every seal broken: all its marks cracked, and a fifth off its health.)
  [SEALED, 'deep', ['stairWarden:spare']],
];

/**
 * `--keepers`: the keepers of the stair's seals (data/enemies.js `keeper`) against decks built round one kind of
 * harm, and decks with no plan. Each keeper has a very large pool of health and one kind of harm that goes
 * through it quickly, so the deck that matches should win in about half the turns of the others, and the
 * others should still win more often than not: slow, never shut. (A keeper's numbers are its own, so the tier
 * given changes nothing.)
 */
/** Plain blows: sword and mail, heavy strikes, Might, Expose and its payoff. No Bleed, no spells. */
const STRIKER = Object.freeze({
  name: 'striker', health: 36, attack: 7, defense: 2, weapon: 'shortSword', rules: RING_MAIL, honed: ['slash', 'brace'], pack: { healingPotion: 3 },
  cards: { slash: 3, lunge: 1, brace: 3, holdFast: 1, dodge: 1, overhead: 1, findGap: 1, pressTheGap: 1, setTheEdge: 1, hamstring: 1, guardBreak: 1, plantFeet: 1 },
});
/** Bleed: hatchet and mail, Rend and what pays it off. */
const BLEEDER = Object.freeze({
  name: 'bleeder', health: 36, attack: 6, defense: 2, weapon: 'hatchet', rules: RING_MAIL, honed: ['hack', 'brace'], pack: { healingPotion: 3 },
  cards: { hack: 3, brace: 3, holdFast: 1, dodge: 1, rend: 2, openVein: 1, twistBlade: 1, rupture: 1, steadyBreath: 1, plantFeet: 1, riposte: 1 },
});
/** Spells and Burn: ash staff and ashen robe, Focus and the wardens' craft. */
const CASTER = Object.freeze({
  name: 'caster', health: 36, attack: 5, defense: 2, weapon: 'ashStaff', rules: { startFocus: 1 }, honed: ['spark', 'brace'], pack: { healingPotion: 3 },
  cards: { spark: 3, lunge: 2, attune: 2, brace: 2, veil: 1, dodge: 1, cinder: 2, hollowLight: 1, kindle: 1, stillMind: 1, siphon: 1, stoneSign: 1 },
});
const KEEPER_DECKS = Object.freeze([STRIKER, BLEEDER, CASTER, BUILT, GEARED, UPGRADED]);
const KEEPER_FOES = Object.freeze(['stoneKeeper', 'thornKeeper', 'ironKeeper']);

async function keepersTable(seeds, items, bot) {
  const pad = (s, n) => String(s).padEnd(n);
  console.log(`Everwake battle lab · the keepers of the stair's seals · ${seeds} seeds a fight · the ${bot} bot`);
  console.log('each cell: fights won, the turns a fight won took, and what a fight cost (health lost plus healing used, as a share of starting health; a loss counts 150%)');
  console.log(`${pad('deck', 10)}${KEEPER_FOES.map((f) => pad(f, 24)).join('')}`);
  const players = KEEPER_DECKS.map((d) => (items ? d : { ...d, pack: {} }));
  const results = await runFights(players.flatMap((player) => KEEPER_FOES.flatMap((foe) => seedList(seeds).map((s) => [bot, player, 'deep', [foe], s * SEED_STEP]))));
  let k = 0;
  for (const player of players) {
    const cells = KEEPER_FOES.map(() => {
      const runs = results.slice(k, (k += seeds));
      const won = runs.filter((r) => r.outcome === 'won');
      const turns = won.length ? won.reduce((n, r) => n + r.turns, 0) / won.length : NaN;
      const cost = runs.reduce((sum, r) => sum + (r.outcome === 'won' ? (r.lost + r.healed) / player.health : 1.5), 0) / runs.length;
      return pad(`${String(Math.round((100 * won.length) / runs.length)).padStart(3)}%  ${Number.isNaN(turns) ? '   —' : turns.toFixed(1).padStart(4)}t  ${String(Math.round(100 * cost)).padStart(3)}%`, 24);
    });
    console.log(`${pad(player.name, 10)}${cells.join('')}`);
  }
}

/**
 * `--wilds`: the beasts, packs and lords of the countries (data/countries.js), each against the wanderers who would
 * meet it. What is wanted: a country's lone beast is a fight its own tier's deck wins at a real price, a pack a dearer
 * one it can still win or flee, and the lords are goals: Greymane for a wanderer after two or three expeditions
 * (`returned`), the mid lords for a deck built for them (`returned` and `geared` pay all they have, or lose; `built`
 * wins at a price), the deep lords on a par with the keepers of the stair's seals or beyond (`sealed` and `veteran`).
 * The bots see every line of a turn, so a person should read every cell as the best case.
 */
/** Back from two or three expeditions: one level of Survivor, two techniques mastered, and a few sites into the next run. */
const RETURNED = Object.freeze({
  name: 'returned', health: 28, attack: 7, defense: 1, weapon: 'shortSword', honed: ['rend'], pack: { healingPotion: 2 },
  cards: { slash: 3, lunge: 1, brace: 3, dodge: 1, rend: 2, findGap: 1, steadyBreath: 1, riposte: 1, pressOn: 1 },
});
/** Late in the game: the sealed deck with every level of Survivor and good gear in every slot. */
const VETERAN = Object.freeze({
  ...SEALED, name: 'veteran', health: 40, attack: SEALED.attack + 1, rules: { guardPlus: 3, startFocus: 1 }, honed: [...SEALED.honed, 'rend', 'longReach'],
});
/**
 * The deck of the playtest of 2026-12-18, which walked over the Barrow Downs: a hatchet, a Storm lantern and a cinder
 * locket, Twin Fang and the Hush Bell, and four mastered techniques honed, two of them epic. A real build found in the
 * mid lands, above what the lab's own decks hold there. `--decks playtest` puts it in a table.
 */
const PLAYTEST = Object.freeze({
  name: 'playtest', health: 36, attack: 6, defense: 3, weapon: 'hatchet', honed: ['flick', 'crossCut', 'killingRhythm', 'wildfire'], pack: { healingPotion: 3 },
  rules: { guardPlus: 4, startFocus: 3, startWard: 2, thorns: 1, exposePlus: 1, burnPlus: 1, glowStart: 1, skillBrace: 5, steadyGlow: 1, spellHush: 1, blockLess: 1, twinStrike: true, drawLess: 1 },
  cards: { hack: 3, bash: 1, brace: 4, dodge: 1, flick: 1, crossCut: 1, killingRhythm: 1, wildfire: 1 },
});
const WILDS_DECKS = Object.freeze({ starter: STARTER, seasoned: SEASONED, returned: RETURNED, geared: GEARED, built: BUILT, sealed: SEALED, veteran: VETERAN, striker: STRIKER, bleeder: BLEEDER, caster: CASTER, playtest: PLAYTEST });
const pack = (types) => types.map((t) => `${t}:pack`);
/** `[tier, decks, the fights]`, by part. */
const WILDS_ROWS = Object.freeze({
  beasts: [
    ['mid', ['returned', 'geared', 'built'], [['wolf'], ['boar'], ['bear'], ['rustantler'], ['mirelurk'], ['wight'], ['rustantler:guard'], ['mirelurk:guard'], ['wight:guard']]],
    ['deep', ['geared', 'built', 'sealed'], [['bear'], ['cinderling'], ['rimewolf'], ['gloamcap'], ['cinderling:guard'], ['rimewolf:guard'], ['gloamcap:guard']]],
  ],
  packs: COUNTRIES.filter((c) => PACKS[c.id]).map((c) => [c.tier, c.tier === 'mid' ? ['returned', 'geared', 'built'] : ['geared', 'built', 'sealed'], PACKS[c.id].map(([, types]) => pack(types))]),
  lords: [
    ['inner', ['starter', 'seasoned', 'returned', 'geared'], [['greymane']]],
    ['mid', ['returned', 'geared', 'built', 'sealed', 'striker', 'bleeder', 'caster'], [['redHart'], ['oldSallow'], ['barrowKing']]],
    ['deep', ['geared', 'built', 'sealed', 'veteran', 'striker', 'bleeder', 'caster'], [['kilnheart'], ['oldWinter'], ['paleMoth'], ['stoneKeeper'], ['thornKeeper'], ['ironKeeper']]],
  ],
});

/**
 * `--words`: the threat word (systems/threat.js) against what fights cost: every deck of WILDS_DECKS that might
 * meet it, against each tier's lone beasts, guards and packs, and the lords and keepers. Each line: what the
 * word says, the score behind it, and the fights won and their cost by the neutral bot and the reader. Then, for
 * each word, how those fights went on average, and the fights it reads worst.
 */
const LONE = Object.freeze(['wolf', 'boar', 'skeleton', 'adder', 'crows', 'bear', 'wisp', 'husk']);
const WORD_ROWS = Object.freeze([
  ['inner', ['starter', 'seasoned', 'returned', 'geared'], LONE.flatMap((t) => [[t], [`${t}:guard`]])],
  ['mid', ['seasoned', 'returned', 'geared', 'built', 'striker', 'bleeder', 'caster'], [...LONE, 'rustantler', 'mirelurk', 'wight'].flatMap((t) => [[t], [`${t}:guard`]])],
  ['deep', ['returned', 'geared', 'built', 'sealed', 'veteran', 'striker', 'bleeder', 'caster'], [...LONE, 'cinderling', 'rimewolf', 'gloamcap'].flatMap((t) => [[t], [`${t}:guard`]])],
  ...WILDS_ROWS.packs,
  ...WILDS_ROWS.lords,
]);
const BASE_CARDS = new Set(['slash', 'lunge', 'brace', 'dodge', 'holdFast']);

async function wordsTable(seeds, items) {
  const pad = (s, n) => String(s).padEnd(n);
  const pct = (x) => `${String(Math.round(100 * x)).padStart(4)}%`;
  // (`--decks a,b`: those decks in place of each row's own.)
  const rows = WORD_ROWS.flatMap(([tier, own, fights]) => fights.flatMap((foes) => (decksArg() ?? own).map((d) => ({ tier, foes, deck: d, player: items ? WILDS_DECKS[d] : { ...WILDS_DECKS[d], pack: {} } }))));
  const bots = ['neutral', 'reader'];
  // `--save file`: keep what each fight cost; `--load file`: read that in place of playing them, to refit the word
  // (systems/threat.js) against the same fights in a second or two. (The same rows: the same `--decks`.)
  const fileOf = (flag) => { const at = process.argv.indexOf(flag); return at > 0 ? process.argv[at + 1] : null; };
  const kept = fileOf('--load') ? JSON.parse(readFileSync(fileOf('--load'), 'utf8')) : null;
  if (kept && kept.length !== rows.length) throw new Error(`--load: ${kept.length} fights kept, ${rows.length} asked for`);
  const results = kept ? [] : await runFights(rows.flatMap((r) => bots.flatMap((bot) => seedList(seeds).map((s) => [bot, r.player, r.tier, r.foes, s * SEED_STEP]))));
  let k = 0;
  for (const [i, r] of rows.entries()) {
    // (`--no-build`: the word as it read before it was given the build, a count of techniques alone.)
    const build = process.argv.includes('--no-build') ? {} : { build: { cards: r.player.cards, honed: r.player.honed ?? [], rules: r.player.rules ?? {}, focus: r.player.focus ?? PLAYER_BASE.focus } };
    const you = { health: r.player.health, attack: r.player.attack, defense: r.player.defense, techniques: Object.entries(r.player.cards).reduce((n, [id, c]) => n + (BASE_CARDS.has(id) ? 0 : c), 0), ...build };
    r.score = packScore(you, start(r.player, r.tier, r.foes, SEED_STEP).enemies());
    r.word = threatWord(r.score);
    for (const bot of bots) {
      if (kept) { r[bot] = kept[i][bot]; continue; }
      const runs = results.slice(k, (k += seeds));
      r[bot] = { won: runs.filter((x) => x.outcome === 'won').length / seeds, cost: runs.reduce((n, x) => n + (x.outcome === 'won' ? (x.lost + x.healed) / r.player.health : 1.5), 0) / seeds };
    }
  }
  if (fileOf('--save')) writeFileSync(fileOf('--save'), JSON.stringify(rows.map((r) => ({ deck: r.deck, tier: r.tier, foes: r.foes, neutral: r.neutral, reader: r.reader }))));
  const line = (r) => `${pad(r.word, 10)}${r.score.toFixed(2).padStart(6)}  ${pad(r.deck, 9)}${pad(r.tier, 6)}${pad(r.foes.join('+'), 34)}neutral ${pct(r.neutral.won)} won${pct(r.neutral.cost)} cost · reader ${pct(r.reader.won)} won${pct(r.reader.cost)} cost`;
  console.log(`Everwake battle lab · the threat word against the fight · ${seeds} seeds a fight · cost: health lost plus healing used, as a share of health; a loss counts 150%`);
  if (process.argv.includes('--all')) for (const r of rows) console.log(line(r));
  for (const word of THREATS) {
    const of = rows.filter((r) => r.word === word);
    const mean = (f) => of.reduce((n, r) => n + f(r), 0) / (of.length || 1);
    console.log(`${pad(word, 10)}${String(of.length).padStart(4)} fights: neutral${pct(mean((r) => r.neutral.won))} won${pct(mean((r) => r.neutral.cost))} cost · reader${pct(mean((r) => r.reader.won))} won${pct(mean((r) => r.reader.cost))} cost`);
  }
  const told = (r) => THREATS.indexOf(r.word);
  const meant = (r) => THREATS.indexOf(wordFor(r.neutral));
  const right = rows.filter((r) => told(r) === meant(r)).length;
  console.log(`read right ${right} of ${rows.length}; a word out ${rows.filter((r) => Math.abs(told(r) - meant(r)) === 1).length}; more ${rows.filter((r) => Math.abs(told(r) - meant(r)) > 1).length}; said "beyond" of a fight won with half its health to spare: ${rows.filter((r) => r.word === 'beyond' && r.neutral.won >= 0.9 && r.neutral.cost < 0.5).length}; said less of one lost half the time: ${rows.filter((r) => r.word !== 'beyond' && r.neutral.won < 0.5).length}`);
  // What it said (down) against what the fight was (across).
  console.log(`${pad('said \\ was', 12)}${THREATS.map((w) => pad(w, 11)).join('')}`);
  for (const w of THREATS) console.log(`${pad(w, 12)}${THREATS.map((m) => pad(rows.filter((r) => r.word === w && wordFor(r.neutral) === m).length, 11)).join('')}`);
  console.log('read worst:');
  for (const r of [...rows].sort((a, b) => Math.abs(told(b) - meant(b)) - Math.abs(told(a) - meant(a)) || Math.abs(b.score - b.neutral.cost) - Math.abs(a.score - a.neutral.cost)).slice(0, 25)) console.log(`  should say ${pad(wordFor(r.neutral), 10)} ${line(r)}`);
}

/** The word a fight deserves, by how the neutral bot fares: often lost (or won with nothing left), won at a heavy price, at some price, or almost untouched. */
const wordFor = ({ won, cost }) => (won < 0.75 || cost >= 0.95 ? 'beyond' : cost >= 0.45 || won < 0.97 ? 'dangerous' : cost >= 0.17 ? 'fair' : 'beneath');

/** `--decks a,b`: the decks a `--wilds` table is played with, in place of each row's own, or null. */
function decksArg() {
  const at = process.argv.indexOf('--decks');
  if (at < 0) return null;
  const names = String(process.argv[at + 1] ?? '').split(',').filter(Boolean);
  for (const n of names) if (!WILDS_DECKS[n]) throw new Error(`--decks: no deck called ${n} (${Object.keys(WILDS_DECKS).join(', ')})`);
  return names;
}

async function wildsTable(seeds, items, bot, only) {
  const pad = (s, n) => String(s).padEnd(n);
  console.log(`Everwake battle lab · the countries' creatures · ${seeds} seeds a fight · the ${bot} bot`);
  console.log('each cell: fights won, the turns a fight won took, and what a fight cost (health lost plus healing used, as a share of starting health; a loss counts 150%)');
  for (const [part, blocks] of Object.entries(WILDS_ROWS)) {
    if (only && part !== only) continue;
    for (const [tier, own, fights] of blocks) {
      // (`--decks a,b`: these decks in place of each row's own.)
      const decks = decksArg() ?? own;
      const players = decks.map((d) => (items ? WILDS_DECKS[d] : { ...WILDS_DECKS[d], pack: {} }));
      const results = await runFights(fights.flatMap((foes) => players.flatMap((player) => seedList(seeds).map((s) => [bot, player, tier, foes, s * SEED_STEP]))));
      let k = 0;
      console.log(`\n${pad(`${part} (${tier})`, 36)}${decks.map((d) => pad(d, 20)).join('')}`);
      for (const foes of fights) {
        const cells = players.map((player) => {
          const runs = results.slice(k, (k += seeds));
          const won = runs.filter((r) => r.outcome === 'won');
          const turns = won.length ? (won.reduce((n, r) => n + r.turns, 0) / won.length).toFixed(1) : '—';
          const cost = runs.reduce((sum, r) => sum + (r.outcome === 'won' ? (r.lost + r.healed) / player.health : 1.5), 0) / runs.length;
          return pad(`${String(Math.round((100 * won.length) / runs.length)).padStart(3)}% ${turns.padStart(5)}t ${String(Math.round(100 * cost)).padStart(4)}%`, 20);
        });
        console.log(`${pad(foes.join('+').replaceAll(':pack', ''), 36)}${cells.join('')}`);
      }
    }
  }
}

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

/** The seeds from + 1…n (from 0: 1…n). Each fight is played at seed × SEED_STEP. */
const seedList = (n, from = 0) => Array.from({ length: n - from }, (_, i) => from + i + 1);
const SEED_STEP = 7919;

/** `--mastery`: a new wanderer with more and more mastered, against the same fights. */
async function masteryTable(seeds, items) {
  const pad = (s, n) => String(s).padEnd(n);
  console.log(`Everwake battle lab · mastery · ${seeds} seeds a fight · the neutral bot · a new wanderer (24 health, knife and jerkin) with techniques mastered`);
  console.log('each cell: fights won, then what a fight cost (health lost plus healing used, as a share of starting health; a loss counts 150%)');
  console.log(`${pad('enemies', 24)}${MASTERY_DECKS.map(([label]) => pad(label, 16)).join('')}`);
  const players = MASTERY_DECKS.map(([, line, n, honed = false]) => {
    const cards = { ...STARTER.cards };
    const mastered = MASTERY_LINES[line].slice(0, n);
    for (const id of mastered) cards[id] = (cards[id] ?? 0) + 1;
    return { ...STARTER, cards, honed: honed ? mastered.filter((id) => canHone(id)) : [], pack: items ? STARTER.pack : {} };
  });
  // Every fight first, on every core; then the table, in the order they were asked for.
  const results = await runFights(MASTERY_FOES.flatMap(([tier, foes]) => players.flatMap((player) => seedList(seeds).map((s) => ['neutral', player, tier, foes, s * SEED_STEP]))));
  let k = 0;
  const totals = MASTERY_DECKS.map(() => 0);
  for (const [tier, foes] of MASTERY_FOES) {
    const cells = MASTERY_DECKS.map((_, i) => {
      const player = players[i];
      const runs = results.slice(k, (k += seeds));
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

async function gearTable(seeds, items) {
  const pad = (s, n) => String(s).padEnd(n);
  console.log(`Everwake battle lab · gear · ${seeds} seeds a fight · the neutral bot · a new wanderer (24 health, nothing learned) in a weapon and an armor (+2: an off-hand piece and a charm too)`);
  console.log('each cell: fights won, then what a fight cost (health lost plus healing used, as a share of starting health; a loss counts 150%)');
  console.log(`${pad('enemies', 24)}${GEAR_KITS.map(([label]) => pad(label, 14)).join('')}`);
  const jobs = MASTERY_FOES.flatMap(([tier, foes]) => GEAR_KITS.flatMap(([, kit]) => seedList(seeds).map((s) => ['neutral', wearing(kit(s), items), tier, foes, s * SEED_STEP])));
  const results = await runFights(jobs);
  let k = 0;
  const totals = GEAR_KITS.map(() => 0);
  for (const [tier, foes] of MASTERY_FOES) {
    const cells = GEAR_KITS.map((_, i) => {
      const runs = [];
      for (let s = 1; s <= seeds; s++, k++) {
        const player = jobs[k][1];
        const r = results[k];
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
 * piece with its rider alone. `weapon:`, `armor:`, `offhand:` and `charm:` rows put each other base piece in
 * its slot (a weapon brings its cards, its Attack and its Skill); `bleedPlus` kit and `rend deck` are the plain kit with two levels of Serrated, and with
 * three Rends; `kindled X` puts two of a Kindled card in the deck against `base X`, two of its base card.
 */
const PLAIN_KIT = Object.freeze(['shortSword', 'ringMail', 'buckler', 'ironRing']);
const SLOT_AT = Object.freeze({ weapon: 0, armor: 1, offhand: 2, charm: 3 });
/** The plain kit with the piece in `slot` changed to `id`. */
const swapped = (slot, id) => PLAIN_KIT.map((p, i) => (i === SLOT_AT[slot] ? id : p));
/** Every base piece but the plain kit's and the legendaries, in ITEMS order: each gets a row in its slot. */
const BASE_PIECES = Object.freeze(Object.keys(ITEMS).filter((id) => ITEMS[id].kind in SLOT_AT && !PLAIN_KIT.includes(id) && !LEGENDARY_IDS.includes(id)));
/** A base piece of `slot` with affix ids added, as an item id. */
const withAffixes = (slot, ...ids) => [PLAIN_KIT[SLOT_AT[slot]], ...ids].join('+');
/** Each link's measuring rider (one that fits the same slot and changes the least about the link's own play). */
const LINK_RIDER = Object.freeze({ vigil: 'hallowed', opening: 'bright', embers: 'bright', reckoning: 'bright', wick: 'trimmed', riposte: 'hallowed' });
const KINDLED_BASE = Object.freeze({ kindledRend: 'rend', kindledBulwark: 'bulwark', kindledCinder: 'cinder' });
const RIDER_ROWS = Object.freeze([
  ['plain', { pieces: PLAIN_KIT }],
  ...Object.keys(SLOT_AT).flatMap((slot) => BASE_PIECES.filter((id) => ITEMS[id].kind === slot).map((id) => [`${slot}: ${id}`, { pieces: swapped(slot, id) }])),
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
  // Number affixes with a price, on the armour, beside Stalwart (the number to beat).
  ...['stalwart', 'ironbound', 'scribed'].map((id) => [`number: ${id}`, { pieces: swapped('armor', withAffixes('armor', id)) }]),
  // Scribed's Focus feeds only spells: measured again in a deck with three Sparks, against that deck.
  ['  (three Sparks)', { pieces: PLAIN_KIT, cards: { spark: 3 } }],
  ['number: scribed, Sparks', { pieces: swapped('armor', withAffixes('armor', 'scribed')), cards: { spark: 3 }, against: '  (three Sparks)' }],
  ['rend deck', { pieces: PLAIN_KIT, cards: { rend: 3 } }],
  ['bleedPlus kit', { pieces: swapped('weapon', 'shortSword+serrated:2'), cards: { rend: 3 }, against: 'rend deck' }],
  ...Object.entries(KINDLED_BASE).flatMap(([k, base]) => [
    [`base ${base}`, { pieces: PLAIN_KIT, cards: { [base]: 2 } }],
    [`kindled ${k}`, { pieces: PLAIN_KIT, cards: { [k]: 2 }, kind: 'kindled', against: `base ${base}` }],
  ]),
]);
/**
 * Combinations the rows one at a time can't show (balance review, 2026-12-08), against the plain kit, no band:
 * Twin-wick with the vigil and the opening; the Emberblade with Focus and Searing; the knuckle with clarity;
 * Searing on the buckler beside Rending on the sword; and legendaries against a deep rolled kit, not a plain one.
 */
const COMBO_ROWS = Object.freeze([
  ['combo: twinWick+vigil+opening', { pieces: ['shortSword+rending+opening', 'ringMail+hallowed+vigil', 'buckler', 'twinWick'] }],
  ['combo: emberblade+marks+searing', { pieces: ['emberblade', 'ringMail', 'buckler+searing', 'ironRing+marks:3'] }],
  ['combo: knuckle+clarity', { pieces: ['shortSword+clarity', 'ringMail', 'buckler', 'gamblersKnuckle'] }],
  ['combo: rending+searing buckler', { pieces: ['shortSword+rending', 'ringMail', 'buckler+searing', 'ironRing'] }],
  // A Glow gainer beside a spender (the charm's riders are measured alone above, where Glow has little use).
  ['combo: trimmed buckler+flaring ring', { pieces: ['shortSword', 'ringMail', 'buckler+trimmed', 'ironRing+flaring'] }],
  ['combo: trimmed buckler+lamplit ring', { pieces: ['shortSword', 'ringMail', 'buckler+trimmed', 'ironRing+lamplit'] }],
  ['combo: bright sword+wick ring', { pieces: ['shortSword+bright', 'ringMail', 'buckler', 'ironRing+trimmed+wick'] }],
  ['deep kit', { pieces: ['shortSword+keen:2+marks:2', 'ringMail+stalwart:2', 'buckler+stalwart:2', 'ironRing+stalwart:2'] }],
  ['  twinWick in the deep kit', { pieces: ['shortSword+keen:2+marks:2', 'ringMail+stalwart:2', 'buckler+stalwart:2', 'twinWick'], kind: 'legendary', against: 'deep kit' }],
  ['  knottedCord in the deep kit', { pieces: ['shortSword+keen:2+marks:2', 'ringMail+stalwart:2', 'buckler+stalwart:2', 'knottedCord'], kind: 'legendary', against: 'deep kit' }],
  ['  gamblersKnuckle in the deep kit', { pieces: ['shortSword+keen:2+marks:2', 'ringMail+stalwart:2', 'buckler+stalwart:2', 'gamblersKnuckle'], kind: 'legendary', against: 'deep kit' }],
  ['  stormLantern in the deep kit', { pieces: ['shortSword+keen:2+marks:2', 'ringMail+stalwart:2', 'stormLantern', 'ironRing+stalwart:2'], kind: 'legendary', against: 'deep kit' }],
  ['  emberblade in the deep kit', { pieces: ['emberblade', 'ringMail+stalwart:2', 'buckler+stalwart:2', 'ironRing+stalwart:2'], kind: 'legendary', against: 'deep kit' }],
]);
/**
 * The pieces made for a build, measured in it: each build is the plain kit with the build's weapon or cards,
 * cut against the plain kit; then each piece in the build's place for its slot, cut against the build (no band).
 * A piece for spells, Bleed, Burn or Expose reads only as what it replaces in the plain kit's rows.
 */
const BUILDS = Object.freeze([
  ['spell', { pieces: swapped('weapon', 'ashStaff') }, ['wardensRod', 'ashenRobe', 'bookOfMarks', 'emberStone', 'mothWing']],
  ['bleed', { pieces: PLAIN_KIT, cards: { rend: 3 } }, ['sickle', 'redThread']],
  ['burn', { pieces: PLAIN_KIT, cards: { brand: 3 } }, ['pitchHook', 'torch', 'cinderLocket']],
  ['expose', { pieces: PLAIN_KIT, cards: { probe: 3 } }, ['duellingBlade', 'weightedNet', 'watchersBead']],
]);
const BUILD_ROWS = Object.freeze(BUILDS.flatMap(([name, build, ids]) => [
  [`${name} build`, build],
  ...ids.map((id) => [`  ${id} (${name} build)`, { ...build, pieces: build.pieces.map((p, i) => (i === SLOT_AT[ITEMS[id].kind] ? id : p)), against: `${name} build` }]),
]));
/**
 * The fight songs (Wildsongs, data/wildsongs.js) as one fight's rules on top of the plain kit, each rank, against the
 * plain kit; each piece the land made that carries a verse (data/items/landmade.js), sung as that verse at rank II,
 * against the same piece with no song; and Starfire II over the Gambler's knuckle, against the knuckle (they stack).
 * The pieces the land made are measured alone in their slot's rows above (BASE_PIECES).
 */
const songOf = (pieces, country, rank) => pieces.map(itemDef).find((d) => d.verse?.song === country)?.verse.ranks[rank - 1] ?? WILDSONGS[country].battle[rank - 1];
const FIGHT_SONGS = Object.freeze(Object.keys(WILDSONGS).filter((c) => WILDSONGS[c].battle));
const SONG_ROWS = Object.freeze([
  ...FIGHT_SONGS.flatMap((c) => [1, 2].map((rank) => [`song: ${WILDSONGS[c].song} ${'I'.repeat(rank)}`, { pieces: PLAIN_KIT, song: songOf(PLAIN_KIT, c, rank) }])),
  ...Object.keys(ITEMS).filter((id) => ITEMS[id].verse).flatMap((id) => {
    const pieces = swapped(ITEMS[id].kind, id);
    const c = ITEMS[id].verse.song;
    return [[`  (${id}, no song)`, { pieces }], [`verse: ${id} II`, { pieces, song: songOf(pieces, c, 2), against: `  (${id}, no song)` }]];
  }),
  ['  (gamblersKnuckle, no song)', { pieces: swapped('charm', 'gamblersKnuckle') }],
  ['song: Starfire II, knuckle', { pieces: swapped('charm', 'gamblersKnuckle'), song: WILDSONGS.ashlands.battle[1], against: '  (gamblersKnuckle, no song)' }],
]);
const BANDS = Object.freeze({ rider: [2, 6], link: [3, 8], legendary: [6, 15] });
/**
 * The bot for step 4's rows: the plain reader (health counts double), not the neutral style. The neutral style
 * prices its own health at 1.3 and races: an Attack rider (Rending, Heavy, the opening) led it into trading blows
 * with bears, so pure bonuses measured as harmful (Rending −2 points, the opening −5); the reader rates them as gains.
 */
const RIDER_BOT = 'reader';
/** `--bot <name>` (a BOTS name: reader, neutral, …) for `--riders` and `--ab`; RIDER_BOT if not given. */
const botArg = () => { const at = process.argv.indexOf('--bot'); return at > 0 ? process.argv[at + 1] : RIDER_BOT; };

/**
 * The fights step 4's rows are played in: the mastery fights, and two elites, where Reaching (a vengeful
 * foe answers every blow) and Prying (a warded one holds block) can show what they are for.
 */
const RIDER_FOES = Object.freeze([...MASTERY_FOES, ['mid', ['bear!vengeful']], ['mid', ['skeleton!warded']]]);

/** A kit's fights (pool.mjs jobs): every RIDER_FOES fight and seed (from + 1…seeds), in order, by `bot`. */
function kitJobs(pieces, cards, seeds, items, bot, from = 0, song = null) {
  const player = wearing(pieces, items);
  if (cards) for (const [id, k] of Object.entries(cards)) player.cards[id] = (player.cards[id] ?? 0) + k;
  // A fight song sung for the fight: its rules add to the gear's, as systems/battleFlow.js battleRulesOf adds them.
  if (song) for (const [k, n] of Object.entries(song)) player.rules[k] = Math.min(MAX_RULE, (player.rules[k] ?? 0) + n);
  return RIDER_FOES.flatMap(([tier, foes]) => seedList(seeds, from).map((s) => [bot, player, tier, foes, s * SEED_STEP]));
}
/**
 * A kit's cost, from its kitJobs and their `results`: one number a fight, in order (health lost plus healing used,
 * as a share of starting health; a loss counts 1.5), and the bar counts added up.
 */
function kitCosts(jobs, results) {
  const out = [];
  const bar = { skill: 0, guard: 0, kept: 0, ends: 0, energyLeft: 0, kindled: 0, fights: 0, turns: 0, won: 0 };
  for (let j = 0; j < jobs.length; j++) {
    const player = jobs[j][1];
    const r = results[j];
    out.push(r.outcome === 'won' ? (r.lost + r.healed) / player.health : 1.5);
    bar.won += r.outcome === 'won' ? 1 : 0;
    for (const k of ['skill', 'guard', 'kept', 'ends', 'energyLeft', 'kindled', 'turns']) bar[k] += r.bar[k];
    bar.fights += 1;
  }
  return { costs: out, bar };
}
/**
 * Several kits' fights at once, on every core: `[{ costs, bar }]`, one for each of `kits` (`[pieces, cards]` each).
 * Rows that make the same wanderer (a rider row and a combo's base, say) play their fights once.
 */
async function kitsCosts(kits, seeds, items, bot, from = 0) {
  const jobs = kits.map(([pieces, cards, song]) => kitJobs(pieces, cards, seeds, items, bot, from, song));
  const first = new Map();
  const own = jobs.map((j, i) => {
    const key = JSON.stringify(j[0][1]);
    if (!first.has(key)) first.set(key, i);
    return first.get(key);
  });
  const play = [...new Set(own)];
  const results = await runFights(play.flatMap((i) => jobs[i]));
  const resultsOf = new Map();
  let at = 0;
  for (const i of play) resultsOf.set(i, results.slice(at, (at += jobs[i].length)));
  return jobs.map((j, i) => kitCosts(j, resultsOf.get(own[i])));
}
const meanOf = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
/**
 * The cut of `row` against `base` (paired by fight and seed), in points, with its standard error: what a
 * row saves, and how far to trust it. 30 seeds give about ±1–1.5 points; a band of 4 needs 100 or more.
 */
function cutOf(base, row) {
  const d = base.map((c, i) => 100 * (c - row[i]));
  const m = meanOf(d);
  const sd = Math.sqrt(d.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, d.length - 1));
  return { cut: m, se: sd / Math.sqrt(d.length) };
}
/** Band verdict for a cut: ok inside it, LOW or HIGH only when more than 2 standard errors outside, else "~" (can't tell). */
function verdict(band, { cut, se }) {
  if (cut >= band[0] && cut <= band[1]) return 'ok';
  const off = cut < band[0] ? band[0] - cut : cut - band[1];
  return off > 2 * se ? (cut < band[0] ? 'LOW' : 'HIGH') : '~';
}

/** Whether a row is cut against another (not the plain kit itself, nor a link's rider alone, its base). */
const hasCut = (label) => label !== 'plain' && !label.startsWith('  (');
/** `--adaptive`: the seeds every row plays first, and how many more a round after that. */
const FIRST_SEEDS = 20;
const MORE_SEEDS = 10;
/** A row with no band is clear once its standard error is under this, in points. */
const CLEAR_SE = 1;
/**
 * Whether a cut is clear enough to stop playing its row: well outside its band (more than 2.5 SE) or well inside
 * it (1.5 SE from both edges); with no band, once its error is under CLEAR_SE. (2026-12-08: every verdict the
 * same as 100 seeds a row gave, in two thirds of the time; the rows with no band are most of what is left.)
 */
function clear(band, { cut, se }) {
  if (!band) return se < CLEAR_SE;
  return cut < band[0] - 2.5 * se || cut > band[1] + 2.5 * se || (cut - band[0] > 1.5 * se && band[1] - cut > 1.5 * se);
}
/**
 * `rows`' fights a round at a time, up to `most` seeds: FIRST_SEEDS, then MORE_SEEDS more for each row not yet
 * clear and the rows it is cut against. `[{ costs, bar, seeds, at }]`, one for each row: `costs` in kitJobs order
 * over its own `seeds`, and `at(n)` its costs over its first n seeds, to pair it with a row that stopped sooner.
 */
async function adaptiveCosts(rows, most, items, bot) {
  // A label's first row. (A rider alone is the base of several links: it plays once, and its repeats share it.)
  const index = new Map();
  for (const [i, [label]] of rows.entries()) if (!index.has(label)) index.set(label, i);
  const baseOf = (i) => (hasCut(rows[i][0]) ? index.get(rows[i][1].against ?? 'plain') : null);
  const played = rows.map(() => ({ perFoe: RIDER_FOES.map(() => []), bar: null, seeds: 0 }));
  const costsAt = (i, n) => played[i].perFoe.flatMap((c) => c.slice(0, n));
  let open = rows.map((_, i) => i).filter((i) => baseOf(i) !== null);
  for (let from = 0; open.length > 0 && from < most;) {
    const to = Math.min(most, from === 0 ? FIRST_SEEDS : from + MORE_SEEDS);
    // An open row and the rows under it. (A row closed never opens again, so each of these has played to `from`.)
    const play = new Set();
    for (const i of open) for (let j = i; j !== null && !play.has(j); j = baseOf(j)) play.add(j);
    const list = [...play].sort((a, b) => a - b);
    const got = await kitsCosts(list.map((i) => [rows[i][1].pieces, rows[i][1].cards, rows[i][1].song]), to, items, bot, from);
    for (const [k, i] of list.entries()) {
      const { costs, bar } = got[k];
      const own = played[i];
      own.perFoe.forEach((c, f) => c.push(...costs.slice(f * (to - from), (f + 1) * (to - from))));
      if (own.bar) for (const key of Object.keys(bar)) own.bar[key] += bar[key];
      else own.bar = bar;
      own.seeds = to;
    }
    open = open.filter((i) => !clear(BANDS[rows[i][1].kind], cutOf(costsAt(baseOf(i), to), costsAt(i, to))));
    from = to;
  }
  return rows.map(([label], i) => {
    const k = played[i].bar ? i : index.get(label);
    return { costs: costsAt(k, played[k].seeds), bar: played[k].bar, seeds: played[k].seeds, at: (n) => costsAt(k, n) };
  });
}

/** `--riders`: step 4's rows (RIDER_ROWS and COMBO_ROWS), played by `bot` in RIDER_FOES. */
async function riderTable(seeds, items, bot, adaptive = false) {
  const pad = (s, n) => String(s).padEnd(n);
  const fightSeeds = adaptive ? `${Math.min(FIRST_SEEDS, seeds)}–${seeds} seeds a fight, each row until its verdict is clear` : `${seeds} seeds a fight`;
  console.log(`Everwake battle lab · riders, links, legendaries · ${fightSeeds} · the ${bot} bot · a new wanderer (24 health) in ${PLAIN_KIT.join(', ')}, one piece changed`);
  console.log(`fights: the mastery fights and ${RIDER_FOES.length - MASTERY_FOES.length} elites. cost: health lost plus healing used, as a share of starting health (a loss counts 150%), the mean; cut: what the row saves against the plain kit (a link: against its rider alone; kindled: against two of its base), in points, ± one standard error (paired by fight and seed). band: ok inside; LOW/HIGH more than 2 SE outside; ~ outside but within the noise${adaptive ? '. seeds: what the row played' : ''}`);
  console.log(`${pad('row', 34)}${pad('won', 6)}${pad('cost', 8)}${pad('cut ± se', 14)}${pad('band', 12)}${adaptive ? pad('seeds', 7) : ''}skill/turn  guard/turn  kept/turn  energy left  kindled/fight`);
  const runs = {};
  const rows = [...RIDER_ROWS, ...COMBO_ROWS, ...BUILD_ROWS, ...SONG_ROWS];
  const played = adaptive ? await adaptiveCosts(rows, seeds, items, bot) : await kitsCosts(rows.map(([, row]) => [row.pieces, row.cards, row.song]), seeds, items, bot);
  for (const [i, [label, row]] of rows.entries()) {
    const { costs, bar } = played[i];
    runs[label] = played[i];
    const base = runs[row.against ?? 'plain'];
    const c = hasCut(label) ? cutOf(adaptive ? base.at(played[i].seeds) : base.costs, costs) : null;
    const band = BANDS[row.kind];
    const per = (k) => (bar.turns ? bar[k] / bar.turns : 0).toFixed(2);
    console.log(`${pad(label, 34)}${pad(`${Math.round((100 * bar.won) / bar.fights)}%`, 6)}${pad(`${(100 * meanOf(costs)).toFixed(1)}%`, 8)}${pad(c ? `${c.cut >= 0 ? '+' : ''}${c.cut.toFixed(1)} ± ${c.se.toFixed(1)}` : '', 14)}${pad(band && c ? `${band[0]}–${band[1]} ${verdict(band, c)}` : '', 12)}${adaptive ? pad(played[i].seeds, 7) : ''}${pad(per('skill'), 12)}${pad(per('guard'), 12)}${pad((bar.ends ? bar.kept / bar.ends : 0).toFixed(2), 11)}${pad((bar.ends ? bar.energyLeft / bar.ends : 0).toFixed(2), 13)}${(bar.kindled / bar.fights).toFixed(2)}`);
  }
}

/**
 * `--ab A B`: two kits (comma-separated item ids, each a whole kit) in RIDER_FOES, by `bot`, and B's cut against A
 * with its standard error. The quick A/B behind a tuning call, in the same fights and wanderer as `--riders`.
 *   npm run sim:battles -- --ab shortSword,ringMail,buckler,ironRing shortSword,ringMail,stormLantern,ironRing --seeds 60
 * `--cards spark:3,rend:1` adds those cards to both decks.
 */
async function abTable(a, b, seeds, items, bot) {
  const at = process.argv.indexOf('--cards');
  const cards = at > 0 ? Object.fromEntries(process.argv[at + 1].split(',').map((p) => { const [id, n] = p.split(':'); return [id, Number(n ?? 1)]; })) : null;
  const [A, B] = await kitsCosts([[a.split(','), cards], [b.split(','), cards]], seeds, items, bot);
  const c = cutOf(A.costs, B.costs);
  console.log(`A/B · ${seeds} seeds a fight · the ${bot} bot · ${RIDER_FOES.length} fights`);
  console.log(`A ${a}: cost ${(100 * meanOf(A.costs)).toFixed(1)}%, won ${Math.round((100 * A.bar.won) / A.bar.fights)}%`);
  console.log(`B ${b}: cost ${(100 * meanOf(B.costs)).toFixed(1)}%, won ${Math.round((100 * B.bar.won) / B.bar.fights)}%`);
  console.log(`B cuts ${c.cut >= 0 ? '+' : ''}${c.cut.toFixed(1)} ± ${c.se.toFixed(1)} points against A`);
}

async function main() {
  const at = process.argv.indexOf('--seeds');
  const seeds = at > 0 ? Number(process.argv[at + 1]) : 200;
  if (process.argv.includes('--keepers')) { await keepersTable(at > 0 ? seeds : 60, !process.argv.includes('--no-items'), botArg()); return; }
  if (process.argv.includes('--wilds')) {
    const o = process.argv.indexOf('--only');
    await wildsTable(at > 0 ? seeds : 60, !process.argv.includes('--no-items'), botArg(), o > 0 ? process.argv[o + 1] : null);
    return;
  }
  if (process.argv.includes('--words')) { await wordsTable(at > 0 ? seeds : 40, !process.argv.includes('--no-items')); return; }
  if (process.argv.includes('--mastery')) { await masteryTable(at > 0 ? seeds : 60, !process.argv.includes('--no-items')); return; }
  if (process.argv.includes('--riders')) { await riderTable(at > 0 ? seeds : 100, !process.argv.includes('--no-items'), botArg(), process.argv.includes('--adaptive')); return; }
  const ab = process.argv.indexOf('--ab');
  if (ab > 0) { await abTable(process.argv[ab + 1], process.argv[ab + 2], at > 0 ? seeds : 60, !process.argv.includes('--no-items'), botArg()); return; }
  if (process.argv.includes('--gear')) {
    await gearTable(at > 0 ? seeds : 60, !process.argv.includes('--no-items'));
    console.log('');
    await riderTable(at > 0 ? seeds : 100, !process.argv.includes('--no-items'), botArg(), process.argv.includes('--adaptive'));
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
  const playerOf = (base) => (items ? base : { ...base, pack: {} });
  // `--only stairWarden`: only the rows whose enemies name it.
  const onlyAt = process.argv.indexOf('--only');
  const MATCHUPS = onlyAt > 0 ? ALL_MATCHUPS.filter(([, , foes]) => foes.join('+').includes(process.argv[onlyAt + 1])) : ALL_MATCHUPS;
  const results = await runFights(MATCHUPS.flatMap(([base, tier, foes]) => bots.flatMap((bot) => seedList(seeds).map((s) => [bot, playerOf(base), tier, foes, s * SEED_STEP]))));
  let k = 0;
  for (const [base, tier, foes] of MATCHUPS) {
    const player = playerOf(base);
    const row = {};
    for (const bot of bots) {
      const runs = results.slice(k, (k += seeds));
      const won = runs.filter((r) => r.outcome === 'won');
      const mean = (f) => (won.length ? won.reduce((n, r) => n + f(r), 0) / won.length : NaN);
      const usedOf = (r) => Object.values(r.used).reduce((n, k) => n + k, 0);
      const sum = (k) => runs.reduce((n, r) => n + r.bar[k], 0);
      const ends = sum('ends') || 1;
      const turns = sum('turns') || 1;
      row[bot] = {
        won: (100 * won.length) / runs.length, lost: mean((r) => r.lost), turns: mean((r) => r.turns), items: runs.reduce((n, r) => n + usedOf(r), 0) / runs.length,
        // A turn's worth: Skill presses, Guards, cards kept, and the energy left at End turn.
        skill: sum('skill') / turns, guard: sum('guard') / turns, kept: sum('kept') / ends, left: sum('energyLeft') / ends,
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

main().catch((err) => { console.error(err); process.exit(1); });
