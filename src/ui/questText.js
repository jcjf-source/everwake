/**
 * The quest tracker: a new wanderer's first quests (systems/quests.js) on
 * the map, above the Wake bar (ui/hud.js showQuests), each with a box that
 * ticks gold when it is done. It stays while an expedition is under way and
 * goes for good once every quest is done. It replaced the brief ("Before you
 * go far"), so each quest carries the line of advice that goes with it.
 * Pure; unit tested.
 */
import { QUESTS, QUEST_IDS, questsDone } from '../systems/quests.js';

/** The line under each quest: how to go about it. */
const HOW = Object.freeze({
  guard: 'Tap a site on the skyline to walk there; beat its guard to master a technique for good.',
  home: 'Every step, gather and fight wakes the land.',
});

/**
 * The tracker: `{ title, quests: [{ id, title, how, insight, done }] }`, or
 * null when there is none to show (no expedition under way, or every quest done).
 */
export function questTracker(game) {
  if (game.expedition?.status !== 'active') return null;
  const done = questsDone(game);
  if (QUEST_IDS.every((id) => done.includes(id))) return null;
  return {
    title: 'Quests',
    quests: QUEST_IDS.map((id) => ({ id, title: QUESTS[id].title, how: HOW[id], insight: QUESTS[id].insight, done: done.includes(id) })),
  };
}
