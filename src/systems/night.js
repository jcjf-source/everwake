/**
 * Nightfall, camp and the nightly tick.
 *
 *  - **Nightfall** (`checkNightfall`): night falls when remaining stamina can't
 *    pay for the cheapest available action (the cheapest step onto a
 *    neighbouring hex, or a Gather or Interact in reach). Never on sanctuary
 *    ground, during a battle, or between expeditions. Enemies are ignored so
 *    nightfall does not flicker as they move. At nightfall, waiting is refused
 *    and the only way on is to make camp.
 *  - **Camp** (`camp` action, core/actions.js): allowed at any time on an
 *    expedition, one turn and no stamina. `campPreview` builds the camp
 *    dialog's preview before confirmation.
 *  - **The nightly tick** (`makeCamp`), in order:
 *     1. supper: eat one food-like item (`food`, then `rations`). With none,
 *        lose NIGHT.hungerDamage health and go Hungry (stamina penalty at dawn).
 *        If that takes the last health, the tick stops there and the
 *        condition reaction runs the defeat;
 *     2. fatigue: `game.expedition.fatigue` increases by NIGHT.fatiguePerNight,
 *        reducing next-day max stamina;
 *     3. Rest (if chosen): eat NIGHT.restFood more food and clear up to
 *        NIGHT.restFatigueCleared fatigue (so a well-fed explorer stays fresher).
 *        Rest needs supper *and* its own food;
 *     4. threat: `game.expedition.threat` increases by NIGHT.threatPerNight
 *        (its effects: systems/threat.js);
 *     5. ambush roll (G09): seeded on (seed, expedition, night), with the
 *        chance from the camp site and tonight's threat (threat.js
 *        ambushChance). On a hit an enemy suited to the place appears beside
 *        the camp (transient) and a battle starts that you cannot avoid. The
 *        ambush comes before dawn (README decision 22): the tick stops here,
 *        leaving `expedition.dawnPending = { rest }`, and dawn breaks when
 *        the battle is won or fled (systems/battleFlow.js endBattle). A
 *        defeat is the usual defeat, with no dawn;
 *     6. dawn (systems/dawn.js breakDawn): any unspent stamina is lost,
 *        stamina refills to `dawnStamina(fatigue, hungry, rest, max)`, and at
 *        threat 2+ extra beasts appear beyond your sight.
 *
 * Simulation only (no DOM).
 */
import { DIRECTIONS, hexNeighbor } from '../world/hex.js';
import { NIGHT } from '../data/expeditionTuning.js';
import { dayClock } from '../core/clock.js';
import { hashInts, toUnit } from '../core/rng.js';
import { ambushChance } from './threat.js';
import { addTransient, beastFor, breakDawn, canSpawnAt, dawnStamina, freeNeighbour } from './dawn.js';
import { startBattle } from './battleFlow.js';
import { countOf, removeItem } from './inventory.js';
import { inSanctuaryWard } from './enemies.js';
import { checkGather } from './gathering.js';
import { checkInteract } from './pois.js';
import { maxStaminaOf, stepStamina, staminaCost } from './stamina.js';

/** Food-like items eaten at supper and for Rest, in the order they are eaten. */
export const FOOD_ITEMS = Object.freeze(['food', 'rations']);

/** Food-like units carried. */
export const foodCount = (inventory) => FOOD_ITEMS.reduce((n, id) => n + countOf(inventory, id), 0);

/** Eat `n` food-like units, `food` first (checked). Returns what was eaten: `{ item: count }`. */
function eatFood(inventory, n) {
  const eaten = {};
  let left = n;
  for (const id of FOOD_ITEMS) {
    const take = Math.min(left, countOf(inventory, id));
    if (take > 0) {
      removeItem(inventory, id, take);
      eaten[id] = take;
      left -= take;
    }
  }
  return eaten;
}

/** Terrain that gives a camp cover (forest, dense forest). */
const WOODS = Object.freeze(['forest', 'denseForest']);
/** Places whose neighbours are dangerous camp sites. */
const LAIRS = Object.freeze(['ruins', 'cave']);

/**
 * Where a camp at `at` would be: `'sanctuary'` (sanctuary ground), `'lair'`
 * (on or next to ruins or a cave), `'woods'` (forest or dense forest), or
 * `'open'`.
 */
export function campSite(world, at) {
  if (inSanctuaryWard(world, at)) return 'sanctuary';
  const around = [at, ...DIRECTIONS.map((_, i) => hexNeighbor(at, i))];
  if (around.some((h) => LAIRS.includes(world.poiAt?.(h)?.type))) return 'lair';
  const t = world.tileAt(at);
  return t && WOODS.includes(t.terrain) ? 'woods' : 'open';
}

/** The ambush risk of each camp site (keys of expeditionTuning THREAT.ambushChance). */
export const CAMP_RISK = Object.freeze({ sanctuary: 'none', woods: 'low', open: 'normal', lair: 'high' });

