/**
 * The stones of the sanctuary's ring: the long road of a world, as six deeds.
 * Each stone of the ring carries a mark that is dark until its deed is done,
 * and lit for good from then on (render/sanctuaryScene.js draws them,
 * ui/sagaText.js names them):
 *
 *   home     an expedition came home before the Wake broke   (quest `home`)
 *   guard    a site's guard was beaten                       (quest `guard`)
 *   seal1…3  a keeper of the stair's seals fell              (systems/keepers.js)
 *   warden   the Stair-warden fell and the way down is open  (quest `warden`)
 *
 * Nothing new is kept: every stone is read from what the game already holds
 * (the quests done, the keepers fallen), so no save changes and an old save
 * shows its stones at once. It gives nothing and costs nothing: the stones
 * only show how far a world has come.
 *
 * Simulation only (no DOM).
 */
import { questsDone } from './quests.js';
import { sealsOf } from './keepers.js';

/** The stones, in the order they are told (and, for most wanderers, lit). */
export const SAGA_IDS = Object.freeze(['home', 'guard', 'seal1', 'seal2', 'seal3', 'warden']);

/** Which seal a stone stands for (1…3), or 0. */
export const sealOf = (id) => (/^seal[1-3]$/.test(id) ? Number(id.slice(4)) : 0);

/**
 * The stones of this world: `[{ id, lit }]`, in `SAGA_IDS` order. A world that holds fewer than three
 * keepers has fewer seal stones (the rest are not listed).
 */
export function sagaOf(game) {
  const done = questsDone(game);
  const seals = sealsOf(game);
  return SAGA_IDS.filter((id) => sealOf(id) <= seals.of).map((id) => {
    const n = sealOf(id);
    const lit = n ? seals.won >= n : done.includes(id);
    return { id, lit };
  });
}

/** How many stones are lit, and of how many: `{ lit, of }`. */
export function sagaCount(stones) {
  return { lit: stones.filter((s) => s.lit).length, of: stones.length };
}

/** The first stone still dark, or null once the whole ring is lit. */
export const nextStone = (stones) => stones.find((s) => !s.lit) ?? null;
