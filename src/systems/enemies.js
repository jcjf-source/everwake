/**
 * Enemies: the live roster (where each one is, its health and what it is
 * doing) and the AI that runs as a turn-pipeline reaction.
 *
 * The roster starts from the world's generated spawns (enemyPlacement.js)
 * and is *live world state*: positions and modes change as the player acts.
 * It is saved whole (Task 13: `serialize`, `restoreEnemies`), so a reload
 * mid-chase resumes the chase. Between expeditions the survivors go home
 * healed (`reset`); the fallen stay fallen.
 *
 * AI (deterministic; every enemy acts once per player action, in id order,
 * after the player and the clock, and never while the game is idle):
 *  - idle: stands at home. Notices the player within `detectRangeOf` (hex
 *    distance; never more than the player's sight radius, so the enemy is in
 *    sight when it does): it starts hunting, which interrupts travel.
 *    **Wary beasts** (`shiesFrom`): a plain roaming beast that reads
 *    "beneath you" (systems/threat.js) wants no part of the fight. When it
 *    notices the player it does not hunt: it keeps to its ground
 *    (`returning`, an `enemyShied` event, no interrupt), and the fight is the
 *    player's to start (`attackOptions`, the `attack` action). Elites and
 *    champions are wary only on the first expedition (an affix is met by
 *    choice, while the player is learning); the beasts the Wake brought
 *    (transient) and the Hound never are.
 *    (W06: from Restless a skeleton's "home" is its post beside a ruin,
 *    systems/bands.js postOf: idle, it walks there; returning, it goes
 *    there. The Wake also widens notice and a boar's charge: bands.js.)
 *  - hunting: gives up (→ returning) when the player is farther than
 *    `leashRange`, beyond its `territory` from home, or inside the
 *    sanctuary ward. Otherwise it engages when within `attackRange`, else
 *    closes in: one hex per move along an A* path over walkable terrain that
 *    avoids other enemies, the player and the ward. A charger (boar) at
 *    exactly `charge` hexes along a straight hex line with clear ground
 *    dashes beside the player and engages in the same turn.
 *  - returning: walks home one hex per move. It does not notice the player
 *    on the way (G08: enemies you flee from turn home, so the battle does
 *    not start again on your next step). Home, it becomes idle once the
 *    player is beyond its detect range, and then notices as usual.
 * Slow enemies (`moveEvery` 2) move only on even turns; engaging is never
 * slowed.
 *
 * Engaging (G08, replacing Task 10's on-map blows and parting strikes): an
 * enemy that would strike the player engages instead (`enemyEngaged`
 * event; travel is interrupted). After every enemy has acted, if any
 * engaged, the reaction hands them to `startBattle(game, engaged)`
 * (systems/battleFlow.js), which starts a battle scene with them and every
 * other hunting enemy within BATTLE_JOIN_RANGE; the interrupt's reason is
 * then `battle`. Without `startBattle` (AI tests) only the events are
 * reported. While a battle is running (`game.battle`) the reaction does
 * nothing: the battle's own enemy step acts instead. Nor while a scene is
 * open (the action that opened it): the enemies act on the next turn.
 * Once the player is defeated, no further enemy acts that turn.
 *
 * **Packs** (data/encounters.js PACKS): enemies the world placed as one pack
 * (`enemy.pack`, the same number for each) act as one. When one notices the
 * player all of them hunt (one `enemyDetected` event, `pack`: how many);
 * they keep together, at the pace of the slowest of them; when one gives up
 * they all do; and when one engages, the rest within PACK.reach of the
 * player come into the fight with it (`withPack`), whether or not they had
 * arrived. A pack is wary on the first expedition only, as an elite is,
 * however its beasts read one by one.
 *
 * **Guards** (data/guards.js): an enemy the world placed to hold a site
 * (`enemy.site`, the site's hex) never acts here. It stands where it was
 * placed, notices nothing and hunts nothing; its intent is `hold`. The
 * fight with it starts when the player uses its site (systems/pois.js), and
 * a guard that was fled from goes straight back to holding.
 *
 * Enemies never enter the sanctuary or its neighbours (SANCTUARY_WARD), and
 * occupy hexes: no two enemies share one, and none shares the player's.
 *
 * Simulation only (no DOM).
 */
