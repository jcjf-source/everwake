/**
 * Persistent world changes: how the world differs from its generated
 * baseline. Survives death and expeditions (see "State model" in
 * docs/TECHNICAL.md); saved with the game in Task 13.
 *
 * It records, keyed by hex:
 *  - gathers taken from resource nodes: a node's remaining gathers are
 *    `node.uses − gathersTaken(hex)` (Task 07);
 *  - uses of points of interest (searches, chests opened, shrines read):
 *    a POI's remaining uses are `poi.uses − poiUsesTaken(hex)` (Task 08);
 *  - the event drawn for a site (W03, systems/sites.js), and the
 *    expedition it was met on.
 * The generated world (world.resourceAt, world.poiAt) is never modified.
 * Only hexes that changed are stored, so the save stays small.
 *
 * Simulation only (no DOM).
 */
import { hexKey } from './hex.js';

/** 3 (W03): site events. Version 2 still loads (none drawn). */
export const WORLD_CHANGES_VERSION = 3;

/** A hexKey → { q, r, taken } counter with sorted save form. */
function createCounter(what) {
  const map = new Map();
  return {
    get: (h) => map.get(hexKey(h))?.taken ?? 0,
    add(h, n) {
      if (!Number.isInteger(n) || n < 1) throw new RangeError(`${what} count must be a positive integer, got ${n}`);
      const k = hexKey(h);
      const e = map.get(k);
      if (e) e.taken += n;
      else map.set(k, { q: h.q, r: h.r, taken: n });
    },
    get size() { return map.size; },
    /** Forget the count at `h` (the land has turned over there). */
    clear(h) { map.delete(hexKey(h)); },
    list: () => [...map.values()].sort((a, b) => a.r - b.r || a.q - b.q).map((e) => [e.q, e.r, e.taken]),
  };
}

export function createWorldChanges() {
  const gathered = createCounter('gather');
  const poiUses = createCounter('POI use');
  const events = new Map(); // hexKey -> { q, r, id, expedition }
  return {
    /** Gathers already taken from the node at `h` (0 if untouched). */
    gathersTaken: gathered.get,
    /** Record `n` more gathers from the node at `h`. */
    recordGather(h, n = 1) { gathered.add(h, n); },
    /** Number of nodes that have been gathered from. */
    get gatheredCount() { return gathered.size; },
    /** Uses already taken from the POI at `h` (0 if untouched). */
    poiUsesTaken: poiUses.get,
    /** Record `n` more uses of the POI at `h`. */
    recordPoiUse(h, n = 1) { poiUses.add(h, n); },
    /**
     * The site at `h` can be used again, and still holds the event it held
     * (a warden door shut by a wrong answer, systems/landShift.js).
     */
    reopenPoi(h) { poiUses.clear(h); },
    /**
     * The site at `h` is as if never used: its uses are back and its event
     * forgotten, so it draws a new one (systems/landShift.js).
     */
    resetPoi(h) { poiUses.clear(h); events.delete(hexKey(h)); },
    /** Number of POIs that have been used at least once. */
    get poiUsedCount() { return poiUses.size; },
    /** The event drawn for the site at `h` (W03): `{ id, expedition }`, or null. */
    siteEvent(h) {
      const e = events.get(hexKey(h));
      return e ? { id: e.id, expedition: e.expedition } : null;
    },
    /** Every site event drawn: `[{ q, r, id, expedition }]`, sorted by r then q. */
    siteEvents: () => [...events.values()].sort((a, b) => a.r - b.r || a.q - b.q).map((e) => ({ ...e })),
    /** Record that the site at `h` holds event `id`, first met on expedition `expedition`. Once per site. */
    recordSiteEvent(h, id, expedition) {
      const k = hexKey(h);
      if (events.has(k)) throw new RangeError(`site ${k} already has an event`);
      if (typeof id !== 'string' || !id || !Number.isSafeInteger(expedition) || expedition < 1) throw new RangeError('a site event needs an id and an expedition number');
      events.set(k, { q: h.q, r: h.r, id, expedition });
    },
    /**
     * Save form: `{ version, gathered: [[q, r, taken], …], pois: [[q, r, taken], …],
     * events: [[q, r, id, expedition], …] }`, each sorted by r then q.
     */
    serialize() {
      return {
        version: WORLD_CHANGES_VERSION, gathered: gathered.list(), pois: poiUses.list(),
        events: [...events.values()].sort((a, b) => a.r - b.r || a.q - b.q).map((e) => [e.q, e.r, e.id, e.expedition]),
      };
    },
  };
}

/** Problem with one `[[q, r, taken], …]` list, or null. */
function checkCounts(list, name) {
  if (!Array.isArray(list)) return `${name} must be a list`;
  const seen = new Set();
  for (const e of list) {
    const ok = Array.isArray(e) && e.length === 3 && e.every(Number.isSafeInteger) && e[2] >= 1;
    if (!ok) return `each ${name} entry must be [q, r, taken ≥ 1]`;
    const k = `${e[0]},${e[1]}`;
    if (seen.has(k)) return `duplicate ${name} entry ${k}`;
    seen.add(k);
  }
  return null;
}

/** Problem with the `[[q, r, id, expedition], …]` site events list, or null. */
function checkEvents(list) {
  if (!Array.isArray(list)) return 'events must be a list';
  const seen = new Set();
  for (const e of list) {
    const ok = Array.isArray(e) && e.length === 4 && Number.isSafeInteger(e[0]) && Number.isSafeInteger(e[1])
      && typeof e[2] === 'string' && e[2].length > 0 && Number.isSafeInteger(e[3]) && e[3] >= 1;
    if (!ok) return 'each events entry must be [q, r, id, expedition ≥ 1]';
    const k = `${e[0]},${e[1]}`;
    if (seen.has(k)) return `duplicate events entry ${k}`;
    seen.add(k);
  }
  return null;
}

/**
 * Validate and rebuild saved world changes. Never throws, never half-applies.
 * Only the current version loads (no compatibility while the game is early).
 * @returns {{ ok: true, changes: ReturnType<typeof createWorldChanges> } | { ok: false, error: string }}
 */
export function restoreWorldChanges(data) {
  if (!data || typeof data !== 'object') return { ok: false, error: 'world changes save is not an object' };
  if (data.version !== WORLD_CHANGES_VERSION) return { ok: false, error: `unsupported world changes version ${data.version}` };
  const pois = data.pois;
  const events = data.events;
  const problem = checkCounts(data.gathered, 'gathered') ?? checkCounts(pois, 'pois') ?? checkEvents(events);
  if (problem) return { ok: false, error: problem };
  const changes = createWorldChanges();
  for (const [q, r, taken] of data.gathered) changes.recordGather({ q, r }, taken);
  for (const [q, r, taken] of pois) changes.recordPoiUse({ q, r }, taken);
  for (const [q, r, id, expedition] of events) changes.recordSiteEvent({ q, r }, id, expedition);
  return { ok: true, changes };
}
