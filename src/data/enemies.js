/**
 * Enemy archetypes: stats and behaviour parameters (gameplay only; the art
 * lives in src/render/enemyArt.js).
 *
 * - health / attack / defense: combat stats (systems/battle.js). A blow
 *   deals attack − defense (at least 1); block then soaks it up.
 * - pattern: what it does in a battle, turn after turn, round and round
 *   (systems/battle.js shows each step as its intent a turn ahead). A step
 *   is `{ kind, name?, … }`:
 *    - `attack`: a blow. `hits` strikes that many times; `charge: true`
 *      adds the charge bonus; `bleed: n` leaves you bleeding if any of it
 *      gets through your block; `more: n` is that much more attack;
 *      `behind: true` is a blow struck from behind its own block: it only
 *      comes if the enemy still holds some block when its turn comes, so
 *      breaking the block stops the blow;
 *    - `wait`: nothing this turn (a boar gathering itself, a wisp
 *      drawing in light): the warning before a heavy blow. `open: n`:
 *      it is off balance while it shows this, and each card that strikes it
 *      deals n more (on its first hit); `block: n`: it takes up that much
 *      block as it waits, until it acts again (a wisp shielding its light);
 *    - `counter`: a stance, in force while it is shown: each card that
 *      strikes it and leaves it standing brings a blow straight back, its
 *      attack less `less` (`bleed: n` as for an attack);
 *    - `guard`: `block` for itself until it acts again;
 *    - `ward`: `block` for every enemy in the fight;
 *    - `roar`: `rage` more attack for the rest of the fight.
 *   A `wait`, `counter` or `guard` step may carry `rage` too: as the step
 *   ends (its own turn), its attack grows by that much for the rest of the
 *   fight. It is the clock on a long fight: a keeper of the stair's seals
 *   grows stronger each time its pattern comes round.
 *   What the countries' creatures add (2026-12-15; each a plain number or
 *   flag, said in the intent, so any type may use them):
 *    - `chill: n`, `spores: n`, `grip: n`: what a step lays on you: Chill,
 *      Spores, or a hold of that strength (the statuses are explained in
 *      systems/battle.js). On an `attack` (Chill also on a `counter`) they
 *      take hold only if some of the blow gets through your block, as Bleed
 *      does; on a `wait` there is nothing to block, and they always do;
 *    - `on` with `by` (an `attack`): it deals `by` more while you are in
 *      the state `on` names, one of PREY: `bleed`, `chill`, `hold`; for
 *      `spores` and `glow`, `by` more for each you have. What one step lays
 *      on you the next one uses, so the first is worth stopping;
 *    - `drain: n` (an `attack`, a `counter`): it heals n for each point of
 *      damage that gets through. It never heals back over a phase it has
 *      fallen out of;
 *    - `breaks: n` (an `attack`): meet the blow with n block or more (Ward
 *      counts) and the enemy breaks on it: it loses its next turn, off
 *      balance (systems/battle.js THROWN);
 *    - `balk: n` (a `wait`, `guard` or `roar`): take n health or more from
 *      it before its turn and the step comes to nothing;
 *    - `vent: true` (an `attack`): its Rage counts twice in this blow, and
 *      is all spent by it.
 *   What the Stair-warden adds (2026-12-16; any type may use them):
 *    - `aspect`: while it shows this step it wears the mark of a keeper of
 *      the stair's seals (ASPECTS: `stone`, `thorn`, `iron`) and has that
 *      keeper's trait. `crack: { … }`: the step's numbers once that
 *      keeper's seal is cracked (an enemy's `cracked` list, systems/battle.js).
 *      A pattern of nothing but marks opens with the whole ones (`patternOf`);
 *    - `past: true` (an `attack`): it goes past your block; Ward and a dodge
 *      still meet it. With `on: 'block'` it turns your own guard on you.
 *      `pastWard: true` beside it: it goes past Ward too, and only a dodge meets it;
 *    - `watch` (a kind of its own): `answers: { strike, guard, still }`,
 *      three steps, of which it carries out the one your turn chose: the last
 *      thing you did that struck it (`strike`) or put up a guard (`guard`),
 *      or neither (`still`). What it shows changes as you play;
 *    - `stays: true`: its pattern waits: the same step comes round again;
 *    - `shroud: true` (a wait, guard or ward step of an enemy with no trait
 *      of its own): while it shows this step it is shrouded (`traitNow`):
 *      spells do half as much. Cast on its other turns.
 *   `name` is what the step is called on screen (ui/battleText.js) when
 *   its kind doesn't say enough.
 * - phases (optional): `[{ below, pattern }]`, in order of falling health:
 *   once its health is under `below` (a share of its maximum, 0–1) it
 *   follows that pattern instead (`patternOf`). Every phase's pattern is as
 *   long as the first, so the rhythm of its turns carries over.
 * - unbowed (optional, a whole number): it loses no more than this much
 *   health a round (from the start of your turn, every source together: what
 *   it has lost since, `hurt`, counts), and no block is kept against it (a
 *   Standing Stone's `keepBlock`). A guardian's: a deck that hits like a
 *   landslide still has to outlast it.
 * - unbowedRage (optional, with `unbowed`): the first time in a round it is
 *   held to its `unbowed`, it digs in for this much more attack for the
 *   rest of the fight. A keeper's: a deck that never reaches the cap meets
 *   the keeper as it was, one that hits like a landslide meets a keeper
 *   that hits harder each round it is held.
 * - staged (optional, with `phases`): the names of its phases, the first
 *   included. No phase of a staged enemy can be skipped: harm that would carry
 *   it past a threshold stops there. Crossing one it reels: what it showed is
 *   off, its ward is down, and its next turn is lost; then the new phase's
 *   pattern begins from its first step (so it may be of any length).
 * - guardian (optional): it holds a pass (data/pois.js `pass`). It is never
 *   placed on the map: its site's scene brings it (data/events/pass.js). Its
 *   numbers are its own (no distance tier, never an elite), it can't be put
 *   to sleep, and each Wake band above Quiet gives it GUARDIAN.attackPerBand
 *   more attack (systems/bands.js).
 * - keeper (optional): one of the three that keep the stair's seals
 *   (data/expeditionTuning.js KEEPERS). It holds a fallen keep, a great ruin,
 *   as its guard (world/enemyPlacement.js), and is met nowhere else. Like a
 *   guardian its numbers are its own (no distance tier, no guard's share,
 *   never an elite) and it can't be put to sleep. Its trait names the kind
 *   of harm that goes through its health quickly.
 * - lord (optional): it rules a country (data/countries.js) and holds its
 *   lair as its guard (world/enemyPlacement.js), and is met nowhere else. As
 *   a keeper's, its numbers are its own and it can't be put to sleep.
 * - trait (optional): the one habit of yours it punishes, so that it asks
 *   for a different plan from the next beast (systems/battle.js; a chip on
 *   its plate, ui/battleText.js). `{ id, name, about, … }`, one of TRAITS:
 *    - `scatter` (`less`): each card after the first that strikes it in a
 *      turn deals `less` less on every hit: one heavy blow, not a flurry;
 *    - `thickHide` (`block`): the first card that strikes it each turn
 *      meets `block` more block (a spell, or a blow that pierces or sunders,
 *      goes round it, and so do Bleed and Burn): make the first blow count;
 *    - `provoked` (`rage`): each card that gives you block, played while it
 *      shows an attack, gives it `rage` more attack for the rest of the
 *      fight: end it quickly rather than hide from it;
 *    - `brittle` (`from`): a single hit of `from` or more does half as much
 *      again: break it with weight, not with many small blows.
 *    - `unrested` (`over`, `back`): the first time it falls it gets up
 *      again with `back` health, losing its turn to it, unless what felled
 *      it was a spell, Burn, or a hit with `over` or more to spare: finish
 *      it properly;
 *    - `embers` (`harm`): when it falls it bursts, for `harm` and its Rage,
 *      over you (block and Ward soak it) and every other enemy: choose when
 *      and beside what it dies;
 *    - `drinksLight` (`rage`): each spell that strikes it and leaves it
 *      standing gives it `rage` more attack for the rest of the fight (once a
 *      card, however many times it strikes): put it out with steel;
 *    - `fireborn`: the chip of a `fireborn` enemy (below) that has no other
 *      trait;
 *    - `shrouded`: what a step's `shroud` gives for that turn (SHROUDED): a
 *      spell does half as much (rounded up) on each hit. No type has it as
 *      its own.
 *   A keeper's trait is what it is weak to:
 *    - `emptyMail`: it can't be made to bleed (its armour, `defense`, is what
 *      turns blades; spells and Burn pass it as they pass any armour);
 *    - `standingStone` (`from`): Bleed and Burn don't take hold, a spell does
 *      half as much (rounded up) on each hit, and a single strike (not a
 *      spell) of `from` or more does half as much again;
 *    - `regrowth` (`heal`): at the start of its turn it grows back `heal`
 *      health (never above its maximum), unless it is bleeding.
 * - fireborn (optional, `true`): it can't be made to burn: Burn doesn't take
 *   hold on it (a spell's own harm still lands). Said in its trait's words.
 * - hurtGuard (optional): below half health it guards for this much block
 *   instead of its step, on a seeded 1-in-3 roll.
 * - detectRange: hex distance at which an idle enemy notices the player on
 *   the map. Kept at or below the player's sight radius (mapMemory
 *   SIGHT_RADIUS = 4), so anything that starts hunting you is in sight.
 * - leashRange: a hunting enemy gives up when the player is farther than
 *   this (hex distance), then walks back to where it lives.
 * - territory (optional): a hunting enemy also gives up once chasing would
 *   take it farther than this from home.
 * - moveEvery: on the map it moves on turns divisible by this.
 * - charge (optional): on the map, when the player is exactly `charge`
 *   hexes away in a straight line with clear ground between, it dashes in.
 * - attackRange: hex distance it engages from on the map (1: adjacent).
 * - loot: what it leaves when it falls, `[weight, { item: count }]`; which
 *   entry is fixed per enemy by the world seed (enemyPlacement.js
 *   rollLoot). Enemy tables are the same everywhere, so they may hold tier
 *   1 cards only.
 * - habitat: suitability 0..1 of each terrain for a roaming spawn
 *   (src/world/enemyPlacement.js). A type with none never roams: it is met
 *   only as a site's guard (data/guards.js), in a scene, or as the Hound.
 * - from (optional): it roams only this many hexes or more from the
 *   sanctuary (bears and wisps keep to the Mid Wilds and beyond). A type
 *   that never roams (no habitat: the warden husk) holds no site nearer
 *   than that either (data/guards.js).
 * (Which types hold which sites is data/guards.js.)
 * - hunter (optional, W10): it never gives up the hunt and is never placed
 *   on the map: the Hound (systems/hound.js).
 */
