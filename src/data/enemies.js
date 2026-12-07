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
 *   `name` is what the step is called on screen (ui/battleText.js) when
 *   its kind doesn't say enough.
 * - phases (optional): `[{ below, pattern }]`, in order of falling health:
 *   once its health is under `below` (a share of its maximum, 0–1) it
 *   follows that pattern instead (`patternOf`). Every phase's pattern is as
 *   long as the first, so the rhythm of its turns carries over.
 * - guardian (optional): it holds a pass (data/pois.js `pass`). It is never
 *   placed on the map: its site's scene brings it (data/events/pass.js). Its
 *   numbers are its own (no distance tier, never an elite), it can't be put
 *   to sleep, and each Wake band above Quiet gives it GUARDIAN.attackPerBand
 *   more attack (systems/bands.js).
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
 *   sanctuary (bears and wisps keep to the Mid Wilds and beyond).
 * (Which types hold which sites is data/guards.js.)
 * - hunter (optional, W10): it never gives up the hunt and is never placed
 *   on the map: the Hound (systems/hound.js).
 */
import { freezeLootTable, validateLootTable } from './items.js';

const attack = (more = {}) => ({ kind: 'attack', ...more });

const defs = [
  {
    id: 'wolf', name: 'Wolf',
    health: 32, attack: 7, defense: 1,
    pattern: [attack(), attack({ name: 'lunge', more: 1 }), { kind: 'wait', name: 'circle', open: 2 }], hurtGuard: 4,
    detectRange: 4, leashRange: 8, moveEvery: 1, attackRange: 1,
    behaviour: 'Bites, lunges for a harder bite, then circles, off balance. Hurt, it sometimes guards. Notices you from 4 hexes and chases far.',
    loot: [[3, { food: 1 }], [2, { food: 2 }]],
    habitat: { forest: 1, denseForest: 1, hills: 0.8, grassland: 0.45, rocky: 0.4 },
  },
  {
    id: 'boar', name: 'Boar',
    health: 48, attack: 10, defense: 1,
    pattern: [{ kind: 'wait', name: 'windUp', open: 2 }, attack({ name: 'charge', charge: true }), attack()],
    detectRange: 3, leashRange: 5, territory: 5, moveEvery: 1, attackRange: 1, charge: 3,
    trait: { id: 'thickHide', name: 'Thick hide', about: 'the first strike on it each turn meets 4 more block. Spells, Bleed and Burn go round it.', block: 4 },
    behaviour: 'Gathers itself, charges for a heavy blow, then attacks. Stays near its ground. Thick hide: the first strike on it each turn meets 4 more block.',
    loot: [[2, { food: 2 }], [1, { food: 3 }]],
    habitat: { grassland: 0.7, forest: 0.5, sand: 0.3, hills: 0.2 },
  },
  {
    id: 'skeleton', name: 'Skeleton',
    health: 46, attack: 8, defense: 2,
    pattern: [{ kind: 'counter', name: 'parry', less: 3 }, attack()],
    detectRange: 3, leashRange: 10, moveEvery: 2, attackRange: 1,
    trait: { id: 'brittle', name: 'Brittle', about: 'a single hit of 10 or more does half as much again.', from: 10 },
    behaviour: 'Guards ruins. It stands ready to parry, striking back at whatever strikes it, then attacks. Slow, but follows a long way. Brittle: a single hit of 10 or more does half as much again.',
    loot: [[4, { healingPotion: 1 }], [6, { gear: 'inner' }], [2, { card: 'smokeBomb' }]],
    habitat: {},
  },
  {
    id: 'adder', name: 'Adder',
    health: 30, attack: 5, defense: 0,
    pattern: [attack({ name: 'bite', bleed: 2 }), attack({ name: 'bite', bleed: 2 }), { kind: 'counter', name: 'coil', bleed: 2 }],
    detectRange: 2, leashRange: 4, territory: 4, moveEvery: 1, attackRange: 1,
    behaviour: 'A weak bite that leaves you bleeding if it gets through your block. Coiled, it bites whatever strikes it. Notices you only from close by.',
    loot: [[3, { herbs: 1 }], [1, { herbs: 2 }]],
    habitat: { sand: 0.9, rocky: 0.8, grassland: 0.35 },
  },
  {
    id: 'crows', name: 'Crow flock',
    health: 30, attack: 5, defense: 0,
    pattern: [attack({ name: 'mob', hits: 3 }), attack({ name: 'mob', hits: 3 }), { kind: 'guard', name: 'wheel', block: 6 }],
    detectRange: 4, leashRange: 7, moveEvery: 1, attackRange: 1,
    trait: { id: 'scatter', name: 'Scatter', about: 'each strike on it after the first in a turn deals 2 less on every hit.', less: 2 },
    behaviour: 'A flock that strikes three times a turn: armor turns most of it, block soaks the rest. Scatter: each strike on it after the first in a turn deals 2 less.',
    loot: [[3, { food: 1 }], [1, { herbs: 1 }]],
    habitat: { hills: 0.75, rocky: 0.6, grassland: 0.3 },
  },
  {
    id: 'bear', name: 'Bear',
    health: 68, attack: 12, defense: 1, from: 35,
    pattern: [{ kind: 'roar', rage: 3 }, attack(), attack()],
    detectRange: 3, leashRange: 6, territory: 6, moveEvery: 1, attackRange: 1,
    trait: { id: 'provoked', name: 'Provoked', about: 'each block card you play, and each Guard, while it shows an attack gives it 1 more attack for the rest of the fight.', rage: 1 },
    behaviour: 'Roars, and hits harder for the rest of the fight each time. End it quickly. Provoked: each block card or Guard while it shows an attack gives it 1 more attack.',
    loot: [[2, { food: 3 }], [1, { food: 4 }]],
    habitat: { denseForest: 0.95, forest: 0.6, hills: 0.5 },
  },
  {
    id: 'wisp', name: 'Wisp',
    health: 56, attack: 16, defense: 0, from: 28,
    pattern: [{ kind: 'wait', name: 'channel', block: 8 }, { kind: 'wait', name: 'channel', block: 8 }, attack({ name: 'blast' })],
    detectRange: 4, leashRange: 6, moveEvery: 2, attackRange: 1,
    behaviour: 'Draws in light for two turns behind a veil of block, then looses all of it. Break through and put it out, or be ready for the blast.',
    loot: [[2, { herbs: 2 }], [1, { healingPotion: 1 }]],
    habitat: { ruins: 0.9, rocky: 0.55, hills: 0.4, denseForest: 0.4 },
  },
  {
    id: 'husk', name: 'Warden husk',
    health: 56, attack: 8, defense: 2,
    pattern: [{ kind: 'ward', block: 5 }, attack(), attack()],
    detectRange: 3, leashRange: 8, moveEvery: 2, attackRange: 1,
    behaviour: 'What is left of a warden, still in its mail. It raises a ward over everything beside it, then strikes.',
    loot: [[3, { healingPotion: 1 }], [2, { gear: 'mid' }], [2, { card: 'herbalSurge' }]],
    habitat: {},
  },
  {
    // W10 (§5.3): placed at the edge of sight once the Wake reaches Breaking; never leashes.
    id: 'hound', name: 'Hound',
    health: 70, attack: 13, defense: 2,
    pattern: [attack(), { kind: 'counter', name: 'hackles', less: 4 }, attack(), attack({ name: 'maul', bleed: 3 })],
    detectRange: 4, leashRange: 99, moveEvery: 1, attackRange: 1, hunter: true,
    behaviour: 'Comes for those who stay out too long. Never gives up the hunt.',
    loot: [[1, { food: 2 }]],
    habitat: {},
  },
  {
    // The first guardian (docs/THE_CENTRE.md §4.1): it holds the cliff stair out of the first land.
    // Every third turn it raises a ward and strikes from behind it: break the ward and the blow never comes.
    // The ward stops its bleeding (`staunch`), so stacked Bleed alone can't wear it down; hurt, each ward
    // also adds 2 attack (`rage`), so a slow fight that only outlasts it is lost (tools/sim/battles.mjs).
    id: 'stairWarden', name: 'Stair-warden', guardian: true,
    health: 170, attack: 13, defense: 2,
    pattern: [{ kind: 'guard', name: 'raiseWard', block: 18, staunch: 9 }, attack({ name: 'hammer', behind: true, more: 10 }), attack()],
    phases: [{
      below: 0.5,
      pattern: [{ kind: 'guard', name: 'raiseWard', block: 24, staunch: 9, rage: 2 }, attack({ name: 'hammer', behind: true, more: 14 }), attack({ name: 'sweep', hits: 2 })],
    }],
    detectRange: 1, leashRange: 2, moveEvery: 1, attackRange: 1,
    behaviour: 'A great husk on the stair. It raises a ward, then brings its hammer down from behind it: break the ward first and the blow never comes. Raising the ward stops its bleeding. Hurt, it wards harder, strikes twice, and grows angrier with every ward.',
    // It always leaves a legendary piece (data/gearLoot.js).
    loot: [[1, { healingPotion: 2, legendary: true }]],
    habitat: {},
  },
];

