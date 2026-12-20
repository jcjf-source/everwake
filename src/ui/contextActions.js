/**
 * The contextual action row: what can be done right here, the button for
 * each option, and the action each one performs. Pure (no DOM); main.js
 * renders it through hud.showActions, and the browser check mirrors it.
 *
 * Order: consumables while hurt, then points of interest in reach (W12: then a
 * lead's site and your remains, then insight to make safe at an attuned waystone), then resource
 * nodes in reach, and last Return (end the expedition) on sanctuary
 * ground once it has begun. Only valid options are offered, and each still goes
 * through the turn pipeline when pressed. Nothing is offered while
 * travelling (a tap stops travel first), and nothing during a battle (G08:
 * the battle scene has its own controls). Task 10's Attack, Defend and Flee
 * buttons are gone: fights are battle scenes. Inside a cave
 * (systems/interior.js) only what can be done there is offered: a
 * consumable while hurt, and Leave at its mouth.
 */
import { useOptions } from '../systems/items.js';
import { interactOptions } from '../systems/pois.js';
import { gatherOptions } from '../systems/gathering.js';
import { combatButton } from './combatText.js';
import { gatherButton } from './gatherText.js';
import { interactButton, placeCard } from './poiText.js';
import { checkReturn, returnYield } from '../systems/expedition.js';
import { returnOffer } from '../systems/deck.js';
import { returnButton, secureButton } from './expeditionText.js';
import { secureOptions } from '../systems/waystones.js';
import { searchOptions, recoverOptions } from '../systems/leads.js';
import { searchButton, recoverButton } from './leadText.js';
import { checkCamp, campWakeOf } from '../systems/camp.js';
import { CAMP } from '../data/expeditionTuning.js';
import { campButton } from './scriptText.js';
import { attackOptions } from '../systems/enemies.js';
import { attackButton, enemyCard, huntButton } from './enemyText.js';
import { DIRECTION_NAMES } from './gatherText.js';
import { checkLeave, insideLayout, insideKind } from '../systems/interior.js';
import { leaveButton } from './interiorText.js';
import { checkWinch, mechanismsOf } from '../systems/mechanisms.js';
import { winchButton } from './mechanismText.js';

/**
 * @typedef {{ kind: 'use' | 'attack' | 'hunt' | 'interact' | 'searchLead' | 'recoverRemains' | 'secureInsight' | 'gather' | 'camp' | 'return' | 'leave' | 'winch', o: object }} ContextOption
 * `hunt` (`o`: `{ at, enemy, away, steps, wake, preview }`, given by main.js; `away`: hexes to it, `steps`: to beside it): the enemy selected farther off, and the
 * way up to it: its button walks there and sets on it. The enemy selected (that one, or one beside you) comes
 * first, so its card is the one the HUD shows.
 * @returns {ContextOption[]}
 */
export function contextOptions(game, { travelling = false, selected = null, hunt = null } = {}) {
  if (travelling || game.battle) return [];
  if (game.interior) {
    const poi = game.world.poiAt(game.interior.at);
    // A winch in reach (systems/mechanisms.js): what it opens, and what it costs.
    const gates = checkWinch(game).ok ? mechanismsOf(game).gates : null;
    return [
      ...(gates ? [{ kind: 'winch', o: { name: poi.name, gates: gates.length, nave: gates.some((g) => g.kind === 'nave'), falling: !!game.interior.collapse && !game.interior.collapse.ended } }] : []),
      ...useOptions(game).map((o) => ({ kind: 'use', o })),
      ...(checkLeave(game).ok ? [{ kind: 'leave', o: { name: poi.name, opened: game.interior.opened.length, rooms: insideLayout(game).rooms, kind: insideKind(game), poi: poi.type } }] : []),
    ];
  }
  // The W11 stone-throw (`probe` action, systems/anomalies.js) is shelved: it is no longer offered here.
  const all = [
    ...(hunt && !game.scene && game.expedition?.status === 'active' ? [{ kind: 'hunt', o: hunt }] : []),
    ...useOptions(game).map((o) => ({ kind: 'use', o })),
    ...interactOptions(game).map((o) => ({ kind: 'interact', o })),
    // W12: a revealed lead's site, and your remains, in reach.
    ...searchOptions(game).map((o) => ({ kind: 'searchLead', o })),
    ...recoverOptions(game).map((o, i, choices) => ({
      kind: 'recoverRemains', o: choices.length > 1 ? { ...o, from: game.player.position } : o,
    })),
    // Insight earned since the last time, at an attuned waystone in reach (systems/waystones.js).
    ...secureOptions(game).map((o) => ({ kind: 'secureInsight', o })),
    ...gatherOptions(game).map((o) => ({ kind: 'gather', o })),
    // An enemy beside you that has not started the fight: it is yours to start.
    ...attackOptions(game).map((o) => ({ kind: 'attack', o })),
    // The one camp of the expedition (systems/camp.js).
    ...(!game.scene && checkCamp(game).ok ? [{ kind: 'camp', o: { quiet: campWakeOf(game) < CAMP.wake } }] : []),
    ...(checkReturn(game).ok ? [{ kind: 'return', o: { homeYield: returnYield(game), carry: returnOffer(game).limit } }] : []),
  ];
  // An enemy beside you that you have selected: its card before the place you stand at.
  const picked = selected ? all.findIndex((x) => x.kind === 'attack' && x.o.at.q === selected.q && x.o.at.r === selected.r) : -1;
  return picked > 0 ? [all[picked], ...all.filter((_, i) => i !== picked)] : all;
}

