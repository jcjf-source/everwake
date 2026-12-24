/**
 * The Log's quests (ui/logPanel.js): a new wanderer's first quests
 * (systems/quests.js), each with the line of advice that goes with it and
 * what it pays. They stay in the Log once done, ticked. They were once a
 * tracker in the status panel over the map; now the Log's button carries a
 * mark until they have been looked at (main.js).
 * Pure; unit tested.
 */
import { QUESTS, QUEST_IDS, preparationQuests, questsDone } from '../systems/quests.js';
import { keepersOf, unsealedKeeper } from '../systems/keepers.js';
import { KEEPERS, TIERS } from '../data/expeditionTuning.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { hexEquals } from '../world/hex.js';

/** The line under each quest: how to go about it. */
const HOW = Object.freeze({
  guard: 'Tap a site on the skyline to walk there; beat its guard to prove a technique, then master it at the Insight stone.',
  home: 'Every step, gather and fight wakes the land.',
  keeper: 'Track the keeper in Atlas → Journey. Defeat it to break a seal.',
  seals: 'Three keepers each hold a fallen keep, marked in the Atlas. Each falls fastest to one kind of harm: spells, plain blows or Bleed.',
  frontier: `Travel at least ${TIERS.find((t) => t.id === 'deep').from} hexes from the sanctuary. Even lone beasts there offer techniques.`,
  deepLord: 'Find a lair in the Ashen Waste, the Pale Reach or the Gloamwood. Defeat its lord for a permanent bonus to attack, defence or focus.',
  legendary: 'Choose a legendary technique after a fight or learn one at a site in the Deep Frontier.',
  finalSeal: `Defeat the last keeper. The Stair-warden will start the fight with ${Math.round(KEEPERS.wardenHurt * 100)}% less health.`,
  warden: 'It holds the cliff stair, the way down.',
});

/**
 * The quests as the Log lists them: `{ quests: [{ id, title, how, insight, done }], left, note }`.
 * `left` is how many are still to do; `note` is the line under the heading.
 */
export function questLog(game) {
  const done = questsDone(game);
  const keeper = unsealedKeeper(game);
  const preparation = preparationQuests(game);
  const quests = QUEST_IDS.filter((id) => {
    if (id === 'keeper') return !!keeper;
    return !QUESTS[id].optional || preparation.includes(id);
  }).map((id) => {
    const q = { id, title: QUESTS[id].title, how: HOW[id], insight: QUESTS[id].insight, done: done.includes(id) };
    if (id === 'keeper' && keeper) {
      const name = ENEMY_TYPES[keeper.type].name;
      q.how = q.done ? `You defeated the ${name} and broke its seal.`
        : `Find the ${name} in Atlas → Journey. Defeat it to break one of the stair’s seals.`;
    }
    if (QUESTS[id].optional) q.optional = true;
    if (id === 'warden' && q.done) q.how = 'Track the Drowned Reach in Atlas → Journey. The cliff stair stays open.';
    if (id === 'finalSeal' && done.includes('warden')) q.how = 'The stair is open. Defeat the remaining keeper to break the last seal.';
    if (!q.done && !game.interior && (id === 'keeper' || id === 'finalSeal')) {
      const target = id === 'keeper' ? keeper : keepersOf(game).find((k) => k.health > 0);
      if (target && !hexEquals(game.player.position, target.site)) q.at = target.site;
    }
    return q;
  });
  const left = quests.filter((q) => !q.done).length;
  const note = left === 0 ? 'Every quest is done.'
    : preparation.length && !done.includes('warden') ? 'The stair is open. Prepare further or face the Stair-warden now.'
      : left === quests.length ? 'Each pays insight when it is done.' : `${left} still to do.`;
  return { quests, left, note };
}
