/**
 * Helpers for tests that need a battle played out through the real turn
 * pipeline: win it, lose it, or flee it. Each takes battle actions only
 * (systems/battleFlow.js fromBattleAction), so the results are what the game
 * would give.
 */
import { DIRECTIONS, hexAdd } from '../../src/world/hex.js';
import { fromBattleAction } from '../../src/systems/battleFlow.js';
import { restoreBattle } from '../../src/systems/battle.js';
import { scenePick } from '../../src/systems/sites.js';

const MAX_ACTIONS = 600;

/** Is battle action `a` an attack (the bar's Attack, or a card that strikes)? */
const isAttack = (battle, a) => a.type === 'attack' || (a.type === 'card' && !!battle.cardAt(a.index).attack);

/** Take battle action `a` (battle module form). */
export const battleAct = (turns, game, a) => turns.perform(game, fromBattleAction(a));

/**
 * Win the battle under way (the player is made sturdy enough first unless
 * `sturdy` is false): the bar's Attack and the cards that strike, then end the turn.
 * What a win offers (a technique pick, or a lone beast's supplies) is skipped unless `spoils` is 'leave'.
 * Returns the last battle result, with the skipped pick's events added.
 */
export function winBattle(turns, game, { sturdy = true, spoils = 'skip' } = {}) {
  if (sturdy) { game.player.maxHealth = 999; game.player.health = 999; patchHealth(game); }
  let r = null;
  for (let i = 0; i < MAX_ACTIONS && game.battle; i++) {
    const b = game.battle;
    const opts = b.options();
    r = battleAct(turns, game, opts.find((a) => isAttack(b, a)) ?? { type: 'endTurn' });
    if (!r.ok) throw new Error(`battle action refused: ${r.reason}`);
  }
  if (spoils === 'skip') skipSpoils(turns, game, r);
  return r;
}

/**
 * Take nothing from what a fight won offers, if a pick is up: the technique pick, or (after a fight outside
 * any scene) a lone beast's supplies. A mastery pick is left up. Its events are added to `into.events`.
 */
export function skipSpoils(turns, game, into = null) {
  const pool = scenePick(game)?.pool;
  if (!(pool === 'technique' || (game.scene?.spoils && pool === 'satchel'))) return null;
  const r = turns.perform(game, { type: 'eventPick', choice: null });
  if (!r.ok) throw new Error(`skipping the spoils was refused: ${r.reason}`);
  if (into) into.events.push(...r.events);
  return r;
}

/** Leave a site whose way on is offered (going deeper), if it is; returns the result, or null. */
export function leaveRooms(turns, game) {
  if (scenePick(game)?.pool !== 'rooms') return null;
  const r = turns.perform(game, { type: 'eventPick', choice: null });
  if (!r.ok) throw new Error(`leaving the site was refused: ${r.reason}`);
  return r;
}

/** Lose the battle under way: at 1 health, end turn after turn until a blow lands (the enemies are made sturdy first). */
export function loseBattle(turns, game) {
  game.player.health = 1;
  patchHealth(game, (data) => { for (const e of data.enemies) if (e.health > 0) e.health = e.maxHealth; });
  let r = null;
  for (let i = 0; i < MAX_ACTIONS && game.battle; i++) {
    r = battleAct(turns, game, { type: 'endTurn' });
    if (!r.ok) throw new Error(`battle action refused: ${r.reason}`);
  }
  return r;
}

/** Flee the battle under way (the player is made sturdy enough to live through the parting blows). Returns the result. */
export function fleeBattle(turns, game) {
  game.player.maxHealth = Math.max(game.player.maxHealth, 999);
  game.player.health = game.player.maxHealth;
  patchHealth(game);
  const r = battleAct(turns, game, { type: 'flee' });
  if (!r.ok) throw new Error(`battle action refused: ${r.reason}`);
  return r;
}

/**
 * Tests change the player's health directly; carry that into the battle
 * through its save form (the battle keeps its own copy, synced each turn).
 * `more(data)` may change the save form further.
 */
export function patchHealth(game, more = null) {
  if (!game.battle) return;
  const data = game.battle.serialize();
  data.player.health = game.player.health;
  data.player.maxHealth = game.player.maxHealth;
  more?.(data);
  const r = restoreBattle(data, (game.world.seedNumber ?? 0) >>> 0);
  if (!r.ok) throw new Error(r.error);
  game.battle = r.battle;
}

/** A hex next to `h` in direction `d` (for setting up fights). */
export const beside = (h, d = 0) => hexAdd(h, DIRECTIONS[d]);
