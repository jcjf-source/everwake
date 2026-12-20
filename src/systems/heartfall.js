/**
 * Heartfall: lifting the Heart of an anomaly field, and getting it home.
 * (The Hearts and the tuning: data/anomalies.js HEARTS, HEARTFALL. What a
 * Heart owned does: systems/hearts.js.)
 *
 * **The Heart's state** follows the Wake (`heartStateOf`): it **sleeps**
 * below HEARTFALL.openWake (Restless) and cannot be lifted; it is **lit**
 * from there on; and it **blazes** at HEARTFALL.blazeWake (Breaking) or
 * while a Wakestorm is coming, when a Heart lifted is rank II. A heart that
 * still holds its Heart also shelters you from the storm
 * (systems/wakestorm.js shelterAt), so the storm's coming is a reason to
 * run to one.
 *
 * **Lifting** (the `lift` effect of a heart's scene, systems/sites.js): the
 * site is spent, the Heart is carried (`game.expedition.heart = { kind,
 * field, rank, rings, clear }`), the Wake rises by HEARTFALL.liftWake, every
 * beast within HEARTFALL.huntRange comes for you, and the Hound is loosed
 * whatever the Wake (systems/hound.js). The field has no rule of its own
 * any more (systems/anomalies.js anomalyAt); instead **its ground wakes**:
 * `rings` starts at −HEARTFALL.lead and grows by one each world turn (not
 * a battle's turns; a battle costs HEARTFALL.battleRings when it ends) up
 * to HEARTFALL.maxRings. Every hex within `rings` of the heart is waking
 * ground. Walking straight out you stay HEARTFALL.lead hexes ahead of it.
 *
 * **Caught** (a world turn that ends with you on waking ground): you lose a
 * share of your maximum health (HEARTFALL.harm, by kind; it can kill, and
 * the defeat is told as the Heartfall's), the walk stops, and by kind:
 *  - Drift: you are thrown up to HEARTFALL.throwHexes back towards the heart;
 *  - Stillwater: the Wake rises by HEARTFALL.stillWake;
 *  - Hollow Light: every beast within HEARTFALL.lightDraw comes for you;
 *  - Mirefog: the harm is the heaviest (a Filter Mask takes most of it).
 * Past the last ring you are clear (`heartfallClear`, once), though the
 * Heart goes on waking the land with every leg (systems/travelEvents.js).
 *
 * **Endings** (systems/expedition.js finishExpedition):
 *  - home: the Heart is kept for good (systems/hearts.js keepHeart) and set
 *    in the socket if that is empty; one no better than the one owned pays
 *    HEARTFALL.insightAgain insight instead;
 *  - a defeat: it stays with your remains (systems/leads.js), and taking
 *    them back gives it back (`rings: null`: its field has long gone quiet,
 *    but the Hound and the Wake know you carry it). With no remains left it
 *    is lost. Only one Heart is carried at a time.
 *
 * Events: `heartLifted { at, kind, name, rank, hunters }`,
 * `heartfallSpread { kind, rings, heart }` (from the turn the heart's hex
 * wakes), `heartfallCaught { kind, at, damage, health, maxHealth, … }`,
 * `heartfallClear { kind }`, `heartKept { kind, name, rank, gained, set,
 * insight }`.
 *
 * Simulation only (no DOM).
 */
import { HEARTFALL, HEARTS, heartDef, HEART_MAX_RANK } from '../data/anomalies.js';
import { hexDistance, hexNeighbors, hexEquals } from '../world/hex.js';
import { studyAnomaly, wakingOf, isWaking } from './anomalies.js';
import { raiseWake, wakeOf } from './wake.js';
import { hasTool } from './tools.js';
import { keepHeart } from './hearts.js';

const copy = (h) => ({ q: h.q, r: h.r });

/** The Heart carried on the expedition under way, or null. */
export const carriedHeart = (game) => (game.expedition?.status === 'active' ? game.expedition.heart ?? null : null);

/** How the Hearts of the land are now: 'sleeping', 'lit' or 'blazing' (see the header). */
export function heartStateOf(game) {
  const x = game.expedition;
  if (x?.status !== 'active') return 'sleeping';
  const wake = wakeOf(game);
  if (wake >= HEARTFALL.blazeWake || (x.wakestorm && !x.wakestorm.struck)) return 'blazing';
  return wake >= HEARTFALL.openWake ? 'lit' : 'sleeping';
}

/** The rank a Heart lifted now would have. */
export const liftRankOf = (game) => (heartStateOf(game) === 'blazing' ? HEART_MAX_RANK : 1);

/** Set every living beast within `range` of `at` hunting (not a site's guard, which keeps its post). Returns how many turned. */
function rouse(game, at, range) {
  let n = 0;
  for (const e of game.enemies?.list ?? []) {
    if (e.health <= 0 || e.site || e.mode === 'hunting' || hexDistance(e.position, at) > range) continue;
    e.mode = 'hunting';
    n += 1;
  }
  return n;
}

/**
 * Lift the Heart at the heart `at` of its field (the `lift` effect; the
 * scene has checked that Hearts are open and none is carried). Returns the
 * events: `heartLifted`, the Wake's, and the kind studied.
 */
export function liftHeart(game, at) {
  const x = game.expedition;
  const f = game.world.anomalyFieldAt(at);
  const rank = liftRankOf(game);
  x.heart = { kind: f.kind, field: f.id, rank, rings: -HEARTFALL.lead, clear: false };
  const hunters = rouse(game, at, HEARTFALL.huntRange);
  return [
    { type: 'heartLifted', at: copy(at), kind: f.kind, name: HEARTS[f.kind].name, rank, hunters },
    ...raiseWake(game, HEARTFALL.liftWake, 'heart'),
    ...studyAnomaly(game, f.kind, at),
  ];
}

