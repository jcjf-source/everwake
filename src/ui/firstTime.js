/**
 * What this player has already been shown, so the game can teach one thing
 * at a time: a hint the first time something happens, a scene's full text
 * only the first time it is met, a part of the screen only once it is used.
 *
 * It belongs to the player, not to a world: it lives in the browser
 * (localStorage `everwake-seen`), beside the music and quality settings, so
 * a new world doesn't teach a player again what they know, and no save
 * changes. With no storage (private mode) it lasts the session.
 *
 * `showAll` (the menu's "Show everything" switch) turns teaching off: every
 * hint counts as seen, and nothing is held back.
 */
const KEY = 'everwake-seen';
const ALL_KEY = 'everwake-show-all';

/**
 * @param {Storage | null} storage
 * @param {{ all?: boolean }} [opts] `all`: show everything for this session only (the browser checks)
 * @returns {{ has(key: string): boolean, mark(key: string): boolean, first(key: string): boolean,
 *   showAll: boolean, setShowAll(on: boolean): void, reset(): void }}
 */
export function createSeen(storage, { all: forced = false } = {}) {
  let keys = new Set();
  let all = false;
  try {
    const raw = storage?.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (Array.isArray(list)) keys = new Set(list.filter((k) => typeof k === 'string'));
    all = storage?.getItem(ALL_KEY) === '1';
  } catch { /* a damaged entry starts afresh */ }
  if (forced) { all = true; storage = null; }
  const save = () => {
    try { storage?.setItem(KEY, JSON.stringify([...keys])); } catch { /* full or blocked: it lasts the session */ }
  };
  return {
    /** Has `key` been shown (or is everything shown)? */
    has: (key) => all || keys.has(key),
    /** Note `key` as shown. True if it was new. */
    mark(key) {
      if (keys.has(key)) return false;
      keys.add(key);
      save();
      return true;
    },
    /** Is this the first time for `key`? Notes it either way. False whenever everything is shown. */
    first(key) {
      const isNew = this.mark(key);
      return isNew && !all;
    },
    get showAll() { return all; },
    setShowAll(on) {
      all = !!on;
      try { storage?.setItem(ALL_KEY, all ? '1' : '0'); } catch { /* the session only */ }
    },
    /** Forget everything shown (the menu's "Teach me again"). */
    reset() {
      keys = new Set();
      save();
    },
  };
}
