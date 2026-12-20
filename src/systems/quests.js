/**
 * A new wanderer's quests: beat a site's guard, be home before the Wake
 * breaks, defeat the keeper on open ground, break enough seals to descend
 * the stair, and defeat the Stair-warden. Each is done once and banks insight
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

import { sealsOf, spareSealBroken, unsealedKeeper } from './keepers.js';
import { battleCardDef } from '../data/battleCards.js';
import { countryOfLord } from '../data/countries.js';
import { TIER_IDS } from '../world/tiers.js';

/** The quests, in the order they are shown. */
export const QUESTS = Object.freeze({
  guard: Object.freeze({ title: 'Beat a site guard', insight: 40 }),
  home: Object.freeze({ title: 'Be home before the Wake breaks', insight: 40 }),
  keeper: Object.freeze({ title: 'Defeat the keeper on unsealed ground', insight: 40 }),
  seals: Object.freeze({ title: 'Break two of the stair’s seals', insight: 60 }),
  frontier: Object.freeze({ title: 'Venture into the Deep Frontier', insight: 40, optional: true }),
  deepLord: Object.freeze({ title: 'Defeat a Deep Frontier lord', insight: 60, optional: true }),
  legendary: Object.freeze({ title: 'Discover a legendary technique', insight: 40, optional: true }),
  finalSeal: Object.freeze({ title: 'Break the final seal', insight: 60, optional: true }),
  warden: Object.freeze({ title: 'Defeat the Stair-warden', insight: 100 }),
});
export const QUEST_IDS = Object.freeze(Object.keys(QUESTS));
const deepLord = (type) => countryOfLord(type)?.tier === 'deep';
const legendary = (id) => {
  const card = battleCardDef(id);
  return card?.kind === 'technique' && card.rarity === 'legendary';
};
const reachedFrontier = (t) => TIER_IDS[t?.deepest] === 'deep';

/** The spare seal only exists on maps with more keepers than the stair needs. */
export function preparationQuests(game) {
  if (!questsDone(game).includes('seals')) return [];
  const { of, needed } = sealsOf(game);
  if (of < 2) return [];
  return QUEST_IDS.filter((id) => QUESTS[id].optional && (id !== 'finalSeal' || of > needed));
}

/** Progress earned before the second seal or before these quests existed. */
function alreadyAchieved(game, id) {
  if (id === 'frontier') return reachedFrontier(game.expedition?.tally) || game.progress.history?.some(reachedFrontier);
  if (id === 'deepLord') return game.progress.trophies?.some(deepLord);
  if (id === 'legendary') return game.progress.techniques?.some(legendary);
  if (id === 'finalSeal') return spareSealBroken(game);
  return false;
}

/** Does event `e` finish quest `id`? */
const finishes = (game, id, e) => {
  if (id === 'keeper') return e.type === 'sealBroken' && !!e.enemy && e.enemy === unsealedKeeper(game)?.type;
  if (id === 'guard') return e.type === 'enemyDefeated' && !!e.guard;
  if (id === 'warden') return e.type === 'passOpened'; // the pass opens when its warden falls (systems/sites.js)
  // Enough of the keepers have fallen for the stair to be gone down (systems/keepers.js).
  if (id === 'seals') return e.type === 'sealBroken' && e.needed > 0 && e.won >= e.needed;
  if (id === 'frontier') return e.type === 'tierEntered' && e.tier === 'deep';
  if (id === 'deepLord') return e.type === 'lordSlain' && deepLord(e.enemy);
  if (id === 'legendary') return e.type === 'techniqueLearned' && legendary(e.technique);
  if (id === 'finalSeal') return e.type === 'sealBroken' && e.of > e.needed && e.won === e.of;
  return id === 'home' && e.type === 'returned';
};

/** The quests done (a save from before quests has none). */
export const questsDone = (game) => game.progress.quests ?? [];

function complete(game, id) {
  (game.progress.quests ??= []).push(id);
  game.progress.insight += QUESTS[id].insight;
  return { type: 'questDone', quest: id, insight: QUESTS[id].insight };
}

/** Older saves can already have completed these objectives. Credit each once. */
export function restoreQuestProgress(game) {
  if (!questsDone(game).includes('keeper') && unsealedKeeper(game)?.health === 0) complete(game, 'keeper');
  for (const id of preparationQuests(game)) {
    if (!questsDone(game).includes(id) && alreadyAchieved(game, id)) complete(game, id);
  }
}

/**
 * Mark the quests `events` finish, bank their insight, and return a
 * `questDone` event for each.
 */
export function questsIn(game, events) {
  const out = [];
  let unlocked = false;
  for (const id of QUEST_IDS) {
    if (questsDone(game).includes(id)) continue;
    if (!events.some((e) => finishes(game, id, e)) && !(unlocked && alreadyAchieved(game, id))) continue;
    if (QUESTS[id].optional && !preparationQuests(game).includes(id)) continue;
    out.push(complete(game, id));
    if (id === 'seals') unlocked = true;
  }
  return out;
}
