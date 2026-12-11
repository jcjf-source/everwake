/**
 * Text for combat on the world map: the health line, the player's condition
 * events (recovering, being defeated), the use-item buttons and refusals.
 * Pure; unit tested, and mirrored by the browser check
 * (tools/browser/check-world.mjs). Fights themselves are battle scenes
 * since G08 (ui/battleText.js); enemy events are worded in enemyText.js.
 */
import { ENEMY_TYPES } from '../data/enemies.js';
import { describeItemRefused, itemNoun } from './itemText.js';

const lower = (s) => s[0].toLowerCase() + s.slice(1);
const nameOf = (type) => lower(ENEMY_TYPES[type].name);

/** "Health 18/24" (the health line). */
export const describeHealth = (health, max) => `Health ${health}/${max}`;

/** One condition event (systems/combat.js) as a short sentence, or null if it is not one. */
export function describeCombatEvent(e) {
  switch (e.type) {
    case 'recovered':
      return `The sanctuary's calm restores ${e.amount} health · ${e.health}/${e.maxHealth}`;
    case 'defeated':
      if (e.enemy) return `You fall to the ${nameOf(e.enemy)} · you wake at the sanctuary, wounds tended, your pack lost`;
      if (e.wake) return 'The Wake takes the last of your strength · you wake at the sanctuary, wounds tended, your pack lost';
      if (e.heartfall) return 'The waking ground takes you · you wake at the sanctuary, wounds tended, your pack and the Heart left where you fell';
      if (e.wakestorm) return 'The Wakestorm catches you in the open · you wake at the sanctuary, wounds tended, your pack lost';
      return 'You fall · you wake at the sanctuary, wounds tended, your pack lost';
    default:
      return null;
  }
}

/** Why a context action was refused (no turn passes). */
/* The camp is refused in its own words (ui/scriptText.js). */
export function describeCombatRefused(kind, reason, label = '') {
  if (reason === 'inBattle') return 'You are in a battle: fight it out or flee';
  if (kind === 'use') return describeItemRefused(kind, reason);
  return `${label ? `${label} · ` : ''}cannot ${kind} (${reason})`;
}

/** Button text and accessible name for a use-item option (ui/contextActions.js): `{ kind: 'use', o }`. */
export function combatButton(kind, o) {
  if (kind === 'use') {
    const noun = itemNoun(o.item);
    return {
      text: `${o.def.verb} ${noun}`,
      // Beside the health bar there is no need for the verb: "Food +3".
      short: noun[0].toUpperCase() + noun.slice(1),
      where: `+${o.heal}`,
      label: `${o.def.verb} ${itemNoun(o.item)}: +${o.heal} health (${o.count} carried)`,
    };
  }
  return { text: kind, where: '', label: kind };
}
