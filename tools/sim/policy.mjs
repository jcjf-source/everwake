/**
 * The simulated player's choices (G15): where to go, when to turn for home,
 * when and how to camp, how to fight, and what to buy and craft between
 * expeditions. Every choice is made from the game's own state and readouts
 * (homeEstimate, campPreview, battle.options, craftView, upgradeView), and
 * every action goes through the real turn pipeline, so the sim plays the
 * game as it is. Deterministic: no randomness of its own.
 */
import { DIRECTIONS, hexDistance, hexKey, hexNeighbor } from '../../src/world/hex.js';
import { TERRAIN } from '../../src/data/terrain.js';
import { battleCardDef, BASIC_STRIKE, isChargedCard } from '../../src/data/battleCards.js';
import { ITEMS } from '../../src/data/items.js';
import { planRoute } from '../../src/systems/movement.js';
import { homeEstimate, planningCost, stepStamina, staminaCost } from '../../src/systems/stamina.js';
import { CAMP_RISK, campPreview, checkNightfall, foodCount } from '../../src/systems/night.js';
import { ambushChance } from '../../src/systems/threat.js';
import { gatherOptions } from '../../src/systems/gathering.js';
import { interactOptions } from '../../src/systems/pois.js';
import { inSanctuaryWard } from '../../src/systems/enemies.js';
import { countOf } from '../../src/systems/inventory.js';
import { fromBattleAction } from '../../src/systems/battleFlow.js';
import { craft, craftView } from '../../src/systems/crafting.js';
import { buyUpgrade, upgradeView } from '../../src/systems/progression.js';
import { tierIndexOf } from '../../src/world/tiers.js';
import { sceneEvent, scenePick } from '../../src/systems/sites.js';
import { optionsOf, eventContextOf } from '../../src/systems/events.js';

/**
 * The strategies (docs/gameplay/G15-playtest-tuning.md):
 *  - `turnBack`: head home once the Home estimate is above this share of the
 *    stamina the next dawn would bring;
 *  - `homeHealth`: head home below this share of health;
 *  - `rush`: frontier targets are scored by distance from home, and the
 *    stamina rule only applies once the Deep Frontier has been reached;
 *  - `rest`: rest at camp when the food allows;
 *  - `hungryHome`: head home when out of food after a night;
 *  - `ambushHome`: head home once tonight's ambush chance for a camp in
 *    the open (the threat's part of the camp screen's figure) reaches this, so a player near home does not linger
 *    night after night on the stamina floor while threat climbs (null: never).
 */
export const STRATEGIES = Object.freeze({
  cautious: Object.freeze({ id: 'cautious', turnBack: 0.6, homeHealth: 0.5, rush: false, rest: true, hungryHome: true, ambushHome: 0.4 }),
  greedy: Object.freeze({ id: 'greedy', turnBack: 0.9, homeHealth: 0.3, rush: false, rest: false, hungryHome: false, ambushHome: null }),
  rusher: Object.freeze({ id: 'rusher', turnBack: 0.9, homeHealth: 0.3, rush: true, rest: false, hungryHome: false, ambushHome: null }),
});

/** Materials worth gathering up to this many (for crafting and healing). */
const WANT = Object.freeze({ food: 6, herbs: 6, wood: 5, stone: 5 });
/** Upgrades the sim buys, cheapest next level first among these. */
const BUY = Object.freeze(['endurance', 'survivor', 'bandolier', 'scavenger']);

// ---------------------------------------------------------------- the map

/** A small binary heap keyed by `cost`. */
function heap() {
  const a = [];
  return {
    get size() { return a.length; },
    push(x) {
      a.push(x);
      let i = a.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (a[p].cost <= a[i].cost) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
    },
    pop() {
      const top = a[0];
      const last = a.pop();
      if (a.length) {
        a[0] = last;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1; const r = l + 1; let m = i;
          if (l < a.length && a[l].cost < a[m].cost) m = l;
          if (r < a.length && a[r].cost < a[m].cost) m = r;
          if (m === i) break;
          [a[m], a[i]] = [a[i], a[m]]; i = m;
        }
      }
      return top;
    },
  };
}

