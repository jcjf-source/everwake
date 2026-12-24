/**
 * The browser's save slot (Task 13): one saved world in Web Storage
 * (localStorage), written after every change that matters.
 *
 * Save safety rules:
 *  - a save that cannot be read is reported as `damaged`, with the reason
 *    and its raw text. It is never deleted or overwritten here; the UI keeps
 *    autosave off until the player decides, and `setAsideDamaged` copies it
 *    to a backup key before anything replaces it;
 *  - storage that is missing or refuses access (private browsing, blocked
 *    site data) is reported as `unavailable`: the game still runs, unsaved;
 *  - every write is read back and compared, so a failed or partial write
 *    (a full quota) is reported rather than assumed to have worked;
 *  - a save that would not load is never written over a good one: each is
 *    restored before it is stored (writeSave);
 *  - two tabs can have the same world open. A tab never writes over a save it
 *    has not seen (`createSaveSlot`): the player is asked which to keep, and
 *    the other goes under OTHER_KEY;
 *  - a voyage in the Reach that can't be read is copied out whole, under
 *    REACH_KEY, before the first land is played on without it (`readSave`).
 *
 * The storage object is passed in (anything with getItem/setItem), so tests
 * use a plain in-memory stand-in. No DOM.
 */
import { serializeGame, parseSave } from './persistence.js';

export const SAVE_KEY = 'everwake.save';
/** Where a damaged save is kept when the player replaces it. */
export const DAMAGED_KEY = 'everwake.save.damaged';
/** Where a save from an older version is kept, as it was, when it is carried over (systems/saveCarry.js). */
export const CARRIED_KEY = 'everwake.save.carried';
/** The save that lost when the player chose between two tabs, and the one before it. */
export const OTHER_KEY = 'everwake.save.other';
const OLDER_KEY = `${OTHER_KEY}.2`;
/** A whole save whose Reach half could not be read. More are numbered from 2, and none is ever replaced. */
export const REACH_KEY = 'everwake.save.reach';
const REACH_KEYS = [REACH_KEY, ...[2, 3, 4, 5].map((n) => `${REACH_KEY}.${n}`)];

const message = (err) => (err && typeof err === 'object' && 'message' in err ? String(err.message) : String(err));
const isQuota = (err) => !!err && (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014);

/**
 * The page's localStorage if it can be used, else why not.
 * Reading `window.localStorage` itself throws when site data is blocked.
 * @returns {{ ok: true, storage: Storage } | { ok: false, error: string }}
 */
export function openStorage(get = () => globalThis.localStorage) {
  try {
    const storage = get();
    if (!storage) return { ok: false, error: 'this browser has no local storage' };
    storage.getItem(SAVE_KEY);
    return { ok: true, storage };
  } catch (err) {
    return { ok: false, error: `the browser blocks local storage (${message(err)})` };
  }
}

/**
 * Read the saved world.
 * @param {{ getItem: (k: string) => string | null }} storage
 * @param {{ radius?: number, makeWorld?: Function }} [opts] as for persistence.restoreGame
 * A save from an older version that is carried over (systems/saveCarry.js) is `ok` with `carried`; its text as
 * it was is first kept under CARRIED_KEY (if storage takes it), as the next save will replace it.
 * What an update changed in the Reach is put right (persistence.js `mend`): `mended` says what, and `aside` that the
 * voyage could not be read and is now under REACH_KEY as well as in the save. `aside.known`: it already was, and the
 * player has been told.
 * @returns {{ status: 'empty' }
 *   | { status: 'ok', game: object, savedAt: string | null, bytes: number, carried?: object, mended?: string[],
 *       aside?: { error: string, known?: boolean, copied: boolean }, raw?: string, surfaced?: true }
 *   | { status: 'damaged', error: string, raw: string, outdated?: true }
 *   | { status: 'unavailable', error: string }}
 */
export function readSave(storage, opts) {
  let raw;
  try {
    raw = storage.getItem(SAVE_KEY);
  } catch (err) {
    return { status: 'unavailable', error: `the save could not be read from storage (${message(err)})` };
  }
  if (raw === null || raw === undefined) return { status: 'empty' };
  const r = parseSave(raw, { ...opts, mend: true });
  if (!r.ok) return { status: 'damaged', error: r.error, raw, ...(r.outdated ? { outdated: true } : {}) };
  if (r.carried) {
    try { storage.setItem(CARRIED_KEY, raw); } catch { /* (the carried game still loads; only the old text is not kept) */ }
  }
  if (r.aside) r.aside = { ...r.aside, ...keepVoyage(storage, r.game, raw) };
  return {
    status: 'ok', game: r.game, savedAt: r.savedAt, bytes: raw.length, ...(r.carried ? { carried: r.carried } : {}),
    ...(r.mended ? { mended: r.mended } : {}), ...(r.aside ? { aside: r.aside, raw } : {}), ...(r.surfaced ? { surfaced: true } : {}),
  };
}

/**
 * Copy out `raw`, the whole save `game` was read from, because its voyage in the Reach could not be (persistence.js
 * keeps that half in the save too, until the stair is taken again). Never over another voyage.
 * @returns {{ copied: boolean, known?: true }} `known`: this voyage was already there
 */
