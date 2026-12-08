/**
 * The simulated player's choices (G15): where to go, when to turn for home,
 * when to head home, how to fight, and what to buy and craft between
 * expeditions. Every choice is made from the game's own state and readouts
 * (homeEstimate, battle.options, craftView, upgradeView), and
 * every action goes through the real turn pipeline, so the sim plays the
 * game as it is. Deterministic: no randomness of its own.
 */
import { DIRECTIONS, hexDistance, hexEquals, hexKey, hexNeighbor } from '../../src/world/hex.js';
import { TERRAIN } from '../../src/data/terrain.js';
import { WAKE_BANDS } from '../../src/data/expeditionTuning.js';
import { battleCardDef } from '../../src/data/battleCards.js';
import { ENEMY_TYPES } from '../../src/data/enemies.js';
import { ITEMS, itemDef, slotOf } from '../../src/data/items.js';
import { planRoute } from '../../src/systems/movement.js';
import { homeEstimate, routeEstimate, planningCost, stepWake, stepContext } from '../../src/systems/wake.js';
import { recoverOptions, remainsOf } from '../../src/systems/leads.js';
import { attunedOf, isAttuned } from '../../src/systems/waystones.js';
import { groundOf } from '../../src/systems/tools.js';
import { gatherOptions } from '../../src/systems/gathering.js';
import { interactOptions } from '../../src/systems/pois.js';
import { inSanctuaryWard } from '../../src/systems/enemies.js';
import { roomFor, countOf } from '../../src/systems/inventory.js';
import { fromBattleAction } from '../../src/systems/battleFlow.js';
import { craft, craftView } from '../../src/systems/crafting.js';
import { buyUpgrade, upgradeView } from '../../src/systems/progression.js';
import { doResearch, needsOf, researchView, study } from '../../src/systems/research.js';
import { PROJECT_IDS } from '../../src/data/research.js';
import { isMastered, masteryLeft, masteryRank, disciplinesOf } from '../../src/systems/deck.js';
export { masteryRank, disciplinesOf };
import { tierIndexOf } from '../../src/world/tiers.js';
import { sceneEvent, scenePick } from '../../src/systems/sites.js';
import { optionsOf, eventContextOf } from '../../src/systems/events.js';
import { wakestormOf } from '../../src/systems/wakestorm.js';
import { keepOf } from './battleBots.mjs';

/**
 * The strategies (W06: the Wake in place of G15's stamina and nights; W14
 * tunes them against docs/EXPLORATION_REWORK.md §14):
 *  - `turnAt`: head home once the Wake on reaching home (the Home
 *    estimate's `wakeAfter`) would be this or more;
 *  - `homeHealth`: head home below this share of health;
 *  - `harmShare`: past Breaking, head home once the way home would cost
 *    this share of the health left;
 *  - `rush`: frontier targets are scored by distance from home, and the
 *    Wake rule only applies once the Deep Frontier has been reached;
 *  - `holdHealth`: a known waystone nearer than the sanctuary is taken as
 *    the way home (its hold fought) only at this share of health or more,
 *    and when it is reached below Surging (`exitPlan`);
 *  - `leaveAt`: a site met with the Wake this far below `turnAt` (or less)
 *    is left be when it holds nothing the Workshop wants (sceneChoice).
 * Every strategy sets out from the attuned waystone farthest from the
 * sanctuary, as a player would once they have one (`setOutFrom`).
 */
export const STRATEGIES = Object.freeze({
  cautious: Object.freeze({ id: 'cautious', turnAt: 60, homeHealth: 0.5, harmShare: 0.2, rush: false, holdHealth: 0.8, leaveAt: 10 }),
  greedy: Object.freeze({ id: 'greedy', turnAt: 100, homeHealth: 0.3, harmShare: 0.5, rush: false, holdHealth: 0.6, leaveAt: 15 }),
  rusher: Object.freeze({ id: 'rusher', turnAt: 110, homeHealth: 0.3, harmShare: 0.5, rush: true, holdHealth: 0.5, leaveAt: 15 }),
});

/** The healing items in `inventory`, biggest heal first. */
const healingItems = (inventory) => Object.keys(ITEMS)
  .filter((id) => ITEMS[id].kind === 'consumable' && ITEMS[id].heal > 0 && countOf(inventory, id) > 0)
  .sort((a, b) => ITEMS[b].heal - ITEMS[a].heal || a.localeCompare(b));

/** Materials worth gathering up to this many (for crafting, and food for the road; food's cap is 6). */
const WANT = Object.freeze({ food: 6, herbs: 6, wood: 5, stone: 5 });
/** Upgrades the sim buys, cheapest next level first among these. */
const BUY = Object.freeze(['survivor', 'bandolier', 'scavenger', 'wayfarer']);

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

