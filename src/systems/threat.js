/**
 * Threat: how a fight with one enemy looks from where the player stands
 * now, as one of four words. It is the game's answer to enemy levels: no
 * number on the enemy, but a reading of it against you, so the same
 * skeleton is "beyond you" on a first expedition and "a fair fight" later.
 *
 * The reading is an estimate, not the battle rules: `threatScore` walks the
 * enemy's pattern turn by turn with a plain picture of a turn of yours.
 * You have ENERGY actions (TURN, and what the build's rules add). Against a blow you spend up to BLOCKERS of them
 * on block (BLOCK each: CARD_BLOCK, and what the build adds) and take what is left over, plus a small share of
 * every blow for the turns the hand has no block in it; the rest of your
 * actions strike, for your attack through its armor (more for each
 * technique in the deck). A guard's block soaks your strikes first, a
 * stance is struck once from behind your block, an opening is struck for more, a roar adds to its attack,
 * and a blow from behind a ward is stopped if your strikes break the ward.
 * Its trait (data/enemies.js) is counted plainly: a thick hide soaks its block
 * from each turn's strikes, a scattering flock takes less from every strike
 * after the first, and a provoked one grows by each action you spend on block
 * against its blows. (A brittle one is read as it was: the estimate's strikes
 * are plain ones.)
 * The countries' beasts are counted plainly too: what a step lays on you as
 * the health it will cost, a blow that feeds on it (`on`) at about half its
 * worth, a drain by half of what lands (you block those blows first), an unrested one's second rising at half, and
 * a cinderling's burst against the block you can be counted on for. Stokes
 * that can be stopped are counted at half. A pack is read whole (`packScore`).
 * One that watches you (`watch`) is met the cheaper of two plain ways: block
 * first and strike last, so it answers the strike against your block, or
 * guard with one action and take what it turns on you. A mark it wears
 * (`aspect`) is read whole or cracked as the seals stand. One whose phases
 * can't be skipped (`staged`) loses what carries past a threshold, and the
 * turn after it, as in the fight.
 * The score is what you would take before it falls, as a share of the
 * health you have **now**: being hurt makes everything read harder, which
 * is true. A fight not over in MOST_TURNS reads as beyond you.
 *
 * The numbers below and THREAT_BOUNDS were fitted to the battle lab (`npm run
 * sim:battles -- --words`, which says how well each word fits): what its
 * neutral bot wins almost untouched reads "beneath you", what it wins at some
 * cost "a fair fight", what costs it about half its health or more
 * "dangerous", and what it often loses, or wins only with all its health and
 * healing gone, "beyond you". Run it again when fights or decks change.
 *
 * **The build** (`you.build`, optional: `{ cards, honed, rules, focus }`, as a fight is given them). Without
 * it the picture above is all there is, and a wanderer's deck is only a count of techniques. With it the
 * estimate reads what that count can't (`buildShape`), each plainly:
 *  - **spells**: the share of a turn's blows that are spells (the bar's Attack is always steel). That share goes past armour, a thick hide, a
 *    stance's answer and a vengeful one's, at the spells' own power (theirs and your Focus); it keeps the
 *    unrested down; it is halved by a shroud (an elite's, a step's, a standing stone's) and feeds one that
 *    drinks light;
 *  - **Burn**: what the deck's Burn deals a turn, and none on the fireborn or on stone. Burn keeps the
 *    unrested down too;
 *  - **rarer and honed techniques** count for more than a common one;
 *  - **the rules of gear and relics**: block from Guard and from block cards, the block or Ward that Guard and
 *    the Skill add (Lamplit, Rooted, Sigiled, a link's brace; Ward counts for more, as it lasts), Ward to start
 *    with, thorns, the first strike landing twice, more cards or energy a turn, and a card more or fewer drawn (more
 *    drawn: a block card in hand more surely, and fewer hands with none).
 * A deck of common techniques, none honed, under no rules reads exactly as it did without one.
 *
 * Simulation only (no DOM).
 */