import { anomalyAt } from './anomalies.js';
import { weatherOf } from './weather.js';
import { veiled } from './wildsongs.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { PACK } from '../data/encounters.js';
import { TERRAIN } from '../data/terrain.js';
import { DIRECTIONS, hexAdd, hexDistance, hexEquals, hexKey } from '../world/hex.js';
import { findPath } from '../world/pathfinding.js';
import { chargeOf, detectRangeOf, eliteOf, enemyMaxHealth, inPack, postOf } from './bands.js';
import { threatOf } from './threat.js';
import { inKeep } from './keepers.js';

export { detectRangeOf };

/** Hexes closer than this to the sanctuary are warded: no enemy enters, and none hunts you there. */
export const SANCTUARY_WARD = 2;
/** A* node budget for one enemy's step (chases are short; this bounds the cost per turn). */
export const PATH_LIMIT = 400;

/**
 * @typedef {{ q: number, r: number }} Hex
 * @typedef {'idle' | 'hunting' | 'returning'} EnemyMode
 * @typedef {{ id: number, type: string, home: Hex, position: Hex, health: number, mode: EnemyMode, elite?: string[], site?: Hex, pack?: number }} Enemy
 *   (`site`: the site it holds, for a guard: from its spawn, never saved. `pack`: the pack it roams in, likewise. `elite`: its affixes, if the world made it an elite (one) or a champion (two): systems/bands.js eliteOf; never saved, always derived)
 * @typedef {'idle' | 'hold' | 'approach' | 'charge' | 'attack' | 'return'} EnemyIntent
 */

/**
 * The live roster, from generated spawns `[{ id, type, q, r }]`, in `world`
 * (for each enemy's maximum health, which grows with its home's distance
 * tier: G10, systems/bands.js enemyMaxHealth; without a world, the type's).
 * Positions change only through `moveTo`, which keeps the hex index in step.
 *
 * *Transient* enemies (G09, W06: the Wake's extra spawns and those a site
 * scene brings) are added with `add(type, at, id, { transient: true })`. They
 * belong to one expedition: `removeTransient` (at the expedition's end) and
 * `reset` take them out of the roster.
 */
