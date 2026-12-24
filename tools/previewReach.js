/** Shared by the loopback preview and the separate phone build. Excluded from GitHub Pages. */
import { createGame, createTurnSystem } from '../src/core/game.js';
import { parseSave } from '../src/systems/persistence.js';
import { maxHealthOf } from '../src/systems/expedition.js';
import { STAIR_LANDINGS } from '../src/data/events/pass.js';
import { createZoneWorld, registerReach } from '../src/world/zones.js';
import { mooring } from '../src/world/seaChart.js';
import * as coast from '../src/world/campaign.js';
import * as shore from '../src/ui/shore.js';
import { playtestStorage } from '../src/systems/playtestSlot.js';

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

// What a captain who has beaten a keeper or two brings down the stair, at the lean end of the simulated
// campaigns (tools/sim/landfalls.mjs). The shore is tuned against this one, so the preview must start with it too.
const THIN = {
  survivor: 2, equipped: { weapon: 'shortSword', offhand: 'buckler', armor: 'ringMail', charm: null },
  items: { rations: 3, healingPotion: 3, herbs: 6, wood: 6, stone: 6 },
  techniques: ['firstVerse', 'catchBreath', 'momentum', 'kindledBulwark', 'pressTheGap', 'entrench', 'shieldBash', 'rupture', 'hamstring', 'openVein', 'reapingArc', 'feint'],
  honed: ['momentum', 'firstVerse', 'kindledBulwark', 'entrench', 'pressTheGap'],
};
export function startWithDeck(seed) {
  const game = startAtHarbour(seed);
  const { player, progress } = game;
  progress.upgrades = { ...progress.upgrades, survivor: THIN.survivor };
  progress.techniques = [...new Set([...progress.techniques, ...THIN.techniques])];
  player.maxHealth = player.health = maxHealthOf(game);
  player.inventory = { items: { ...THIN.items }, equipped: { ...THIN.equipped } };
  player.deck = { techniques: [...THIN.techniques], honed: [...THIN.honed], cut: {} };
  return game;
}

// This is a normal, resumable Skiff voyage. No fabricated hit, inventory
// or combat state. Only the initial approach is played for the captain.
function startAtSaltSteps() {
  const game = startAtHarbour('everwake');
  const turns = createTurnSystem();
  function order(id, extra = {}) {
    const r = turns.perform(game, { type: 'fleet', id, ...extra });
    if (!r.ok) throw new Error('Salt Steps approach failed at ' + id);
  }
  order('commission');
  order('cast');
  const to = mooring(game.world, 'steps');
  for (let i = 0; i < 15 && !game.ship.battle; i++) order('sail', { to });
  if (game.ship.quarry !== 'steps' || game.ship.battle?.kind !== 'corsair')
    throw new Error('Salt Steps needs a new course to the Corsair');
  return game;
}

// Called only for an empty preview slot. Later visits resume the captain's
// own progress through the usual save loader, even in the middle of a duel.
function startAtShipyard() {
  const result = parseSave(document.getElementById('shipyard-save').textContent);
  if (!result.ok) throw new Error('Could not restore the shipyard voyage. ' + result.error);
  return result.game;
}

// `all` shows everything from the start, with no first-time notes (the browser checks).
// Old station scenarios keep their own entry for regression tests.
const options = new URL(import.meta.url).searchParams;
const orders = options.has('orders');
// The recorded Widow’s Knot crossing depends on the old shipping lanes.
// A loaded captain always supplies the version of their own coastline.
const coastline = options.has('oldCoast') ? 2 : undefined;
const start = orders && options.has('ships') ? startAtShipyard :
  orders && options.has('combat') ? startAtSaltSteps : startWithDeck;
registerReach({ ...coast, createReachWorld: (seed, radius, terrain=coastline) => coast.createReachWorld(seed, radius, orders, terrain), showAll: options.has('all') }, start, async (...args) => {
  const { openVoyage } = await import('../src/ui/voyage.js');
  openVoyage(...args);
}, shore, options.has('keep') ? playtestStorage : null);
