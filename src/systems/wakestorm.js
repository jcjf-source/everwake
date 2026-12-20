/**
 * The Wakestorm: once an expedition, the land lets out its breath (tuning:
 * data/expeditionTuning.js WAKESTORM).
 *
 *  1. **It comes** after the world turn that brings the Wake to the
 *     expedition's threshold (`wakestormThreshold`: Surging, or sometimes
 *     earlier, in Restless; seeded by the world and the expedition, so a
 *     reload never moves it). Travel stops: `wakestormWarned { left, shelter }`.
 *  2. **Warning:** WAKESTORM.warn world turns. Battle turns don't count (the
 *     land waits for the fight to end), nor do a scene's choices (they take
 *     no time). `wakestormNear { left }` at WAKESTORM.shake (5), 3 and 1
 *     turns left; from WAKESTORM.shake on the ground shakes without a stop
 *     until it strikes (ui/quake.js rumbleOf).
 *  3. **It strikes** on the turn the count reaches 0: on sanctuary ground or
 *     at a found shelter (a cave, ruins or a waystone) you are safe; out in
 *     the open you lose WAKESTORM.harm of your maximum health, rounded up,
 *     and it can kill (systems/combat.js tells the defeat as the Wakestorm's).
 *     Either way the beasts the Wake brought (transient enemies, never the
 *     Hound) die in it and the Wake falls by WAKESTORM.settle:
 *     `wakestormStruck { shelter, damage, health, maxHealth, killed }`.
 *
 * `game.expedition.wakestorm`: null (not yet come), or `{ left, struck }`.
 * Saved with the expedition. `nearestShelter` finds the closest shelter over
 * mapped ground for the HUD (ui/wakestormText.js).
 *
 * Simulation only (no DOM).
 */
import { WAKESTORM } from '../data/expeditionTuning.js';
import { hashInts } from '../core/rng.js';
import { hexKey, hexNeighbors } from '../world/hex.js';
import { inSanctuaryWard } from './enemies.js';
import { groundOf } from './tools.js';
import { raiseWake } from './wake.js';
import { isHound } from './hound.js';
import { heartPower } from './hearts.js';
import { songShelter } from './wildsongs.js';

const SALT = 0x5703e4a1;

/** The Wake at which this expedition's Wakestorm comes. */
export function wakestormThreshold(game) {
  const seed = ((game.world.seedNumber ?? 0) ^ SALT) >>> 0;
  const n = game.expedition.number;
  if (hashInts(seed, n, 1) % 100 >= WAKESTORM.early) return WAKESTORM.at;
  return WAKESTORM.earlyFrom + (hashInts(seed, n, 2) % (WAKESTORM.earlyTo - WAKESTORM.earlyFrom + 1));
}

/** What shelters you at `h`: 'sanctuary', a site kind from WAKESTORM.shelters, or null (the open). */
export function shelterAt(game, h) {
  if (inSanctuaryWard(game.world, h)) return 'sanctuary';
  if (songShelter(game, h)) return 'wonder';
  const poi = game.world.poiAt?.(h) ?? null;
  // Heartfall: a field's heart that still holds its Heart blazes as the storm comes, and the storm goes round it.
  if (poi?.type === 'anomaly' && game.changes.poiUsesTaken(poi) < poi.uses) return 'anomaly';
  const type = poi?.type ?? null;
  return type && WAKESTORM.shelters.includes(type) ? type : null;
}

/** The shelter of the place the wanderer is inside (even if entered from beside it), or null on the map. */
const insideShelter = (game) => (game.interior ? (game.world.poiAt?.(game.interior.at)?.type ?? 'cave') : null);

/**
 * The nearest shelter over mapped, walkable ground, within `limit` steps:
 * `{ steps, at, kind }` (steps 0: you are in one), or null.
 */
export function nearestShelter(game, limit = 40) {
  const inside = insideShelter(game);
  if (inside) return { steps: 0, at: { q: game.interior.at.q, r: game.interior.at.r }, kind: inside };
  const ground = groundOf(game);
  const from = game.player.position;
  const seen = new Set([hexKey(from)]);
  let ring = [from];
  for (let steps = 0; steps <= limit && ring.length; steps++) {
    const found = ring.map((h) => ({ h, kind: shelterAt(game, h) })).filter((x) => x.kind)
      .sort((a, b) => a.h.r - b.h.r || a.h.q - b.h.q)[0];
    if (found) return { steps, at: { q: found.h.q, r: found.h.r }, kind: found.kind };
    const next = [];
    for (const h of ring) {
      for (const n of hexNeighbors(h)) {
        const k = hexKey(n);
        if (seen.has(k) || !ground.has(n) || !game.memory.isKnown(n) || !ground.isWalkable(n)) continue;
        seen.add(k);
        next.push(n);
      }
    }
    ring = next;
  }
  return null;
}

/** The Wakestorm now, for the HUD: null, or `{ left, shelter }` while it is coming. */
export function wakestormOf(game) {
  const w = game.expedition?.status === 'active' ? game.expedition.wakestorm : null;
  if (!w || w.struck) return null;
  return { left: w.left, shelter: nearestShelter(game) };
}

/** It strikes (see the header). */
function strike(game) {
  const x = game.expedition;
  const p = game.player;
  const shelter = insideShelter(game) ?? shelterAt(game, p.position);
  let killed = 0;
  for (const e of game.enemies?.list ?? []) {
    if (!e.transient || e.health <= 0 || isHound(game, e)) continue;
    game.enemies.kill(e);
    killed += 1;
  }
  // The Unrippled (a Heart in the socket, systems/hearts.js) takes a share off the storm's harm, or all of it.
  const calm = heartPower(game, 'stillwater');
  const damage = shelter ? 0 : Math.ceil((WAKESTORM.harm * p.maxHealth * (100 - calm)) / 100);
  p.health -= damage;
  x.wakestorm.struck = true;
  return [
    { type: 'wakestormStruck', shelter, ...(calm && !shelter ? { calm } : {}), damage, health: Math.max(0, p.health), maxHealth: p.maxHealth, killed },
    ...raiseWake(game, -WAKESTORM.settle, 'wakestorm'),
  ];
}

/**
 * The reaction for the turn pipeline (systems/battleFlow.js
 * createCombatReactions; before the player's condition, so a strike that
 * takes the last of your health is a defeat). See the header.
 */
export function createWakestormReaction() {
  return function wakestorm(game) {
    const x = game.expedition;
    if (!x || x.status !== 'active' || game.player.health <= 0) return undefined;
    if (!x.wakestorm) {
      if (game.battle || x.wake < wakestormThreshold(game)) return undefined;
      x.wakestorm = { left: WAKESTORM.warn, struck: false };
      return { events: [{ type: 'wakestormWarned', left: WAKESTORM.warn, shelter: nearestShelter(game) }], interrupt: { reason: 'wakestorm' } };
    }
    const w = x.wakestorm;
    if (w.struck || game.battle) return undefined;
    w.left -= 1;
    if (w.left > 0) return [WAKESTORM.shake, 3, 1].includes(w.left) ? { events: [{ type: 'wakestormNear', left: w.left }] } : undefined;
    return { events: strike(game), interrupt: { reason: 'wakestorm' } };
  };
}

/** Problem with a saved `expedition.wakestorm`, or null. */
export function wakestormProblem(w) {
  if (w === undefined || w === null) return null;
  if (typeof w !== 'object' || !Number.isSafeInteger(w.left) || w.left < 0 || w.left > WAKESTORM.warn || typeof w.struck !== 'boolean') return 'the Wakestorm record is malformed';
  return null;
}