for (const d of defs) {
  Object.freeze(d.habitat);
  for (const step of d.pattern) Object.freeze(step);
  Object.freeze(d.pattern);
  for (const ph of d.phases ?? []) { for (const step of ph.pattern) Object.freeze(step); Object.freeze(ph.pattern); Object.freeze(ph); }
  if (d.phases) Object.freeze(d.phases);
  if (d.guards) Object.freeze(d.guards);
  if (d.trait) Object.freeze(d.trait);
  freezeLootTable(d.loot);
  Object.freeze(d);
}

/** Enemy archetypes keyed by id. */
export const ENEMY_TYPES = Object.freeze(Object.fromEntries(defs.map((d) => [d.id, d])));

/** Archetype ids in a stable order. */
export const ENEMY_TYPE_IDS = Object.freeze(defs.map((d) => d.id));

/**
 * The pattern `def` follows with `health` of `maxHealth` left: its own, or
 * that of the last phase its health has fallen under (data note `phases`).
 */
export function patternOf(def, health, maxHealth) {
  let pattern = def.pattern;
  for (const ph of def.phases ?? []) if (health < ph.below * maxHealth) pattern = ph.pattern;
  return pattern;
}

/** Which phase `def` is in with `health` of `maxHealth` left: 0 for its own pattern, then 1, 2… */
export function phaseOf(def, health, maxHealth) {
  let phase = 0;
  (def.phases ?? []).forEach((ph, i) => { if (health < ph.below * maxHealth) phase = i + 1; });
  return phase;
}