/**
 * An enemy the player can see at `h`: the game routes around enemies in sight only
 * (src/main.js `enemyInfo`), so the bots must not dodge ones the fog hides.
 */
const seenEnemyAt = (game, h) => (game.memory.isVisible(h) ? game.enemies.at(h) : null);

/**
 * Sites the explorer never opens on its way: an attuned waystone (its hold, won, ends the
 * expedition; a player keeps it for when they mean to leave) and the pass (the sim
 * doesn't take on its guardian). Neither is ever spent, so they would pull it forever.
 * A waystone not yet attuned is touched on the way, as any site is: that attunes it,
 * and the expedition goes on.
 */
const skippedSite = (game, h) => {
  const type = game.world.poiAt?.(h)?.type;
  return type === 'pass' || (type === 'waystone' && isAttuned(game, h));
};

/** Wake-cheapest costs (in Wake units) from the player to every reachable known hex (seen enemies' hexes avoided). */
function costsFrom(game) {
  const { memory } = game;
  const ctx = stepContext(game); // W13: tools and the Ward Charm
  const start = game.player.position;
  const dist = new Map([[hexKey(start), { h: start, cost: 0 }]]);
  const q = heap();
  q.push({ h: start, cost: 0 });
  while (q.size) {
    const { h, cost } = q.pop();
    if (dist.get(hexKey(h)).cost < cost) continue;
    for (let i = 0; i < DIRECTIONS.length; i++) {
      const n = hexNeighbor(h, i);
      if (!memory.isKnown(n) || seenEnemyAt(game, n)) continue;
      const step = stepWake(ctx, n);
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

/**
 * How many of `resource` the next Workshop project could use: the most any
 * unfinished project's next level asks for, among those whose other needs
 * (lore read, research done, relics known) are already met.
 */
function researchWant(game, resource) {
  let most = 0;
  for (const id of PROJECT_IDS) {
    const needs = needsOf(game, id);
    if (!needs || needs.some((n) => n.kind !== 'item' && n.have < n.need)) continue;
    for (const n of needs) if (n.kind === 'item' && n.id === resource) most = Math.max(most, n.need);
  }
  return most;
}

/** Worth gathering: under what the bot wants (for crafting, the road, or the next project), and (data/items.js `carry`) room for it in the pack. */
const wanted = (game, resource) => countOf(game.player.inventory, resource) < Math.max(WANT[resource] ?? 0, researchWant(game, resource))
  && roomFor(game.player.inventory, resource) > 0;

/**
 * The next exploration target: the remains it left when it last fell, if
 * they can be reached; else the cheapest frontier hex (or, for the
 * rusher, the one farthest out for its cost), with a pull towards unused
 * places and wanted resource nodes. Null when nothing is left to explore.
 */
function pickTarget(game, strategy) {
  const home = game.world.sanctuary;
  const dist = costsFrom(game);
  const remains = remainsOf(game);
  const fallen = remains && remains.expedition < game.expedition.number ? remains.at : null;
  // What was left where it last fell comes first, as it would for a player: the nearest hex beside it (or on it).
  if (fallen) {
    const by = [fallen, ...DIRECTIONS.map((_, i) => hexNeighbor(fallen, i))].map((h) => dist.get(hexKey(h))).filter((d) => d && d.cost > 0)
      .sort((a, b) => a.cost - b.cost)[0];
    if (by) return by.h;
  }
  let best = null;
  for (const { h, cost } of dist.values()) {
    if (cost === 0) continue;
    let score = Infinity;
    if (isFrontier(game, h)) score = strategy.rush ? cost - 3 * hexDistance(h, home) : cost;
    for (const at of [h, ...DIRECTIONS.map((_, i) => hexNeighbor(h, i))]) {
      const poi = game.world.poiAt?.(at);
      if (poi && game.memory.isKnown(at) && !skippedSite(game, at) && poi.uses > game.changes.poiUsesTaken(at)) score = Math.min(score, cost - 8);
      const node = game.world.resourceAt?.(at);
      if (node && game.memory.isKnown(at) && wanted(game, node.resource) && node.uses > game.changes.gathersTaken(at)) {
        score = Math.min(score, cost - 4);
      }
    }
    if (score < Infinity && (!best || score < best.score)) best = { h, score };
  }
  return best?.h ?? null;
}

/** The route to `to` the game itself would plan (by the Wake, around the enemies in sight). */
function routeTo(game, to) {
  const avoid = (h) => !!seenEnemyAt(game, h);
  return planRoute(groundOf(game), game.player.position, to, { knows: game.memory.isKnown, avoid, stepCost: planningCost(game) });
}

// ---------------------------------------------------------------- the way home

/** A waystone is the way home only when it is reached below Breaking (a hold of two waves at most). */
const HOLD_BELOW = WAKE_BANDS[4].from;

/**
 * The cheapest way to leave from here, by the Wake on arrival: the sanctuary
 * (the Home estimate) or, at `holdHealth` or more, a known waystone nearer
 * than the sanctuary reached below Breaking (HOLD_BELOW), whose hold won ends the
 * expedition (one not yet attuned is touched first, to attune it). `{ status: 'home' | 'noRoute' }`, or
 * `{ status: 'ok', at, waystone, steps, wakeAfter, health, … }`.
 */
export function exitPlan(game, strategy, tried = new Set()) {
  const { world, player, memory } = game;
  const home = homeEstimate(game);
  if (home.status === 'home') return home;
  let best = home.status === 'ok' ? { ...home, at: world.sanctuary, waystone: false } : null;
  // A hold is a fight, and a bigger one the higher the Wake (systems/waystones.js holdWaves): taken in good health only.
  if (player.health < strategy.holdHealth * player.maxHealth) return best ?? home;
  const far = hexDistance(player.position, world.sanctuary);
  for (const w of world.pois) {
    if (w.type !== 'waystone' || tried.has(hexKey(w)) || !memory.isKnown(w) || hexDistance(player.position, w) >= far) continue;
    const r = planRoute(groundOf(game), player.position, w, { knows: memory.isKnown, stepCost: planningCost(game) });
    if (r.status !== 'ok') continue;
    const path = r.path.slice(0, -1); // the stone is opened from beside it
    const est = { status: 'ok', steps: path.length, ...routeEstimate(game, path), at: { q: w.q, r: w.r }, waystone: true };
    if (est.wakeAfter >= HOLD_BELOW) continue;
    if (!best || est.wakeAfter < best.wakeAfter || (est.wakeAfter === best.wakeAfter && est.steps < best.steps)) best = est;
  }
  return best ?? home;
}

/** Where to set out from: the attuned waystone farthest from the sanctuary, else the sanctuary (null). */
export function setOutFrom(game) {
  const s = game.world.sanctuary;
  return attunedOf(game).sort((a, b) => hexDistance(b, s) - hexDistance(a, s) || a.r - b.r || a.q - b.q)[0] ?? null;
}

// ---------------------------------------------------------------- one expedition's choices

/**
 * The world-map player for one expedition. `next(game)` gives the next
 * action; `note(result)` tells it what happened.
 */
export function createExplorer(strategy) {
  let mode = 'explore';
  let target = null;
  let path = [];
  let turnedAt = null; // { wake, reason } when it headed home
  let failures = 0;
  let exit = null; // the waystone it means to leave by, while heading home
  const tried = new Set(); // waystones whose hold it has started (one fled is not tried again)

  function headHome(game, reason) {
    if (mode === 'home') return;
    mode = 'home';
    turnedAt = { wake: game.expedition.wake, reason };
    path = [];
  }

  function shouldTurn(game) {
    const p = game.player;
    if (p.health < strategy.homeHealth * p.maxHealth) return 'health';
    // The way out it would take: the sanctuary or a nearer waystone.
    const home = exitPlan(game, strategy, tried);
    if (home.status !== 'ok') return null;
    if (home.health > 0 && home.health >= strategy.harmShare * p.health) return 'harm';
    if (strategy.rush && (game.expedition.tally.deepest ?? 0) < 2) return null;
    return home.wakeAfter >= strategy.turnAt ? 'wake' : null;
  }

  /**
   * Gear found on the way is worn at once when it is better: by a rough worth, attack and defense
   * counted twice and every rule point once (gear built from parts, data/gearAffixes.js).
   */
  const worth = (id) => { const d = itemDef(id); return d ? 2 * (d.attack ?? 0) + 2 * (d.defense ?? 0) + Object.values(d.rules ?? {}).reduce((a, b) => a + b, 0) : -1; };
  function better(game) {
    const inv = game.player.inventory;
    for (const item of Object.keys(inv.items)) {
      const slot = slotOf(item);
      if (!slot || countOf(inv, item) < 1) continue;
      if (worth(item) > worth(inv.equipped[slot])) return { type: 'equip', item };
    }
    return null;
  }

  /**
   * Heal on the map from the pack, under 60% health: the small heals that nothing is wasted of
   * (rations and food: they don't work in a fight anyway); a potion only under 40%; else the
   * smallest heal there is.
   */
  function heal(game) {
    const p = game.player;
    if (p.health >= 0.6 * p.maxHealth) return null;
    const missing = p.maxHealth - p.health;
    const have = healingItems(p.inventory);
    const small = have.filter((id) => id !== 'healingPotion');
    const fits = small.filter((id) => ITEMS[id].heal <= missing);
    if (fits.length) return { type: 'use', item: fits[0] };
    if (p.health < 0.4 * p.maxHealth && have.includes('healingPotion')) return { type: 'use', item: 'healingPotion' };
    if (small.length) return { type: 'use', item: small.at(-1) };
    return null;
  }

  function next(game) {
    const x = game.expedition;
    const here = game.player.position;
    const gear = better(game);
    if (gear) return gear;
    const h = heal(game);
    if (h) return h;
    // The Wakestorm coming: wait it out in a shelter in reach, else go on as before.
    const storm = wakestormOf(game);
    if (storm?.shelter && storm.shelter.steps <= storm.left) {
      path = [];
      if (storm.shelter.steps === 0) return { type: 'wait' };
      const r = routeTo(game, storm.shelter.at);
      if (r.status === 'ok' && r.path.length) return { type: 'move', to: r.path[0] };
    }
    if (mode === 'home' && inSanctuaryWard(game.world, here) && game.clock.turn > x.startTurn) return { type: 'return' };
    // What was left where it last fell, when in reach.
    const remains = recoverOptions(game)[0];
    if (remains) return { type: 'recoverRemains', at: remains.at };

    if (mode === 'explore') {
      const why = shouldTurn(game);
      if (why) headHome(game, why);
    }
    if (mode === 'explore') {
      // Use what is in reach first.
      // (Not a waystone or the pass: `skippedSite`.)
      // Nor a held site whose guard reads beyond it, or dangerous while it is hurt (systems/threat.js).
      const hurt = game.player.health < 0.7 * game.player.maxHealth;
      const poi = interactOptions(game).find((o) => !skippedSite(game, o.at) && !(o.guard && (o.guard.threat === 'beyond' || (hurt && o.guard.threat === 'dangerous'))));
      if (poi) return { type: 'interact', at: poi.at };
      const node = gatherOptions(game).find((n) => wanted(game, n.node.resource));
      if (node) return { type: 'gather', at: node.at };
      if (!path.length) {
        target = pickTarget(game, strategy);
        if (!target) { headHome(game, 'explored'); return next(game); }
        const r = routeTo(game, target);
        path = r.status === 'ok' ? r.path : [];
        if (!path.length) { failures += 1; if (failures > 20) headHome(game, 'stuck'); return { type: 'wait' }; }
      }
    } else {
      // The waystone it means to leave by, once beside it: open it (the hold), after attuning it with a first touch if need be.
      const stone = exit && interactOptions(game).find((o) => hexEquals(o.at, exit));
      if (stone && !isAttuned(game, stone.at)) { path = []; return { type: 'interact', at: stone.at }; }
      if (stone) { tried.add(hexKey(exit)); exit = null; path = []; return { type: 'interact', at: stone.at }; }
      if (!path.length) {
        const plan = exitPlan(game, strategy, tried);
        exit = plan.status === 'ok' && plan.waystone ? plan.at : null;
        if (exit) {
          const r = routeTo(game, exit);
          path = r.status === 'ok' && r.path.length ? r.path : [];
          if (path.length && hexEquals(path.at(-1), exit)) path = path.slice(0, -1);
          // Beside it already: open it.
          const beside = !path.length && interactOptions(game).find((o) => hexEquals(o.at, exit));
          if (beside && !isAttuned(game, beside.at)) return { type: 'interact', at: beside.at };
          if (beside) { tried.add(hexKey(exit)); exit = null; return { type: 'interact', at: beside.at }; }
          // No way to it, or it can't be opened (something stands on it): home on foot.
          if (!path.length) { tried.add(hexKey(exit)); exit = null; }
        }
        if (!exit) {
          const r = routeTo(game, game.world.sanctuary);
          path = r.status === 'ok' ? r.path : [];
        }
        if (!path.length) { failures += 1; return { type: 'wait' }; }
      }
    }
    return { type: 'move', to: path[0] };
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
 * doesn't weigh them.) `mastery: false` declines every mastery pick, to
 * measure a run without it. With a `strategy`, a site's first choice is
 * left be (the Wake settles) when the Wake is within its `leaveAt` of
 * turning home, or while under half health with nothing safe to take,
 * unless the site holds something the Workshop wants.
 */
export function sceneChoice(game, { mastery = true, strategy = null } = {}) {
  // A mastery pick (systems/deck.js): the first technique offered, or none when the run is played without mastery.
  if (scenePick(game)?.pool === 'master') {
    if (!mastery) return { type: 'eventPick', choice: null };
    // Mastery ranks: with four or more mastered (or no place left), a rank-up first, else the first offered.
    const choices = scenePick(game).choices;
    const ranks = choices.map((c, i) => (isMastered(game, c.master) ? i : -1)).filter((i) => i >= 0);
    const many = (game.progress.mastered ?? []).length >= 4 || masteryLeft(game) === 0;
    return { type: 'eventPick', choice: many && ranks.length ? ranks[0] : choices.findIndex((c) => !isMastered(game, c.master)) >= 0 ? choices.findIndex((c) => !isMastered(game, c.master)) : 0 };
  }
  // W04: a reward pick. A heal when under half health, else the first choice; never nothing.
  const offer = scenePick(game);
  if (offer && offer.pool === 'cut') return { type: 'eventPick', choice: null };
  // The way further in: on while in good health, else out.
  if (offer && offer.pool === 'rooms') return { type: 'eventPick', choice: game.player.health >= 0.6 * game.player.maxHealth ? 0 : null };
  if (offer && (offer.pool === 'technique' || offer.pool === 'hone')) return { type: 'eventPick', choice: 0 };
  if (offer) {
    const low = game.player.health < 0.5 * game.player.maxHealth;
    const heals = (c) => !!c.items && ['healingPotion', 'food', 'rations'].some((id) => c.items[id] > 0);
    const at = low ? offer.choices.findIndex(heals) : -1;
    return { type: 'eventPick', choice: at >= 0 ? at : 0 };
  }
  const event = sceneEvent(game);
  // A warden door: the sim doesn't read the marks, so it never guesses.
  if (event.puzzle === 'door') return { type: 'eventChoose', option: event.options.findIndex((o) => o.speak === undefined) };
  const options = optionsOf(event, eventContextOf(game)).filter((o) => o.available);
  const low = game.player.health < 0.5 * game.player.maxHealth;
  // The Workshop's wants first: an option that gives what a project still needs (an anomaly sample,
  // mostly), else one that studies a kind not yet studied.
  const effectsOf = (o) => event.options[o.index].outcomes.flatMap((x) => x.effects);
  const forResearch = options.find((o) => effectsOf(o).some((e) => e.items && Object.keys(e.items).some((id) => countOf(game.player.inventory, id) < researchWant(game, id))));
  const studies = options.find((o) => effectsOf(o).some((e) => e.study && !(game.progress.studied ?? []).includes(e.study)));
  // Leaving it be (systems/sites.js LEAVE_OPTION): the Wake settles, the site is forgone.
  const leave = options.find((o) => effectsOf(o).some((e) => 'settle' in e));
  if (strategy && leave && !forResearch && !studies) {
    const late = game.expedition.wake >= strategy.turnAt - strategy.leaveAt;
    const cornered = low && !options.some((o) => o !== leave && !o.risk);
    if (late || cornered) return { type: 'eventChoose', option: leave.index };
  }
  const pick = (low && options.find((o) => !o.risk && o !== leave)) || forResearch || studies || options.find((o) => o !== leave) || options[0];
  return { type: 'eventChoose', option: pick.index };
}

// ---------------------------------------------------------------- battles

const living = (b) => b.enemies().filter((e) => e.health > 0);
const isCharged = (b, a) => a.type === 'pouch';
const cardOf = (b, a) => (a.type === 'card' ? b.cardAt(a.index) : a.type === 'pouch' ? b.pouchCardAt?.(a.index)
  : a.type === 'skill' ? battleCardDef(b.turnState().skill?.card) : null);
const costOf = (b, a) => (a.type === 'card' || a.type === 'pouch' ? cardOf(b, a).cost : a.type === 'attack' || a.type === 'skill' ? 0 : 1);

/** The damage option `a` would deal in all, and how many enemies it would fell (0 for a non-attack). */
function blowOf(b, a) {
  const card = cardOf(b, a);
  if (a.type !== 'attack' && !card?.attack) return { damage: 0, kills: 0 };
  const foes = card?.attack?.all ? living(b) : living(b).filter((e) => e.id === a.target);
  let damage = 0; let kills = 0; let back = 0;
  for (const e of foes) {
    const d = b.previewOn(a, e.id)?.damage ?? 0;
    damage += d;
    if (d >= e.health) kills += 1;
    // A countering enemy left standing strikes back.
    else back += b.previewCounter(e.id)?.each ?? 0;
  }
  return { damage, kills, back };
}

/**
 * The next battle action to take (pipeline form); called again and again
 * until the turn is ended. A turn is the bar (Attack or Guard, free, once)
 * and two hand cards; quick cards, pouch cards and items are not counted.
 * The policy, in order:
 *  - in danger (30% health or less): a Smoke Bomb, a heal, a potion, or
 *    Flee when the blows on their way won't finish you;
 *  - a quick card that costs nothing and is not a strike, on sight (one
 *    that gives energy only when the hand wants more than there is);
 *  - a blow that fells an enemy: the Attack first, then a quick strike,
 *    then a card;
 *  - **the bar**: Guard (or a blocking Skill) when what is coming beats
 *    the block you hold, but not into a Provoked enemy showing an attack
 *    unless the blow would kill; else the weapon's Skill whenever there is
 *    Glow for it, on the enemy that will strike; else the Attack (never on
 *    an enemy that would counter it for more than the block held). With a
 *    Twin-wick charm both may be used, so the Attack follows a Guard;
 *  - a quick strike, on sight, once the Attack has set up its Follow-up;
 *  - when what is coming would still hurt: a dodge against one heavy
 *    blow, else the block card that covers most of it;
 *  - a heal at half health or less;
 *  - a charged card that helps (Might, Ward, sleep), in a hard fight;
 *  - a charged strike that kills or hits a crowd (`spend: 'free'`: any that lands);
 *  - the attack that does most (statuses first): with two cards a turn a
 *    card is ranked by what it does, not by what it does for its energy;
 *  - any block left to play, a quick card that costs energy with what is
 *    left, then End turn, keeping what `keepOf` says (tools/sim/battleBots.mjs).
 *
 * Charged cards (the pouch: few uses for the whole expedition) are kept for
 * **hard fights** (`hardFight`): a guard, an elite, a champion, the Hound,
 * a guardian, three foes or more, foes with half again your health between
 * them, or you at half health. There (and always with `spend: 'free'`)
 * they are played like any other card; elsewhere only to finish a fight or
 * hit a crowd. Before this, the bots kept them for so long that a charge
 * was spent about once in five fights with a pouch.
 */

/** Is the battle under way a hard one, worth spending charges on? */
export function hardFight(game) {
  const b = game.battle;
  const p = b.player();
  const foes = living(b);
  if (p.health <= p.maxHealth / 2 || foes.length >= 3) return true;
  if (foes.reduce((n, e) => n + e.health, 0) >= p.health * 1.5) return true;
  return foes.some((e) => e.affixes.length > 0 || ENEMY_TYPES[e.type].hunter || ENEMY_TYPES[e.type].guardian
    || !!game.enemies.list.find((x) => x.id === e.id)?.site);
}
export function battleChoice(game, { spend = 'frugal' } = {}) {
  const b = game.battle;
  const opts = b.options();
  const p = b.player();
  const turn = b.turnState();
  const share = p.health / p.maxHealth;
  const foes = living(b);
  const pick = (a) => fromBattleAction(a);
  const find = (f) => opts.find(f);
  const cards = opts.filter((a) => a.type === 'card' || a.type === 'pouch');
  // Charged cards play as any other in a hard fight (or with spend: 'free').
  const useCharged = spend === 'free' || hardFight(game);
  const allowed = (a) => useCharged || !isCharged(b, a);
  /** What the enemies' shown attacks would take past your block and dodge. */
  const blows = foes.map((e) => b.previewIntent(e.id)?.total ?? 0).sort((x, y) => y - x);
  const heaviest = blows[0] ?? 0;
  const coming = blows.slice(p.dodge).reduce((n, x) => n + x, 0);
  const need = Math.max(0, coming - p.block);

  // Danger: get out, or heal.
  if (share <= 0.3 && need > 0) {
    const bomb = find((a) => cardOf(b, a)?.fleeAnywhere);
    if (bomb && need >= p.health) return pick(bomb);
    const surge = find((a) => cardOf(b, a)?.heal);
    if (surge) return pick(surge);
    // The biggest heal in the pack.
    const potion = opts.filter((a) => a.type === 'use' && ITEMS[a.item]?.heal).sort((x, y) => ITEMS[y.item].heal - ITEMS[x.item].heal)[0];
    if (potion) return pick(potion);
  }
  // A fight dragging on: leave.
  if (b.turn() >= 40) {
    const flee = find((a) => a.type === 'flee');
    if (flee) return pick(flee);
  }

  // The enemy to aim at: one that will strike, weakest first.
  const aim = (a) => {
    const e = foes.find((x) => x.id === a.target);
    return e ? (b.previewIntent(e.id) ? 0 : 1000) + e.health : 0;
  };
  // Quick cards (they are not counted) that cost nothing and are not strikes: on sight. One that gives
  // energy only when the cards that count want more than there is.
  const isQuick = (a) => a.type === 'card' && !!cardOf(b, a).quick && !cardOf(b, a).fleeAnywhere;
  const wants = b.handCards().filter((c) => !c.quick).map((c) => c.cost).sort((x, y) => y - x).slice(0, Math.max(0, turn.limit - turn.played)).reduce((n, x) => n + x, 0);
  const idle = (c) => c.energy && !c.draw && !c.heal && wants <= p.energy;
  const free = cards.filter((a) => isQuick(a) && cardOf(b, a).cost === 0 && !cardOf(b, a).attack && !idle(cardOf(b, a))).sort((x, y) => aim(x) - aim(y))[0];
  if (free) return pick(free);

  const strikes = opts.filter((a) => a.type === 'attack' || ((a.type === 'card' || a.type === 'pouch' || a.type === 'skill') && cardOf(b, a)?.attack))
    .map((a) => ({ a, ...blowOf(b, a), cost: costOf(b, a), charged: isCharged(b, a), bar: a.type === 'attack' || a.type === 'skill', quick: isQuick(a) }))
    // A blow that a counter would answer for more than the block held is not worth it unless it kills.
    .map((x) => ({ ...x, costly: (b.player().dodge > 0 ? 0 : Math.max(0, x.back - p.block)) >= 2 }));
  const safe = strikes.filter((x) => !x.costly || x.kills > 0);
  // A blow that fells an enemy (the Attack first, then a quick strike, a gear blow before a charged one, the cheapest first).
  const kill = strikes.filter((x) => x.kills > 0 && (!x.charged || useCharged || foes.length === x.kills))
    .sort((x, y) => y.kills - x.kills || Number(y.bar) - Number(x.bar) || Number(y.quick) - Number(x.quick) || Number(x.charged) - Number(y.charged) || x.cost - y.cost)[0];
  if (kill) return pick(kill.a);

  // Block now would anger a Provoked enemy that shows an attack (a bear): only when the blow would otherwise kill.
  const provokes = foes.some((e) => ENEMY_TYPES[e.type]?.trait?.id === 'provoked' && e.intent?.kind === 'attack' && !(e.lulled > 0));
  const shield = need > 0 && (!provokes || need >= p.health);
  // The bar: Guard first when blows are coming (a blocking Skill in its place), then the weapon's Skill whenever
  // there is Glow for it, on the enemy that will strike, then the Attack.
  const guard = find((a) => a.type === 'guard');
  const skills = opts.filter((a) => a.type === 'skill');
  const sk = skills.length ? cardOf(b, skills[0]) : null;
  if (sk?.block && shield) return pick(skills[0]);
  if (guard && shield) return pick(guard);
  if (skills.length) {
    const struck = strikes.filter((x) => x.a.type === 'skill' && !x.costly).sort((x, y) => aim(x.a) - aim(y.a))[0];
    if (struck) return pick(struck.a);
    if (!sk?.attack && !sk?.block) return pick(skills[0]);
  }
  const attack = safe.filter((x) => x.bar && x.damage > 0).sort((x, y) => aim(x.a) - aim(y.a))[0];
  if (attack) return pick(attack.a);
  // A quick strike, once the Attack has gone first (Follow-up).
  const jab = safe.filter((x) => x.quick && x.cost === 0 && x.damage > 0).sort((x, y) => y.damage - x.damage || aim(x.a) - aim(y.a))[0];
  if (jab) return pick(jab.a);

  // What is coming would hurt: dodge one heavy blow, else block.
  const guards = cards.filter((a) => allowed(a) && !cardOf(b, a).attack && (cardOf(b, a).block || cardOf(b, a).dodge))
    // Gear first: a charged block only when no gear one is in hand.
    .sort((x, y) => Number(isCharged(b, x)) - Number(isCharged(b, y)));
  if (need >= 3 || (need > 0 && need >= p.health)) {
    const dodge = guards.find((a) => cardOf(b, a).dodge);
    if (dodge && p.dodge === 0 && heaviest >= 6 && heaviest * 2 >= coming) return pick(dodge);
    // The one that covers most of it, the cheapest of those.
    const covers = (a) => Math.min(need, cardOf(b, a).block);
    const blockers = guards.filter((a) => cardOf(b, a).block)
      .sort((x, y) => covers(y) - covers(x) || cardOf(b, x).cost - cardOf(b, y).cost);
    if (blockers[0]) return pick(blockers[0]);
    if (dodge && p.dodge === 0) return pick(dodge);
  }
  if (share <= 0.5) {
    const surge = find((a) => cardOf(b, a)?.heal);
    if (surge) return pick(surge);
  }

  // A charged card that helps for the rest of the fight (Might, Ward) or stops the heaviest blow (sleep), in a hard fight.
  if (useCharged) {
    const helps = cards.filter((a) => isCharged(b, a) && !cardOf(b, a).attack && !cardOf(b, a).heal && !cardOf(b, a).block && !cardOf(b, a).fleeAnywhere);
    // Aimed at the enemy with the heaviest blow coming.
    const heavy = (a) => (a.target === undefined ? 0 : -(b.previewIntent(a.target)?.total ?? 0));
    const help = helps.sort((x, y) => heavy(x) - heavy(y))[0];
    if (help) return pick(help);
  }

  // A charged strike that hits two or more.
  const crowd = safe.filter((x) => x.charged && ((cardOf(b, x.a).attack.all && foes.length >= 2) || (spend === 'free' && x.damage > 0)))
    .sort((x, y) => y.damage - x.damage)[0];
  if (crowd) return pick(crowd.a);

  // The gear attack that does most (the cheapest of those); a card that leaves a status goes first.
  const status = (a) => { const c = cardOf(b, a); return c && (c.expose || c.bleed || c.stagger) ? 1 : 0; };
  const best = safe.filter((x) => (!x.charged || useCharged) && x.damage > 0)
    .sort((x, y) => status(y.a) - status(x.a) || y.damage - x.damage || x.cost - y.cost || aim(x.a) - aim(y.a))[0];
  if (best) return pick(best.a);
  // Only countering enemies to hit: put block up first, so the next blow is safe.
  if (strikes.some((x) => x.costly && x.damage > 0)) {
    if (guard) return pick(guard);
    const cover = p.energy >= 2 ? guards.find((a) => cardOf(b, a).block) ?? guards[0] : null;
    if (cover) return pick(cover);
  }
  // Energy left and nothing to hit with: block with it.
  if (need > 0 && guards[0]) return pick(guards[0]);
  // A quick card that costs energy (it pays next turn), with what is left.
  const later = cards.find((a) => isQuick(a) && !cardOf(b, a).attack && !idle(cardOf(b, a)));
  if (later) return pick(later);
  // Last, flee a fight that is going badly.
  if (share <= 0.25 && need > 0 && need < p.health) {
    const flee = find((a) => a.type === 'flee');
    if (flee) return pick(flee);
  }
  return pick({ type: 'endTurn', keep: keepOf(b) });
}

// ---------------------------------------------------------------- the sanctuary

/**
 * Between expeditions: buy upgrades (cheapest next level among BUY, while
 * affordable); in the Workshop, study every relic and sample that can be
 * studied and do every project level that can be done (it lasts, so it
 * comes before crafting, which spends the same materials); then craft
 * cards, highest tier first, while the pouch has room.
 * Returns `{ bought: [id], researched: [id:level], studied: [relic|sample], crafted: [id] }`.
 */
export function prepare(game) {
  const bought = [];
  for (;;) {
    const can = upgradeView(game).filter((u) => BUY.includes(u.id) && u.check.ok).sort((a, b) => a.cost - b.cost || BUY.indexOf(a.id) - BUY.indexOf(b.id))[0];
    if (!can) break;
    buyUpgrade(game, can.id);
    bought.push(can.id);
  }
  const researched = [];
  for (;;) {
    const can = researchView(game).projects.find((p) => p.check.ok);
    if (!can) break;
    const r = doResearch(game, can.id);
    researched.push(`${can.id}:${r.event.level}`);
  }
  // Studies after research: a sample a project still wants is kept for it.
  const studied = [];
  for (const s of researchView(game).studies) {
    const sample = s.target.sample;
    if (sample && countOf(game.player.inventory, sample) <= researchWant(game, sample)) continue;
    if (s.check.ok && study(game, s.target).ok) studied.push(s.target.relic ?? sample);
  }
  const crafted = [];
  for (;;) {
    const can = craftView(game).filter((c) => c.check.ok).sort((a, b) => b.def.tier - a.def.tier)[0];
    if (!can) break;
    craft(game, can.id);
    crafted.push(can.id);
  }
  return { bought, researched, studied, crafted };
}

/** Distance tier of the player's hex (0 inner, 1 mid, 2 deep). */
export const tierHere = (game) => tierIndexOf(game.world, game.player.position);

/** Total charges in the pouch. */
export const chargesOf = (game) => (game.player.pouch ?? []).reduce((n, c) => n + c.charges, 0);

export { TERRAIN };