/** Stamina-cheapest costs from the player to every reachable known hex (enemy hexes avoided). */
function costsFrom(game) {
  const { world, memory } = game;
  const ctx = { world, isWalked: memory.isWalked };
  const start = game.player.position;
  const dist = new Map([[hexKey(start), { h: start, cost: 0 }]]);
  const q = heap();
  q.push({ h: start, cost: 0 });
  while (q.size) {
    const { h, cost } = q.pop();
    if (dist.get(hexKey(h)).cost < cost) continue;
    for (let i = 0; i < DIRECTIONS.length; i++) {
      const n = hexNeighbor(h, i);
      if (!memory.isKnown(n) || game.enemies.at(n)) continue;
      const step = stepStamina(ctx, n);
      if (!Number.isFinite(step)) continue;
      const c = cost + Math.max(step, 0.5);
      const k = hexKey(n);
      if (!dist.has(k) || dist.get(k).cost > c) { dist.set(k, { h: n, cost: c }); q.push({ h: n, cost: c }); }
    }
  }
  return dist;
}

const isFrontier = (game, h) => DIRECTIONS.some((_, i) => {
  const n = hexNeighbor(h, i);
  return game.world.has(n) && !game.memory.isKnown(n);
});

/** Is a node worth gathering (its resource still wanted)? */
const wanted = (game, resource) => countOf(game.player.inventory, resource) < (WANT[resource] ?? 0);

/**
 * The next exploration target: the cheapest frontier hex (or, for the
 * rusher, the one farthest out for its cost), with a pull towards unused
 * places and wanted resource nodes. Null when nothing is left to explore.
 */
function pickTarget(game, strategy) {
  const home = game.world.sanctuary;
  const dist = costsFrom(game);
  let best = null;
  for (const { h, cost } of dist.values()) {
    if (cost === 0) continue;
    let score = Infinity;
    if (isFrontier(game, h)) score = strategy.rush ? cost - 3 * hexDistance(h, home) : cost;
    for (const at of [h, ...DIRECTIONS.map((_, i) => hexNeighbor(h, i))]) {
      const poi = game.world.poiAt?.(at);
      if (poi && game.memory.isKnown(at) && poi.uses > game.changes.poiUsesTaken(at)) score = Math.min(score, cost - 8);
      const node = game.world.resourceAt?.(at);
      if (node && game.memory.isKnown(at) && wanted(game, node.resource) && node.uses > game.changes.gathersTaken(at)) {
        score = Math.min(score, cost - 4);
      }
    }
    if (score < Infinity && (!best || score < best.score)) best = { h, score };
  }
  return best?.h ?? null;
}

/** The route to `to` the game itself would plan (by stamina, around enemies). */
function routeTo(game, to) {
  const avoid = (h) => !!game.enemies.at(h);
  return planRoute(game.world, game.player.position, to, { knows: game.memory.isKnown, avoid, stepCost: planningCost(game) });
}

// ---------------------------------------------------------------- one expedition's choices

/**
 * The world-map player for one expedition. `next(game)` gives the next
 * action (or `{ type: 'camp', rest }`); `note(result)` tells it what happened.
 */