import { ENEMY_TYPES, patternOf, phaseOf, traitNow } from '../data/enemies.js';
import { battleCardDef } from '../data/battleCards.js';
import { AFFIXES } from '../data/elites.js';
import { CHARGE_BONUS, playerStats } from './combat.js';
import { enemyAttackOf, inPack } from './bands.js';
import { packOf } from './enemies.js';
import { crackedSeals, keeperRage, sealedFoe } from './keepers.js';
import { SEALED } from '../data/expeditionTuning.js';
import { deckCards } from './deck.js';
import { battleRulesOf } from './battleFlow.js';

/** The four readings, easiest first. */
export const THREATS = Object.freeze(['beneath', 'fair', 'dangerous', 'beyond']);

/** A score under each bound reads as that threat; at or over the last, `beyond`. */
export const THREAT_BOUNDS = Object.freeze({ beneath: 0.1, fair: 0.4, dangerous: 0.9 });

/** Actions in a turn of yours, for the estimate: what its energy buys, and the bar's free one (systems/battle.js). */
const TURN = 3.9;
/** The block cards a turn can be counted on for, and what each gives. */
const BLOCKERS = 3;
const CARD_BLOCK = 4.5;
/** How many of those a hand nearly always holds. */
const SURE_BLOCKERS = 2;
/** The share of every blow that lands anyway: the hands with no block in them. */
const LEAK = 0.16;
/** What a strike adds to your attack, for the estimate (a Slash). */
const STRIKE_BONUS = 2.5;
/** Each technique in the run deck is worth this much more damage, up to MOST_DECK in all. */
const PER_TECHNIQUE = 0.09;
const MOST_DECK = 1.05;
/** What one that broke itself on your block does next (systems/battle.js): nothing, wide open. */
const THROWN = Object.freeze({ kind: 'wait', open: 4 });
/** A fight this long is not one you win. */
const MOST_TURNS = 40;
/** What a technique counts for in the deck's worth, by rarity, in common ones (a build given); and a honed one, as much again by this. */
const RARITY_WORTH = Object.freeze({ common: 1, uncommon: 1, rare: 1.25, epic: 1.7, legendary: 2 });
const HONED_WORTH = 0.25;
/** What a point of Burn laid on deals before it dies away (it loses a third a turn), as a share of itself. */
const BURN_RUN = 2;
/** The cards a turn plays (systems/battle.js: two count), for what a deck's Burn and spells come to a turn. */
const CARDS_A_TURN = 2;
/** The share of a turn's blows that are cards: two of them, and the bar's Attack. */
const CARD_SHARE = CARDS_A_TURN / (CARDS_A_TURN + 1);
/** Guard is one of the two or three things a turn blocks with: its bonus counts for this share of every block. */
const GUARD_SHARE = 0.5;
/** What a rule that gives a card or an energy more a turn is worth, in actions; and a card fewer drawn. */
const MORE_ACTION = 0.8;
const DRAWN_LESS = 0.2;
/** Ward lasts from turn to turn, so it is worth this much block. */
const WARD_WORTH = 1.5;
/** Cards drawn a turn (systems/battle.js BATTLE_HAND), and how much surer of a block card in hand each card more drawn makes you. */
const HAND = 4;
const DRAW_SURE = 0.5;

/**
 * The block a turn's Guard or Skill adds under `rules` (data/relics.js; systems/battle.js): Guard's own, Lamplit's
 * (Glow is plentiful), Rooted's (the blows worth reading are heavy ones) and its first, a link's brace from the
 * Skill, and the Ward either gives.
 */
const guarding = (r) => (r.guardPlus ?? 0) + (r.guardSpend ?? 0) + (r.guardCharge ?? 0) + (r.guardFirst ?? 0) + (r.skillBrace ?? 0)
  + WARD_WORTH * ((r.guardWard ?? 0) + (r.skillWard ?? 0));

/**
 * What the estimate reads of a build (the header's **The build**), or null for none. `build`:
 * `{ cards: { id: n }, honed?: [id], rules?: {…}, focus?: n }` (the deck, the cards honed, the fight's rules
 * and the Focus it starts with: systems/battleFlow.js). `gear`: the ids that are gear cards, not techniques
 * (they are in every deck: only techniques add to its worth).
 */
