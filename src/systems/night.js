/**
 * Nightfall, camp and the nightly tick (G05; design: docs/EXPEDITION_DECK.md
 * §4, decisions in docs/gameplay/README.md).
 *
 *  - **Nightfall** (`checkNightfall`): night falls when the stride pool can't
 *    pay for the cheapest action there is (the cheapest step onto a
 *    neighbouring hex, or a Gather or Interact in reach) and the hand holds
 *    no playable card. On sanctuary ground night never forces itself, since
 *    acting there is free. Enemies are ignored: whether a hex is free to
 *    step on changes as they move, and night should not flicker with them.
 *    At nightfall the only way on is to make camp: waiting is refused.
 *  - **Camp** (the `camp` action, core/actions.js): allowed at any time on an
 *    expedition, one turn and no stride. `campPreview` is what the camp
 *    screen shows before it is confirmed.
 *  - **The nightly tick** (`makeCamp`), in order:
 *     1. supper: eat one food-like item (`food`, then `rations`; README
 *        decision 9). With none, lose NIGHT.hungerDamage health and go
 *        Hungry: one card fewer at the next dawn. If that takes the last
 *        health, the tick stops there and the condition reaction
 *        (systems/combat.js) runs the defeat;
 *     2. weariness: a Weary card is shuffled into the draw pile;
 *     3. Rest (if chosen): eat NIGHT.restFood more food and take one Weary
 *        card out, so the next day starts no wearier. It is checked after
 *        weariness so that resting always helps. Rest needs supper *and*
 *        its own food: it is refused unless the pack holds
 *        supperFood + restFood food;
 *     4. threat: `game.expedition.threat` goes up (nothing reads it until G09);
 *     5. ambush roll: none yet (G09);
 *     6. dawn: the hand is discarded, unspent stride and the day's effects
 *        are lost, and a new hand is drawn: HAND_SIZE, one fewer if Hungry,
 *        one fewer after Rest.
 *
 * Expedition state (`game.expedition`, saved): `nights` camped, `threat`,
 * and `hungry` (the last supper was missed; cleared by the next one). A new
 * expedition starts again from 0 with the restored starting deck
 * (systems/expedition.js), which is how a return to the sanctuary clears
 * Weary cards, threat and the night count.
 *
 * Simulation only (no DOM).
 */
import { DIRECTIONS, hexNeighbor } from '../world/hex.js';
import { NIGHT, HAND_SIZE } from '../data/deckTuning.js';
import { cardDef } from '../data/movementCards.js';
import { dayClock } from '../core/clock.js';
import { countOf, removeItem } from './inventory.js';
import { inSanctuaryWard } from './enemies.js';
import { checkGather } from './gathering.js';
import { checkInteract } from './pois.js';
import { stepStride, strideCost } from './stride.js';

/** Food-like items eaten at supper and for Rest, in the order they are eaten (README decision 9). */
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
 * `'open'`. What each means for ambushes is G09's (deckTuning THREAT.ambushChance
 * via `CAMP_RISK`).
 */
export function campSite(world, at) {
  if (inSanctuaryWard(world, at)) return 'sanctuary';
  const around = [at, ...DIRECTIONS.map((_, i) => hexNeighbor(at, i))];
  if (around.some((h) => LAIRS.includes(world.poiAt?.(h)?.type))) return 'lair';
  const t = world.tileAt(at);
  return t && WOODS.includes(t.terrain) ? 'woods' : 'open';
}

/** The ambush risk of each camp site (keys of deckTuning THREAT.ambushChance; G09 reads it). */
export const CAMP_RISK = Object.freeze({ sanctuary: 'none', woods: 'low', open: 'normal', lair: 'high' });

// ---------------------------------------------------------------- nightfall

/**
 * The stride of the cheapest action the player could take now: a step onto
 * any walkable neighbour (enemies ignored), or a Gather or Interact in
 * reach. Infinity if there is none.
 */
export function cheapestAction(game) {
  const here = game.player.position;
  const ctx = { world: game.world, isWalked: game.memory.isWalked, effect: game.deck.activeEffect() };
  let best = Infinity;
  for (let i = 0; i < DIRECTIONS.length; i++) {
    const to = hexNeighbor(here, i);
    if (game.world.has(to)) best = Math.min(best, stepStride(ctx, to));
  }
  for (const at of [here, ...DIRECTIONS.map((_, i) => hexNeighbor(here, i))]) {
    if (best === 0) break;
    if (checkGather(game, at).ok) best = Math.min(best, strideCost(game, { type: 'gather', at }));
    if (checkInteract(game, at).ok) best = Math.min(best, strideCost(game, { type: 'interact', at }));
  }
  return best;
}

/** Playable cards in the hand. */
const playableInHand = (deck) => deck.hand().filter((id) => cardDef(id).playable).length;

