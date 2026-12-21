/**
 * Game state and the turn pipeline.
 *
 * Every change to game state made by the player goes through
 * `turns.perform(game, action)`, which runs, in order:
 *
 *   1. validate   the action (actions.js). Invalid: stop here; nothing
 *                 changes, no turn passes, nothing is logged or saved.
 *   2. apply      the player's own effect (e.g. the step, a gather),
 *                 including the Wake it raises (W06, systems/wake.js); it
 *                 may return events of its own, which come first.
 *   3. advance    the world clock by the action's cost.
 *   4. react      each reaction (enemies: systems/enemies.js; the player's
 *                 condition: systems/combat.js) in registration order.
 *                 Battle turns skip this step, as their enemies act inside.
 *                 A turn that began inside a cave (systems/interior.js) runs
 *                 only the reactions marked `inside`: the world out on the
 *                 map waits.
 *   5. observe    update visibility (fog of war) from the player's hex,
 *                 discover any POI on a newly seen hex, then any site
 *                 sighted from afar (W05, systems/sighting.js), and mark
 *                 the hex the player stands on as walked ground (G01).
 *   6. log        append this turn's events to the game log and journal.
 *   7. expedition add the turn to the expedition's tally; a return or a
 *                 defeat finishes the expedition and files its report.
 *                 Insight the turn earned is told (`insightEarned`).
 *   8. save       call the save hook (main.js autosaves).
 *
 * Nothing here runs on its own: time passes only when an action succeeds.
 * Between expeditions every action is refused (`noExpedition`) until
 * `setOut` starts the next one.
 * Simulation only (no DOM).
 */
import { checkStartAt } from '../systems/waystones.js';
import { createPlayer } from '../entities/player.js';
import { createMapMemory } from '../world/mapMemory.js';
import { createClock, advanceClock } from './clock.js';
import { validateAction } from './actions.js';
import { createWorldChanges } from '../world/worldChanges.js';
import { createJournal } from '../systems/journal.js';
import { discoverIn, sightIn, knowPass, knowKeeps, sightLair } from '../systems/pois.js';
import { enterCountry } from '../systems/lords.js';
import { hearWonders, walkWonder, wonderAt } from '../systems/wonders.js';
import { answered, spendSongStep } from '../systems/wildsongs.js';
import { createEnemies } from '../systems/enemies.js';
import { createProgress, createZoneProgress, insightFor } from '../systems/progression.js';
import { questsIn } from '../systems/quests.js';
import { collapseAfter } from '../systems/interior.js';
import { leaveSpare } from '../systems/pouch.js';
import {
  createExpedition, recordTurn, beginExpedition, checkSetOut, sightRadiusOf, maxHealthOf,
} from '../systems/expedition.js';

/** The insight the expedition under way has earned so far (`{ total, wake, … }`), or null between expeditions. */
const insightOf = (game) => (game.expedition?.status === 'active' ? insightFor(game.expedition.tally) : null);

/** Most recent log entries kept (older ones are dropped). */
export const LOG_LIMIT = 100;

/** The active zone's generated map and mutable state. Only the active map is live. */
export function createZoneState(world) {
  return {
    world, memory: createMapMemory(world.radius), changes: createWorldChanges(), journal: createJournal(),
    enemies: createEnemies(world.enemySpawns ?? [], world), zoneProgress: createZoneProgress(),
  };
}

/**
 * A new game in `world`: the player on the sanctuary with empty packs, a
 * fresh map with the start revealed, an untouched world, every enemy at home
 * and unaware, an empty journal, and the clock at turn 0 (day 1, morning).
 * POIs in sight of the start are discovered at turn 0. Expedition 1 begins
 * active, at Wake 0.
 */
