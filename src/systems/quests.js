/**
 * A new wanderer's first quests: beat a site's guard, and be home before
 * the Wake breaks. Each is done once, for good, and banks a little insight
 * when it is (`QUESTS[id].insight`, straight onto the balance: a fall later
 * does not take it back).
 *
 *   game.progress.quests = [id…]   the quests done, in the order they were
 *
 * The turn pipeline (core/game.js) hands each turn's events to `questsIn`,
 * which marks what they finish and returns a `questDone { quest, insight }`
 * event for each. The map shows them as a tracker (ui/questText.js) until
 * both are done. Simulation only (no DOM).
 */

/** The quests, in the order they are shown. */
export const QUESTS = Object.freeze({
  guard: Object.freeze({ title: 'Beat a site guard', insight: 10 }),
  home: Object.freeze({ title: 'Be home before the Wake breaks', insight: 10 }),
});
export const QUEST_IDS = Object.freeze(Object.keys(QUESTS));

/** Does event `e` finish quest `id`? */
const finishes = (id, e) => (id === 'guard' ? e.type === 'enemyDefeated' && !!e.guard : e.type === 'returned');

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
