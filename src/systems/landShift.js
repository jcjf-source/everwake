/**
 * The land turns over in its sleep: what changes between expeditions.
 *
 * When an expedition sets out (systems/expedition.js beginExpedition):
 *  - every warden door shut by a wrong answer can be tried again
 *    (`zoneProgress.shut`, systems/script.js): it is the same door, with the
 *    same words (it stays in `zoneProgress.shut`, and on the map, until opened);
 *  - from the second expedition on, each **spent site** has SHIFT.chance in
 *    100 of having changed: its uses are back and its event forgotten, so
 *    it draws a new one, as if never searched (world/worldChanges.js
 *    `resetPoi`). Seeded by the world, the site and the expedition, so the
 *    same world turns the same way. Never a site whose event was unique
 *    (those are met once in a world), a door, a site with no event, or the
 *    pass: opened, it stays open, and its warden does not come back.
 * The player is told how many places changed, never which: a
 * `landTurned { count }` event.
 *
 * Simulation only (no DOM).
 */
import { hashInts } from '../core/rng.js';
import { EVENTS } from '../data/events.js';
import { SHIFT } from '../data/expeditionTuning.js';
import { POI_TYPES } from '../data/pois.js';
import { shutDoors } from './script.js';

const SALT = 0x7e11a0f3;
/** Per game: sites that turned over on the latest set-out (transient UI hint; not saved). */
const stirredByGame = new WeakMap();

/** Sites that turned over when this expedition set out: `[{ q, r, type, name }]`. */
export const stirredOf = (game) => stirredByGame.get(game) ?? [];

/** Did the site at `h` turn over when this expedition set out? */
export const isStirred = (game, h) => !!h && stirredOf(game).some((x) => x.q === h.q && x.r === h.r);

/** Will the spent site at `h`, holding event `id`, have changed when expedition `number` sets out? */
export function turnsOver(game, h, id, number) {
  const event = EVENTS.byId[id];
  if (!event || event.unique || event.puzzle) return false;
  // The pass is spent by opening it (systems/sites.js): that is for good.
  if (POI_TYPES[game.world.poiAt?.(h)?.type]?.effect === 'pass') return false;
  const seed = ((game.world.seedNumber ?? 0) ^ SALT) >>> 0;
  return hashInts(seed, h.q, h.r, number) % 100 < SHIFT.chance;
}

/**
 * Turn the land for expedition `number` (see the header). Returns
 * `[landTurned { count }]`, or nothing when no place changed.
 */
export function turnLand(game, number) {
  for (const h of shutDoors(game)) if (game.world.poiAt?.(h)) game.changes.reopenPoi(h);
  stirredByGame.set(game, []);
  if (number < 2 || !game.world.poiAt) return [];
  const turned = [];
  for (const e of game.changes.siteEvents()) {
    const poi = game.world.poiAt(e);
    if (!poi || game.changes.poiUsesTaken(e) < poi.uses) continue; // gone, or not spent
    if (!turnsOver(game, e, e.id, number)) continue;
    game.changes.resetPoi(e);
    turned.push({ q: e.q, r: e.r, type: poi.type, name: poi.name });
  }
  stirredByGame.set(game, turned);
  return turned.length ? [{ type: 'landTurned', count: turned.length }] : [];
}