// ---------------------------------------------------------------- nightfall

/**
 * The stamina of the cheapest action the player could take now: a step onto
 * any walkable neighbour (enemies ignored), or a Gather or Interact in
 * reach. Infinity if there is none.
 */
export function cheapestAction(game) {
  const here = game.player.position;
  const ctx = { world: game.world, isWalked: game.memory.isWalked };
  let best = Infinity;
  for (let i = 0; i < DIRECTIONS.length; i++) {
    const to = hexNeighbor(here, i);
    if (game.world.has(to)) best = Math.min(best, stepStamina(ctx, to));
  }
  for (const at of [here, ...DIRECTIONS.map((_, i) => hexNeighbor(here, i))]) {
    if (best === 0) break;
    if (checkGather(game, at).ok) best = Math.min(best, staminaCost(game, { type: 'gather', at }));
    if (checkInteract(game, at).ok) best = Math.min(best, staminaCost(game, { type: 'interact', at }));
  }
  return best;
}

/**
 * Has night fallen? True when remaining stamina can't pay for the cheapest
 * action; never on sanctuary ground, nor during a battle, nor between expeditions.
 * @returns {{ night: boolean, cheapest: number, stamina: number }}
 */
export function checkNightfall(game) {
  const stamina = game.expedition?.stamina ?? 0;
  if (game.battle || game.expedition?.status !== 'active' || inSanctuaryWard(game.world, game.player.position)) {
    return { night: false, cheapest: 0, stamina };
  }
  const cheapest = cheapestAction(game);
  return { night: stamina < cheapest, cheapest, stamina };
}

/** The expedition's day clock now: day from nights, part from stamina spent today. */
export function dayClockOf(game) {
  const x = game.expedition;
  return dayClock({
    nights: x?.nights ?? 0,
    stamina: x?.stamina ?? maxStaminaOf(game),
    dayStamina: x?.dayStamina ?? maxStaminaOf(game),
    nightfall: checkNightfall(game).night,
  });
}

// ---------------------------------------------------------------- camp

const foodNeeded = (rest) => NIGHT.supperFood + (rest ? NIGHT.restFood : 0);

export { dawnStamina };

const AMBUSH_SALT = 0x0a3b0574;

/** The ambush roll (0..1) for `night` of the expedition under way: a hit if below the chance. */
export const ambushRoll = (game, night) => toUnit(hashInts(((game.world.seedNumber ?? 0) ^ AMBUSH_SALT) >>> 0, game.expedition.number, night, 0));

/**
 * The enemy that would ambush a camp at `at` (G09): a skeleton beside ruins,
 * else the beast that suits the camp's ground (a wolf if none does), on a
 * free neighbour of the camp (or a hex two away). `{ type, at }` or null if
 * there is no room.
 */
export function ambusherFor(game, at, site, salt) {
  const beside = [at, ...DIRECTIONS.map((_, i) => hexNeighbor(at, i))];
  const ruin = site === 'lair' && beside.some((h) => game.world.poiAt?.(h)?.type === 'ruins');
  const type = ruin ? 'skeleton' : beastFor(game, at, salt) ?? 'wolf';
  let h = freeNeighbour(game, at, salt);
  if (!h) {
    for (let i = 0; i < DIRECTIONS.length && !h; i++) {
      const n = hexNeighbor(at, i);
      if (game.world.has(n) && game.world.isWalkable(n)) h = freeNeighbour(game, n, salt);
    }
  }
  return h && canSpawnAt(game, h) ? { type, at: h } : null;
}

/**
 * May the player make camp (`{ type: 'camp', rest? }`)? Changes nothing.
 * Refusals: `badAction` (`rest` not a boolean), `noFood` (Rest without
 * supperFood + restFood food). The pipeline refuses it between expeditions.
 */
export function checkCamp(game, action) {
  if (action.rest !== undefined && typeof action.rest !== 'boolean') return { ok: false, reason: 'badAction' };
  if (action.rest && foodCount(game.player.inventory) < foodNeeded(true)) return { ok: false, reason: 'noFood' };
  return { ok: true };
}

/**
 * What camping here tonight would bring, for the camp screen:
 * `{ site, risk, night, food, supper: { item | null, damage, hungry }, foodAfter,
 *   fatigue: { now, after, afterRest }, stamina: { plain, rest, max }, rest: { ok, reason?, food },
 *   nightfall, threat: { now, after }, ambush }` (`ambush`: tonight's chance, 0..1, at the threat after tonight).
 */