export function createExplorer(strategy) {
  let mode = 'explore';
  let target = null;
  let path = [];
  let turnedAt = null; // { night, reason } when it headed home
  let failures = 0;

  function headHome(game, reason) {
    if (mode === 'home') return;
    mode = 'home';
    turnedAt = { night: game.expedition.nights, reason };
    path = [];
  }

  function shouldTurn(game) {
    const p = game.player;
    if (p.health < strategy.homeHealth * p.maxHealth) return 'health';
    if (strategy.hungryHome && foodCount(p.inventory) === 0 && game.expedition.nights > 0) return 'food';
    const preview = campPreview(game);
    // The threat, not the ground underfoot: the chance a camp in the open would have tonight.
    if (strategy.ambushHome !== null && ambushChance(CAMP_RISK.open, preview.threat.after) >= strategy.ambushHome) return 'threat';
    if (strategy.rush && (game.expedition.tally.deepest ?? 0) < 2) return null;
    const home = homeEstimate(game);
    if (home.status !== 'ok') return null;
    return home.stamina > strategy.turnBack * preview.stamina.plain ? 'stamina' : null;
  }

  function camp(game) {
    const food = foodCount(game.player.inventory);
    const rest = strategy.rest && game.expedition.fatigue > 0 && food >= 4;
    path = [];
    return { type: 'camp', rest };
  }

  const affordable = (game, action) => staminaCost(game, action) <= game.expedition.stamina;

  /** Gear found on the way is worn at once when it is better. */
  function better(game) {
    const inv = game.player.inventory;
    for (const [item, slot] of [['shortSword', 'weapon'], ['ringMail', 'armor']]) {
      if (countOf(inv, item) > 0 && inv.equipped[slot] !== item) return { type: 'equip', item };
    }
    return null;
  }

  /** Heal on the map from the pack (no stamina): herbs first, food only beyond tonight's supper. */
  function heal(game) {
    const p = game.player;
    if (p.health >= 0.6 * p.maxHealth) return null;
    const missing = p.maxHealth - p.health;
    if (countOf(p.inventory, 'herbs') > 0) return { type: 'use', item: 'herbs' };
    if (p.health < 0.4 * p.maxHealth && countOf(p.inventory, 'healingPotion') > 0) return { type: 'use', item: 'healingPotion' };
    if (missing >= ITEMS.food.heal && countOf(p.inventory, 'food') > 2) return { type: 'use', item: 'food' };
    return null;
  }

  function next(game) {
    const x = game.expedition;
    const here = game.player.position;
    const gear = better(game);
    if (gear) return gear;
    const h = heal(game);
    if (h) return h;
    if (mode === 'home' && inSanctuaryWard(game.world, here) && game.clock.turn > x.startTurn) return { type: 'return' };
    if (checkNightfall(game).night) return camp(game);

    if (mode === 'explore') {
      const why = shouldTurn(game);
      if (why) headHome(game, why);
    }
    if (mode === 'explore') {
      // Use what is in reach first.
      const poi = interactOptions(game)[0];
      if (poi && affordable(game, { type: 'interact', at: poi.at })) return { type: 'interact', at: poi.at };
      const node = gatherOptions(game).find((n) => wanted(game, n.node.resource));
      if (node && affordable(game, { type: 'gather', at: node.at })) return { type: 'gather', at: node.at };
      if (!path.length) {
        target = pickTarget(game, strategy);
        if (!target) { headHome(game, 'explored'); return next(game); }
        const r = routeTo(game, target);
        path = r.status === 'ok' ? r.path : [];
        if (!path.length) { failures += 1; if (failures > 20) headHome(game, 'stuck'); return { type: 'wait' }; }
      }
    } else if (!path.length) {
      const r = routeTo(game, game.world.sanctuary);
      path = r.status === 'ok' ? r.path : [];
      if (!path.length) { failures += 1; return failures > 40 ? camp(game) : { type: 'wait' }; }
    }
    const step = { type: 'move', to: path[0] };
    if (!affordable(game, step)) return camp(game);
    return step;
  }

  function note(game, action, result) {
    if (action.type === 'move') {
      if (result.ok) path.shift();
      else path = [];
    }
    if (!result.ok && action.type !== 'move') failures += 1;
    if (result.ok && (result.interrupt || game.battle)) path = [];
  }

  return { next, note, get turnedAt() { return turnedAt; }, get mode() { return mode; } };
}

// ---------------------------------------------------------------- site scenes (W03)