export function createEnemies(spawns = [], world = null) {
  /** @type {Enemy[]} */
  const list = [];
  const byHex = new Map();
  /** The guards of each site, by the site's hex. */
  const bySite = new Map();
  let nextId = 0;
  const maxOf = (type, home, transient, site, pack) => (world ? enemyMaxHealth(world, { type, home, transient, site, pack }) : ENEMY_TYPES[type].health);

  /**
   * Add an enemy living at `at` (its home). Options: `transient`, `mode`,
   * `site` (the site it holds, for a guard), `pack` (the pack it roams in), and (restoring a save)
   * `position` and `health`.
   */
  function add(type, at, id = nextId, { transient = false, mode = 'idle', position = at, health = null, site = null, pack = null } = {}) {
    const def = ENEMY_TYPES[type];
    if (!def) throw new Error(`unknown enemy type ${type}`);
    if (list.some((x) => x.id === id)) throw new Error(`enemy id ${id} is taken`);
    const home = { q: at.q, r: at.r };
    const maxHealth = maxOf(type, home, transient, site, pack);
    const e = { id, type, home, position: { q: position.q, r: position.r }, health: health ?? maxHealth, maxHealth, mode };
    const elite = world ? eliteOf(world, { type, home, transient, pack }) : null;
    if (elite) e.elite = elite;
    if (transient) e.transient = true;
    if (pack !== null) e.pack = pack;
    if (site) e.site = { q: site.q, r: site.r };
    // The keeper guards the site from its hall. Its old spawn is free to walk on, even after a reload.
    if (e.health > 0 && !inKeep(e)) {
      if (byHex.has(hexKey(position))) throw new Error(`hex ${hexKey(position)} is already occupied`);
      byHex.set(hexKey(position), e);
    }
    if (site) {
      const key = hexKey(site);
      if (!bySite.has(key)) bySite.set(key, []);
      bySite.get(key).push(e);
    }
    list.push(e);
    nextId = Math.max(nextId, id + 1);
    return e;
  }
  for (const s of spawns) add(s.type, s, s.id, { site: s.site ?? null, pack: s.pack ?? null });

  function removeTransient() {
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      if (!e.transient) continue;
      if (byHex.get(hexKey(e.position)) === e) byHex.delete(hexKey(e.position));
      list.splice(i, 1);
    }
    nextId = list.reduce((n, e) => Math.max(n, e.id + 1), 0);
  }

  return {
    /** Every enemy, in id order. */
    list,
    /** The living enemy standing on `h`, or null. */
    at(h) {
      const e = h ? byHex.get(hexKey(h)) : null;
      return e && e.health > 0 ? e : null;
    },
    /** The living guards of the site at `h` (data/guards.js), in id order: none for a site nobody holds. */
    holding(h) {
      const guards = h ? bySite.get(hexKey(h)) : null;
      return guards ? guards.filter((e) => e.health > 0) : [];
    },
    /** Place a new enemy (tests, and G09's transient spawns). */
    add,
    /** The id the next added enemy gets by default. */
    get nextId() { return nextId; },
    /** Take every transient enemy (G09) out of the roster. */
    removeTransient,
    /** Take `enemy` out of the roster altogether (a guardian that was not beaten goes back to its stair). */
    remove(enemy) {
      const i = list.indexOf(enemy);
      if (i < 0) return;
      if (byHex.get(hexKey(enemy.position)) === enemy) byHex.delete(hexKey(enemy.position));
      if (enemy.site) {
        const key = hexKey(enemy.site);
        const guards = bySite.get(key);
        if (guards) {
          const gi = guards.indexOf(enemy);
          if (gi >= 0) guards.splice(gi, 1);
          if (!guards.length) bySite.delete(key);
        }
      }
      list.splice(i, 1);
      nextId = list.reduce((n, e) => Math.max(n, e.id + 1), 0);
    },
    /** Mark `enemy` dead (health 0) and free its hex. */
    kill(enemy) {
      enemy.health = 0;
      if (byHex.get(hexKey(enemy.position)) === enemy) byHex.delete(hexKey(enemy.position));
    },
    /**
     * Between expeditions (systems/expedition.js): transient enemies are
     * gone, and every other living enemy goes back home, healed and
     * unaware. Fallen enemies stay fallen.
     */
    reset() {
      removeTransient();
      byHex.clear();
      for (const e of list) {
        if (e.health <= 0) continue;
        e.position = { q: e.home.q, r: e.home.r };
        e.health = e.maxHealth;
        e.mode = 'idle';
        if (!inKeep(e)) byHex.set(hexKey(e.position), e);
      }
    },
    /** Move `enemy` to `h` (no rules checked here; the AI checks them). */
    moveTo(enemy, h) {
      if (inKeep(enemy)) return;
      byHex.delete(hexKey(enemy.position));
      enemy.position = { q: h.q, r: h.r };
      byHex.set(hexKey(h), enemy);
    },
    /**
     * Save form (Task 13; G09 version 2): `{ version, list: [[id, q, r,
     * health, mode], …], transient: [[id, type, homeQ, homeR, q, r, health,
     * mode], …] }` in id order. A spawn's type and home are not stored: they
     * come from the world's spawns (restoreEnemies). Transient enemies carry
     * theirs.
     */
    serialize() {
      const spawned = list.filter((e) => !e.transient);
      const extra = list.filter((e) => e.transient);
      return {
        version: ENEMIES_VERSION,
        list: spawned.map((e) => [e.id, e.position.q, e.position.r, e.health, e.mode]),
        transient: extra.map((e) => [e.id, e.type, e.home.q, e.home.r, e.position.q, e.position.r, e.health, e.mode]),
      };
    },
    /** @internal used by restoreEnemies: put every enemy where the save says, then rebuild the hex index. */
    _place(states) {
      byHex.clear();
      for (const e of list) {
        const [, q, r, health, mode] = states.get(e.id);
        e.position = { q, r };
        e.health = health;
        e.mode = mode;
        if (health > 0 && !inKeep(e)) byHex.set(hexKey(e.position), e);
      }
    },
  };
}

/** Version of the roster's save form. 2 (G09): transient enemies. Version 1 still loads (none). */
export const ENEMIES_VERSION = 2;
const ENEMY_MODES = Object.freeze(['idle', 'hunting', 'returning']);

/**
 * Rebuild the live roster from its save form, over the world's generated
 * `spawns` (which give each enemy its type and home). Every spawn must be
 * listed exactly once. Keepers retain their spawn coordinates inside a keep.
 * Other living enemies must stand on distinct walkable map
 * hexes outside the sanctuary ward, with no more than their maximum health
 * (their home tier's, G10). Transient enemies need ids no spawn
 * uses, a known type and a home on walkable ground outside the ward. Never
 * throws, never half-applies.
 * @returns {{ ok: true, enemies: ReturnType<typeof createEnemies> } | { ok: false, error: string }}
 */