/** What a turn on waking ground of `kind` does (see the header). */
function catchPlayer(game, w) {
  const p = game.player;
  const at = copy(p.position);
  const masked = w.kind === 'mirefog' && hasTool(game, 'mask');
  const damage = Math.min(p.health, Math.max(1, Math.ceil(p.maxHealth * (masked ? HEARTFALL.maskedHarm : HEARTFALL.harm[w.kind]))));
  p.health -= damage;
  const e = { type: 'heartfallCaught', kind: w.kind, at, damage, health: p.health, maxHealth: p.maxHealth, ...(masked ? { masked: true } : {}) };
  const more = [];
  if (p.health > 0) {
    if (w.kind === 'drift' && !game.scene) {
      // Thrown back towards the heart, as far as the ground allows.
      let to = at;
      for (let i = 0; i < HEARTFALL.throwHexes; i++) {
        const d = hexDistance(to, w.heart);
        const next = hexNeighbors(to)
          .filter((h) => game.world.has(h) && game.world.isWalkable(h) && hexDistance(h, w.heart) < d && !game.enemies.at(h) && !game.world.poiAt(h))
          .sort((a, b) => a.r - b.r || a.q - b.q)[0];
        if (!next) break;
        to = next;
      }
      if (!hexEquals(to, at)) {
        p.position = copy(to);
        e.thrown = { from: at, to: copy(to), hexes: hexDistance(at, to) };
      }
    } else if (w.kind === 'stillwater') {
      more.push(...raiseWake(game, HEARTFALL.stillWake, 'heart'));
    } else if (w.kind === 'hollowLight') {
      e.drawn = rouse(game, at, HEARTFALL.lightDraw);
    }
  }
  return [e, ...more];
}

/**
 * The Heartfall reaction for the turn pipeline (systems/battleFlow.js
 * createCombatReactions; before the player's condition, so waking ground
 * that takes the last of your health is a defeat): the rings grow, and a
 * player left standing in them is caught. Not during a battle.
 */
export function createHeartfallReaction() {
  return function heartfall(game) {
    const c = carriedHeart(game);
    if (!c || c.rings === null || game.player.health <= 0 || game.battle) return undefined;
    const events = [];
    if (c.rings < HEARTFALL.maxRings) {
      c.rings += 1;
      const w = wakingOf(game);
      if (w && c.rings >= 0) events.push({ type: 'heartfallSpread', kind: w.kind, rings: c.rings, heart: copy(w.heart) });
    }
    const w = wakingOf(game);
    if (!w) return events.length ? { events } : undefined;
    if (isWaking(game, game.player.position)) {
      events.push(...catchPlayer(game, w));
      return { events, interrupt: { reason: 'heartfall' } };
    }
    if (!c.clear && hexDistance(game.player.position, w.heart) > HEARTFALL.maxRings) {
      c.clear = true;
      events.push({ type: 'heartfallClear', kind: w.kind });
    }
    return events.length ? { events } : undefined;
  };
}

/**
 * A battle has ended while a Heart is carried (systems/battleFlow.js
 * endBattle; won or fled): the land did not wait. Returns `heartfallSpread
 * { …, battle: true }`, or nothing.
 */
export function heartfallAfterBattle(game) {
  const c = carriedHeart(game);
  if (!c || c.rings === null || c.rings >= HEARTFALL.maxRings) return [];
  c.rings = Math.min(HEARTFALL.maxRings, c.rings + HEARTFALL.battleRings);
  const w = wakingOf(game);
  return w && c.rings >= 0 ? [{ type: 'heartfallSpread', kind: w.kind, rings: c.rings, heart: copy(w.heart), battle: true }] : [];
}

/**
 * The expedition has come home with a Heart (systems/expedition.js
 * finishExpedition): it is kept. Returns `{ event: heartKept, insight }`
 * (`insight`: what one no better than the Heart owned pays), or null.
 */
export function bringHeartHome(game) {
  const c = game.expedition?.heart;
  if (!c) return null;
  const k = keepHeart(game, c.kind, c.rank);
  const insight = k.gained ? 0 : HEARTFALL.insightAgain;
  game.expedition.heart = null;
  return { event: { type: 'heartKept', kind: c.kind, name: HEARTS[c.kind].name, rank: k.rank, gained: k.gained, set: k.set, insight }, insight };
}

/** The Heart taken back from remains (systems/leads.js): carried again, its field long quiet. */
export const heartFromRemains = (h) => ({ kind: h.kind, field: null, rank: h.rank, rings: null, clear: true });

/** Problem with a saved `{ kind, rank }` (a Heart with remains), or null. */
export function heartRecordProblem(h) {
  if (!h || typeof h !== 'object' || !heartDef(h.kind) || !Number.isSafeInteger(h.rank) || h.rank < 1 || h.rank > HEART_MAX_RANK) return 'a Heart is malformed';
  return null;
}

/** Problem with a saved `expedition.heart` for `world`, or null. */
export function heartProblem(h, world, status) {
  if (h === undefined || h === null) return null;
  const base = heartRecordProblem(h);
  if (base) return base;
  if (status !== 'active') return 'a Heart is carried between expeditions';
  if (typeof h.clear !== 'boolean') return 'the carried Heart is malformed';
  if (h.rings === null) return h.field === null ? null : 'the carried Heart is malformed';
  const f = world.anomalies?.find((x) => x.id === h.field);
  if (!f || f.kind !== h.kind) return 'the carried Heart is not of its field';
  if (!Number.isSafeInteger(h.rings) || h.rings < -HEARTFALL.lead || h.rings > HEARTFALL.maxRings) return 'the waking ground is out of range';
  return null;
}