/**
 * The option the sim takes in a site's scene: the first it can take that
 * isn't a gamble while health is under half, else the first it can take;
 * in a reward pick (W04), a heal when under half health, else the first.
 * (A stand-in until W14 tunes the sim for events: it plays them, it
 * doesn't weigh them.)
 */
export function sceneChoice(game) {
  // W04: a reward pick. A heal when under half health, else the first choice; never nothing.
  const offer = scenePick(game);
  if (offer) {
    const low = game.player.health < 0.5 * game.player.maxHealth;
    const heals = (c) => !!c.items && ['healingPotion', 'herbs'].some((id) => c.items[id] > 0);
    const at = low ? offer.choices.findIndex(heals) : -1;
    return { type: 'eventPick', choice: at >= 0 ? at : 0 };
  }
  const options = optionsOf(sceneEvent(game), eventContextOf(game)).filter((o) => o.available);
  const low = game.player.health < 0.5 * game.player.maxHealth;
  const pick = (low && options.find((o) => !o.risk)) || options[0];
  return { type: 'eventChoose', option: pick.index };
}

// ---------------------------------------------------------------- battles

const living = (b) => b.enemies().filter((e) => e.health > 0);

/** The damage option `a` would deal to its target, and whether it kills it (0 for a non-attack). */
function blowOf(b, a) {
  if (a.type === 'strike') {
    const e = living(b).find((x) => x.id === a.target);
    const d = b.previewStrike(a.target, BASIC_STRIKE.bonus).damage;
    return { damage: d, kills: d >= e.health ? 1 : 0 };
  }
  if (a.type !== 'card') return { damage: 0, kills: 0 };
  const card = battleCardDef(b.hand()[a.index]);
  if (!card.attack) return { damage: 0, kills: 0 };
  const from = a.to ?? b.player().position;
  const foes = card.attack.all
    ? living(b).filter((e) => hexDistance(e.position, from) <= card.attack.reach)
    : living(b).filter((e) => e.id === a.target);
  let damage = 0; let kills = 0;
  for (const e of foes) {
    const d = b.previewStrike(e.id, card.attack.bonus, { pierce: !!card.pierce }).damage;
    damage += d;
    if (d >= e.health) kills += 1;
  }
  return { damage, kills };
}

const isCharged = (b, a) => a.type === 'card' && isChargedCard(b.hand()[a.index]);
const cardOf = (b, a) => (a.type === 'card' ? battleCardDef(b.hand()[a.index]) : null);

/**
 * The battle action to take (pipeline form). The policy: when in danger,
 * flee (edge or Smoke Bomb) or heal; a charged card when it kills or a heal
 * is needed; else the best gear card; else the basic actions.
 * `spend: 'free'` plays any charged attack that lands, for a player who
 * spends charges freely (`--spend free`; the default is the frugal policy above).
 */
