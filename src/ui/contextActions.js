/**
 * The contextual action row: what can be done right here, the button for
 * each option, and the action each one performs. Pure (no DOM); main.js
 * renders it through hud.showActions, and the browser check mirrors it.
 *
 * Order: consumables while hurt, then points of interest in reach, then resource
 * nodes in reach, and last Return (end the expedition) on sanctuary
 * ground once it has begun. Only valid options are offered, and each still goes
 * through the turn pipeline when pressed. Nothing is offered while
 * travelling (a tap stops travel first), and nothing during a battle (G08:
 * the battle scene has its own controls). Task 10's Attack, Defend and Flee
 * buttons are gone: fights are battle scenes.
 */
import { useOptions } from '../systems/items.js';
import { interactOptions } from '../systems/pois.js';
import { gatherOptions } from '../systems/gathering.js';
import { combatButton } from './combatText.js';
import { gatherButton } from './gatherText.js';
import { interactButton } from './poiText.js';
import { checkReturn } from '../systems/expedition.js';
import { returnButton } from './expeditionText.js';

/**
 * @typedef {{ kind: 'use' | 'interact' | 'gather' | 'return', o: object }} ContextOption
 * @returns {ContextOption[]}
 */
export function contextOptions(game, { travelling = false } = {}) {
  if (travelling || game.battle) return [];
  return [
    ...useOptions(game).map((o) => ({ kind: 'use', o })),
    ...interactOptions(game).map((o) => ({ kind: 'interact', o })),
    ...gatherOptions(game).map((o) => ({ kind: 'gather', o })),
    ...(checkReturn(game).ok ? [{ kind: 'return', o: {} }] : []),
  ];
}

/** The HUD button (hud.showActions) for one option. */
export function buttonFor({ kind, o }) {
  switch (kind) {
    case 'gather': return { key: `g${o.at.q},${o.at.r}`, kind, resource: o.node.resource, ...gatherButton(o) };
    case 'interact': return { key: `p${o.at.q},${o.at.r}`, kind, poi: o.poi.type, ...interactButton(o) };
    case 'use': return { key: `u${o.item}`, kind, resource: o.item, ...combatButton(kind, o) };
    case 'return': return { key: kind, kind, ...returnButton() };
    default: return { key: kind, kind, text: kind, where: '', label: kind };
  }
}

/** The action (core/actions.js) an option performs. */
export function actionFor({ kind, o }) {
  switch (kind) {
    case 'return': return { type: 'return' };
    case 'use': return { type: 'use', item: o.item };
    default: return { type: kind, at: o.at }; // interact, gather
  }
}