/**
 * The HUD button (hud.showActions) for one option. `opts.foeInfo(enemy)` (main.js): what an enemy's card
 * says of the fight (ui/enemyText.js enemyCard); without it, an enemy's button has no card.
 */
export function buttonFor({ kind, o }, opts = null) {
  const foeInfo = typeof opts === 'object' ? opts?.foeInfo ?? null : null; // (a map's index is not options)
  switch (kind) {
    case 'hunt': return {
      key: `h${o.at.q},${o.at.r}`, kind, poi: 'enemy', ...huntButton(o),
      ...(foeInfo ? { card: enemyCard(o.enemy, foeInfo(o.enemy), `${o.away} ${o.away === 1 ? 'hex' : 'hexes'} away`) } : {}),
    };
    // `icon`: the name of its drawn icon (ui/iconArt.js ICONS): the gathering spot, or the item used.
    case 'gather': return { key: `g${o.at.q},${o.at.r}`, kind, resource: o.node.resource, icon: o.def.id, ...gatherButton(o) };
    // A place: its button, and the card the HUD shows it on (ui/poiText.js placeCard).
    case 'interact': return { key: `p${o.at.q},${o.at.r}`, kind, poi: o.poi.type, ...interactButton(o), card: placeCard(o) };
    case 'use': return { key: `u${o.item}`, kind, resource: o.item, icon: o.item, ...combatButton(kind, o) };
    case 'return': return { key: kind, kind, ...returnButton(o) };
    case 'leave': return { key: kind, kind, poi: o.poi ?? 'cave', ...leaveButton(o) };
    case 'winch': return { key: kind, kind, poi: 'ruins', ...winchButton(o) };
    case 'camp': return { key: kind, kind, ...campButton(o) };
    case 'attack': return {
      key: `a${o.at.q},${o.at.r}`, kind, ...attackButton(o, DIRECTION_NAMES),
      ...(foeInfo ? { poi: 'enemy', icon: 'shortSword', iconOnly: true, card: enemyCard(o.enemy, foeInfo(o.enemy), `to the ${DIRECTION_NAMES[o.direction]}`) } : {}),
    };
    case 'searchLead': return { key: `l${o.at.q},${o.at.r}`, kind, poi: 'lead', ...searchButton(o) };
    case 'recoverRemains': return { key: `x${o.at.q},${o.at.r}`, kind, poi: 'remains', ...recoverButton(o) };
    case 'secureInsight': return { key: `s${o.at.q},${o.at.r}`, kind, poi: 'waystone', ...secureButton(o) };
    default: return { key: kind, kind, text: kind, where: '', label: kind };
  }
}

/** The action (core/actions.js) an option performs. */
export function actionFor({ kind, o }) {
  switch (kind) {
    case 'return': return { type: 'return' };
    case 'leave': return { type: 'interiorLeave' };
    case 'winch': return { type: 'turnWinch' };
    case 'camp': return { type: 'camp' };
    case 'use': return { type: 'use', item: o.item };
    default: return { type: kind, at: o.at }; // interact, gather
  }
}