export function createGame(world) {
  const game = {
    ...createZoneState(world),
    seed: world.seed, player: null, clock: createClock(), log: [], progress: createProgress(), expedition: null,
    battle: null, scene: null,
    interior: null, // inside a cave or a ruin (systems/interior.js)
  };
  game.player = createPlayer(world.sanctuary, { maxHealth: maxHealthOf(game), background: game.progress.wanderer.background });
  const newly = game.memory.observe(game.player.position, sightRadiusOf(game)).newly;
  markStanding(game);
  game.expedition = createExpedition(game, 1);
  enterCountry(game); // (the country it begins in is not news)
  // W05: discovered once expedition 1 exists, so a site's event is drawn for it.
  // The pass out of the land is known from the first day.
  // So are the keeps of the three keepers of its seals (systems/keepers.js), and the lair of the green country's lord (systems/lords.js).
  const found = [...discoverIn(game, newly), ...sightIn(game), ...knowPass(game), ...knowKeeps(game), ...sightLair(game, 'greenwood')];
  appendLog(game, found);
  return game;
}

/**
 * A game held at the sanctuary screen until the wanderer sets out
 * (`expedition.waiting`, only ever `true` on expedition 1 before any time
 * has passed). New worlds no longer begin this way (they go straight into
 * the Outer Wilds from the new-world screen, ui/newWorldPanel.js), but a
 * save made while one waited still opens there. Expedition 1 already
 * exists, so nothing else changes: choosing a background in the tent
 * meanwhile is taken on at once (systems/wanderer.js isFreshExpedition).
 */
export const isWaiting = (game) => game.expedition?.waiting === true;

/** Hold a new game at the sanctuary screen (see `isWaiting`). */
export function holdAtSanctuary(game) {
  if (game.expedition?.number === 1 && game.expedition.status === 'active') game.expedition.waiting = true;
  return game;
}

/** Leave the sanctuary on the first expedition of a new game. Not a turn: no time passes. */
export function departFirst(game) {
  if (!isWaiting(game)) return { ok: false, reason: 'notWaiting' };
  delete game.expedition.waiting;
  return { ok: true, events: [] };
}

/** Walked ground (G01): the hex the player stands on is walked. */
function markStanding(game) {
  return game.memory.markWalked(game.player.position);
}

/** Append events to the capped log and the journal, stamped with the current turn. */
function appendLog(game, events) {
  if (!events.length) return;
  game.log.push(...events);
  if (game.log.length > LOG_LIMIT) game.log.splice(0, game.log.length - LOG_LIMIT);
  game.journal.record(events, game.clock.turn);
}

/**
 * Set out on the next expedition from the sanctuary (Task 12), once the last
 * one has ended, or (W09) from `from`, an attuned waystone. A safe return
 * allows a choice of unmastered techniques in `carry`. No time passes and nothing reacts.
 */
export function setOut(game, { from = null, carry = [] } = {}) {
  // Also accept a single technique from callers using the original picker.
  if (typeof carry === 'string') carry = [carry];
  if (carry === null) carry = [];
  const v = checkSetOut(game, carry);
  if (!v.ok) return v;
  const at = checkStartAt(game, from);
  if (!at.ok) return at;
  const events = beginExpedition(game, { from: from && { q: from.q, r: from.r }, carry });
  markStanding(game);
  appendLog(game, events);
  return { ok: true, events };
}

/**
 * @param {{ reactions?: Function[], onSave?: ((game: object, result: object) => void) | null,
 *   sightRadius?: number | null }} [opts]
 */
