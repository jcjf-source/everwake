/**
 * The camp: once an expedition, the player may stop and light a fire.
 *
 * Making camp (the `camp` pipeline action, core/actions.js) costs CAMP.wake
 * at once (a fire is seen) and opens the campfire's scene (the `campfire`
 * event, data/events/travel.js, a `manual` event: never drawn on the road).
 * There the player chooses one thing to do with the evening: rest, go over
 * their forms (hone a card), or sit with the marks they have copied (learn
 * a glyph). It is not a turn: nothing moves while the scene is up, as for
 * any scene.
 *
 * `game.expedition.camped` records that this expedition's camp has been
 * made. Not on sanctuary ground (there is no need), and not in a battle or
 * another scene (the pipeline refuses those).
 *
 * Simulation only (no DOM).
 */
import { hashInts } from '../core/rng.js';
import { CAMP } from '../data/expeditionTuning.js';
import { inSanctuaryWard } from './enemies.js';
import { openTravelScene } from './sites.js';
import { raiseWake } from './wake.js';

/** The event the camp's scene shows. */
export const CAMP_EVENT = 'campfire';

const SALT = 0x0ca3bf1e;

/**
 * May the player make camp now? Changes nothing. Refusals: `noExpedition`,
 * `camped` (already, this expedition), `sanctuary` (on sanctuary ground),
 * `hunted` (something is hunting you).
 */
export function checkCamp(game) {
  const x = game.expedition;
  if (x?.status !== 'active') return { ok: false, reason: 'noExpedition' };
  if (x.camped) return { ok: false, reason: 'camped' };
  if (inSanctuaryWard(game.world, game.player.position)) return { ok: false, reason: 'sanctuary' };
  if ((game.enemies?.list ?? []).some((e) => e.health > 0 && e.mode === 'hunting')) return { ok: false, reason: 'hunted' };
  return { ok: true };
}

/**
 * Make camp (checked): the Wake rises, and the campfire's scene opens.
 * Returns `campMade { at }`, then the Wake's events.
 */
export function makeCamp(game) {
  const x = game.expedition;
  const at = { q: game.player.position.q, r: game.player.position.r };
  x.camped = true;
  const events = [{ type: 'campMade', at }, ...raiseWake(game, CAMP.wake, 'camp')];
  openTravelScene(game, CAMP_EVENT, hashInts(((game.world.seedNumber ?? 0) ^ SALT) >>> 0, x.number, at.q, at.r));
  return events;
}
