/**
 * Threat: how a fight with one enemy looks from where the player stands
 * now, as one of four words. It is the game's answer to enemy levels: no
 * number on the enemy, but a reading of it against you, so the same
 * skeleton is "beyond you" on a first expedition and "a fair fight" later.
 *
 * The reading is an estimate, not the battle rules: `threatScore` walks the
 * enemy's pattern turn by turn with a plain picture of a turn of yours.
 * You have ENERGY actions. Against a blow you spend up to BLOCKERS of them
 * on block (BLOCK each) and take what is left over, plus a small share of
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
 * One that watches you (`watch`) is read as struck and then guarded against
 * with one action every turn (the plain way through it), and a mark it
 * wears (`aspect`) as whole or cracked as the seals stand. One whose phases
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
 * Simulation only (no DOM).
 */
import { ENEMY_TYPES, patternOf, phaseOf, traitNow } from '../data/enemies.js';
import { AFFIXES } from '../data/elites.js';
import { CHARGE_BONUS, playerStats } from './combat.js';
import { enemyAttackOf, inPack } from './bands.js';
import { packOf } from './enemies.js';
import { crackedSeals } from './keepers.js';

/** The four readings, easiest first. */
export const THREATS = Object.freeze(['beneath', 'fair', 'dangerous', 'beyond']);

/** A score under each bound reads as that threat; at or over the last, `beyond`. */
export const THREAT_BOUNDS = Object.freeze({ beneath: 0.1, fair: 0.4, dangerous: 0.9 });

/** Actions in a turn of yours, for the estimate: what its energy buys, and the bar's free one (systems/battle.js). */
const ENERGY = 3.9;
/** The block cards a turn can be counted on for, and what each gives. */
const BLOCKERS = 3;
const BLOCK = 4.5;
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

/**
 * The threat score of `foe` against `you`: about the share of your health
 * the fight would cost (Infinity: you would not bring it down). Pure.
 * @param {{ health: number, attack: number, defense: number, techniques?: number, against?: number }} you
 *   (`against`: how many of them there are, if this is one of a pack; `after`: the turns before you get to it)
 * @param {{ type: string, health: number, maxHealth?: number, attack: number, affixes?: string[], cracked?: string[] }} foe
 */