import { freezeLootTable, validateLootTable } from './items.js';
import { ENEMY_DEFS } from './enemies/types.js';
import { COUNTRY_ENEMY_DEFS } from './enemies/countryTypes.js';

// The definitions (data/enemies/types.js, and the countries' own: data/enemies/countryTypes.js). Their order is the order of ENEMY_TYPE_IDS.
const defs = [...ENEMY_DEFS, ...COUNTRY_ENEMY_DEFS];

function freezeType(d) {
  Object.freeze(d.habitat);
  for (const pattern of [d.pattern,...(d.phases ?? []).map(ph=>ph.pattern)]) {
    for (const step of pattern) {
      if (step.crack) Object.freeze(step.crack);
      if (step.answers) { Object.values(step.answers).forEach(Object.freeze); Object.freeze(step.answers); }
      Object.freeze(step);
    }
    Object.freeze(pattern);
  }
  d.phases?.forEach(Object.freeze);
  if (d.phases) Object.freeze(d.phases);
  if (d.staged) Object.freeze(d.staged);
  if (d.guards) Object.freeze(d.guards);
  if (d.trait) Object.freeze(d.trait);
  freezeLootTable(d.loot);
  return Object.freeze(d);
}

/** Enemy archetypes keyed by id. */
export let ENEMY_TYPES = Object.freeze(Object.fromEntries(defs.map((d) => [d.id, freezeType(d)])));

