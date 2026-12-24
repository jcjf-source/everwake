/**
 * What to do next, and where: a new wanderer's first three quests
 * (systems/quests.js), one at a time, on the compass card over the map. The
 * Log lists them too, but a player who never opened it was told how to step
 * and not where to go.
 *
 *  - `guard`: the nearest site whose guard they can beat. The nearest guard of
 *    all is often one that beats them, so a hard one counts as further off.
 *    It is pointed to before its ground is mapped, without its name.
 *  - `home`: the sanctuary.
 *  - `keeper`: the keeper on open ground, and whether it is still beyond them.
 *
 * A place the player tracks from the Atlas comes before all of these. The ×
 * puts a task away for good in that world, and the next one still comes.
 * Reads the game and changes nothing in it.
 */
import { ENEMY_TYPES } from '../data/enemies.js';
import { siteGuards } from '../systems/enemies.js';
import { inKeep, unsealedKeeper } from '../systems/keepers.js';
import { needsOf } from '../systems/pois.js';
import { questsDone } from '../systems/quests.js';
import { threatOf } from '../systems/threat.js';
import { findPath } from '../world/pathfinding.js';
import { hexDistance, hexEquals } from '../world/hex.js';
import { wayTo } from './bearings.js';

/** The quests told this way, in order. */
export const TASKS = Object.freeze(['guard', 'home', 'keeper']);

/** Hexes a guard counts as further off, by how it reads against a wanderer in full health. */
const FURTHER = Object.freeze({ beneath: 0, fair: 0, dangerous: 12, beyond: 45 });
/** How many of the best sites are tried for a way there on foot. */
const TRIES = 12;

/** The note that goes with each task the first time it comes up (ui/hints.js). */
export const TASK_HINTS = Object.freeze({
  guard: {
    glyph: 'fight', onMap: true,
    title: 'Your first task: beat a site guard',
    text: 'The compass at the top points to one you can take. Tap the map that way to walk, and tap the site to fight. Win, and you learn a technique.',
  },
  home: {
    glyph: 'insight', onMap: true,
    title: 'Next: get home safely',
    text: 'Follow the compass back to the sanctuary before the Wake breaks. Insight you carry is safe once you are home. Explore on the way if you dare.',
  },
  keeper: {
    glyph: 'wake', onMap: true,
    title: 'Next: defeat a keeper',
    text: 'Keepers seal the stair, the way down. The compass points to the first. Gather gear and techniques until it no longer reads “beyond you”.',
  },
});

/** The game as it reads with the wanderer in full health: a wound shouldn't move the goal. */
const rested = (game) => ({ ...game, player: { ...game.player, health: game.player.maxHealth } });

/** Can the place be walked to over the open land? */
function reachable(game, to) {
  const { world } = game;
  return findPath(game.player.position, to, { costOf: (h) => (hexEquals(h, to) || world.isWalkable(h) ? 1 : Infinity), maxExpanded: 6000 }).found;
}

/** An ordinary site still held by a guard, that no tool is needed for. */
const isHeld = (game, p) => !['pass', 'lair', 'waystone'].includes(p.type)
  && siteGuards(game, p).length > 0 && !siteGuards(game, p).some(inKeep) && !needsOf(game, p).needs;

/** The site to beat a guard at: near, and within the wanderer's strength. Null if none can be reached. */
export function guardToBeat(game) {
  const well = rested(game);
  const from = game.player.position;
  const best = game.world.pois.filter((p) => isHeld(game, p))
    .map((p) => ({ p, cost: hexDistance(from, p) + Math.max(...siteGuards(game, p).map((e) => FURTHER[threatOf(well, e)] ?? 0)) }))
    .sort((a, b) => a.cost - b.cost);
  return best.slice(0, TRIES).find(({ p }) => reachable(game, p))?.p ?? null;
}

/** @param {Pick<Storage, 'getItem' | 'setItem'> | null} [storage] where tasks put away are kept */
export function createFirstTask(storage = null) {
  const slot = 'everwake.tasksPutAway';
  let away = [];
  try {
    const saved = JSON.parse(storage?.getItem(slot) ?? '[]');
    if (Array.isArray(saved)) away = saved.filter((k) => typeof k === 'string');
  } catch { /* a damaged entry starts afresh */ }
  const keyOf = (game, quest) => `${game.world.seed}/${quest}`;
  /** The site pointed to stays the same while its guard stands, however the wanderer turns. */
  let held = null;

  const questOf = (game) => (game.world.harbour || !game.world.pass || game.expedition?.status !== 'active' ? null
    : TASKS.find((id) => !questsDone(game).includes(id)) ?? null);

  function targetOf(game, quest) {
    if (quest === 'home') return { at: game.world.sanctuary, label: 'Get home safely', note: 'Sanctuary' };
    if (quest === 'keeper') {
      const k = unsealedKeeper(game);
      if (!k || !(k.health > 0)) return null;
      return { at: k.site, label: `Defeat the ${ENEMY_TYPES[k.type].name}`, note: threatOf(rested(game), k) === 'beyond' ? 'Beyond you yet' : 'Keeper' };
    }
    if (held?.world !== game.world || !isHeld(game, held.site)) {
      const site = guardToBeat(game);
      held = site ? { world: game.world, site } : null;
    }
    if (!held) return null;
    const { site } = held;
    const known = game.memory.isKnown(site) || game.memory.isSighted(site);
    return { at: { q: site.q, r: site.r }, label: 'Beat a site guard', note: known ? site.name : 'A guarded site' };
  }

  const isAway = (game) => (quest) => away.includes(keyOf(game, quest));
  return {
    /** Which of this world's tasks were put away. */
    isAway,
    /**
     * The task to show, as a destination for the compass card, or null. Below the stair the Reach
     * has its own (`below`, ui/reachTask.js, which only a playtest loads), put away the same way.
     */
    resolve(game, below = null) {
      if (game.world.harbour) {
        const next = below?.(game, isAway(game)) ?? null;
        return next && !isAway(game)(next.quest) ? next : null;
      }
      const quest = questOf(game);
      if (!quest || away.includes(keyOf(game, quest))) return null;
      const t = targetOf(game, quest);
      const from = game.player.position;
      if (!t || hexEquals(from, t.at)) return null;
      const way = wayTo(from, t.at).replace(' to the ', ' ');
      return {
        id: `task/${quest}`, kind: 'task', quest, at: { q: t.at.q, r: t.at.r }, label: t.label, detail: `${way} · ${t.note}`,
        mapped: game.memory.isKnown(t.at), distance: hexDistance(from, t.at),
      };
    },
    /** The × on the card: this task is not shown again in this world. */
    putAway(game, quest) {
      away = [...away.filter((k) => k !== keyOf(game, quest)), keyOf(game, quest)].slice(-60);
      try { storage?.setItem(slot, JSON.stringify(away)); } catch { /* full or blocked: it lasts the session */ }
    },
  };
}