/** The traits an enemy may have (data note `trait`), and the number each carries. */
export const TRAITS = Object.freeze({ scatter: 'less', thickHide: 'block', provoked: 'rage', brittle: 'from' });

/** The kinds of step a pattern may hold. */
export const STEP_KINDS = Object.freeze(['attack', 'wait', 'counter', 'guard', 'ward', 'roar']);

/** The largest values a step may carry (saves are checked against them). */
export const STEP_LIMITS = Object.freeze({ hits: 6, bleed: 9, block: 30, rage: 9, open: 9, less: 30, more: 30, staunch: 9 });

const posInt = (v) => Number.isInteger(v) && v >= 1;

/** Problem with one pattern step (a string), or null. */
export function stepProblem(step) {
  if (!step || typeof step !== 'object' || Array.isArray(step) || !STEP_KINDS.includes(step.kind)) return 'unknown step';
  const allowed = { attack: ['hits', 'bleed', 'charge', 'more', 'behind'], wait: ['open', 'block'], counter: ['less', 'bleed'], guard: ['block', 'staunch', 'rage'], ward: ['block'], roar: ['rage'] }[step.kind];
  for (const [k, v] of Object.entries(step)) {
    if (k === 'kind') continue;
    if (k === 'name') { if (typeof v !== 'string' || !v) return 'a step name must be text'; continue; }
    if (!allowed.includes(k)) return `a ${step.kind} step can't have ${k}`;
    if (k === 'charge' || k === 'behind') { if (v !== true) return `${k} must be true`; continue; }
    if (!posInt(v) || v > STEP_LIMITS[k]) return `${k} is out of range`;
  }
  if ((step.kind === 'guard' || step.kind === 'ward') && !step.block) return `a ${step.kind} step needs block`;
  if (step.kind === 'roar' && !step.rage) return 'a roar step needs rage';
  return null;
}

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
    if (!d.pattern.some((s) => s.kind === 'attack')) p.push(`${d.id}: a pattern must attack sometime`);
  }
  if (d.phases !== undefined) {
    if (!Array.isArray(d.phases) || d.phases.length === 0) p.push(`${d.id}: phases must be a non-empty list`);
    else {
      let last = 1;
      d.phases.forEach((ph, i) => {
        const what = `${d.id}: phase ${i + 1}`;
        if (!ph || typeof ph !== 'object' || !(ph.below > 0 && ph.below < last)) p.push(`${what}: below must be a share under the phase before`);
        else last = ph.below;
        if (!Array.isArray(ph?.pattern) || ph.pattern.length !== d.pattern?.length) p.push(`${what}: its pattern must be as long as the first`);
        else {
          ph.pattern.forEach((s, j) => { const sp = stepProblem(s); if (sp) p.push(`${what} step ${j + 1}: ${sp}`); });
          if (!ph.pattern.some((s) => s.kind === 'attack')) p.push(`${what}: a pattern must attack sometime`);
        }
      });
    }
  }
  if (d.trait !== undefined) {
    const t = d.trait;
    if (!t || typeof t !== 'object' || !Object.hasOwn(TRAITS, t.id) || typeof t.name !== 'string' || !t.name || typeof t.about !== 'string' || !t.about || !posInt(t[TRAITS[t.id]]) || t[TRAITS[t.id]] > 30) {
      p.push(`${d.id}: trait must be { id, name, about } of a known kind, with its number`);
    }
  }
  if (d.guardian !== undefined && d.guardian !== true) p.push(`${d.id}: guardian must be true when given`);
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