export function restoreEnemies(data, spawns, world) {
  if (!data || typeof data !== 'object') return { ok: false, error: 'enemies save is not an object' };
  if (data.version !== ENEMIES_VERSION) return { ok: false, error: `unsupported enemies version ${data.version}` };
  if (!Array.isArray(data.list)) return { ok: false, error: 'enemies must be a list' };
  const extra = data.transient;
  if (!Array.isArray(extra)) return { ok: false, error: 'transient enemies must be a list' };
  const byId = new Map(spawns.map((s) => [s.id, s]));
  const states = new Map();
  const taken = new Set();
  const standOk = (id, q, r) => {
    const at = { q, r };
    if (!world.has(at) || !world.isWalkable(at) || protectedGround(world, at)) return `enemy ${id} stands where it cannot (${q}, ${r})`;
    if (taken.has(hexKey(at))) return `two enemies share hex ${q}, ${r}`;
    taken.add(hexKey(at));
    return null;
  };
  for (const e of data.list) {
    if (!Array.isArray(e) || e.length !== 5 || !e.slice(0, 4).every(Number.isSafeInteger)) return { ok: false, error: 'each enemy must be [id, q, r, health, mode]' };
    const [id, q, r, health, mode] = e;
    const spawn = byId.get(id);
    if (!spawn) return { ok: false, error: `enemy ${id} is not in this world` };
    if (states.has(id)) return { ok: false, error: `enemy ${id} is listed twice` };
    if (!ENEMY_MODES.includes(mode)) return { ok: false, error: `enemy ${id} has unknown mode ${mode}` };
    if (health < 0 || health > enemyMaxHealth(world, { type: spawn.type, home: spawn, site: spawn.site, pack: spawn.pack })) return { ok: false, error: `enemy ${id} has impossible health ${health}` };
    if (inKeep(spawn)) {
      if (!hexEquals(spawn, { q, r })) return { ok: false, error: `keeper ${id} is away from its keep` };
    } else if (health > 0) {
      const problem = standOk(id, q, r);
      if (problem) return { ok: false, error: problem };
    }
    states.set(id, e);
  }
  if (states.size !== spawns.length) return { ok: false, error: `the save lists ${states.size} enemies; this world has ${spawns.length}` };
  const transient = [];
  for (const e of extra) {
    if (!Array.isArray(e) || e.length !== 8 || ![0, 2, 3, 4, 5, 6].every((i) => Number.isSafeInteger(e[i]))) {
      return { ok: false, error: 'each transient enemy must be [id, type, homeQ, homeR, q, r, health, mode]' };
    }
    const [id, type, hq, hr, q, r, health, mode] = e;
    if (id < 0 || byId.has(id) || states.has(id) || transient.some((t) => t[0] === id)) return { ok: false, error: `transient enemy ${id} has an id already used` };
    if (typeof type!=='string' || !Object.hasOwn(ENEMY_TYPES, type) || (ENEMY_TYPES[type].shore && !world.shipping)) return { ok: false, error: `transient enemy ${id} has unknown type ${type}` };
    if (!ENEMY_MODES.includes(mode)) return { ok: false, error: `enemy ${id} has unknown mode ${mode}` };
    const home = { q: hq, r: hr };
    if (!world.has(home) || !world.isWalkable(home) || protectedGround(world, home)) return { ok: false, error: `transient enemy ${id} has an impossible home` };
    if (health < 0 || health > enemyMaxHealth(world, { type, home, transient: true })) return { ok: false, error: `enemy ${id} has impossible health ${health}` };
    if (health > 0) {
      const problem = standOk(id, q, r);
      if (problem) return { ok: false, error: problem };
    }
    transient.push(e);
  }
  const enemies = createEnemies(spawns, world);
  enemies._place(states);
  for (const [id, type, hq, hr, q, r, health, mode] of transient) {
    enemies.add(type, { q: hq, r: hr }, id, { transient: true, mode, position: { q, r }, health });
  }
  return { ok: true, enemies };
}

/** The living guards of the site at `at` (none if nobody holds it, or the game has no roster). */
export const siteGuards = (game, at) => game.enemies?.holding?.(at) ?? [];