/**
 * Has night fallen? True when the pool can't pay for the cheapest action
 * and no card in the hand can be played; never on sanctuary ground, nor
 * during a battle (G08), nor between expeditions.
 * @returns {{ night: boolean, cheapest: number, pool: number }}
 */
export function checkNightfall(game) {
  const pool = game.deck ? game.deck.pool() : 0;
  if (!game.deck || game.battle || game.expedition?.status !== 'active' || inSanctuaryWard(game.world, game.player.position)) {
    return { night: false, cheapest: 0, pool };
  }
  if (playableInHand(game.deck) > 0) return { night: false, cheapest: 0, pool };
  const cheapest = cheapestAction(game);
  return { night: pool < cheapest, cheapest, pool };
}

/** The expedition's day clock now (core/clock.js dayClock): day from the nights, part from today's hand. */
export function dayClockOf(game) {
  const today = game.deck ? game.deck.today() : { drawn: 0, played: 0 };
  return dayClock({ nights: game.expedition?.nights ?? 0, ...today, nightfall: checkNightfall(game).night });
}

// ---------------------------------------------------------------- camp

/** Food a camp needs: supper, plus Rest's food if resting. */
const foodNeeded = (rest) => NIGHT.supperFood + (rest ? NIGHT.restFood : 0);

/** Cards drawn at the next dawn. */
const dawnHand = (hungry, rest) => Math.max(0, HAND_SIZE - (hungry ? NIGHT.hungryHandPenalty : 0) - (rest ? NIGHT.restHandPenalty : 0));

const wearyIn = (deck) => deck.cardCounts().weary ?? 0;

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
 *   weary: { now, after, afterRest }, hand: { plain, rest }, rest: { ok, reason?, food },
 *   nightfall, ambush: null }`. `ambush` is G09's (null: not known yet).
 */
export function campPreview(game) {
  const inv = game.player.inventory;
  const food = foodCount(inv);
  const fed = food >= NIGHT.supperFood;
  const item = fed ? FOOD_ITEMS.find((id) => countOf(inv, id) > 0) : null;
  const site = campSite(game.world, game.player.position);
  const weary = wearyIn(game.deck);
  const after = weary + NIGHT.wearyPerNight;
  const restCheck = checkCamp(game, { rest: true });
  return {
    site,
    risk: CAMP_RISK[site],
    night: (game.expedition?.nights ?? 0) + 1,
    food,
    supper: { item, damage: fed ? 0 : NIGHT.hungerDamage, hungry: !fed },
    foodAfter: Math.max(0, food - NIGHT.supperFood),
    weary: { now: weary, after, afterRest: Math.max(0, after - NIGHT.restWearyRemoved) },
    hand: { plain: dawnHand(!fed, false), rest: dawnHand(false, true) },
    rest: restCheck.ok ? { ok: true, food: NIGHT.restFood } : { ok: false, reason: restCheck.reason, food: NIGHT.restFood },
    nightfall: checkNightfall(game).night,
    ambush: null,
  };
}

/**
 * Make camp and run the night (validated). Returns the events, in order:
 *  - `camped { night, at, site, rest }`;
 *  - `supper { item | null, eaten, left, damage, health, maxHealth, hungry }`;
 *    if it was the last of the player's health, nothing else follows;
 *  - `weary { added, count }`;
 *  - `rested { eaten, removed, count, left }` when resting;
 *  - `threat { level }`;
 *  - `dawn { day, night, drawn, hand, lost, hungry, rested, weary }`: `drawn`
 *    the cards drawn, `lost` the stride lost.
 */
export function makeCamp(game, action) {
  const x = game.expedition;
  const p = game.player;
  const deck = game.deck;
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
  if (p.health <= 0) return events; // the condition reaction runs the defeat

  // 2. Weariness, shuffled into the draw pile.
  let added = 0;
  for (let i = 0; i < NIGHT.wearyPerNight; i++) if (deck.addCard('weary', 'deck').ok) added++;
  events.push({ type: 'weary', added, count: wearyIn(deck) });

  // 3. Rest: more food, one Weary card out.
  if (rest) {
    const restEaten = eatFood(p.inventory, NIGHT.restFood);
    let removed = 0;
    for (let i = 0; i < NIGHT.restWearyRemoved; i++) if (deck.removeCard('weary').ok) removed++;
    events.push({ type: 'rested', eaten: restEaten, removed, count: wearyIn(deck), left: foodCount(p.inventory) });
  }

  // 4. The wild wakes (read from G09).
  x.threat += NIGHT.threatPerNight;
  events.push({ type: 'threat', level: x.threat });

  // 5. Ambush roll: G09.

  // 6. Dawn.
  const lost = deck.clearPool();
  deck.discardHand();
  const drawn = deck.drawHand(night + 1, dawnHand(x.hungry, rest));
  events.push({
    type: 'dawn', day: night + 1, night, drawn: drawn.length, hand: drawn, lost, hungry: x.hungry, rested: rest, weary: wearyIn(deck),
  });
  return events;
}