export function buildShape(build, attack) {
  if (!build?.cards) return null;
  const rules = build.rules ?? {};
  const honed = new Set(build.honed ?? []);
  const focus = (build.focus ?? 0) + (rules.startFocus ?? 0);
  let strikes = 0; let spells = 0; let spellCards = 0; let burn = 0; let size = 0; let worth = 0;
  for (const [id, n] of Object.entries(build.cards)) {
    const base = battleCardDef(id);
    if (!base || !(n > 0)) continue;
    size += n;
    const c = honed.has(id) && base.plus ? { ...base, ...base.plus } : base;
    if (base.kind === 'technique') worth += n * (RARITY_WORTH[base.rarity] ?? 1) * (honed.has(id) ? 1 + HONED_WORTH : 1);
    if (c.burn) burn += n * (c.burn + (rules.burnPlus ?? 0));
    if (!c.attack) continue;
    const hits = c.attack.hits ?? 1;
    if (c.attack.spell) { spells += n * Math.max(1, c.attack.bonus + focus) * hits; spellCards += n; }
    else strikes += n * Math.max(1, attack + c.attack.bonus) * hits;
  }
  const blows = strikes + spells;
  return {
    // The share of a turn's blows that are spells, and what a spell comes to: the cards' share of them, and the
    // bar's Attack is steel whatever the deck (CARD_SHARE of a turn's blows are cards).
    spells: blows > 0 ? (CARD_SHARE * spells) / blows : 0,
    spellPower: spellCards > 0 ? spells / spellCards : 0,
    // What its Burn deals a turn: the cards a turn plays, of a deck this size.
    burn: size > 0 ? (BURN_RUN * burn * CARDS_A_TURN) / size : 0,
    worth,
    // Block: from block cards, and what Guard or the Skill adds, as block or Ward (gear's riders and links).
    block: (rules.blockPlus ?? 0) - (rules.blockLess ?? 0) + GUARD_SHARE * guarding(rules),
    ward: rules.startWard ?? 0,
    thorns: rules.thorns ?? 0,
    twin: rules.twinStrike ? 1 : 0,
    actions: MORE_ACTION * ((rules.cardsMore ?? 0) + (rules.energy ?? 0)) - DRAWN_LESS * (rules.drawLess ?? 0),
    draw: rules.draw ?? 0,
  };
}

/**
 * The threat score of `foe` against `you`: about the share of your health
 * the fight would cost (Infinity: you would not bring it down). Pure.
 * @param {{ health: number, attack: number, defense: number, techniques?: number, against?: number, build?: object }} you
 *   (`against`: how many of them there are, if this is one of a pack; `after`: the turns before you get to it;
 *   `build`: the deck and the rules it fights under, for `buildShape`: without it the deck is a count of techniques)
 * @param {{ type: string, health: number, maxHealth?: number, attack: number, affixes?: string[], cracked?: string[] }} foe
 */
