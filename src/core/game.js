/**
 * Game state and the turn pipeline.
 *
 * Every change to game state made by the player goes through
 * `turns.perform(game, action)`, which runs, in order:
 *
 *   1. validate   the action (actions.js). Invalid: stop here; nothing
 *                 changes, no turn passes, nothing is logged or saved.
 *   2. apply      pay the action's stamina (systems/stamina.js), then the
 *                 player's own effect (e.g. the step, a gather); it may
 *                 return events of its own, which come first.
 *   3. advance    the world clock by the action's cost. If the action moved
 *                 the expedition's day clock (systems/night.js dayClockOf)
 *                 to a new part, a `dayPart` event follows the action's own.
 *   4. react      each reaction (enemies: systems/enemies.js; the player's
 *                 condition: systems/combat.js) in registration order.
 *                 Battle turns skip this step, as their enemies act inside.
 *   5. observe    update visibility (fog of war) from the player's hex,
 *                 discover any POI on a newly seen hex, then any site
 *                 sighted from afar (W05, systems/sighting.js), and mark
 *                 the hex the player stands on as walked ground (G01).
 *   6. log        append this turn's events to the game log and journal.
 *   7. expedition add the turn to the expedition's tally (with the stamina
 *                 spent); a return or a defeat finishes the expedition and
 *                 files its report.
 *   8. save       call the save hook (main.js autosaves).
 *
 * Nothing here runs on its own: time passes only when an action succeeds.
 * Between expeditions every action is refused (`noExpedition`) until
 * `setOut` starts the next one.
 * Simulation only (no DOM).
 */
import { createPlayer } from '../entities/player.js';
import { createMapMemory } from '../world/mapMemory.js';
import { createClock, advanceClock } from './clock.js';
import { validateAction } from './actions.js';
import { createWorldChanges } from '../world/worldChanges.js';
import { createJournal } from '../systems/journal.js';
import { discoverIn, sightIn } from '../systems/pois.js';
import { createEnemies } from '../systems/enemies.js';
import { createProgress } from '../systems/progression.js';
import {
  createExpedition, recordTurn, beginExpedition, checkSetOut, sightRadiusOf, maxHealthOf,
} from '../systems/expedition.js';
import { payStamina } from '../systems/stamina.js';
import { dayClockOf } from '../systems/night.js';

/** Most recent log entries kept (older ones are dropped). */
export const LOG_LIMIT = 100;

/**
 * A new game in `world`: the player on the sanctuary with empty packs, a
 * fresh map with the start revealed, an untouched world, every enemy at home
 * and unaware, an empty journal, and the clock at turn 0 (day 1, morning).
 * POIs in sight of the start are discovered at turn 0. Expedition 1 begins
 * active with full daily stamina.
 */
export function createGame(world) {
  const memory = createMapMemory(world.radius);
  const game = {
    world, player: null, memory, changes: createWorldChanges(), journal: createJournal(), clock: createClock(), log: [],
    enemies: createEnemies(world.enemySpawns ?? [], world), progress: createProgress(), expedition: null,
    battle: null, scene: null,
  };
  game.player = createPlayer(world.sanctuary, { maxHealth: maxHealthOf(game) });
  const newly = memory.observe(game.player.position, sightRadiusOf(game)).newly;
  markStanding(game);
  game.expedition = createExpedition(game, 1);
  // W05: discovered once expedition 1 exists, so a site's event is drawn for it.
  const found = [...discoverIn(game, newly), ...sightIn(game)];
  appendLog(game, found);
  return game;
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
 * one has ended. Not a turn: no time passes and nothing reacts.
 */
export function setOut(game) {
  const v = checkSetOut(game);
  if (!v.ok) return v;
  const events = beginExpedition(game);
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
      if (!v.ok) {
        const refused = { ok: false, action, reason: v.reason };
        if (v.reason === 'noStamina') Object.assign(refused, { cost: v.cost, stamina: v.stamina });
        return refused;
      }

      // 2. pay stamina, then apply (the action's own events come first)
      const from = { q: game.player.position.q, r: game.player.position.r };
      const before = dayClockOf(game);
      const paid = payStamina(game, action);
      const applied = v.def.apply(game, action);
      const events = applied?.events ? [...applied.events] : [];

      let turn = game.clock.turn;
      let interrupt = null;
      // 3. advance the clock; a new day part is announced
      if (v.def.cost > 0) turn = advanceClock(game.clock, v.def.cost).to;
      let time = dayClockOf(game);
      // A camp (or an ambush battle ending in dawn, G09) reports the new day itself.
      if ((time.day !== before.day || time.partIndex !== before.partIndex) && !events.some((e) => e.type === 'camped' || e.type === 'dawn')) {
        events.push({ type: 'dayPart', turn, day: time.day, part: time.part });
      }

      // 4. enemies and environment react (battle turns handle their own enemies)
      if (v.def.cost > 0 && !v.def.battle) {
        for (const react of reactions) {
          const out = react(game, { action, turn, time, from, events });
          if (!out) continue;
          if (out.events) events.push(...out.events);
          if (out.interrupt && !interrupt) interrupt = out.interrupt;
        }
      }

      // 5. visibility, then discovery of POIs that just came into sight
      const { revealed, newly } = game.memory.observe(game.player.position, sightRadius ?? sightRadiusOf(game));
      markStanding(game);
      // W05: then the sites sighted from afar (systems/sighting.js).
      const found = [...discoverIn(game, newly), ...sightIn(game)];
      if (found.length) {
        events.push(...found);
        if (!interrupt) interrupt = { reason: 'discovery' };
      }

      // 6. log and journal
      appendLog(game, events);

      // 7. the expedition's tally; a return or a defeat ends the expedition
      const ended = recordTurn(game, { action, events, stamina: paid.stamina });

      time = dayClockOf(game);
      const result = { ok: true, action, cost: v.def.cost, stamina: paid.stamina, turn, time, events, revealed, interrupt, ended };
      // 8. save
      if (onSave) onSave(game, result);
      return result;
    },
  };
}