/** The living enemies of `enemy`'s pack, itself among them, in id order (just itself if it roams alone). */
export const packOf = (game, enemy) => (inPack(enemy) ? game.enemies.list.filter((e) => e.pack === enemy.pack && e.health > 0) : [enemy]);

/** `engaged`, with the rest of each one's pack that is within PACK.reach of the player: who comes to the fight. */
export function withPack(game, engaged) {
  const out = [...engaged];
  for (const e of engaged) {
    for (const x of packOf(game, e)) if (!out.includes(x) && hexDistance(x.position, game.player.position) <= PACK.reach) out.push(x);
  }
  return out;
}

/** Is `h` on the sanctuary's warded ground (the sanctuary and its six neighbours)? */
export const inSanctuaryWard = (world, h) => !!world.harbour || hexDistance(h, world.sanctuary) < SANCTUARY_WARD;
// Expedition reactions stay asleep in the Reach. A shore party may still
// fight the sentries of a remote island, including across a save.
const protectedGround = (world,h) => world.shipping ? world.islandAt(h)?.id==='harbour' : inSanctuaryWard(world,h);
const inWard = (game, h) => inSanctuaryWard(game.world, h);

/** Can `enemy` stand on `h` right now? (on the map, walkable, empty, outside the ward) */
function canEnter(game, enemy, h) {
  if (!game.world.has(h) || !game.world.isWalkable(h) || inWard(game, h)) return false;
  // W11: no enemy enters Stillwater.
  if (anomalyAt(game, h)?.kind === 'stillwater') return false;
  if (hexEquals(h, game.player.position)) return false;
  const other = game.enemies.at(h);
  return !other || other === enemy;
}

/** The direction index if `to` lies on a straight hex line from `from`, else -1. */
function lineDirection(from, to) {
  const dq = to.q - from.q;
  const dr = to.r - from.r;
  const n = hexDistance(from, to);
  if (n === 0) return -1;
  return DIRECTIONS.findIndex((d) => d.q * n === dq && d.r * n === dr);
}

/** The hexes a charger would dash through (ending beside the player), or null if it cannot charge now. */
export function chargePath(game, enemy) {
  const charge = chargeOf(game, enemy);
  if (!charge || enemy.mode !== 'hunting') return null;
  const p = game.player.position;
  if (hexDistance(enemy.position, p) !== charge) return null;
  const dir = lineDirection(enemy.position, p);
  if (dir < 0) return null;
  const path = [];
  let h = enemy.position;
  for (let i = 1; i < charge; i++) {
    h = hexAdd(h, DIRECTIONS[dir]);
    if (!canEnter(game, enemy, h)) return null;
    path.push(h);
  }
  return path;
}

/** The next hex on a walkable route from the enemy toward `goal`, or null (no route, or the next hex is the goal and occupied). */
function stepToward(game, enemy, goal) {
  const costOf = (h) => {
    if (hexEquals(h, goal)) {
      const t = game.world.tileAt(h);
      return t ? TERRAIN[t.terrain].moveCost : Infinity;
    }
    if (!canEnter(game, enemy, h)) return Infinity;
    return TERRAIN[game.world.tileAt(h).terrain].moveCost;
  };
  const route = findPath(enemy.position, goal, { costOf, maxExpanded: PATH_LIMIT });
  if (!route.found || route.path.length < 2) return null;
  const next = route.path[1];
  return canEnter(game, enemy, next) ? next : null;
}

/**
 * What `enemy` means to do next, as the player sees it (for the readout and
 * the intent marker). Derived from mode and positions; not stored.
 * @returns {EnemyIntent}
 */
export function enemyIntent(game, enemy) {
  if (enemy.site) return 'hold';
  if (enemy.mode === 'idle') return 'idle';
  if (enemy.mode === 'returning') return 'return';
  const def = ENEMY_TYPES[enemy.type];
  if (hexDistance(enemy.position, game.player.position) <= def.attackRange) return 'attack';
  if (chargePath(game, enemy)) return 'charge';
  return 'approach';
}

/** `enemy` engages the player (G08): the event; the battle itself is started by the reaction. */
const engagedEvent = (enemy, charge) => ({
  type: 'enemyEngaged', id: enemy.id, enemy: enemy.type, at: { q: enemy.position.q, r: enemy.position.r }, charge,
});