export function threatScore(you, foe) {
  const def = ENEMY_TYPES[foe.type];
  const affixes = foe.affixes ?? [];
  const has = (id) => affixes.includes(id);
  const maxHealth = foe.maxHealth ?? foe.health;
  // The build, if one is given: what the count of techniques can't say (`buildShape`). `spell` is the share of your blows that are spells.
  const b = buildShape(you.build, you.attack);
  const spell = b?.spells ?? 0;
  const ENERGY = TURN + (b?.actions ?? 0);
  const BLOCK = Math.max(1, CARD_BLOCK + (b?.block ?? 0));
  // More cards drawn: a block card in hand more surely, and fewer hands with none (`leak`).
  const drawn = b?.draw ?? 0;
  const sure = Math.min(BLOCKERS, SURE_BLOCKERS + DRAW_SURE * drawn);
  const leak = (LEAK * HAND) / (HAND + drawn);
  const deck = 1 + Math.min(MOST_DECK, PER_TECHNIQUE * (b ? Math.max(b.worth, you.techniques ?? 0) : you.techniques ?? 0));
  // A shroud (an elite's affix; a standing stone's own) halves the spells; a step's does for its turn (below).
  const dulls = (t) => (has('shrouded') || t?.id === 'standingStone' || t?.id === 'shrouded' ? 0.5 : 1);
  const steel = Math.max(1, you.attack + STRIKE_BONUS - def.defense) * deck;
  const cast = Math.max(1, b?.spellPower ?? 0) * deck;
  // What one action of yours deals: steel through its armour, and the spells' share past it, at their own power.
  const strikeNow = (t) => (1 - spell) * steel + spell * cast * dulls(t);
  // Burn: what the deck lays on a turn (none on the fireborn, or on stone).
  const burns = def.fireborn || def.trait?.id === 'standingStone' ? 0 : b?.burn ?? 0;
  const through = (attack) => Math.max(1, attack - you.defense);
  // A rallying one's company: two more at half health, fighting too.
  let health = foe.health * (has('rallying') ? 2 : 1);
  const crowd = has('rallying') ? 1.8 : 1;
  let attack = foe.attack;
  // (Sealed ground's beasts raise their block as a warded elite does: data/expeditionTuning.js SEALED.)
  const sealedBlock = foe.sealed ? SEALED.block : 0;
  let block = (has('warded') ? AFFIXES.warded.block : 0) + sealedBlock;
  let fury = 0;
  let rage = 0;
  // (Ward to start with soaks the first of it.)
  let taken = -(b?.ward ?? 0);
  const share = 1 + ((you.against ?? 1) - 1) / 2;
  let trait = def.trait ?? null;
  // An unrested one's second rising: a spell or Burn keeps it down, so the spells' share of your blows does, and Burn half the time.
  if (trait?.id === 'unrested') health += (trait.back / 2) * (1 - spell) * (burns > 0 ? 0.5 : 1);
  // You block a blow whole if you can, unless its every turn is such a blow: then one action always strikes.
  const lull = def.pattern.some((s) => s.kind !== 'attack' || through(attack + (s.more ?? 0)) * (s.hits ?? 1) <= (ENERGY - 1) * BLOCK);
  const most = lull ? BLOCKERS : ENERGY - 1;
  // The most block a turn puts up against a blow (as below: a third block card counts for half).
  const wall = () => Math.min(most, sure) * BLOCK + Math.max(0, most - sure) * BLOCK * 0.5;
  // One that watches you answers the last thing you do (systems/battle.js `turnTo`). The plain way through is the
  // cheaper of two: block first and strike last, so it answers the strike and your block meets it; or guard with one
  // action and take what it turns on you.
  const leftOf = (s) => {
    const blow = through(attack + (s.on === 'block' ? s.by * BLOCK : 0) + (s.more ?? 0) - (s.less ?? 0)) * (s.hits ?? 1);
    return s.past ? blow : Math.max(blow * leak, blow - wall());
  };
  const watched = (w) => (leftOf(w.answers.strike) <= leftOf(w.answers.guard) ? w.answers.strike : w.answers.guard);
  let at = 0; // where it is in its pattern
  let thrown = false;
  for (let turn = 0; turn < MOST_TURNS; turn++) {
    const pattern = patternOf(def, Math.min(maxHealth, health), maxHealth, foe.cracked);
    const phase = phaseOf(def, Math.min(maxHealth, health), maxHealth);
    const shown = pattern[at % pattern.length];
    const cracked = !!shown.aspect && !!foe.cracked?.includes(shown.aspect);
    const step = thrown ? THROWN : shown.kind === 'watch' ? watched(shown) : cracked ? { ...shown, ...shown.crack } : shown;
    trait = traitNow(foe.type, { aspect: shown.aspect, cracked, shroud: step.shroud });
    if (!thrown && !step.stays) at += 1; // (Thrown off its feet, its pattern waits for it.)
    thrown = false;
    // What it means to do this turn, and so how many of your actions go on block.
    let coming = 0;
    // (A flurry of small blows is the easiest kind to dodge whole or turn on armor: counted at three quarters.)
    // (What it feeds on: you are in that state about half the time; Spores and Glow, a few of them.)
    const prey = step.on ? step.by * (step.on === 'spores' ? 3 : step.on === 'glow' ? 2 : step.on === 'block' ? BLOCK : 0.5) : 0;
    if (step.kind === 'attack') coming = through(attack + prey + (step.vent ? rage : 0) + (step.more ?? 0) - (step.less ?? 0) + (step.charge ? CHARGE_BONUS : 0)) * (step.hits ?? 1) * ((step.hits ?? 1) > 1 ? 0.75 : 1) * crowd;
    let strikes = ENERGY;
    const strike = strikeNow(trait);
    // A blow from behind its ward: break the ward with this turn's strikes and it never comes.
    if (step.kind === 'attack' && step.behind && strike * ENERGY > block) coming = 0;
    // (A charge that breaks on block: worth as many as it takes.)
    // (`past`: one action of guard, and all of the blow.)
    const blockers = step.past ? 1 : Math.min(most, Math.ceil(Math.max(coming, step.breaks && coming > 0 ? step.breaks : 0) / BLOCK));
    strikes -= blockers;
    // (A hand rarely holds a third block card: it counts for half.)
    // (Against a pack, each of them meets only its share of your block: some of the blows are stopped by felling or stopping who deals them.)
    const blocked = step.past ? 0 : (Math.min(blockers, sure) * BLOCK + Math.max(0, blockers - sure) * BLOCK * 0.5) / share;
    const past = Math.max(0, coming - blocked);
    if (step.breaks && coming > 0 && blocked >= step.breaks) thrown = true;
    let hurt = coming > 0 ? Math.max(coming * leak, past) : 0;
    // A bleeding bite takes hold when some of it gets past your block, which now and then it does.
    if (coming > 0 && step.bleed) hurt += step.bleed * 1.5 * (past > 0 ? 1 : 0.35);
    // What it lays on you, as health: it takes hold when some of the blow gets past, or always from a wait.
    const lands = step.kind === 'wait' ? 1 : coming > 0 ? (past > 0 ? 0.8 : 0.2) : 0;
    hurt += lands * ((step.chill ?? 0) * 1.2 + (step.spores ?? 0) * 0.8 + (step.grip ? 3 : 0));
    if (step.drain) health = Math.min(maxHealth, health + step.drain * past * 0.5);
    // What your strikes do: a stance is struck once and answered, an opening pays more, block soaks first.
    const each = strike + (step.kind === 'wait' ? step.open ?? 0 : 0);
    // A stance: you block first and strike once, so its answer lands on your block.
    if (step.kind === 'counter') {
      const answer = through(attack - (step.less ?? 0));
      // (A spell is not answered: the spells' share of the turn is cast as on any other, and the stance answers the rest.)
      strikes = 1 + spell * (strikes - 1);
      hurt += Math.max(answer * leak, answer - (ENERGY - 1) * BLOCK) * (1 - spell);
    }
    // A vengeful one answers every strike; some of yours go round it (spells, reach) or land behind block.
    if (has('vengeful')) hurt += through(Math.ceil(attack * AFFIXES.vengeful.share)) * strikes * 0.25 * (1 - spell);
    const turned = ((trait?.id === 'thickHide' && strikes > 0 ? trait.block : 0) + (trait?.id === 'scatter' ? trait.less * Math.max(0, strikes - 1) : 0)) * (1 - spell);
    // The first strike landing twice (a rule of the build): one more blow of steel a turn you strike in.
    const twice = b?.twin && strikes > 0 ? (1 - spell) * steel : 0;
    // Thorns: what strikes you is struck.
    const pricked = coming > 0 ? (b?.thorns ?? 0) * (step.hits ?? 1) : 0;
    // (One of a pack still to be got to is not struck yet.)
    // (An unbowed one loses at most that much a round.)
    const rawDealt = turn < (you.after ?? 0) ? 0 : Math.max(0, each * strikes + twice - block - turned) + burns + pricked;
    const dealt = Math.min(def.unbowed ?? Infinity, rawDealt);
    // One that digs in when held to it (a keeper's `unbowedRage`) hits harder from then on.
    if (def.unbowedRage && rawDealt >= def.unbowed) attack += def.unbowedRage;
    // One that drinks light: the spells a turn casts feed it.
    if (trait?.id === 'drinksLight') attack += trait.rage * CARDS_A_TURN * spell;
    if (trait?.id === 'provoked' && step.kind === 'attack') attack += trait.rage * blockers;
    if (step.vent) { attack -= rage; rage = 0; }
    const edge = def.staged && phase < def.phases.length ? Math.ceil(def.phases[phase].below * maxHealth) - 1 : 0;
    if (edge > 0 && health - dealt <= edge) {
      // (Into its next phase: it reels, so this turn's blow never comes, and it begins again.)
      health = edge;
      at = 0;
      block = 0;
      continue;
    }
    health -= dealt;
    taken += hurt;
    if (health <= 0 && trait?.id === 'embers') taken += Math.max(0, trait.harm + rage - BLOCK / share);
    if (health <= 0) return (Math.max(0, taken) * (has('wakeful') ? 1.05 : 1)) / Math.max(1, you.health);
    // Its turn: block down, then what it does.
    block = 0;
    if (step.kind === 'guard' || step.kind === 'ward') block += step.block;
    // (A roar, or a step that ends with its attack grown: a warden's ward, a keeper's clock. data/enemies.js)
    if (step.rage) { const more = step.balk ? step.rage / 2 : step.rage; attack += more; rage += more; }
    // Regrowth (data/enemies.js `trait`): it grows back health each turn it is not bleeding. The estimate's
    // strikes are plain ones, so it is counted at half: a deck with any Bleed in it stops most of it.
    if (trait?.id === 'regrowth') health = Math.min(def.staged && phase > 0 ? Math.ceil(def.phases[phase - 1].below * maxHealth) - 1 : maxHealth, health + trait.heal / 2);
    if (has('enraged') && fury < AFFIXES.enraged.most) { fury += AFFIXES.enraged.rage; attack += AFFIXES.enraged.rage; }
    if (has('warded')) block += AFFIXES.warded.block;
    block += sealedBlock;
  }
  return Infinity;
}

