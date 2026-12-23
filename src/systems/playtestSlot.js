/**
 * Storage for the hosted playtest of the Drowned Reach, which shares its origin with the public game.
 * Every key it reads or writes is kept under a prefix of its own, so neither game can see or change
 * what the other has saved. No DOM.
 */
export const PLAYTEST_PREFIX = 'everwake-playtest:';

/** @param {() => Storage} get the browser's storage; it may throw where site data is blocked, and is left to. */
export function playtestStorage(get = () => globalThis.localStorage) {
  const storage = get();
  if (!storage) return null;
  return {
    getItem: key => storage.getItem(PLAYTEST_PREFIX + key),
    setItem: (key, value) => storage.setItem(PLAYTEST_PREFIX + key, value),
    removeItem: key => storage.removeItem(PLAYTEST_PREFIX + key),
  };
}