/** Why a hunting enemy should give up now, or null. */
function giveUpReason(game, enemy) {
  const def = ENEMY_TYPES[enemy.type];
  const p = game.player.position;
  // W11: in Mirefog nothing can see you, not even the Hound.
  if (anomalyAt(game, p)?.kind === 'mirefog') return 'hidden';
  // W10: a hunter (the Hound) never gives up; it waits outside the ward instead (actEnemy).
  if (def.hunter) return null;
  if (veiled(game)) return 'hidden';
  if (inWard(game, p)) return 'sanctuary';
  if (hexDistance(enemy.position, p) > def.leashRange) return 'distance';
  if (def.territory && hexDistance(postOf(game, enemy), p) > def.territory) return 'territory';
  return null;
}

// W10: a hunter (the Hound) picks up the trail again from anywhere once it is back where it started.
const notices = (game, enemy) => !inWard(game, game.player.position)
  && (ENEMY_TYPES[enemy.type].hunter || hexDistance(enemy.position, game.player.position) <= detectRangeOf(game, enemy))
  && !giveUpReason(game, enemy);

/**
 * Does `enemy` want no part of a fight with the player now (see the header)?
 * A plain beast the world placed, not a guard, reading "beneath you".
 */
export function shiesFrom(game, enemy) {
  const def = ENEMY_TYPES[enemy.type];
  if (enemy.site || enemy.transient || def.hunter || def.guardian) return false;
  // On the first expedition an elite holds back as well: its affix is a thing to learn, so meeting
  // one is the player's choice (the `attack` action), never an ambush on the way. So does a pack.
  if (enemy.elite || inPack(enemy)) return game.expedition?.number === 1;
  return threatOf(game, enemy) === 'beneath';
}

/**
 * The enemies the player could set on now: living ones on a neighbouring
 * hex that are not a site's guard (that fight starts at its site), in
 * DIRECTIONS order: `[{ at, enemy, direction }]`. None in a battle or a scene.
 */
export function attackOptions(game) {
  if (!game.enemies || game.battle || game.scene || game.expedition?.status !== 'active') return [];
  const out = [];
  DIRECTIONS.forEach((d, direction) => {
    const at = hexAdd(game.player.position, d);
    const enemy = game.enemies.at(at);
    if (enemy && !enemy.site) out.push({ at, enemy, direction });
  });
  return out;
}

/** May the player set on the enemy at `at`? Changes nothing. Refusals: `noEnemy`, `tooFar`, `guard` (use its site). */
export function checkAttack(game, at) {
  const enemy = game.enemies?.at(at);
  if (!enemy) return { ok: false, reason: 'noEnemy' };
  if (hexDistance(at, game.player.position) !== 1) return { ok: false, reason: 'tooFar' };
  if (enemy.site) return { ok: false, reason: 'guard' };
  if (game.expedition?.status !== 'active') return { ok: false, reason: 'noExpedition' };
  return { ok: true };
}

