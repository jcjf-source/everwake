/**
 * Battle rules (G07; decisions in docs/TECHNICAL.md "Standing
 * decisions"). A pure, seeded, saveable battle scene: nothing
 * here touches the world, the turn pipeline or the DOM (G08 connects it).
 *
 * **The arena** is the radius-3 hex area around the place the battle
 * started (standing decision 11): up to 37 hexes, terrain copied from the
 * world. Woods give cover (data/terrain.js `cover`); water (deep and
 * shallow) and mountains block movement, as does the map's edge. Everyone
 * starts where they stood on the map, clamped into the arena: someone
 * outside it, or on a blocked or taken hex, is put on the nearest free
 * open hex (ties in ring order). In a cramped arena with no free open hex
 * left (G15: a spit of land in a lake), they keep their own hex if it is
 * walkable on the map (shallow water), else take the nearest free one that is.
 *
 * **A turn:** the hand is 3 cards drawn from the battle deck (built from the
 * gear worn, data/battleCards.js; standing decision 7, and the pouch's charged
 * cards, G11: see below). The player plays one
 * card or one basic action, then every living enemy carries out the intent
 * it showed (id order), shows a new one, and the next hand is drawn. Cards
 * left in hand are discarded; an empty draw pile reshuffles the discard
 * (seeded). The basic actions are always there, so a bad hand is never a
 * dead end:
 *  - Strike: a weak attack (−1) on an enemy beside you;
 *  - Step: move one hex;
 *  - Use item: a consumable from the battle's pack (heals, like Task 11);
 *  - Flee: only from an arena edge hex (standing decision 3). Free; the
 *    enemies do not act.
 *
 * **Intents** (attack, charge, defend, move) follow per-type rules like the
 * world AI's (systems/enemies.js), deterministic from the state and seed:
 *  - beside the player: attack, or, below half health, defend on a seeded
 *    1-in-3 roll;
 *  - a boar in a clear straight line 2–`charge` hexes away charges: it dashes
 *    along that line and strikes with CHARGE_BONUS if it ends beside you;
 *  - a skeleton is slow: it moves only on even turns, and holds (defends)
 *    on the others;
 *  - otherwise move: one hex closer (wolves close in), or defend if no hex
 *    is closer.
 * An intent is carried out as shown: an attack on a player who has stepped
 * away misses; a move onto a hex taken since stays put; a charge runs the
 * shown line until something is in the way.
 *
 * **Damage:** the Task 10 formula, `max(1, attack + bonus − (defense + cover
 * + block))` (systems/combat.js damageOf), with the player's attack and
 * defense from playerStats. Each enemy brings its own `attack`,
 * `maxHealth` and `charge` (the Wake's bands and G10 tiers raise them:
 * systems/bands.js); without them, its type's. Health is the player's real health: the result
 * carries it back (G08).
 *
 * **Charged cards** (G11, standing decisions 15–16): each pouch card
 * (`player.pouch: [{ id, charges }]`) is its own *instance* in the battle,
 * `charged[i]` for pouch card i. The piles hold gear cards by id (strings)
 * and instances by index (numbers); `hand()` still lists card ids, and
 * `handCards()` adds each one's charges. Playing an instance spends a
 * charge: with charges left it goes to the discard like any card; at 0 it
 * leaves the battle (`battleCardSpent`). `charged()` is what the pouch gets
 * back (systems/battleFlow.js). Their effects: `heal` (up to the maximum),
 * `fleeAnywhere` (the battle is fled at once, from any hex), `pierce` (the
 * strike ignores the enemy's defense and block; cover still counts) and
 * `splash` (flat damage to each other enemy beside the target).
 *
 * **Outcome:** `won` (every enemy down; loot from enemyPlacement.rollLoot
 * for each, by its home), `fled`, or `defeated` (the player at 0). After
 * that every action is refused (`over`).
 *
 * **A hold** (W09, a waystone; `hold: { turns, reserve }`): enemies in
 * `reserve` arrive later, each on its `arrive` turn (`battleArrived`),
 * placed on the free open arena hex nearest where it waits (its
 * `position`, on the arena's rim); when no enemy is left standing the next
 * group comes at once. The hold is `won` when the player has lived through
 * `turns` turns (`battleHeld`), or when every enemy, the reserve included,
 * is down. Fleeing ends it like any battle.
 *
 * Bad arguments to `createBattle` throw (they are bugs); refused actions
 * return `{ ok: false, reason }` and change nothing. `serialize` /
 * `restoreBattle` are versioned; restore never throws or half-applies.
 */
import { createRng, hashInts } from '../core/rng.js';
import { DIRECTIONS, hexAdd, hexDistance, hexEquals, hexesInRange, hexKey } from '../world/hex.js';
import { TERRAIN } from '../data/terrain.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { ITEMS, itemDef, SLOTS } from '../data/items.js';
import { BATTLE_CARDS, BASIC_STRIKE, battleCardDef, isChargedCard } from '../data/battleCards.js';
import { CHARGE_BONUS, damageOf, playerStats } from './combat.js';
import { rollLoot } from '../world/enemyPlacement.js';
import { MAX_TIER_HEALTH } from '../world/tiers.js';
import { MAX_EXTRA_CHARGE } from '../data/relics.js';

export const ARENA_RADIUS = 3;
export const BATTLE_HAND = 3;
/**
 * 2 (G09/G10): each enemy's attack, maximum health and charge are saved.
 * 3 (G11): the charged instances (`charged`) and their places in the piles.
 * 4 (W04): the relic rules the battle is fought under (`rules`).
 * 5 (W09): a hold's turns and the enemies still to arrive (`hold`, or null).
 */
export const BATTLE_SAVE_VERSION = 5;

/** Longest a hold may last, in battle turns. */
export const MAX_HOLD_TURNS = 20;

/**
 * The rules a battle is fought under, from the relics slotted when it
 * starts (W04, systems/relics.js): `noFlee` (Weeping Stone: neither Flee
 * nor a fleeing card can be played), `thorns` (Thornknot: an enemy that
 * strikes you takes that much damage) and `halfHeal` (Thornknot: those
 * items heal half, rounded up). None by default.
 */
export const NO_RULES = Object.freeze({ noFlee: false, thorns: 0, halfHeal: Object.freeze([]) });