/** The reading for a score: one of THREATS. */
export function threatWord(score) {
  if (score < THREAT_BOUNDS.beneath) return 'beneath';
  if (score < THREAT_BOUNDS.fair) return 'fair';
  if (score < THREAT_BOUNDS.dangerous) return 'dangerous';
  return 'beyond';
}

/**
 * The score of several enemies fought at once: each met with its share of your block, and they fall one after
 * another, the cheapest first, so each after the first has a turn more to hurt you before you get to it.
 */
export function packScore(you, foes) {
  const alone = foes.map((f) => ({ f, s: threatScore({ ...you, against: foes.length }, f) })).sort((a, b) => a.s - b.s);
  return alone.reduce((n, { f, s }, i) => n + (i ? threatScore({ ...you, against: foes.length, after: i }, f) : s), 0);
}

/**
 * How `enemy` (a roster enemy: systems/enemies.js) reads against the player now: one of THREATS. One of a pack
 * (data/encounters.js) reads as the pack does, which is what would come.
 */
export function threatOf(game, enemy) {
  const p = game.player;
  const { attack, defense, focus } = playerStats(p);
  // The build as a fight would be given it: the run deck, what is honed, and the rules of gear, relics and the ground stood on.
  const build = { cards: deckCards(game), honed: p.deck?.honed ?? [], rules: battleRulesOf(game), focus };
  const you = { health: p.health, attack, defense, techniques: p.deck?.techniques?.length ?? 0, build };
  const foeOf = (e) => ({
    type: e.type, health: e.health, maxHealth: e.maxHealth,
    attack: enemyAttackOf(game, e) + keeperRage(game, e), affixes: e.elite ?? [],
    ...(ENEMY_TYPES[e.type].guardian ? { cracked: crackedSeals(game) } : {}),
    ...(sealedFoe(game, e) ? { sealed: true } : {}),
  });
  const pack = inPack(enemy) && game.enemies ? packOf(game, enemy) : [enemy];
  return threatWord(packScore(you, (pack.length ? pack : [enemy]).map(foeOf)));
}
