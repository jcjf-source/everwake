/**
 * The Log's quests (ui/logPanel.js): a new wanderer's first quests
 * (systems/quests.js), each with the line of advice that goes with it and
 * what it pays. They stay in the Log once done, ticked. They were once a
 * tracker in the status panel over the map; now the Log's button carries a
 * mark until they have been looked at (main.js).
 * Pure; unit tested.
 */
import { QUESTS, QUEST_IDS, questsDone } from '../systems/quests.js';

/** The line under each quest: how to go about it. */
const HOW = Object.freeze({
  guard: 'Tap a site on the skyline to walk there; beat its guard to prove a technique, then master it at the Insight stone.',
  home: 'Every step, gather and fight wakes the land.',
  seals: 'Three keepers each hold a fallen keep, marked on the Map. Each falls fastest to one kind of harm: spells, plain blows or Bleed.',
  warden: 'It holds the cliff stair, the way down. Follow the wisp to find it.',
});

/**
 * The quests as the Log lists them: `{ quests: [{ id, title, how, insight, done }], left, note }`.
 * `left` is how many are still to do; `note` is the line under the heading.
 */
export function questLog(game) {
  const done = questsDone(game);
  const quests = QUEST_IDS.map((id) => ({ id, title: QUESTS[id].title, how: HOW[id], insight: QUESTS[id].insight, done: done.includes(id) }));
  const left = quests.filter((q) => !q.done).length;
  const note = left === 0 ? 'Every quest is done.' : left === quests.length ? 'Each pays insight when it is done.' : `${left} still to do.`;
  return { quests, left, note };
}