/** The campaign module can supply its own encounter-only foes. The first
 * land keeps its placement list and ordering, even after a round trip. */
export function supplyShoreEnemies(types) {
  const catalogue={...ENEMY_TYPES};
  for (const d of types) {
    const problems=validateEnemyType(d);
    if (!d.shore || Object.keys(d.habitat).length || Object.hasOwn(catalogue,d.id) || problems.length) {
      throw new Error('Invalid island enemy '+d.id+' '+problems.join(', '));
    }
    catalogue[d.id]=freezeType(d);
  }
  ENEMY_TYPES=Object.freeze(catalogue);
}

/** First-land archetype ids in placement order. */
export const ENEMY_TYPE_IDS = Object.freeze(defs.map((d) => d.id));

/** The keepers of the stair's seals (data note `keeper`), in the order they are placed: the nearest keep to the sanctuary first. */
export const KEEPER_IDS = Object.freeze(defs.filter((d) => d.keeper).map((d) => d.id));

/** The lords of the countries (data note `lord`), in the order of data/countries.js. */
export const LORD_IDS = Object.freeze(defs.filter((d) => d.lord).map((d) => d.id));

/** Does an enemy of type `id` keep its own numbers, whatever the tier or the site (a guardian, a keeper or a lord)? */
export const ownNumbers = (id) => !!(ENEMY_TYPES[id]?.guardian || ENEMY_TYPES[id]?.keeper || ENEMY_TYPES[id]?.lord);