/** Problem with battle rules, or null. */
export function rulesProblem(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return 'battle rules must be an object';
  if (Object.keys(r).sort().join() !== 'halfHeal,noFlee,thorns') return 'battle rules must be { noFlee, thorns, halfHeal }';
  if (typeof r.noFlee !== 'boolean') return 'battle rule noFlee must be true or false';
  if (!Number.isSafeInteger(r.thorns) || r.thorns < 0 || r.thorns > 3) return 'battle rule thorns is impossible';
  if (!Array.isArray(r.halfHeal) || r.halfHeal.some((id) => itemDef(id)?.kind !== 'consumable') || new Set(r.halfHeal).size !== r.halfHeal.length) return 'battle rule halfHeal must list consumables';
  return null;
}

const copyRules = (r) => ({ noFlee: r.noFlee, thorns: r.thorns, halfHeal: [...r.halfHeal] });

/** What `item` heals under `rules` (half, rounded up, if halved). */
export const healUnder = (rules, item) => {
  const heal = ITEMS[item].heal;
  return rules.halfHeal.includes(item) ? Math.ceil(heal / 2) : heal;
};
/** Block an enemy's Defend intent gives until it acts again. */
export const ENEMY_DEFEND_BLOCK = 2;
/** Terrain no one can stand on in a battle. */
export const BLOCKING_TERRAIN = Object.freeze(['deepWater', 'shallowWater', 'mountains']);

const SALT = 0x0ba771e5;
const MAX_TURNS = 100000;

/** @typedef {{ q: number, r: number }} Hex */

const copy = (h) => ({ q: h.q, r: h.r });
const isHex = (h) => !!h && typeof h === 'object' && Number.isSafeInteger(h.q) && Number.isSafeInteger(h.r);
const isCount = (n) => Number.isSafeInteger(n) && n >= 0;

/** The battle deck the gear in `inventory` gives: `{ cardId: count }` (gear only, standing decision 7). */
export function battleDeckFor(inventory) {
  const cards = {};
  for (const slot of SLOTS) {
    const id = inventory.equipped?.[slot];
    for (const [card, n] of Object.entries(ITEMS[id]?.battleCards ?? {})) cards[card] = (cards[card] ?? 0) + n;
  }
  return cards;
}

/** The consumables in `inventory` a battle can use: `{ item: count }`. */
export function battlePackFor(inventory) {
  const pack = {};
  for (const [id, n] of Object.entries(inventory.items ?? {})) if (itemDef(id)?.kind === 'consumable' && n > 0) pack[id] = n;
  return pack;
}

/**
 * The player's side of a battle from a game player (G08 calls this):
 * position, real health, attack and defense from playerStats, the gear's
 * deck, the pack's consumables and the pouch's charged cards (G11).
 */
export function battlePlayerFrom(player) {
  const { attack, defense } = playerStats(player);
  return {
    position: copy(player.position), health: player.health, maxHealth: player.maxHealth, attack, defense,
    cards: battleDeckFor(player.inventory), pack: battlePackFor(player.inventory),
    pouch: (player.pouch ?? []).map((c) => ({ id: c.id, charges: c.charges })),
  };
}

/** Problem with a list of charged instances `[{ id, charges }]` (`atLeast`: the fewest charges allowed), or null. */
function chargedProblem(list, atLeast) {
  if (!Array.isArray(list)) return 'charged cards must be a list';
  for (const c of list) {
    if (!c || typeof c !== 'object' || !isChargedCard(c.id)) return `unknown charged card ${c?.id}`;
    if (!Number.isSafeInteger(c.charges) || c.charges < atLeast || c.charges > BATTLE_CARDS[c.id].charges + MAX_EXTRA_CHARGE) return `charged card ${c.id} has impossible charges`;
  }
  return null;
}

// ---------------------------------------------------------------- creating

/**
 * Start a battle.
 * @param {{ seedNumber: number, arena: { tileAt: (h: Hex) => { terrain: string } | null }, origin: Hex,
 *   player: { position: Hex, health: number, maxHealth: number, attack: number, defense: number,
 *     cards?: Record<string, number>, pack?: Record<string, number>, pouch?: { id: string, charges: number }[] },
 *   enemies: { id: number, type: string, position: Hex, health?: number, home?: Hex,
 *     maxHealth?: number, attack?: number, charge?: number }[] }} options
 *   `arena` is anything with `tileAt` (the world): the terrain is copied.
 */
