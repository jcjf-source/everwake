/** The open stair links two maps in the same expedition. */
import { FIRST_LAND, DROWNED_REACH } from '../data/zones.js';
import { STAIR_LANDINGS } from '../data/events/pass.js';
import { hexDistance, hexEquals } from '../world/hex.js';
import { createZoneWorld, harbourOpen, reachAccess } from '../world/zones.js';
import { fail, isPlain } from './saveValues.js';
import { createZoneState, restoreZone, serializeZone } from './zoneState.js';
import { isPassOpen } from './relics.js';
import { sceneEvent } from './sites.js';
import { heartProblem } from './heartfall.js';
import { houndProblem } from './hound.js';
import { wakestormProblem } from './wakestorm.js';
import { wildsongProblem } from './wildsongSave.js';

// These effects refer to an enemy, a field, a position or a countdown on
// the first map. Keep them with that map until the expedition comes back.
const landEffects = ['hound', 'wakestorm', 'heart', 'songs', 'wonder'];
const atPass = (state, position) => isPassOpen(state) && hexDistance(position, state.world.pass.at) <= 1;

export function checkHarbour(game) {
  if (!harbourOpen() || game.world.zoneId !== FIRST_LAND.id || game.interior || game.expedition?.status !== 'active' || game.expedition.waiting ||
      sceneEvent(game)?.id !== 'stairDescent' || game.scene.landing !== STAIR_LANDINGS.length - 1 ||
      !atPass(game, game.player.position) || !game.scene.at || !hexEquals(game.scene.at, game.world.pass.at)) {
    return { ok: false, reason: 'noOption' };
  }
  // A voyage this build can't read is replaced by going down again, so it must have been copied out first (saveSlot.js).
  if (game.keptZone && !game.keptZone.copied) return { ok: false, reason: 'zoneUnavailable', error: 'your earlier voyage could not be put aside' };
  return { ok: true };
}

export function checkPass(game) {
  if (game.ship && (game.ship.shore!=='harbour' || game.ship.battle)) return {ok:false,reason:'atSea'};
  return game.world.zoneId === DROWNED_REACH.id && game.inactiveZone?.id === FIRST_LAND.id
    ? { ok: true } : { ok: false, reason: 'noOption' };
}

export function harbourProblem(data) {
  const x = data.expedition;
  const ship=data.zones[DROWNED_REACH.id]?.ship;
  if (x?.status !== 'active' || x.waiting || !!data.battle!==!!ship?.raid ||
      (data.scene && !(ship?.shore && data.scene.spoils)) || data.interior ||
      landEffects.some(k => x[k] != null)) return 'invalid expedition at the harbour';
  return null;
}

/**
 * A save whose captain is in the Reach, as if they had climbed the stair: back at the pass in the first land, with
 * whatever was waiting there. For a build that can't read the Reach. Throws if the first land isn't there to go to.
 */
export function surfaceSave(data) {
  const { paused, ...land } = data.zones[FIRST_LAND.id];
  if (!isPlain(paused) || Object.keys(paused).some(k => !landEffects.includes(k))) throw new Error('invalid paused expedition effects');
  const expedition = { ...data.expedition };
  for (const key of landEffects) delete expedition[key];
  return {
    ...data, activeZone: FIRST_LAND.id, zones: { ...data.zones, [FIRST_LAND.id]: land },
    expedition: Object.assign(expedition, paused), battle: null, scene: null, interior: null,
  };
}

/** The Reach's half of a save with its fight ashore called off: the sentries hold the site and the crew is on the beach. */
export function leaveFight(zone, note) {
  return { ...zone, ship: { ...zone.ship, raid: null, note }, enemies: { ...zone.enemies, transient: [] } };
}

// A checked snapshot contains only primitives. A verified autosave can
// reuse it if the bytes still match. Imports always validate both maps.
const checked = new WeakSet();

export function restoreInactive(data, seed, id, progress, { cached, ...opts } = {}) {
  // The first land was played on in a build without the Reach, and the fight ashore went with it (surfaceSave).
  if (id === DROWNED_REACH.id && data.ship?.raid) data = leaveFight(data, 'The crew fell back to the beach while you were away.');
  let json = JSON.stringify(data);
  if (checked.has(cached) && cached.id === id && cached.seed === seed && cached.json === json) {
    return { ok: true, inactive: cached };
  }
  const restored = restoreZone(data, seed, id, progress, opts);
  if (!restored.ok) return restored;
  const { state } = restored;
  const { paused, position } = data;
  if (restored.settled || restored.sight !== data.sight) json = JSON.stringify({ ...data, sight: restored.sight, ...(state.ship ? { ship: state.ship } : {}) });
  if (id === FIRST_LAND.id) {
    if (!atPass(state, position)) return fail('the return stair is not open at this position');
    if (!isPlain(paused) || Object.keys(paused).some(k => !landEffects.includes(k))) return fail('invalid paused expedition effects');
    const issue = houndProblem(paused.hound) ?? wakestormProblem(paused.wakestorm) ?? heartProblem(paused.heart, state.world, 'active');
    if (issue) return fail(issue);
  } else if (paused !== undefined) return fail('unexpected paused expedition effects');
  const song = wildsongProblem({ ...state, progress, player: { position }, expedition: { status: 'active', ...paused } });
  if (song) return fail(song);
  const inactive = Object.freeze({ id, seed, json, knownCount: state.memory.knownCount });
  checked.add(inactive);
  return { ok: true, inactive, ...(restored.settled ? { settled: restored.settled } : {}) };
}

/** Prepare and check both sides before changing any part of the live game. */
export function crossStair(game) {
  if (!reachAccess()) return { ok: false, reason: 'zoneUnavailable' };
  const { world, seed, expedition, progress, inactiveZone } = game;
  const outward = world.zoneId === FIRST_LAND.id;
  const id = outward ? DROWNED_REACH.id : FIRST_LAND.id;
  const leaving = serializeZone(game);
  if (outward) {
    leaving.paused = Object.fromEntries(landEffects.filter(k => Object.hasOwn(expedition, k)).map(k => [k, expedition[k]]));
  }
  const saved = restoreInactive(leaving, seed, world.zoneId, progress, { radius: world.radius, makeWorld: () => world });
  if (!saved.ok) return { ok: false, reason: 'zoneUnavailable', error: saved.error };

  let state, position, paused;
  if (inactiveZone) {
    if (!checked.has(inactiveZone) || inactiveZone.id !== id || inactiveZone.seed !== seed) {
      return { ok: false, reason: 'zoneUnavailable' };
    }
    const data = JSON.parse(inactiveZone.json);
    const target = restoreZone(data, seed, id, progress, { radius: data.world.radius });
    if (!target.ok) return { ok: false, reason: 'zoneUnavailable', error: target.error };
    state = target.state;
    position = data.position;
    paused = data.paused;
  } else {
    state = createZoneState(createZoneWorld(seed, id));
    position = state.world.harbour;
  }

  delete game.ship;
  delete game.keptZone;
  Object.assign(game, state, { inactiveZone: saved.inactive, scene: null });
  game.player.position = { q: position.q, r: position.r };
  for (const key of landEffects) delete expedition[key];
  if (paused) Object.assign(expedition, paused);
  return { events: [{ type: 'zoneEntered', zone: id }] };
}
