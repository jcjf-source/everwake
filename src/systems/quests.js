/**
 * A new wanderer's quests: beat a site's guard, be home before the Wake
 * breaks, break enough of the stair's seals to go down it, and defeat the Stair-warden. Each is done once, for good, and banks insight
 * when it is (`QUESTS[id].insight`, straight onto the balance: a fall later
 * does not take it back).
 *
 *   game.progress.quests = [id…]   the quests done, in the order they were
 *
 * The turn pipeline (core/game.js) hands each turn's events to `questsIn`,
 * which marks what they finish and returns a `questDone { quest, insight }`
 * event for each. The Log lists them (ui/questText.js, ui/logPanel.js).
 * Simulation only (no DOM).
 */

/** The quests, in the order they are shown. */
export const QUESTS = Object.freeze({
  guard: Object.freeze({ title: 'Beat a site guard', insight: 40 }),
  home: Object.freeze({ title: 'Be home before the Wake breaks', insight: 40 }),
  seals: Object.freeze({ title: 'Break two of the stair’s seals', insight: 60 }),
  warden: Object.freeze({ title: 'Defeat the Stair-warden', insight: 100 }),
});
export const QUEST_IDS = Object.freeze(Object.keys(QUESTS));

/** Does event `e` finish quest `id`? */
const finishes = (id, e) => {
  if (id === 'guard') return e.type === 'enemyDefeated' && !!e.guard;
  if (id === 'warden') return e.type === 'passOpened'; // the pass opens when its warden falls (systems/sites.js)
  // Enough of the keepers have fallen for the stair to be gone down (systems/keepers.js).
  if (id === 'seals') return e.type === 'sealBroken' && e.needed > 0 && e.won >= e.needed;
  return e.type === 'returned';
};

/** The quests done (a save from before quests has none). */
export const questsDone = (game) => game.progress.quests ?? [];

/**
 * Mark the quests `events` finish, bank their insight, and return a
 * `questDone` event for each.
 */
export function questsIn(game, events) {
  const out = [];
  for (const id of QUEST_IDS) {
    if (questsDone(game).includes(id) || !events.some((e) => finishes(id, e))) continue;
    (game.progress.quests ??= []).push(id);
    game.progress.insight += QUESTS[id].insight;
    out.push({ type: 'questDone', quest: id, insight: QUESTS[id].insight });
  }
  return out;
}