export function campPreview(game) {
  const inv = game.player.inventory;
  const food = foodCount(inv);
  const fed = food >= NIGHT.supperFood;
  const item = fed ? FOOD_ITEMS.find((id) => countOf(inv, id) > 0) : null;
  const site = campSite(game.world, game.player.position);
  const fatigueNow = game.expedition?.fatigue ?? 0;
  const fatigueAfter = fatigueNow + NIGHT.fatiguePerNight;
  const fatigueAfterRest = Math.max(0, fatigueAfter - NIGHT.restFatigueCleared);
  const restCheck = checkCamp(game, { rest: true });
  const threatNow = game.expedition?.threat ?? 0;
  const threatAfter = threatNow + NIGHT.threatPerNight;
  return {
    site,
    risk: CAMP_RISK[site],
    night: (game.expedition?.nights ?? 0) + 1,
    food,
    supper: { item, damage: fed ? 0 : NIGHT.hungerDamage, hungry: !fed },
    foodAfter: Math.max(0, food - NIGHT.supperFood),
    fatigue: { now: fatigueNow, after: fatigueAfter, afterRest: fatigueAfterRest },
    stamina: {
      plain: dawnStamina(fatigueAfter, !fed, false, maxStaminaOf(game)),
      rest: dawnStamina(fatigueAfterRest, !fed, true, maxStaminaOf(game)),
      max: maxStaminaOf(game),
    },
    rest: restCheck.ok ? { ok: true, food: NIGHT.restFood } : { ok: false, reason: restCheck.reason, food: NIGHT.restFood },
    nightfall: checkNightfall(game).night,
    threat: { now: threatNow, after: threatAfter },
    ambush: ambushChance(CAMP_RISK[site], threatAfter),
  };
}

/**
 * Make camp and run the night (validated). Returns the events, in order:
 *  - `camped { night, at, site, rest }`;
 *  - `supper { item | null, eaten, left, damage, health, maxHealth, hungry }`;
 *    if it was the last of the player's health, nothing else follows;
 *  - `fatigue { added, total }`;
 *  - `rested { eaten, cleared, fatigue, left }` when resting;
 *  - `threat { level }`;
 *  - `ambush { night, chance, hit }` (with `id, enemy, at` on a hit, then
 *    the `battleStarted` event; nothing else follows until the battle ends);
 *  - `dawn { day, night, stamina, lost, hungry, rested, fatigue }`, then any
 *    `enemySpawned { id, enemy, at, transient, pair }` (systems/dawn.js).
 */
export function makeCamp(game, action) {
  const x = game.expedition;
  const p = game.player;
  const rest = action.rest === true;
  const at = { q: p.position.q, r: p.position.r };
  x.nights += 1;
  const night = x.nights;
  const events = [{ type: 'camped', night, at, site: campSite(game.world, at), rest }];

  // 1. Supper.
  const fed = foodCount(p.inventory) >= NIGHT.supperFood;
  const eaten = fed ? eatFood(p.inventory, NIGHT.supperFood) : {};
  const damage = fed ? 0 : Math.min(p.health, NIGHT.hungerDamage);
  p.health -= damage;
  x.hungry = !fed;
  events.push({
    type: 'supper', item: Object.keys(eaten)[0] ?? null, eaten, left: foodCount(p.inventory),
    damage, health: p.health, maxHealth: p.maxHealth, hungry: x.hungry,
  });
  if (p.health <= 0) return events;

  // 2. Fatigue accumulates each night.
  x.fatigue += NIGHT.fatiguePerNight;
  events.push({ type: 'fatigue', added: NIGHT.fatiguePerNight, total: x.fatigue });

  // 3. Rest: more food, clear fatigue.
  if (rest) {
    const restEaten = eatFood(p.inventory, NIGHT.restFood);
    const cleared = Math.min(x.fatigue, NIGHT.restFatigueCleared);
    x.fatigue -= cleared;
    events.push({ type: 'rested', eaten: restEaten, cleared, fatigue: x.fatigue, left: foodCount(p.inventory) });
  }

  // 4. The wild wakes (systems/threat.js).
  x.threat += NIGHT.threatPerNight;
  events.push({ type: 'threat', level: x.threat });

  // 5. Ambush roll (G09): before dawn.
  const site = events[0].site;
  const chance = ambushChance(CAMP_RISK[site], x.threat);
  if (chance > 0 && ambushRoll(game, night) < chance) {
    const foe = ambusherFor(game, at, site, hashInts(((game.world.seedNumber ?? 0) ^ AMBUSH_SALT) >>> 0, x.number, night, 1));
    if (foe) {
      const e = addTransient(game, foe.type, foe.at, 'hunting');
      events.push({ type: 'ambush', night, chance, hit: true, id: e.id, enemy: e.type, at: { q: foe.at.q, r: foe.at.r } });
      x.dawnPending = { rest };
      events.push(...startBattle(game, [e]));
      return events;
    }
  }
  events.push({ type: 'ambush', night, chance, hit: false });

  // 6. Dawn.
  events.push(...breakDawn(game, rest));
  return events;
}
