/** Entry point for the loopback playtest. Never loaded by the ordinary game. */
import { createGame, createTurnSystem } from '../src/core/game.js';
import { STAIR_LANDINGS } from '../src/data/events/pass.js';
import { createZoneWorld, registerReach } from '../src/world/zones.js';
import * as coast from '../src/world/campaign.js';
import * as shore from '../src/ui/shore.js';

// Start a throwaway campaign at a cleared pass. Take the real stair so the
// return journey, discoveries and saves work exactly as they do in play.
export function startAtHarbour(seed) {
  const game = createGame(createZoneWorld(seed));
  const { pass } = game.world;
  game.player.position = { ...pass.foot };
  game.memory.observe(pass.foot, game.memory.sight);
  game.changes.recordPoiUse(pass.at, 1);
  const turns = createTurnSystem();
  function act(type, args = {}) {
    const result = turns.perform(game, { type, ...args });
    if (!result.ok) throw new Error(`Could not start the playtest (${type}): ${result.error ?? result.reason}`);
  }
  act('interact', { at: pass.at });
  for (let i = 1; i < STAIR_LANDINGS.length; i++) act('stairStep');
  act('enterHarbour');
  return game;
}

// Old station scenarios keep their own entry for regression tests.
const orders = new URL(import.meta.url).searchParams.has('orders');
registerReach({ ...coast, createReachWorld: (seed, radius) => coast.createReachWorld(seed, radius, orders) }, startAtHarbour, async (...args) => {
  const { openVoyage } = await import('../src/ui/voyage.js');
  openVoyage(...args);
}, shore);