export function createBattle({ seedNumber, arena, origin, player, enemies, rules = NO_RULES, hold = null }) {
  const ruleErr = rulesProblem(rules);
  if (ruleErr) throw new RangeError(ruleErr);
  if (!Number.isInteger(seedNumber) || seedNumber < 0 || seedNumber > 0xffffffff) throw new RangeError(`seedNumber must be a uint32, got ${seedNumber}`);
  if (!arena || typeof arena.tileAt !== 'function') throw new TypeError('arena must have tileAt');
  if (!isHex(origin)) throw new TypeError('origin must be a hex');
  if (!player || !isHex(player.position)) throw new TypeError('player must have a position');
  if (!Array.isArray(enemies) || enemies.length === 0) throw new RangeError('a battle needs at least one enemy');

  const tiles = [];
  for (const h of hexesInRange(origin, ARENA_RADIUS)) {
    const t = arena.tileAt(h);
    if (t && Object.hasOwn(TERRAIN, t.terrain)) tiles.push([h.q, h.r, t.terrain]);
  }
  const terrain = new Map(tiles.map(([q, r, t]) => [hexKey({ q, r }), t]));
  const open = (h) => { const t = terrain.get(hexKey(h)); return !!t && !BLOCKING_TERRAIN.includes(t); };
  const taken = [];
  const walkable = (h) => { const t = terrain.get(hexKey(h)); return !!t && TERRAIN[t].walkable; };
  const arenaHexes = [...terrain.keys()].map((k) => { const [q, r] = k.split(',').map(Number); return { q, r }; });
  /**
   * The nearest free open arena hex to `h` (itself if it is one). G15: in a
   * cramped arena with no free open hex left (a spit of land in a lake),
   * `h` itself if it is free and walkable on the map (shallow water), else
   * the nearest free walkable hex, rather than no battle at all.
   */
  const place = (h) => {
    const untaken = (x) => !taken.some((y) => hexEquals(x, y));
    const nearest = (ok) => arenaHexes.filter((x) => ok(x) && untaken(x))
      .sort((a, b) => hexDistance(a, h) - hexDistance(b, h) || hexDistance(a, origin) - hexDistance(b, origin) || a.r - b.r || a.q - b.q)[0];
    if (open(h) && untaken(h)) return copy(h);
    const best = nearest(open) ?? (walkable(h) && untaken(h) ? copy(h) : nearest(walkable));
    if (!best) throw new RangeError('the arena has no room for everyone');
    return best;
  };

  for (const k of ['health', 'maxHealth', 'attack', 'defense']) {
    if (!Number.isSafeInteger(player[k]) || player[k] < (k === 'health' || k === 'maxHealth' ? 1 : 0)) throw new RangeError(`player ${k} is invalid`);
  }
  for (const [id, n] of Object.entries(player.pack ?? {})) {
    if (itemDef(id)?.kind !== 'consumable' || !Number.isSafeInteger(n) || n < 1) throw new RangeError(`the battle pack holds consumables only, not ${n} ${id}`);
  }
  const p = {
    position: place(player.position), health: player.health, maxHealth: player.maxHealth,
    attack: player.attack, defense: player.defense, block: 0, pack: { ...(player.pack ?? {}) },
  };
  taken.push(p.position);
  const foes = enemies.map((e) => {
    const def = ENEMY_TYPES[e.type];
    if (!def) throw new RangeError(`unknown enemy type ${e.type}`);
    if (!Number.isSafeInteger(e.id)) throw new RangeError('enemy id must be an integer');
    const position = place(e.position);
    taken.push(position);
    const maxHealth = e.maxHealth ?? def.health;
    const attack = e.attack ?? def.attack;
    const charge = e.charge ?? def.charge ?? 0;
    for (const [k, v] of [['maxHealth', maxHealth], ['attack', attack], ['charge', charge]]) {
      if (!Number.isSafeInteger(v) || v < (k === 'charge' ? 0 : 1)) throw new RangeError(`enemy ${k} is invalid`);
    }
    return {
      id: e.id, type: e.type, position, home: copy(e.home ?? e.position),
      health: e.health ?? maxHealth, maxHealth, attack, charge, block: 0, intent: null,
    };
  });

  // W09: a hold's enemies still to come. They wait off the field until their turn (see the header).
  let holdState = null;
  if (hold !== null) {
    if (!hold || typeof hold !== 'object' || !Number.isInteger(hold.turns) || hold.turns < 1 || hold.turns > MAX_HOLD_TURNS) throw new RangeError('a hold needs 1-20 turns');
    if (!Array.isArray(hold.reserve)) throw new RangeError('a hold needs a reserve list');
    const ids = new Set(foes.map((e) => e.id));
    const reserve = hold.reserve.map((e) => {
      const def = ENEMY_TYPES[e.type];
      if (!def) throw new RangeError(`unknown enemy type ${e.type}`);
      if (!Number.isSafeInteger(e.id) || ids.has(e.id)) throw new RangeError('reserve enemy ids must be distinct integers');
      ids.add(e.id);
      if (!Number.isInteger(e.arrive) || e.arrive < 2 || e.arrive > hold.turns) throw new RangeError('a reserve enemy arrives on a turn of the hold after the first');
      if (!isHex(e.position)) throw new TypeError('a reserve enemy needs a position');
      const maxHealth = e.maxHealth ?? def.health;
      return {
        id: e.id, type: e.type, position: copy(e.position), home: copy(e.home ?? e.position), arrive: e.arrive,
        health: e.health ?? maxHealth, maxHealth, attack: e.attack ?? def.attack, charge: e.charge ?? def.charge ?? 0,
      };
    });
    holdState = { turns: hold.turns, reserve };
  }

  const draw = [];
  for (const [id, n] of Object.entries(player.cards ?? {})) {
    if (!battleCardDef(id) || isChargedCard(id)) throw new RangeError(`unknown gear card ${id}`);
    for (let i = 0; i < n; i++) draw.push(id);
  }
  const pouchErr = chargedProblem(player.pouch ?? [], 1);
  if (pouchErr) throw new RangeError(`the pouch is invalid: ${pouchErr}`);
  const charged = (player.pouch ?? []).map((c, i) => { draw.push(i); return { id: c.id, charges: c.charges }; });
  const battle = buildBattle({
    seedNumber, origin: copy(origin), tiles, turn: 1, shuffles: 0, player: p, enemies: foes,
    draw, hand: [], discard: [], outcome: null, loot: {}, used: {}, charged, rules: copyRules(rules), hold: holdState,
  });
  battle._start();
  return battle;
}

// ---------------------------------------------------------------- the battle