/**
 * The pattern `def` follows with `health` of `maxHealth` left: its own, or
 * that of the last phase its health has fallen under (data note `phases`).
 * A pattern that is all marks (data note `aspect`) opens with those still
 * whole, then takes up the `cracked` ones, each in the order it is written.
 */
export function patternOf(def, health, maxHealth, cracked = []) {
  let pattern = def.pattern;
  for (const ph of def.phases ?? []) if (health < ph.below * maxHealth) pattern = ph.pattern;
  if (cracked.length === 0 || !pattern.every((s) => s.aspect)) return pattern;
  const broken = (s) => cracked.includes(s.aspect);
  return [...pattern.filter((s) => !broken(s)), ...pattern.filter(broken)];
}

/** Which phase `def` is in with `health` of `maxHealth` left: 0 for its own pattern, then 1, 2… */
export function phaseOf(def, health, maxHealth) {
  let phase = 0;
  (def.phases ?? []).forEach((ph, i) => { if (health < ph.below * maxHealth) phase = i + 1; });
  return phase;
}

/** What phase `phase` of enemy type `id` is called (data note `staged`), or null. */
export const phaseName = (id, phase) => ENEMY_TYPES[id]?.staged?.[phase] ?? null;

/**
 * The marks of the stair's seals (data note `aspect`), in the order the Stair-warden takes them up (the whole ones first): each with the
 * `keeper` it belongs to and the trait it gives while it is worn, `whole` or `cracked` (its keeper beaten). A
 * cracked mark keeps its keeper's weakness and loses most of its strength.
 */
export const ASPECTS = Object.freeze({
  stone: Object.freeze({
    id: 'stone', keeper: 'stoneKeeper',
    whole: Object.freeze({ id: 'standingStone', name: 'Stone', about: 'this turn Bleed and Burn don’t take hold, and spells do half. A single strike of 12 or more does half as much again.', from: 12 }),
    cracked: Object.freeze({ id: 'brittle', name: 'Cracked stone', about: 'you broke this seal, so nothing is turned. This turn a single hit of 12 or more does half as much again.', from: 12 }),
  }),
  thorn: Object.freeze({
    id: 'thorn', keeper: 'thornKeeper',
    whole: Object.freeze({ id: 'regrowth', name: 'Thorn', about: 'at the end of this turn it grows back 12 health, unless it is bleeding.', heal: 12 }),
    cracked: Object.freeze({ id: 'regrowth', name: 'Cracked thorn', about: 'you broke this seal, so it grows back only 2 health at the end of this turn, and none if it is bleeding.', heal: 2 }),
  }),
  iron: Object.freeze({
    id: 'iron', keeper: 'ironKeeper',
    whole: Object.freeze({ id: 'emptyMail', name: 'Iron', about: 'this turn each strike on it is answered, and it can’t be made to bleed. Spells and Burn are not answered.' }),
    cracked: Object.freeze({ id: 'emptyMail', name: 'Cracked iron', about: 'you broke this seal, so its answer is lighter. This turn each strike on it is answered, and it can’t be made to bleed. Spells and Burn are not answered.' }),
  }),
});
export const ASPECT_IDS = Object.freeze(Object.keys(ASPECTS));