export function battleChoice(game, { spend = 'frugal' } = {}) {
  const b = game.battle;
  const opts = b.options();
  const p = b.player();
  const share = p.health / p.maxHealth;
  const foes = living(b);
  const adjacent = foes.filter((e) => hexDistance(e.position, p.position) === 1);
  const threatened = foes.some((e) => e.intent && (e.intent.kind === 'attack' || e.intent.kind === 'charge'));
  const pick = (a) => fromBattleAction(a);
  const find = (f) => opts.find(f);

  // Danger: get out, or heal.
  if (share <= 0.3) {
    const flee = find((a) => a.type === 'flee') ?? find((a) => cardOf(b, a)?.fleeAnywhere);
    const surge = find((a) => cardOf(b, a)?.heal);
    const potion = find((a) => a.type === 'use' && a.item === 'healingPotion') ?? find((a) => a.type === 'use' && a.item === 'herbs');
    const kill = opts.filter((a) => blowOf(b, a).kills > 0 && foes.length === 1)[0];
    if (kill) return pick(kill);
    if (flee) return pick(flee);
    if (surge) return pick(surge);
    if (potion) return pick(potion);
    // Head for the edge.
    const toEdge = opts.filter((a) => a.type === 'step').sort((x, y) => hexDistance(y.to, b.origin()) - hexDistance(x.to, b.origin()))[0];
    if (toEdge && !adjacent.length) return pick(toEdge);
  }
  if (share <= 0.5) {
    const surge = find((a) => cardOf(b, a)?.heal);
    if (surge) return pick(surge);
  }

  // A charged strike that kills, or a Whirlwind that hits two or more.
  const charged = opts.filter((a) => isCharged(b, a) && cardOf(b, a).attack)
    .map((a) => ({ a, ...blowOf(b, a) }))
    .filter((x) => x.kills > 0 || (cardOf(b, x.a).attack.all && x.damage >= 2 * 2) || (spend === 'free' && x.damage > 0))
    .sort((x, y) => y.kills - x.kills || y.damage - x.damage)[0];
  if (charged) return pick(charged.a);

  // The best gear attack, or a basic strike.
  const attacks = opts.filter((a) => (a.type === 'strike' || (a.type === 'card' && !isCharged(b, a) && cardOf(b, a).attack)))
    .map((a) => ({ a, ...blowOf(b, a) }))
    .filter((x) => x.damage > 0)
    .sort((x, y) => y.kills - x.kills || y.damage - x.damage || (x.a.to ? 1 : 0) - (y.a.to ? 1 : 0))[0];
  if (attacks) return pick(attacks.a);

  // Nothing to hit: block a blow on its way, else close in.
  if (threatened) {
    const block = opts.filter((a) => a.type === 'card' && !isCharged(b, a) && cardOf(b, a).block && !cardOf(b, a).heal)
      .sort((x, y) => cardOf(b, y).block - cardOf(b, x).block)[0];
    if (block) return pick(block);
  }
  const near = (h) => Math.min(...foes.map((e) => hexDistance(e.position, h)));
  const step = opts.filter((a) => a.type === 'step').sort((x, y) => near(x.to) - near(y.to))[0];
  if (step && near(step.to) < near(p.position) && b.turn() < 30) return pick(step);
  // A stalemate (no way to close in, e.g. a foe across water) or a fight dragging on: leave.
  const flee = find((a) => a.type === 'flee');
  if (flee && (!step || near(step.to) >= near(p.position) || b.turn() >= 30)) return pick(flee);
  if (b.turn() >= 30) {
    const out = opts.filter((a) => a.type === 'step').sort((x, y) => hexDistance(y.to, b.origin()) - hexDistance(x.to, b.origin()))[0];
    if (out) return pick(out);
  }
  const block = find((a) => a.type === 'card' && !isCharged(b, a) && cardOf(b, a).block);
  if (block) return pick(block);
  return pick(step ?? opts[0]);
}

// ---------------------------------------------------------------- the sanctuary

/**
 * Between expeditions: buy upgrades (cheapest next level among BUY, while
 * affordable), then craft cards, highest tier first, while the pouch has
 * room. Returns `{ bought: [id], crafted: [id] }`.
 */
export function prepare(game) {
  const bought = [];
  for (;;) {
    const can = upgradeView(game).filter((u) => BUY.includes(u.id) && u.check.ok).sort((a, b) => a.cost - b.cost || BUY.indexOf(a.id) - BUY.indexOf(b.id))[0];
    if (!can) break;
    buyUpgrade(game, can.id);
    bought.push(can.id);
  }
  const crafted = [];
  for (;;) {
    const can = craftView(game).filter((c) => c.check.ok).sort((a, b) => b.def.tier - a.def.tier)[0];
    if (!can) break;
    craft(game, can.id);
    crafted.push(can.id);
  }
  return { bought, crafted };
}

/** Distance tier of the player's hex (0 inner, 1 mid, 2 deep). */
export const tierHere = (game) => tierIndexOf(game.world, game.player.position);

/** Total charges in the pouch. */
export const chargesOf = (game) => (game.player.pouch ?? []).reduce((n, c) => n + c.charges, 0);

export { TERRAIN };