function buildBattle(state) {
  const { seedNumber, origin, tiles } = state;
  let { turn, shuffles, outcome } = state;
  const { player, enemies, loot, used, charged, rules } = state;
  const hold = state.hold ?? null;
  let { draw, hand, discard } = state;
  /** The card id behind a pile entry: a gear card's id, or a charged instance's index. */
  const cardOf = (ref) => (typeof ref === 'number' ? charged[ref].id : ref);
  const defOf = (ref) => BATTLE_CARDS[cardOf(ref)];
  const terrain = new Map(tiles.map(([q, r, t]) => [hexKey({ q, r }), t]));
  const seed = (seedNumber ^ SALT) >>> 0;

  const inArena = (h) => terrain.has(hexKey(h));
  const terrainAt = (h) => terrain.get(hexKey(h)) ?? null;
  const coverAt = (h) => TERRAIN[terrainAt(h)]?.cover ?? 0;
  const open = (h) => inArena(h) && !BLOCKING_TERRAIN.includes(terrainAt(h));
  const living = () => enemies.filter((e) => e.health > 0);
  const enemyAt = (h) => living().find((e) => hexEquals(e.position, h)) ?? null;
  const enemyById = (id) => living().find((e) => e.id === id) ?? null;
  const free = (h) => open(h) && !enemyAt(h) && !hexEquals(h, player.position);
  /** An edge hex: on the arena's rim, or next to the map's edge or a hex outside the arena. */
  const isEdge = (h) => hexDistance(h, origin) >= ARENA_RADIUS || DIRECTIONS.some((d) => !inArena(hexAdd(h, d)));

  function shuffle(pile) {
    const rng = createRng(hashInts(seed, origin.q, origin.r, shuffles));
    shuffles++;
    for (let i = pile.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [pile[i], pile[j]] = [pile[j], pile[i]];
    }
  }

  function drawHand() {
    for (let i = 0; i < BATTLE_HAND; i++) {
      if (draw.length === 0) {
        if (discard.length === 0) break;
        draw = discard;
        discard = [];
        shuffle(draw);
      }
      hand.push(draw.shift());
    }
  }

  // ---------------------------------------------------------------- intents

  /** A clear straight line from `e` to the player (distance 2..charge): the direction index, or -1. */
  function chargeLine(e) {
    if (!e.charge) return -1;
    const d = hexDistance(e.position, player.position);
    if (d < 2 || d > e.charge) return -1;
    for (let dir = 0; dir < DIRECTIONS.length; dir++) {
      let h = e.position;
      let clear = true;
      for (let i = 1; i < d; i++) {
        h = hexAdd(h, DIRECTIONS[dir]);
        if (!free(h)) { clear = false; break; }
      }
      if (clear && hexEquals(hexAdd(h, DIRECTIONS[dir]), player.position)) return dir;
    }
    return -1;
  }

  /** The free neighbour of `e` that is closest to the player, if closer than where it stands. */
  function closer(e) {
    const now = hexDistance(e.position, player.position);
    let best = null;
    for (const d of DIRECTIONS) {
      const h = hexAdd(e.position, d);
      if (!free(h)) continue;
      const dist = hexDistance(h, player.position);
      if (dist < now && (!best || dist < best.dist)) best = { h, dist };
    }
    return best ? best.h : null;
  }

  /** What `e` will do next turn (shown now). Deterministic from the state and the seed. */
  function intentOf(e) {
    const def = ENEMY_TYPES[e.type];
    if (hexDistance(e.position, player.position) <= def.attackRange) {
      const hurt = e.health * 2 < e.maxHealth;
      if (hurt && hashInts(seed, turn, e.id, 9) % 3 === 0) return { kind: 'defend', block: ENEMY_DEFEND_BLOCK };
      return { kind: 'attack' };
    }
    const dir = chargeLine(e);
    if (dir >= 0) return { kind: 'charge', direction: dir, to: copy(hexAdd(player.position, DIRECTIONS[(dir + 3) % 6])) };
    if (e.type === 'skeleton' && turn % 2 === 1) return { kind: 'defend', block: ENEMY_DEFEND_BLOCK };
    const to = closer(e);
    return to ? { kind: 'move', to: copy(to) } : { kind: 'defend', block: ENEMY_DEFEND_BLOCK };
  }

  const showIntents = () => { for (const e of living()) e.intent = intentOf(e); };

  // ---------------------------------------------------------------- blows

  /**
   * The player's blow on `e` with `bonus`: `{ damage, cover, block }`. A
   * piercing blow (G11) ignores the enemy's defense and block (cover counts),
   * and says so (`pierce: true`).
   */
  function playerBlow(e, bonus, pierce = false) {
    const cover = coverAt(e.position);
    const def = ENEMY_TYPES[e.type];
    if (pierce) return { damage: damageOf(player.attack + bonus, cover), cover, block: 0, pierce: true };
    return { damage: damageOf(player.attack + bonus, def.defense + cover + e.block), cover, block: e.block };
  }
  /** `e`'s blow on the player: `{ damage, cover, block }`. */
  function enemyBlow(e, charge) {
    const cover = coverAt(player.position);
    return { damage: damageOf(e.attack + (charge ? CHARGE_BONUS : 0), player.defense + cover + player.block), cover, block: player.block };
  }

  /** `e` takes `damage`: the `first` event, then `battleEnemyDown` (with its loot) if it falls. */
  function wound(e, damage, first) {
    e.health = Math.max(0, e.health - damage);
    const events = [{ ...first, health: e.health, maxHealth: e.maxHealth }];
    if (e.health === 0) {
      const l = rollLoot(seedNumber, e);
      for (const [id, n] of Object.entries(l)) loot[id] = (loot[id] ?? 0) + n;
      events.push({ type: 'battleEnemyDown', id: e.id, enemy: e.type, at: copy(e.position), loot: l });
    }
    return events;
  }

  function strike(e, bonus, card, pierce = false) {
    const blow = playerBlow(e, bonus, pierce);
    return wound(e, blow.damage, { type: 'battleStrike', card, id: e.id, enemy: e.type, at: copy(e.position), ...blow });
  }

  /** Splash (G11): `damage` to each other living enemy beside `at`, whatever its defense. */
  function splash(at, damage, card, except) {
    const events = [];
    for (const e of living()) {
      if (e.id === except || hexDistance(e.position, at) !== 1) continue;
      events.push(...wound(e, damage, { type: 'battleSplash', card, id: e.id, enemy: e.type, at: copy(e.position), damage }));
    }
    return events;
  }

  /** `e` strikes the player: the blow, then (W04: Thornknot, `rules.thorns`) the thorns it takes. */
  function enemyHit(e, charge) {
    const blow = enemyBlow(e, charge);
    player.health = Math.max(0, player.health - blow.damage);
    const events = [{ type: 'battleEnemyAttack', id: e.id, enemy: e.type, at: copy(e.position), charge, ...blow, health: player.health, maxHealth: player.maxHealth }];
    if (rules.thorns > 0) events.push(...wound(e, rules.thorns, { type: 'battleThorns', id: e.id, enemy: e.type, at: copy(e.position), damage: rules.thorns }));
    return events;
  }

  /** Carry out `e`'s shown intent. */
  function carryOut(e) {
    const it = e.intent;
    const def = ENEMY_TYPES[e.type];
    e.block = 0;
    switch (it.kind) {
      case 'attack':
        if (hexDistance(e.position, player.position) <= def.attackRange) return enemyHit(e, false);
        return [{ type: 'battleEnemyMissed', id: e.id, enemy: e.type, at: copy(e.position) }];
      case 'charge': {
        let h = e.position;
        for (let i = 1; i < e.charge; i++) {
          const next = hexAdd(h, DIRECTIONS[it.direction]);
          if (!free(next)) break;
          h = next;
        }
        const from = copy(e.position);
        e.position = copy(h);
        const events = [{ type: 'battleEnemyMove', id: e.id, enemy: e.type, from, to: copy(h), charge: true }];
        if (hexDistance(h, player.position) <= def.attackRange) events.push(...enemyHit(e, true));
        else events.push({ type: 'battleEnemyMissed', id: e.id, enemy: e.type, at: copy(h) });
        return events;
      }
      case 'defend':
        e.block = it.block;
        return [{ type: 'battleEnemyDefend', id: e.id, enemy: e.type, at: copy(e.position), block: it.block }];
      case 'move': {
        if (!free(it.to)) return [{ type: 'battleEnemyMove', id: e.id, enemy: e.type, from: copy(e.position), to: copy(e.position), blocked: true }];
        const from = copy(e.position);
        e.position = copy(it.to);
        return [{ type: 'battleEnemyMove', id: e.id, enemy: e.type, from, to: copy(it.to) }];
      }
      default:
        throw new Error(`unknown intent ${it.kind}`);
    }
  }

  // ---------------------------------------------------------------- the player's actions

  const canStepTo = (to) => isHex(to) && hexDistance(to, player.position) === 1 && free(to);
  /** W09: does a hold still have enemies to come? */
  const waiting = () => !!hold && hold.reserve.length > 0;

  /**
   * W09: bring in the reserve enemies due by now (`all`: the next group at
   * once, when nobody is left standing). Each takes the free open arena hex
   * nearest where it waits; one with no room waits a turn longer.
   * @returns {object[]} a `battleArrived` event, or none
   */
  function arrive(all) {
    if (!waiting()) return [];
    const next = Math.min(...hold.reserve.map((e) => e.arrive));
    const due = hold.reserve.filter((e) => e.arrive <= turn || (all && e.arrive === next));
    const came = [];
    for (const e of due) {
      const spot = tiles.map(([q, r]) => ({ q, r })).filter(free)
        .sort((a, b) => hexDistance(a, e.position) - hexDistance(b, e.position) || hexDistance(b, origin) - hexDistance(a, origin) || a.r - b.r || a.q - b.q)[0];
      if (!spot) { e.arrive = turn + 1; continue; }
      hold.reserve.splice(hold.reserve.indexOf(e), 1);
      const { arrive: _, ...rest } = e;
      enemies.push({ ...rest, position: spot, block: 0, intent: null });
      came.push({ id: e.id, enemy: e.type, at: copy(spot) });
    }
    return came.length ? [{ type: 'battleArrived', turn, enemies: came, waiting: hold.reserve.length }] : [];
  }

  /** No free hex to step to and no living enemy beside the player: a stalemate (see `flee`). */
  const boxedIn = () => !DIRECTIONS.some((d) => canStepTo(hexAdd(player.position, d)))
    && !living().some((e) => hexDistance(e.position, player.position) === 1);

  /**
   * Check an action: `{ type: 'card', index, target?, to? }`, `{ type: 'strike', target }`,
   * `{ type: 'step', to }`, `{ type: 'use', item }` or `{ type: 'flee' }`.
   * Targets are enemy ids. Changes nothing.
   */
  function check(action) {
    if (outcome) return { ok: false, reason: 'over' };
    if (!action || typeof action !== 'object') return { ok: false, reason: 'badAction' };
    switch (action.type) {
      case 'card': {
        if (!Number.isInteger(action.index) || action.index < 0 || action.index >= hand.length) return { ok: false, reason: 'noCard' };
        const c = defOf(hand[action.index]);
        if (c.fleeAnywhere && rules.noFlee) return { ok: false, reason: 'noFlee' };
        let from = player.position;
        if (c.step) {
          // Lunge may strike without stepping (no `to`); Sidestep must step.
          if (action.to === undefined && c.attack) from = player.position;
          else if (!canStepTo(action.to)) return { ok: false, reason: 'blocked' };
          else from = action.to;
        } else if (action.to !== undefined) return { ok: false, reason: 'badAction' };
        if (c.attack) {
          if (c.attack.all) {
            if (!living().some((e) => hexDistance(e.position, from) <= c.attack.reach)) return { ok: false, reason: 'noTarget' };
          } else {
            const e = enemyById(action.target);
            if (!e) return { ok: false, reason: 'noTarget' };
            if (hexDistance(e.position, from) > c.attack.reach) return { ok: false, reason: 'tooFar' };
          }
        }
        return { ok: true };
      }
      case 'strike': {
        const e = enemyById(action.target);
        if (!e) return { ok: false, reason: 'noTarget' };
        if (hexDistance(e.position, player.position) > BASIC_STRIKE.reach) return { ok: false, reason: 'tooFar' };
        return { ok: true };
      }
      case 'step':
        return canStepTo(action.to) ? { ok: true } : { ok: false, reason: 'blocked' };
      case 'use': {
        const def = itemDef(action.item);
        if (!def || def.kind !== 'consumable') return { ok: false, reason: 'notUsable' };
        if (!(player.pack[action.item] > 0)) return { ok: false, reason: 'noItem' };
        if (player.health >= player.maxHealth) return { ok: false, reason: 'fullHealth' };
        return { ok: true };
      }
      case 'flee':
        // W08: boxed in (nowhere to step and no enemy beside you, as on a spit of land in a cramped
        // arena), neither side can reach the other: the player may always walk away, so a battle
        // can never leave them without an action.
        if (boxedIn()) return { ok: true };
        if (rules.noFlee) return { ok: false, reason: 'noFlee' };
        return isEdge(player.position) ? { ok: true } : { ok: false, reason: 'notEdge' };
      default:
        return { ok: false, reason: 'unknownAction' };
    }
  }

  /** The player's effect (checked). */
  function applyPlayer(action) {
    player.block = 0;
    switch (action.type) {
      case 'card': {
        const ref = hand.splice(action.index, 1)[0];
        const id = cardOf(ref);
        const c = BATTLE_CARDS[id];
        const events = [];
        // A charged instance (G11) spends a charge: back to the discard while it has some, else gone.
        let spent = null;
        if (typeof ref === 'number') {
          const inst = charged[ref];
          inst.charges -= 1;
          if (inst.charges > 0) discard.push(ref);
          else spent = { type: 'battleCardSpent', card: id, instance: ref };
        } else discard.push(ref);
        if (c.step && action.to !== undefined) {
          player.position = copy(action.to);
          events.push({ type: 'battleStep', card: id, to: copy(action.to) });
        }
        if (c.heal) {
          const healed = Math.min(c.heal, player.maxHealth - player.health);
          player.health += healed;
          events.push({ type: 'battleHeal', card: id, healed, health: player.health, maxHealth: player.maxHealth });
        }
        if (c.block) {
          player.block = c.block;
          events.push({ type: 'battleBlock', card: id, block: c.block });
        }
        if (c.attack) {
          const targets = c.attack.all
            ? living().filter((e) => hexDistance(e.position, player.position) <= c.attack.reach)
            : [enemyById(action.target)];
          for (const e of targets) {
            const at = copy(e.position);
            events.push(...strike(e, c.attack.bonus, id, !!c.pierce));
            if (c.splash) events.push(...splash(at, c.splash, id, e.id));
          }
        }
        if (c.fleeAnywhere) events.push({ type: 'battleFled', at: copy(player.position), card: id });
        if (spent) events.push(spent);
        return events;
      }
      case 'strike':
        return strike(enemyById(action.target), BASIC_STRIKE.bonus, null);
      case 'step':
        player.position = copy(action.to);
        return [{ type: 'battleStep', card: null, to: copy(action.to) }];
      case 'use': {
        player.pack[action.item] -= 1;
        if (player.pack[action.item] === 0) delete player.pack[action.item];
        used[action.item] = (used[action.item] ?? 0) + 1;
        const halved = rules.halfHeal.includes(action.item);
        const healed = Math.min(healUnder(rules, action.item), player.maxHealth - player.health);
        player.health += healed;
        return [{ type: 'battleUsed', item: action.item, healed, health: player.health, maxHealth: player.maxHealth, ...(halved ? { halved: true } : {}) }];
      }
      case 'flee':
        return [{ type: 'battleFled', at: copy(player.position) }];
      default:
        throw new Error(`unknown action ${action.type}`);
    }
  }

  const api = {
    seedNumber,
    origin: () => copy(origin),
    turn: () => turn,
    outcome: () => outcome,
    /** Arena hexes: `[{ q, r, terrain, open, cover, edge }]`. */
    arena: () => tiles.map(([q, r, t]) => ({ q, r, terrain: t, open: open({ q, r }), cover: TERRAIN[t].cover ?? 0, edge: isEdge({ q, r }) })),
    inArena,
    isEdge: (h) => inArena(h) && isEdge(h),
    player: () => ({ ...player, position: copy(player.position), pack: { ...player.pack } }),
    /** The relic rules the battle is fought under (W04): `{ noFlee, thorns, halfHeal }`. */
    rules: () => copyRules(rules),
    /**
     * W09: a hold's state, or null: `{ turns, left, waiting, next }` (turns
     * still to live through, counting this one; enemies still to come; the
     * turn the next of them arrives, or null).
     */
    hold: () => (hold ? {
      turns: hold.turns, left: Math.max(0, hold.turns - turn + 1), waiting: hold.reserve.length,
      next: hold.reserve.length ? Math.min(...hold.reserve.map((e) => e.arrive)) : null,
    } : null),
    /** W09: the enemies still to arrive in a hold (`[]` otherwise), each with its `arrive` turn. */
    reserve: () => (hold ? hold.reserve.map((e) => ({ ...e, position: copy(e.position), home: copy(e.home) })) : []),
    /** The charged instances (G11), by pouch index: `[{ id, charges }]` (0: spent). */
    charged: () => charged.map((c) => ({ id: c.id, charges: c.charges })),
    /** The hand with charges: `[{ id, charges, maxCharges }]` (`charges` null for a gear card). */
    handCards: () => hand.map((ref) => (typeof ref === 'number'
      ? { id: charged[ref].id, charges: charged[ref].charges, maxCharges: BATTLE_CARDS[charged[ref].id].charges }
      : { id: ref, charges: null, maxCharges: null })),
    /** Every enemy (fallen ones with health 0), with its shown intent. */
    enemies: () => enemies.map((e) => ({ ...e, position: copy(e.position), home: copy(e.home), intent: e.intent && { ...e.intent, ...(e.intent.to ? { to: copy(e.intent.to) } : {}) } })),
    hand: () => hand.map(cardOf),
    drawCount: () => draw.length,
    discardCount: () => discard.length,
    /** What a win took: `{ item: n }` (rollLoot per enemy, by its home). */
    loot: () => ({ ...loot }),
    /** Consumables used: `{ item: n }`. */
    used: () => ({ ...used }),
    /** The player's blow on enemy `id` with `bonus` (for previews; `pierce`: a piercing card's), or null. */
    previewStrike(id, bonus = BASIC_STRIKE.bonus, { pierce = false } = {}) { const e = enemyById(id); return e ? playerBlow(e, bonus, pierce) : null; },

    check,

    /**
     * Play one action, then the enemies act on their intents, show new ones,
     * and the next hand is drawn. Refused actions change nothing.
     * @returns {{ ok: true, events: object[], outcome: string | null } | { ok: false, reason: string }}
     */
    act(action) {
      const v = check(action);
      if (!v.ok) return v;
      // Flee from the edge, or anywhere with a Smoke Bomb (G11).
      const fleeing = action.type === 'flee' || (action.type === 'card' && !!defOf(hand[action.index]).fleeAnywhere);
      const events = applyPlayer(action);
      if (fleeing) {
        outcome = 'fled';
        discard.push(...hand.splice(0));
        return { ok: true, events, outcome };
      }
      if (living().length === 0 && !waiting()) {
        outcome = 'won';
        events.push({ type: 'battleWon', loot: { ...loot } });
        return { ok: true, events, outcome };
      }
      for (const e of living()) {
        events.push(...carryOut(e));
        if (player.health <= 0) break;
      }
      if (player.health <= 0) {
        outcome = 'defeated';
        events.push({ type: 'battleDefeated', at: copy(player.position) });
        return { ok: true, events, outcome };
      }
      // W04: thorns may fell the last enemy as it strikes.
      if (living().length === 0 && !waiting()) {
        outcome = 'won';
        events.push({ type: 'battleWon', loot: { ...loot } });
        return { ok: true, events, outcome };
      }
      discard.push(...hand.splice(0));
      turn = Math.min(MAX_TURNS, turn + 1);
      // W09: a hold lived through is won, whoever is still standing.
      if (hold && turn > hold.turns) {
        outcome = 'won';
        events.push({ type: 'battleHeld', turns: hold.turns }, { type: 'battleWon', loot: { ...loot } });
        return { ok: true, events, outcome };
      }
      if (hold) events.push(...arrive(living().length === 0));
      showIntents();
      drawHand();
      events.push({ type: 'battleTurn', turn, hand: hand.slice() });
      return { ok: true, events, outcome };
    },

    /**
     * Every action the player could take now (cards with each target and
     * step, then the basic actions), each passing `check`.
     */
    options() {
      if (outcome) return [];
      const out = [];
      const steps = DIRECTIONS.map((d) => hexAdd(player.position, d)).filter(canStepTo);
      const targets = living().map((e) => e.id);
      hand.forEach((ref, index) => {
        const c = defOf(ref);
        const tos = c.step ? (c.attack ? [undefined, ...steps] : steps) : [undefined];
        for (const to of tos) {
          const ts = c.attack && !c.attack.all ? targets : [undefined];
          for (const target of ts) {
            const a = { type: 'card', index, ...(to ? { to } : {}), ...(target !== undefined ? { target } : {}) };
            if (check(a).ok) out.push(a);
          }
        }
      });
      for (const target of targets) if (check({ type: 'strike', target }).ok) out.push({ type: 'strike', target });
      for (const to of steps) out.push({ type: 'step', to });
      for (const item of Object.keys(player.pack)) if (check({ type: 'use', item }).ok) out.push({ type: 'use', item });
      if (check({ type: 'flee' }).ok) out.push({ type: 'flee' });
      return out;
    },

    /** Save form (plain JSON). The world seed is kept elsewhere by the game save. */
    serialize() {
      return {
        version: BATTLE_SAVE_VERSION,
        origin: copy(origin),
        tiles: tiles.map((t) => t.slice()),
        turn, shuffles, outcome,
        player: { ...player, position: copy(player.position), pack: { ...player.pack } },
        enemies: enemies.map((e) => ({
          id: e.id, type: e.type, position: copy(e.position), home: copy(e.home), health: e.health, block: e.block,
          maxHealth: e.maxHealth, attack: e.attack, charge: e.charge,
          intent: e.intent && JSON.parse(JSON.stringify(e.intent)),
        })),
        draw: draw.slice(), hand: hand.slice(), discard: discard.slice(),
        loot: { ...loot }, used: { ...used },
        charged: charged.map((c) => ({ id: c.id, charges: c.charges })),
        rules: copyRules(rules),
        hold: hold && { turns: hold.turns, reserve: hold.reserve.map((e) => ({ ...e, position: copy(e.position), home: copy(e.home) })) },
      };
    },

    /** First intents and hand (createBattle only). */
    _start() {
      showIntents();
      shuffle(draw);
      drawHand();
      delete api._start;
    },
  };
  return api;
}