/** What a step's `shroud` gives its enemy for that turn (data note `shroud`). */
export const SHROUDED = Object.freeze({ id: 'shrouded', name: 'Shrouded', about: 'this turn spells do half as much against it.' });

/** The trait an enemy of type `id` has while it shows `intent`: its own, or the mark's it wears, or a shroud's, or null. */
export const traitNow = (id, intent = null) => ENEMY_TYPES[id]?.trait ?? (intent?.aspect ? ASPECTS[intent.aspect][intent.cracked ? 'cracked' : 'whole'] : intent?.shroud ? SHROUDED : null);

/** What a `watch` step answers, by what your turn came to (data note `watch`). */
export const ANSWERS = Object.freeze(['strike', 'guard', 'still']);

/** The traits an enemy may have (data note `trait`), and the number each carries (null: none). */
export const TRAITS = Object.freeze({ scatter: 'less', thickHide: 'block', provoked: 'rage', brittle: 'from', unrested: 'over', embers: 'harm', drinksLight: 'rage', fireborn: null, shrouded: null, emptyMail: null, standingStone: 'from', regrowth: 'heal' });

/** The kinds of step a pattern may hold. */
export const STEP_KINDS = Object.freeze(['attack', 'wait', 'counter', 'guard', 'ward', 'roar', 'watch']);

/** The largest values a step may carry (saves are checked against them). */
export const STEP_LIMITS = Object.freeze({ hits: 6, bleed: 9, block: 30, rage: 9, open: 9, less: 30, more: 30, staunch: 9, chill: 3, spores: 6, grip: 30, drain: 3, breaks: 30, balk: 30, by: 12 });

/** The states of yours a blow may deal more on (data note `on`): each with whether `by` counts once or for each you have. */
export const PREY = Object.freeze({ bleed: 'once', chill: 'once', hold: 'once', spores: 'each', glow: 'each', block: 'each' });

const posInt = (v) => Number.isInteger(v) && v >= 1;

/** Problem with one pattern step (a string), or null. */
export function stepProblem(step) {
  if (!step || typeof step !== 'object' || Array.isArray(step) || !STEP_KINDS.includes(step.kind)) return 'unknown step';
  if (step.kind === 'watch') return watchProblem(step);
  const allowed = { attack: ['hits', 'bleed', 'charge', 'more', 'behind', 'chill', 'spores', 'grip', 'on', 'by', 'drain', 'breaks', 'vent', 'past', 'pastWard', 'less'], wait: ['open', 'block', 'rage', 'chill', 'spores', 'grip', 'balk', 'shroud'], counter: ['less', 'bleed', 'rage', 'chill', 'drain'], guard: ['block', 'staunch', 'rage', 'balk', 'shroud'], ward: ['block', 'shroud'], roar: ['rage', 'balk'] }[step.kind];
  for (const [k, v] of Object.entries(step)) {
    if (k === 'kind') continue;
    if (k === 'name') { if (typeof v !== 'string' || !v) return 'a step name must be text'; continue; }
    if (k === 'stays') { if (v !== true) return 'stays must be true'; continue; }
    if (k === 'aspect') { if (!Object.hasOwn(ASPECTS, v)) return 'aspect must name one of the seals'; continue; }
    if (k === 'crack') {
      if (!step.aspect || !v || typeof v !== 'object' || Array.isArray(v) || 'kind' in v || 'aspect' in v || 'crack' in v) return 'crack must change the numbers of a step with an aspect';
      const { crack: _, ...rest } = step;
      const cp = stepProblem({ ...rest, ...v });
      if (cp) return `cracked: ${cp}`;
      continue;
    }
    if (!allowed.includes(k)) return `a ${step.kind} step can't have ${k}`;
    if (k === 'on') { if (!Object.hasOwn(PREY, v)) return 'on must name a state of yours'; continue; }
    if (k === 'charge' || k === 'behind' || k === 'vent' || k === 'past' || k === 'pastWard' || k === 'shroud') { if (v !== true) return `${k} must be true`; continue; }
    if (!posInt(v) || v > STEP_LIMITS[k]) return `${k} is out of range`;
  }
  if ((step.kind === 'guard' || step.kind === 'ward') && !step.block) return `a ${step.kind} step needs block`;
  if ((step.on === undefined) !== (step.by === undefined)) return 'on and by go together';
  if (step.pastWard && !step.past) return 'pastWard needs past';
  if (step.kind === 'roar' && !step.rage) return 'a roar step needs rage';
  return null;
}