export function threatScore(you, foe) {
  const def = ENEMY_TYPES[foe.type];
  const affixes = foe.affixes ?? [];
  const has = (id) => affixes.includes(id);
  const maxHealth = foe.maxHealth ?? foe.health;
  const deck = 1 + Math.min(MOST_DECK, PER_TECHNIQUE * (you.techniques ?? 0));
  const strike = Math.max(1, you.attack + STRIKE_BONUS - def.defense) * deck;
  const through = (attack) => Math.max(1, attack - you.defense);
  // A rallying one's company: two more at half health, fighting too.
  let health = foe.health * (has('rallying') ? 2 : 1);
  const crowd = has('rallying') ? 1.8 : 1;
  let attack = foe.attack;
  let block = has('warded') ? AFFIXES.warded.block : 0;
  let fury = 0;
  let rage = 0;
  let taken = 0;
  const share = 1 + ((you.against ?? 1) - 1) / 2;
  let trait = def.trait ?? null;
  if (trait?.id === 'unrested') health += trait.back / 2;
  // You block a blow whole if you can, unless its every turn is such a blow: then one action always strikes.
  const lull = def.pattern.some((s) => s.kind !== 'attack' || through(attack + (s.more ?? 0)) * (s.hits ?? 1) <= (ENERGY - 1) * BLOCK);
  const most = lull ? BLOCKERS : ENERGY - 1;
  let at = 0; // where it is in its pattern
  let thrown = false;
  for (let turn = 0; turn < MOST_TURNS; turn++) {
    const pattern = patternOf(def, Math.min(maxHealth, health), maxHealth, foe.cracked);
    const phase = phaseOf(def, Math.min(maxHealth, health), maxHealth);
    const shown = pattern[at % pattern.length];
    const cracked = !!shown.aspect && !!foe.cracked?.includes(shown.aspect);
    const step = thrown ? THROWN : shown.kind === 'watch' ? shown.answers.guard : cracked ? { ...shown, ...shown.crack } : shown;
    trait = traitNow(foe.type, { aspect: shown.aspect, cracked });
    if (!thrown && !step.stays) at += 1; // (Thrown off its feet, its pattern waits for it.)
    thrown = false;
    // What it means to do this turn, and so how many of your actions go on block.
    let coming = 0;
    // (A flurry of small blows is the easiest kind to dodge whole or turn on armor: counted at three quarters.)
    // (What it feeds on: you are in that state about half the time; Spores and Glow, a few of them.)
    const prey = step.on ? step.by * (step.on === 'spores' ? 3 : step.on === 'glow' ? 2 : step.on === 'block' ? BLOCK : 0.5) : 0;
    if (step.kind === 'attack') coming = through(attack + prey + (step.vent ? rage : 0) + (step.more ?? 0) - (step.less ?? 0) + (step.charge ? CHARGE_BONUS : 0)) * (step.hits ?? 1) * ((step.hits ?? 1) > 1 ? 0.75 : 1) * crowd;
    let strikes = ENERGY;
    // A blow from behind its ward: break the ward with this turn's strikes and it never comes.
    if (step.kind === 'attack' && step.behind && strike * ENERGY > block) coming = 0;
    // (A charge that breaks on block: worth as many as it takes.)
    // (`past`: one action of guard, and all of the blow.)
    const blockers = step.past ? 1 : Math.min(most, Math.ceil(Math.max(coming, step.breaks && coming > 0 ? step.breaks : 0) / BLOCK));
    strikes -= blockers;
    // (A hand rarely holds a third block card: it counts for half.)
    // (Against a pack, each of them meets only its share of your block: some of the blows are stopped by felling or stopping who deals them.)
    const blocked = step.past ? 0 : (Math.min(blockers, SURE_BLOCKERS) * BLOCK + Math.max(0, blockers - SURE_BLOCKERS) * BLOCK * 0.5) / share;
    const past = Math.max(0, coming - blocked);
    if (step.breaks && coming > 0 && blocked >= step.breaks) thrown = true;
    let hurt = coming > 0 ? Math.max(coming * LEAK, past) : 0;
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
      strikes = 1;
      hurt += Math.max(answer * LEAK, answer - (ENERGY - 1) * BLOCK);
    }
    // A vengeful one answers every strike; some of yours go round it (spells, reach) or land behind block.
    if (has('vengeful')) hurt += through(Math.ceil(attack * AFFIXES.vengeful.share)) * strikes * 0.25;
    const turned = (trait?.id === 'thickHide' && strikes > 0 ? trait.block : 0) + (trait?.id === 'scatter' ? trait.less * Math.max(0, strikes - 1) : 0);
    // (One of a pack still to be got to is not struck yet.)
    const dealt = turn < (you.after ?? 0) ? 0 : Math.max(0, each * strikes - block - turned);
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
    if (health <= 0) return (taken * (has('wakeful') ? 1.05 : 1)) / Math.max(1, you.health);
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
  const { attack, defense } = playerStats(p);
  const you = { health: p.health, attack, defense, techniques: p.deck?.techniques?.length ?? 0 };
  const foeOf = (e) => ({ type: e.type, health: e.health, maxHealth: e.maxHealth, attack: enemyAttackOf(game, e), affixes: e.elite ?? [], ...(ENEMY_TYPES[e.type].guardian ? { cracked: crackedSeals(game) } : {}) });
  const pack = inPack(enemy) && game.enemies ? packOf(game, enemy) : [enemy];
  return threatWord(packScore(you, (pack.length ? pack : [enemy]).map(foeOf)));
}