// ---------------------------------------------------------------- restoring

const INTENT_KINDS = ['attack', 'charge', 'defend', 'move'];

function bundleProblem(b, ok, name) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return `${name} must be an object`;
  for (const [id, n] of Object.entries(b)) {
    if (!ok(id)) return `${name} names unknown ${id}`;
    if (!Number.isSafeInteger(n) || n < 1) return `${name} ${id} must be a positive whole number`;
  }
  return null;
}

function intentProblem(it) {
  if (it === null) return 'a living enemy must show an intent';
  if (!it || typeof it !== 'object' || !INTENT_KINDS.includes(it.kind)) return 'enemy intent is unknown';
  if (it.kind === 'move' && !isHex(it.to)) return 'a move intent needs a hex';
  if (it.kind === 'charge' && (!Number.isInteger(it.direction) || it.direction < 0 || it.direction > 5 || !isHex(it.to))) return 'a charge intent needs a direction and a hex';
  if (it.kind === 'defend' && it.block !== ENEMY_DEFEND_BLOCK) return 'a defend intent has the wrong block';
  return null;
}

/**
 * Validate and rebuild a saved battle for world seed `seedNumber`. Never
 * throws, never changes its input.
 * @returns {{ ok: true, battle: object } | { ok: false, error: string }}
 */