export function createTurnSystem({ reactions = [], onSave = null, sightRadius = null } = {}) {
  return {
    /** Run one action through the pipeline. */
    perform(game, action) {
      // 1. validate
      const v = validateAction(game, action);
      if (!v.ok) return { ok: false, action, reason: v.reason };

      // 2. apply (the action's own events come first)
      const from = { q: game.player.position.q, r: game.player.position.r };
      const inside = !!game.interior; // (a turn that goes into a cave is a turn on the map; one that comes out, a turn inside)
      // (A found card waiting for room in the pouch is walked away from, unless the scene, the fight or the pack is what goes on.)
      if (!v.def.scene && !v.def.battle && !v.def.keepsSpare) leaveSpare(game);
      const applied = v.def.apply(game, action);
      const events = applied?.events ? [...applied.events] : [];
      // A place coming down (systems/interior.js collapseAfter): it begins once a heart's scene is done, and a
      // turn spent inside while it falls is a step of it. Being caught by it stops a walk. (One who was defeated
      // this turn, in the heart's fight, say, hears no more of the place: the expedition ends below.)
      if (game.interior && !events.some((e) => e.type === 'defeated')) events.push(...collapseAfter(game, { turn: inside && !!v.def.interior && v.def.cost > 0 }));
      const fallStops = events.some((e) => e.type === 'collapseCaught' || e.type === 'collapseBegins');

      let turn = game.clock.turn;
      let interrupt = null;
      // 3. advance the clock
      if (v.def.cost > 0) turn = advanceClock(game.clock, v.def.cost).to;

      // 4. enemies and environment react (battle turns handle their own enemies)
      if (v.def.cost > 0 && !v.def.battle) {
        for (const react of reactions) {
          if (inside && !react.inside) continue;
          const out = react(game, { action, turn, from, events });
          if (!out) continue;
          if (out.events) events.push(...out.events);
          if (out.events?.some((e) => e.type === 'defeated')) {
            interrupt = { reason: 'defeat' };
            break;
          }
          if (out.interrupt && !interrupt) interrupt = out.interrupt;
        }
      }

      if (fallStops && !interrupt) interrupt = { reason: 'collapse' };
      // So does the first sight of something asleep (systems/mechanisms.js): what to do about it is the player's to say.
      if (!interrupt && events.some((e) => e.type === 'sleeperSeen')) interrupt = { reason: 'sleeper' };

      // Count the step through the last covered enemy reaction. Wonders
      // follow the actual end of a step, including any displacement.
      const fell = events.some((e) => e.type === 'defeated');
      if (action.type === 'move' && !fell) events.push(...spendSongStep(game));
      if (!inside && !v.def.battle && !fell) events.push(...walkWonder(game, action));

      // 5. visibility, then discovery of POIs that just came into sight
      const { revealed, newly } = game.memory.observe(game.player.position, sightRadius ?? sightRadiusOf(game));
      markStanding(game);
      // W05: then the sites sighted from afar (systems/sighting.js).
      const found = [...discoverIn(game, newly), ...sightIn(game)];
      // (A site found or sighted is told, but does not stop a walk: main.js keeps it in the readout to the walk's end.)
      if (found.length) events.push(...found);

      // A call follows travel, waiting out in the open, or an answer.
      // Keep it out of unrelated interactions and their reward reports.
      if (!inside && !fell && (action.type === 'move' || action.type === 'wait'
          || (action.type === 'sing' && action.recall) || events.some((e) => e.type === 'wonderAnswered'))) {
        const calls = hearWonders(game);
        events.push(...calls);
        // Don't walk through a first invitation or keep following an old
        // route after a puzzle changes underfoot.
        if (action.type === 'move' && !interrupt) {
          const at = wonderAt(game, game.player.position);
          if ((at && !answered(game, at.id)) || game.expedition?.wonder
              || calls.some((e) => e.first) || events.some((e) => e.type === 'wonderAnswered')) {
            interrupt = { reason: 'wonder' };
          }
        }
      }

      // A new wanderer's quests (systems/quests.js): a guard beaten, home again, the Stair-warden defeated.
      events.push(...questsIn(game, events));

      // 6. log and journal
      appendLog(game, events);

      // 7. the expedition's tally; a return or a defeat ends the expedition
      const before = insightOf(game);
      const ended = recordTurn(game, { action, events });
      // What the turn's finds earned, the Wake boost's part named (systems/progression.js insightFor): told
      // in the readout as it happens, not logged (the tally is the record). Not on the turn that ends it:
      // the report says it all.
      if (!ended && before) {
        const after = insightOf(game);
        if (after.total > before.total) events.push({ type: 'insightEarned', insight: after.total - before.total, wake: after.wake - before.wake, total: after.total });
      }

      const result = { ok: true, action, cost: v.def.cost, turn, events, revealed, interrupt, ended };
      // 8. save
      if (onSave) onSave(game, result);
      return result;
    },
  };
}
