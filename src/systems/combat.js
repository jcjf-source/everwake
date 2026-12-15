/**
 * Combat on the world map: the numbers blows use, the player's condition,
 * and what happens when health runs out.
 *
 * Since G08 there are no blows on the map: an enemy that reaches you starts
 * a battle scene (systems/battleFlow.js; the rules are systems/battle.js),
 * and Task 10's Attack, Defend and Flee actions and parting strikes are
 * gone. What stays here is shared by both:
 *   damage = max(1, attack + charge bonus − (defense + cover + block))
 *  - cover: the defender's terrain (data/terrain.js `cover`: forest 1,
 *    dense forest 2) helps player and enemy alike;
 *  - a boar's charge adds CHARGE_BONUS;
 *  - the player's attack and defense are their base stats plus what is worn.
 *
 * Health: at 0 the player is defeated (in a battle, or by the land past Breaking, W06).
 * `defeat` carries them back to the sanctuary with health restored; enemies
 * hunting them lose them and head home; the expedition ends and the pack is
 * lost (systems/expedition.js). Ending a turn on sanctuary ground (the ward)
 * restores SANCTUARY_RECOVERY health.
 *
 * Simulation only (no DOM).
 */
import { TERRAIN } from '../data/terrain.js';
import { PLAYER_BASE } from '../entities/player.js';
import { inSanctuaryWard } from './enemies.js';
import { equipmentBonus } from './inventory.js';
import { giftOf } from '../data/wanderer.js';
import { trophyStats } from '../data/trophies.js';

/** Extra attack for a charge. */
export const CHARGE_BONUS = 4;
/** Health restored for each turn ended on sanctuary ground. */
export const SANCTUARY_RECOVERY = 2;

/**
 * The player's attack, defense and Focus (spell power, systems/battle.js):
 * base stats plus what is worn (Task 11), their background's gift (data/wanderer.js) and the trophies of the lords
 * they have beaten (data/trophies.js).
 */
export function playerStats(player) {
  const bonus = equipmentBonus(player.inventory);
  const gift = giftOf(player.background);
  const won = trophyStats(player.trophies);
  return {
    attack: PLAYER_BASE.attack + bonus.attack + (gift.attack ?? 0) + (won.attack ?? 0),
    defense: PLAYER_BASE.defense + bonus.defense + (gift.defense ?? 0) + (won.defense ?? 0),
    focus: PLAYER_BASE.focus + (gift.focus ?? 0) + (won.focus ?? 0),
    maxHealth: player.maxHealth,
  };
}

/** Defense the terrain at `h` gives whoever stands there. */
export function coverAt(world, h) {
  const t = world.tileAt(h);
  return t ? TERRAIN[t.terrain].cover ?? 0 : 0;
}

/** One blow. */
export const damageOf = (attack, defense) => Math.max(1, attack - defense);

const copy = (h) => ({ q: h.q, r: h.r });

/**
 * Defeat: the player is carried back to the sanctuary with health restored,
 * and every enemy hunting them loses them and heads home. `by` is the blow
 * that felled them (`{ id, enemy }`), if known; with none, `wake` marks a
 * defeat by the Wake (W06: travel past Breaking took the last of their
 * health; the event gets `wake: true`, the report's cause is 'wake').
 */
export function defeat(game, by = null, { wake = false, wakestorm = false, heartfall = false } = {}) {
  const p = game.player;
  const at = copy(p.position);
  p.position = copy(game.world.sanctuary);
  p.health = p.maxHealth;
  for (const e of game.enemies?.list ?? []) if (e.health > 0 && e.mode === 'hunting') e.mode = 'returning';
  const event = { type: 'defeated', at, id: by ? by.id : null, enemy: by ? by.enemy : null };
  if (!by && wake) event.wake = true;
  if (!by && wakestorm) event.wakestorm = true;
  if (!by && heartfall) event.heartfall = true;
  return event;
}

/**
 * The player's condition after the enemies have acted (register after the
 * enemy reaction): defeat at 0 health (interrupts travel), otherwise
 * recovery on sanctuary ground. (A defeat in a battle is handled by the
 * battle action itself: systems/battleFlow.js.)
 */
export function createConditionReaction() {
  return function condition(game, { events = [] } = {}) {
    const p = game.player;
    if (p.health <= 0) {
      // A step past Breaking that took the last of your health (W06) is a defeat by the Wake.
      const wake = events.some((e) => e.type === 'wakeHurt');
      // …and one the Wakestorm caught in the open (systems/wakestorm.js), the Wakestorm's.
      const wakestorm = events.some((e) => e.type === 'wakestormStruck' && e.damage > 0);
      // …and one the waking ground of a lifted Heart took (systems/heartfall.js), the Heartfall's.
      const heartfall = !wakestorm && events.some((e) => e.type === 'heartfallCaught' && e.damage > 0);
      return { events: [defeat(game, null, { wake: wake && !wakestorm && !heartfall, wakestorm, heartfall })], interrupt: { reason: 'defeat' } };
    }
    if (p.health < p.maxHealth && inSanctuaryWard(game.world, p.position)) {
      const amount = Math.min(SANCTUARY_RECOVERY, p.maxHealth - p.health);
      p.health += amount;
      return { events: [{ type: 'recovered', amount, health: p.health, maxHealth: p.maxHealth }] };
    }
    return undefined;
  };
}