export function restoreBattle(data, seedNumber) {
  try {
    return restoreChecked(data, seedNumber);
  } catch (err) {
    return { ok: false, error: `battle save could not be read: ${err?.message ?? err}` };
  }
}

function restoreChecked(data, seedNumber) {
  const fail = (error) => ({ ok: false, error });
  if (!Number.isInteger(seedNumber) || seedNumber < 0 || seedNumber > 0xffffffff) return fail('battle restore needs the world seed number');
  if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('battle save is not an object');
  if (data.version !== BATTLE_SAVE_VERSION) return fail(`unsupported battle save version ${data.version}`);
  if (!isHex(data.origin)) return fail('battle origin must be a hex');
  if (!Array.isArray(data.tiles) || data.tiles.length === 0) return fail('battle arena must list its hexes');
  const keys = new Set();
  for (const t of data.tiles) {
    if (!Array.isArray(t) || t.length !== 3 || !Number.isSafeInteger(t[0]) || !Number.isSafeInteger(t[1]) || !Object.hasOwn(TERRAIN, t[2])) return fail('battle arena hex is malformed');
    const h = { q: t[0], r: t[1] };
    if (hexDistance(h, data.origin) > ARENA_RADIUS) return fail('battle arena reaches too far');
    const k = hexKey(h);
    if (keys.has(k)) return fail('battle arena lists a hex twice');
    keys.add(k);
  }
  // Where someone may stand: any arena hex walkable on the map (G15: a cramped arena puts people on shallow water).
  const open = (h) => keys.has(hexKey(h)) && TERRAIN[data.tiles.find((t) => t[0] === h.q && t[1] === h.r)[2]].walkable;
  if (!isCount(data.turn) || data.turn < 1 || data.turn > MAX_TURNS) return fail('battle turn is impossible');
  if (!isCount(data.shuffles)) return fail('battle shuffle count must be a whole number');
  if (![null, 'won', 'fled', 'defeated'].includes(data.outcome)) return fail(`unknown battle outcome ${data.outcome}`);

  const p = data.player;
  if (!p || typeof p !== 'object' || !isHex(p.position) || !open(p.position)) return fail('the player stands where they cannot');
  if (!Number.isSafeInteger(p.maxHealth) || p.maxHealth < 1) return fail('player maximum health must be at least 1');
  if (!Number.isSafeInteger(p.health) || p.health < 0 || p.health > p.maxHealth) return fail('player health is impossible');
  if ((p.health === 0) !== (data.outcome === 'defeated')) return fail('player health does not fit the outcome');
  for (const k of ['attack', 'defense', 'block']) if (!isCount(p[k])) return fail(`player ${k} must be a whole number`);
  const packErr = bundleProblem(p.pack, (id) => itemDef(id)?.kind === 'consumable', 'battle pack');
  if (packErr) return fail(packErr);

  if (!Array.isArray(data.enemies) || data.enemies.length === 0) return fail('a battle needs enemies');
  const ids = new Set();
  const spots = [hexKey(p.position)];
  const statsOf = new Map();
  for (const e of data.enemies) {
    if (!e || typeof e !== 'object' || !Object.hasOwn(ENEMY_TYPES, e.type)) return fail('battle enemy is unknown');
    if (!Number.isSafeInteger(e.id) || ids.has(e.id)) return fail('battle enemy ids must be distinct integers');
    ids.add(e.id);
    if (!isHex(e.position) || !open(e.position) || !isHex(e.home)) return fail('a battle enemy stands where it cannot');
    const def = ENEMY_TYPES[e.type];
    const stats = { maxHealth: e.maxHealth, attack: e.attack, charge: e.charge };
    if (!Number.isSafeInteger(stats.maxHealth) || stats.maxHealth < def.health || stats.maxHealth > def.health + MAX_TIER_HEALTH) return fail('battle enemy maximum health is impossible');
    if (!Number.isSafeInteger(stats.attack) || stats.attack < def.attack) return fail('battle enemy attack is impossible');
    if (!Number.isSafeInteger(stats.charge) || (def.charge ? stats.charge < def.charge : stats.charge !== 0)) return fail('battle enemy charge is impossible');
    statsOf.set(e.id, stats);
    if (!Number.isSafeInteger(e.health) || e.health < 0 || e.health > stats.maxHealth) return fail('battle enemy health is impossible');
    if (!isCount(e.block)) return fail('battle enemy block must be a whole number');
    if (e.health > 0) {
      if (spots.includes(hexKey(e.position))) return fail('two in the battle stand on one hex');
      spots.push(hexKey(e.position));
      if (data.outcome === null) {
        const ip = intentProblem(e.intent);
        if (ip) return fail(ip);
      }
    }
  }
  // W09: a hold's reserve: enemies still to arrive, each on a later turn of the hold.
  const h = data.hold ?? null;
  if (h !== null) {
    if (!h || typeof h !== 'object' || !Number.isInteger(h.turns) || h.turns < 1 || h.turns > MAX_HOLD_TURNS) return fail('a hold has impossible turns');
    if (data.turn > h.turns + 1) return fail('the hold should be over');
    if (!Array.isArray(h.reserve)) return fail('a hold must list its reserve');
    for (const e of h.reserve) {
      if (!e || typeof e !== 'object' || !Object.hasOwn(ENEMY_TYPES, e.type)) return fail('reserve enemy is unknown');
      if (!Number.isSafeInteger(e.id) || ids.has(e.id)) return fail('battle enemy ids must be distinct integers');
      ids.add(e.id);
      if (!isHex(e.position) || !isHex(e.home)) return fail('a reserve enemy has no place');
      if (!Number.isInteger(e.arrive) || e.arrive <= data.turn - 1 || e.arrive > MAX_TURNS) return fail('a reserve enemy should have arrived');
      const def = ENEMY_TYPES[e.type];
      if (!Number.isSafeInteger(e.maxHealth) || e.maxHealth < def.health || e.maxHealth > def.health + MAX_TIER_HEALTH) return fail('reserve enemy maximum health is impossible');
      if (!Number.isSafeInteger(e.health) || e.health < 1 || e.health > e.maxHealth) return fail('reserve enemy health is impossible');
      if (!Number.isSafeInteger(e.attack) || e.attack < def.attack) return fail('reserve enemy attack is impossible');
      if (!Number.isSafeInteger(e.charge) || (def.charge ? e.charge < def.charge : e.charge !== 0)) return fail('reserve enemy charge is impossible');
    }
  }
  const alive = data.enemies.filter((e) => e.health > 0).length;
  const waitingFor = h ? h.reserve.length : 0;
  if (data.outcome === null && alive === 0 && waitingFor === 0) return fail('the enemies left do not fit the outcome');
  if (data.outcome === 'won' && alive > 0 && !h) return fail('the enemies left do not fit the outcome');

  // Charged instances (G11): each with charges left is in exactly one pile, once; a spent one in none.
  const charged = data.charged;
  const chargedErr = chargedProblem(charged, 0);
  if (chargedErr) return fail(`battle ${chargedErr}`);
  const placed = new Array(charged.length).fill(0);
  for (const name of ['draw', 'hand', 'discard']) {
    if (!Array.isArray(data[name])) return fail(`battle ${name} must list battle cards`);
    for (const ref of data[name]) {
      if (typeof ref === 'number') {
        if (!Number.isInteger(ref) || ref < 0 || ref >= charged.length) return fail(`battle ${name} names an unknown charged card`);
        placed[ref]++;
      } else if (!battleCardDef(ref) || isChargedCard(ref)) return fail(`battle ${name} must list battle cards`);
    }
  }
  if (charged.some((c, i) => placed[i] !== (c.charges > 0 ? 1 : 0))) return fail('battle charged cards are not where they should be');
  if (data.hand.length > BATTLE_HAND) return fail('battle hand is too big');
  const lootErr = bundleProblem(data.loot, (id) => !!itemDef(id), 'battle loot') ?? bundleProblem(data.used, (id) => itemDef(id)?.kind === 'consumable', 'battle used');
  if (lootErr) return fail(lootErr);

  const rules = data.rules;
  const rulesErr = rulesProblem(rules);
  if (rulesErr) return fail(rulesErr);

  const battle = buildBattle({
    seedNumber,
    origin: copy(data.origin),
    tiles: data.tiles.map((t) => t.slice()),
    turn: data.turn,
    shuffles: data.shuffles,
    outcome: data.outcome,
    player: {
      position: copy(p.position), health: p.health, maxHealth: p.maxHealth, attack: p.attack, defense: p.defense, block: p.block, pack: { ...p.pack },
    },
    enemies: data.enemies.map((e) => ({
      id: e.id, type: e.type, position: copy(e.position), home: copy(e.home), health: e.health,
      ...statsOf.get(e.id), block: e.block, intent: e.intent ? JSON.parse(JSON.stringify(e.intent)) : null,
    })),
    draw: data.draw.slice(), hand: data.hand.slice(), discard: data.discard.slice(),
    loot: { ...data.loot }, used: { ...data.used },
    charged: charged.map((c) => ({ id: c.id, charges: c.charges })),
    rules: copyRules(rules),
    hold: h && { turns: h.turns, reserve: h.reserve.map((e) => ({ id: e.id, type: e.type, position: copy(e.position), home: copy(e.home), arrive: e.arrive, health: e.health, maxHealth: e.maxHealth, attack: e.attack, charge: e.charge })) },
  });
  delete battle._start;
  return { ok: true, battle };
}