/** One enemy's turn. @returns {{ events: object[], interrupt: boolean, engaged: boolean }} */
function actEnemy(game, enemy, { turn }) {
  // A guard holds its site: it notices nothing and goes nowhere.
  if (enemy.site) return { events: [], interrupt: false, engaged: false };
  const def = ENEMY_TYPES[enemy.type];
  const events = [];
  let detected = false;
  let interrupt = false;
  let engaged = false;
  // Fog dulls the Hound's scent, slowing it to every second turn.
  // A pack keeps together, at the pace of its slowest.
  const pack = packOf(game, enemy);
  const slowest = Math.max(...pack.map((e) => ENEMY_TYPES[e.type].moveEvery));
  const pace = def.hunter && weatherOf(game).kind === 'fog' ? Math.max(2, def.moveEvery) : slowest;
  const moves = turn % pace === 0;
  const where = () => ({ q: enemy.position.q, r: enemy.position.r });

  if (enemy.mode === 'idle' && notices(game, enemy)) {
    if (shiesFrom(game, enemy)) {
      // Wary: it has seen you and wants no part of it. It keeps to its ground until you have gone.
      for (const e of pack) if (e.mode === 'idle') e.mode = 'returning';
      events.push({ type: 'enemyShied', id: enemy.id, enemy: enemy.type, at: where(), ...(pack.length > 1 ? { pack: pack.length } : {}) });
    } else {
      for (const e of pack) if (e.mode === 'idle') e.mode = 'hunting';
      detected = true;
      interrupt = true;
    }
  }

  if (enemy.mode === 'hunting') {
    const reason = giveUpReason(game, enemy);
    if (reason) {
      for (const e of pack) if (e.mode === 'hunting') e.mode = 'returning';
      events.push({ type: 'enemyDisengaged', id: enemy.id, enemy: enemy.type, at: where(), reason, ...(pack.length > 1 ? { pack: pack.length } : {}) });
    } else if ((def.hunter && inWard(game, game.player.position)) || anomalyAt(game, game.player.position)?.kind === 'stillwater') {
      // W10: the Hound can't follow you onto sanctuary ground; W11: no enemy reaches into Stillwater.
      // It waits where it stands.
    } else if (hexDistance(enemy.position, game.player.position) <= def.attackRange) {
      events.push(engagedEvent(enemy, false));
      engaged = true;
      interrupt = true;
    } else if (moves) {
      const dash = chargePath(game, enemy);
      if (dash) {
        game.enemies.moveTo(enemy, dash[dash.length - 1]);
        events.push(engagedEvent(enemy, true));
        engaged = true;
        interrupt = true;
      } else {
        const next = stepToward(game, enemy, game.player.position);
        if (next) game.enemies.moveTo(enemy, next);
      }
    }
  } else if (enemy.mode === 'returning' && moves) {
    const post = postOf(game, enemy);
    if (!hexEquals(enemy.position, post)) {
      const next = stepToward(game, enemy, post);
      if (next) game.enemies.moveTo(enemy, next);
    }
    // Home (or at its post), it settles only once you are out of its notice (G08), so it cannot turn on you at once.
    if (hexEquals(enemy.position, post) && hexDistance(enemy.position, game.player.position) > detectRangeOf(game, enemy)) enemy.mode = 'idle';
  } else if (enemy.mode === 'idle' && moves) {
    // W06: from Restless a skeleton leaves its ruin for a post beside another (systems/bands.js postOf).
    const post = postOf(game, enemy);
    if (!hexEquals(enemy.position, post)) {
      const next = stepToward(game, enemy, post);
      if (next) game.enemies.moveTo(enemy, next);
    }
  }

  if (detected) {
    const p = game.player.position;
    events.unshift({ type: 'enemyDetected', id: enemy.id, enemy: enemy.type, at: where(), from: { q: p.q, r: p.r }, ...(pack.length > 1 ? { pack: pack.length } : {}), ...(enemy.elite ? { elite: [...enemy.elite] } : {}) });
  }
  return { events, interrupt, engaged };
}

/**
 * The enemy reaction for the turn pipeline (core/game.js): every enemy acts
 * once, in id order. Being noticed or engaged interrupts travel.
 * @param {{ startBattle?: ((game: object, engaged: Enemy[]) => object[]) | null }} [opts]
 *   `startBattle`: starts the battle scene (systems/battleFlow.js); its events follow the enemies'.
 */
export function createEnemyReaction({ startBattle = null } = {}) {
  return function enemiesReact(game, ctx) {
    // A scene the action just opened holds the turn: enemies act again on the next one, so no
    // battle starts under a scene that waits for a choice (systems/sites.js sceneProblem). So does going into a
    // cave or a ruin (systems/interior.js): what was upon the wanderer at the door waits for them to come out.
    if (!game.enemies || game.battle || game.scene || game.interior) return undefined;
    const events = [];
    const engaged = [];
    let interrupt = false;
    const p = game.player.position;
    const playerInWard = inWard(game, p);
    const detectByType = Object.create(null);
    const detectOf = (e) => (detectByType[e.type] ??= detectRangeOf(game, e));
    for (const enemy of game.enemies.list) {
      if (game.player.health <= 0) break; // defeated: nothing more happens (systems/combat.js)
      if (enemy.health <= 0 || enemy.site) continue;
      // Fast-skip distant idle enemies that cannot notice the player or roam from home.
      if (enemy.mode === 'idle' && enemy.type !== 'skeleton' && !ENEMY_TYPES[enemy.type].hunter
        && hexEquals(enemy.position, enemy.home)
        && (playerInWard || hexDistance(enemy.position, p) > detectOf(enemy))) continue;
      const out = actEnemy(game, enemy, ctx);
      events.push(...out.events);
      if (out.engaged) engaged.push(enemy);
      interrupt = interrupt || out.interrupt;
    }
    if (engaged.length && startBattle) events.push(...startBattle(game, withPack(game, engaged)));
    if (!interrupt) return { events, interrupt: null };
    return { events, interrupt: { reason: engaged.length ? 'battle' : 'enemy' } };
  };
}