/** Problem with a `watch` step (a string), or null: one plain step for each of ANSWERS, one of them a blow. */
function watchProblem(step) {
  if (Object.keys(step).some((k) => !['kind', 'name', 'answers'].includes(k))) return 'a watch step has only a name and its answers';
  if (step.name !== undefined && (typeof step.name !== 'string' || !step.name)) return 'a step name must be text';
  const a = step.answers;
  if (!a || typeof a !== 'object' || Array.isArray(a) || Object.keys(a).sort().join() !== [...ANSWERS].sort().join()) return `a watch step needs an answer to each of ${ANSWERS.join(', ')}`;
  for (const id of ANSWERS) {
    const p = a[id]?.kind === 'watch' ? 'a watch can’t answer with another' : stepProblem(a[id]);
    if (p) return `answer ${id}: ${p}`;
  }
  return ANSWERS.some((id) => a[id].kind === 'attack') ? null : 'a watch step must answer something with a blow';
}

/** Does a step ever strike you on its own turn? */
const canStrike = (s) => s?.kind === 'attack' || s?.kind === 'watch';

/** Check one archetype; returns a list of problems (empty if valid). */
export function validateEnemyType(d, sightRadius = 4) {
  const p = [];
  if (typeof d.id !== 'string' || !d.id) p.push('missing id');
  if (typeof d.name !== 'string' || !d.name) p.push(`${d.id}: missing name`);
  for (const k of ['health', 'attack', 'detectRange', 'leashRange', 'moveEvery', 'attackRange']) {
    if (!posInt(d[k])) p.push(`${d.id}: ${k} must be an integer >= 1`);
  }
  if (!Number.isInteger(d.defense) || d.defense < 0) p.push(`${d.id}: defense must be an integer >= 0`);
  if (d.detectRange > sightRadius) p.push(`${d.id}: detectRange must not exceed the player's sight`);
  if (d.leashRange <= d.detectRange) p.push(`${d.id}: leashRange must exceed detectRange`);
  if (d.territory !== undefined && !posInt(d.territory)) p.push(`${d.id}: territory must be an integer >= 1`);
  if (d.charge !== undefined && !(Number.isInteger(d.charge) && d.charge >= 3 && d.charge <= d.detectRange)) {
    p.push(`${d.id}: charge must be an integer in 3..detectRange`);
  }
  if (!Array.isArray(d.pattern) || d.pattern.length === 0) p.push(`${d.id}: needs a pattern`);
  else {
    d.pattern.forEach((s, i) => { const sp = stepProblem(s); if (sp) p.push(`${d.id}: pattern step ${i + 1}: ${sp}`); });
    if (!d.pattern.some(canStrike)) p.push(`${d.id}: a pattern must attack sometime`);
  }
  if (d.phases !== undefined) {
    if (!Array.isArray(d.phases) || d.phases.length === 0) p.push(`${d.id}: phases must be a non-empty list`);
    else {
      let last = 1;
      d.phases.forEach((ph, i) => {
        const what = `${d.id}: phase ${i + 1}`;
        if (!ph || typeof ph !== 'object' || !(ph.below > 0 && ph.below < last)) p.push(`${what}: below must be a share under the phase before`);
        else last = ph.below;
        if (!Array.isArray(ph?.pattern) || ph.pattern.length === 0) p.push(`${what}: needs a pattern`);
        else if (d.staged === undefined && ph.pattern.length !== d.pattern?.length) p.push(`${what}: its pattern must be as long as the first`);
        else {
          ph.pattern.forEach((s, j) => { const sp = stepProblem(s); if (sp) p.push(`${what} step ${j + 1}: ${sp}`); });
          if (!ph.pattern.some(canStrike)) p.push(`${what}: a pattern must attack sometime`);
        }
      });
    }
  }
  if (d.unbowed !== undefined && (!Number.isSafeInteger(d.unbowed) || d.unbowed < 1 || d.unbowed > 99)) p.push(`${d.id}: unbowed must be a whole number from 1 to 99`);
  if (d.unbowedRage !== undefined && (d.unbowed === undefined || !Number.isSafeInteger(d.unbowedRage) || d.unbowedRage < 1 || d.unbowedRage > 9)) p.push(`${d.id}: unbowedRage must be a whole number from 1 to 9, with unbowed`);
  if (d.staged !== undefined && (!Array.isArray(d.staged) || d.staged.length !== (d.phases?.length ?? 0) + 1 || d.staged.length < 2 || d.staged.some((n) => typeof n !== 'string' || !n))) p.push(`${d.id}: staged must name each of its phases`);
  if (d.trait !== undefined) {
    const t = d.trait;
    if (!t || typeof t !== 'object' || !Object.hasOwn(TRAITS, t.id) || typeof t.name !== 'string' || !t.name || typeof t.about !== 'string' || !t.about || (TRAITS[t.id] !== null && (!posInt(t[TRAITS[t.id]]) || t[TRAITS[t.id]] > 30))) {
      p.push(`${d.id}: trait must be { id, name, about } of a known kind, with its number`);
    }
    if (t?.id === 'unrested' && (!posInt(t.back) || t.back > d.health)) p.push(`${d.id}: an unrested one needs the health it gets up with (back)`);
    if (t?.id === 'shrouded') p.push(`${d.id}: shrouded is a step's (shroud), not a type's own trait`);
    if (t?.id === 'fireborn' && d.fireborn !== true) p.push(`${d.id}: a fireborn trait needs fireborn: true`);
  }
  if (d.fireborn !== undefined && d.fireborn !== true) p.push(`${d.id}: fireborn must be true when given`);
  // (A fireborn one says so on its plate: in a trait of its own.)
  if (d.fireborn === true && d.trait === undefined) p.push(`${d.id}: a fireborn one needs a trait that says so`);
  if (d.trait !== undefined && [...(d.pattern ?? []), ...(d.phases ?? []).flatMap((ph) => ph?.pattern ?? [])].some((s) => s?.shroud)) p.push(`${d.id}: a step can shroud only an enemy with no trait of its own`);
  if (d.guardian !== undefined && d.guardian !== true) p.push(`${d.id}: guardian must be true when given`);
  if (d.keeper !== undefined && d.keeper !== true) p.push(`${d.id}: keeper must be true when given`);
  if (d.keeper && (d.guardian || d.hunter || Object.keys(d.habitat ?? {}).length || !d.trait)) p.push(`${d.id}: a keeper is neither a guardian nor a hunter, never roams, and has a trait`);
  if (d.lord !== undefined && d.lord !== true) p.push(`${d.id}: lord must be true when given`);
  if (d.lord && (d.guardian || d.keeper || d.hunter || Object.keys(d.habitat ?? {}).length)) p.push(`${d.id}: a lord is no guardian, keeper or hunter, and never roams`);
  if (d.hurtGuard !== undefined && !posInt(d.hurtGuard)) p.push(`${d.id}: hurtGuard must be an integer >= 1`);
  if (d.from !== undefined && !posInt(d.from)) p.push(`${d.id}: from must be an integer >= 1`);
  if (d.guards !== undefined) {
    const g = d.guards;
    if (!g || typeof g.site !== 'string' || !posInt(g.from) || !(g.share > 0 && g.share <= 1)) p.push(`${d.id}: guards must be { site, from, share }`);
  }
  if (typeof d.behaviour !== 'string' || !d.behaviour) p.push(`${d.id}: missing behaviour text`);
  if (d.hunter !== undefined && d.hunter !== true) p.push(`${d.id}: hunter must be true when given`);
  p.push(...validateLootTable(d.loot, `${d.id} loot`, { maxGearTier: 2 }));
  for (const [t, v] of Object.entries(d.habitat ?? {})) {
    if (typeof v !== 'number' || !(v > 0 && v <= 1)) p.push(`${d.id}: habitat.${t} must be in (0, 1]`);
  }
  return p;
}
