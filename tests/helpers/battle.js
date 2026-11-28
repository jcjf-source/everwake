/**
 * Helpers for tests that need a battle (G08) played out through the real
 * turn pipeline: win it, lose it, or flee it. Each takes battle actions only
 * (systems/battleFlow.js fromBattleAction), so the results are what the game
 * would give.
 */
import { DIRECTIONS, hexAdd, hexDistance } from '../../src/world/hex.js';
import { fromBattleAction } from '../../src/systems/battleFlow.js';
import { restoreBattle } from '../../src/systems/battle.js';

const MAX_TURNS = 200;

/** Every attack the battle allows now. */
function attacks(battle) {
  return battle.options().filter((a) => a.target !== undefined || (a.type === 'card' && battle.hand()[a.index] === 'cleave'));
}

/** Take battle action `a` (battle module form). */
export const battleAct = (turns, game, a) => turns.perform(game, fromBattleAction(a));

/**
 * Win the battle under way (the player is made sturdy enough first unless
 * `sturdy` is false): strike when possible, else step closer. Returns the
 * last result.
 */
export function winBattle(turns, game, { sturdy = true } = {}) {
  if (sturdy) { game.player.maxHealth = 999; game.player.health = 999; patchHealth(game); }
  let r = null;
  for (let i = 0; i < MAX_TURNS && game.battle; i++) {
    const b = game.battle;
    const opts = b.options();
    const hit = attacks(b)[0];
    const near = (a) => Math.min(...b.enemies().filter((e) => e.health > 0).map((e) => hexDistance(e.position, a.to)));
    const step = opts.filter((a) => a.type === 'step').sort((x, y) => near(x) - near(y))[0];
    r = battleAct(turns, game, hit ?? step ?? opts[0]);
    if (!r.ok) throw new Error(`battle action refused: ${r.reason}`);
  }
  return r;
}

/** Lose the battle under way: at 1 health, take anything but an attack until a blow lands. */
export function loseBattle(turns, game) {
  game.player.health = 1;
  patchHealth(game);
  let r = null;
  for (let i = 0; i < MAX_TURNS && game.battle; i++) {
    const b = game.battle;
    const opts = b.options().filter((a) => a.type !== 'flee' && a.type !== 'use');
    const calm = opts.find((a) => a.target === undefined && !(a.type === 'card' && b.hand()[a.index] === 'cleave'));
    r = battleAct(turns, game, calm ?? opts[0]);
    if (!r.ok) throw new Error(`battle action refused: ${r.reason}`);
  }
  return r;
}

/** Flee the battle under way: step toward the nearest edge hex, then flee. Returns the last result. */
export function fleeBattle(turns, game) {
  game.player.maxHealth = Math.max(game.player.maxHealth, 999);
  game.player.health = game.player.maxHealth;
  patchHealth(game);
  let r = null;
  for (let i = 0; i < MAX_TURNS && game.battle; i++) {
    const b = game.battle;
    const opts = b.options();
    const flee = opts.find((a) => a.type === 'flee');
    if (flee) { r = battleAct(turns, game, flee); break; }
    const out = (a) => -hexDistance(a.to, b.origin());
    const step = opts.filter((a) => a.type === 'step').sort((x, y) => out(x) - out(y))[0];
    r = battleAct(turns, game, step ?? opts[0]);
    if (!r.ok) throw new Error(`battle action refused: ${r.reason}`);
  }
  return r;
}

/**
 * Tests change the player's health directly; carry that into the battle
 * through its save form (the battle keeps its own copy, synced each turn).
 */
export function patchHealth(game) {
  if (!game.battle) return;
  const data = game.battle.serialize();
  data.player.health = game.player.health;
  data.player.maxHealth = game.player.maxHealth;
  const r = restoreBattle(data, (game.world.seedNumber ?? 0) >>> 0);
  if (!r.ok) throw new Error(r.error);
  game.battle = r.battle;
}

/** A hex next to `h` in direction `d` (for setting up fights). */
export const beside = (h, d = 0) => hexAdd(h, DIRECTIONS[d]);