export function keepVoyage(storage, game, raw) {
  const { keptZone } = game;
  let copied = false;
  let known = false;
  try {
    const text = JSON.stringify(JSON.parse(raw)); // (a file may be laid out over many lines)
    for (const key of REACH_KEYS) {
      const there = storage.getItem(key);
      if (there !== null && there !== undefined) {
        if (!there.includes(keptZone.json)) continue;
        copied = known = true;
        break;
      }
      storage.setItem(key, text);
      copied = storage.getItem(key) === text;
      break;
    }
  } catch { /* full or refused: it is still in the save, and the stair stays shut until it can be copied (zoneTravel.js) */ }
  if (copied) keptZone.copied = true;
  return { copied, ...(known ? { known: true } : {}) };
}

/** The saves put aside in this browser, newest kind first: `[{ key, raw }]`. */
export function backups(storage) {
  const list = [];
  for (const key of [OTHER_KEY, OLDER_KEY, ...REACH_KEYS, DAMAGED_KEY, CARRIED_KEY]) {
    try {
      const raw = storage.getItem(key);
      if (raw) list.push({ key, raw });
    } catch { /* storage refuses: nothing to offer */ }
  }
  return list;
}

/**
 * The slot as one tab sees it. `write` is writeSave, but only over the text this tab last read or wrote; anything
 * else there is another tab's, and comes back as `conflict` (its raw text) with nothing written. An empty slot is
 * no conflict: the player cleared it, or nothing was saved yet.
 */
export function createSaveSlot(storage) {
  let known = null;
  const stored = () => { try { return storage.getItem(SAVE_KEY) ?? null; } catch { return null; } };
  /** What another tab has saved since this one last looked, or null. */
  function newer() {
    const now = stored();
    return now !== null && now !== known ? now : null;
  }
  return {
    newer,
    read(opts) {
      known = stored();
      return readSave(storage, opts);
    },
    write(game, opts) {
      const conflict = newer();
      if (conflict !== null) return { ok: false, conflict, error: 'this world is open in another tab' };
      const r = writeSave(storage, game, opts);
      // (Its own text, not what is there now: another tab may have written in between.)
      if (r.ok) known = r.text;
      return r;
    },
    /** Take the slot for this tab: what is there now is copied to OTHER_KEY first. */
    replace() {
      const now = stored();
      const kept = now === null ? { ok: true } : keepOther(storage, now);
      if (kept.ok) known = now;
      return kept;
    },
    /** Take it without a copy (the player was asked). */
    claim() { known = stored(); },
    /** Keep this tab's own game as the copy instead, before the other tab's is loaded. */
    giveWay(game) {
      try { return keepOther(storage, JSON.stringify(serializeGame(game))); } catch (err) { return { ok: false, error: message(err) }; }
    },
  };
}

/**
 * Save `game` into the slot, replacing what is there, but only if the save
 * would load: it is restored first (on the game's own world, so nothing is
 * regenerated), and one that would be refused is not written. The last good
 * save stays, and the failure is `unloadable` so the caller can report it as
 * a bug rather than a storage problem.
 * @returns {{ ok: true, savedAt: string, bytes: number, text: string } | { ok: false, error: string, unloadable?: true }}
 */
export function writeSave(storage, game, { now = () => new Date().toISOString(), verify = true } = {}) {
  let text;
  const savedAt = now();
  try {
    text = JSON.stringify(serializeGame(game, { savedAt }));
  } catch (err) {
    return { ok: false, error: `the game could not be saved (${message(err)})` };
  }
  if (verify) {
    const check = parseSave(text, { radius: game.world.radius, makeWorld: () => game.world, inactiveZone: game.inactiveZone, kept: game.keptZone });
    if (!check.ok) return { ok: false, unloadable: true, error: `this turn's save would not load, so the last one was kept (${check.error})` };
  }
  try {
    storage.setItem(SAVE_KEY, text);
    if (storage.getItem(SAVE_KEY) !== text) return { ok: false, error: 'the save did not stick (storage returned something else)' };
  } catch (err) {
    return { ok: false, error: isQuota(err) ? 'browser storage is full' : `browser storage refused the save (${message(err)})` };
  }
  return { ok: true, savedAt, bytes: text.length, text };
}

/**
 * Keep a damaged save's raw text under DAMAGED_KEY (replacing any older
 * one) so that starting afresh never loses it.
 * @returns {{ ok: true } | { ok: false, error: string }}
 */
export const setAsideDamaged = (storage, raw) => setAside(storage, DAMAGED_KEY, raw);

/** Under OTHER_KEY. The one there before moves down a place, so a second wrong choice doesn't cost the first game. */
function keepOther(storage, raw) {
  try {
    const before = storage.getItem(OTHER_KEY);
    if (before && before !== raw) storage.setItem(OLDER_KEY, before);
  } catch { /* no room for both: the newer one matters more */ }
  return setAside(storage, OTHER_KEY, raw);
}

function setAside(storage, key, raw) {
  try {
    storage.setItem(key, raw);
    return storage.getItem(key) === raw ? { ok: true } : { ok: false, error: 'the backup did not stick' };
  } catch (err) {
    return { ok: false, error: isQuota(err) ? 'browser storage is full' : message(err) };
  }
}

/** The save as a file's text (pretty-printed JSON) for export. */
export const exportText = (game, { now = () => new Date().toISOString() } = {}) => `${JSON.stringify(serializeGame(game, { savedAt: now() }), null, 1)}\n`;

/** A file name for an exported save: "everwake-misty-tarn-417-expedition-3.json" (W06: days are gone). */
export function exportFileName(game, number = game.expedition?.number ?? 1) {
  const slug = game.seed.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'world';
  return `everwake-${slug}-expedition-${number}.json`;
}
