/**
 * Text and controls for the battle scene (G08): battle events as sentences,
 * the scene's status line, the enemies and their intents, the hand and the
 * basic actions, and the choice of a target.
 *
 * Choosing is staged and pure, so the browser check can mirror it. A card
 * or a basic action is the *source*; the candidates are the battle's own
 * legal actions for it (systems/battle.js `options`). One candidate: it is
 * taken at once. Several: the player picks, in order, where to step (`to`;
 * Lunge may also strike from where you stand), what to use (`item`), and
 * whom to strike (`target`), by tapping the arena or a choice button. The
 * pending choice is UI state only: nothing is saved and no turn passes
 * until an action is taken.
 */
import { DIRECTIONS, hexAdd, hexEquals, hexKey } from '../world/hex.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { ITEMS } from '../data/items.js';
import { BATTLE_CARDS, BASIC_STRIKE, battleCardDef } from '../data/battleCards.js';
import { CHARGE_BONUS, damageOf } from '../systems/combat.js';
import { DIRECTION_ARROWS, DIRECTION_NAMES } from './gatherText.js';
import { describeBundle, itemNoun } from './itemText.js';
import { chargedName } from './pouchText.js';

const lower = (s) => s[0].toLowerCase() + s.slice(1);
const nameOf = (type) => lower(ENEMY_TYPES[type].name);
const The = (type) => `The ${nameOf(type)}`;
const cardName = (id) => battleCardDef(id)?.name ?? 'Strike';

/** The direction index from `a` to its neighbour `b`, or -1. */
const cap = (t) => t[0].toUpperCase() + t.slice(1);
const a = (type) => { const n = nameOf(type); return `${/^[aeiou]/i.test(n) ? 'an' : 'a'} ${n}`; };
const directionTo = (a, b) => DIRECTIONS.findIndex((d) => hexEquals(hexAdd(a, d), b));

// ---------------------------------------------------------------- events

/** One battle event (systems/battle.js, systems/battleFlow.js) as a short sentence, '' if it says nothing, or null if it is not one. */
export function describeBattleEvent(e) {
  switch (e.type) {
    case 'battleStarted': {
      const names = e.enemies.map((t) => `the ${nameOf(t)}`);
      const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
      return `Battle with ${list}`;
    }
    case 'battleStrike': {
      const notes = [e.pierce ? 'pierces' : '', e.cover ? 'cover' : '', e.block ? 'guarded' : ''].filter(Boolean);
      return `${cardName(e.card)}: the ${nameOf(e.enemy)} takes ${e.damage}${notes.length ? ` (${notes.join(', ')})` : ''} · ${e.health}/${e.maxHealth}`;
    }
    case 'battleEnemyDown': return `${The(e.enemy)} falls`;
    // Charged cards (G11).
    case 'battleSplash': return `${cardName(e.card)} splashes the ${nameOf(e.enemy)}: ${e.damage} · ${e.health}/${e.maxHealth}`;
    case 'battleHeal': return `${cardName(e.card)}: +${e.healed} health · ${e.health}/${e.maxHealth}`;
    case 'battleCardSpent': return `${cardName(e.card)} is spent`;
    case 'battleBlock': return `${cardName(e.card)}: +${e.block} defense until your next turn`;
    case 'battleStep': return e.card ? `${cardName(e.card)}: you step` : 'You step';
    case 'battleUsed': return `You use ${itemNoun(e.item)}: +${e.healed} health${e.halved ? ' (halved)' : ''} · ${e.health}/${e.maxHealth}`;
    case 'battleThorns': return `${The(e.enemy)} catches on your thorns: ${e.damage} · ${e.health}/${e.maxHealth}`;
    case 'battleEnemyAttack': {
      const notes = [e.block ? 'blocked' : '', e.cover ? 'cover' : ''].filter(Boolean);
      const what = e.charge ? `${The(e.enemy)} charges into you` : `${The(e.enemy)} attacks`;
      return `${what}: ${e.damage} damage${notes.length ? ` (${notes.join(', ')})` : ''} · health ${e.health}/${e.maxHealth}`;
    }
    case 'battleEnemyMissed': return `${The(e.enemy)} misses`;
    case 'battleEnemyMove':
      if (e.charge) return ''; // the charge's blow or miss says it
      return e.blocked ? `${The(e.enemy)} is blocked` : `${The(e.enemy)} closes in`;
    case 'battleEnemyDefend': return `${The(e.enemy)} guards (+${e.block})`;
    case 'battleFled': return e.card ? `${cardName(e.card)}: you slip away` : '';
    // W09: a waystone's hold.
    case 'battleArrived': {
      const names = e.enemies.map((x) => `${a(x.enemy)}`);
      const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
      return `${cap(list)} ${e.enemies.length > 1 ? 'arrive' : 'arrives'}${e.waiting ? ` · ${e.waiting} more to come` : ''}`;
    }
    case 'battleHeld': return `You hold the stone for ${e.turns} turns`;
    case 'battleTurn': case 'battleWon': case 'battleDefeated':
      return ''; // the panel shows the new hand; battleEnded says how it went
    case 'battleEnded': {
      const loot = describeBundle(e.loot ?? {});
      if (e.outcome === 'won') return `Battle won${loot ? ` · you take ${loot}` : ''}`;
      if (e.outcome === 'fled') return `You flee the battle${loot ? ` · you take ${loot}` : ''}`;
      return '';
    }
    case 'enemyDefeated': return e.battle ? '' : null;
    default: return null;
  }
}

/** Why a battle action was refused (no turn passes). */
export function describeBattleRefused(reason) {
  switch (reason) {
    case 'noBattle': return 'There is no battle';
    case 'over': return 'The battle is over';
    case 'noCard': return 'That card is not in your hand';
    case 'blocked': return 'You cannot step there';
    case 'noTarget': return 'No enemy there to strike';
    case 'tooFar': return 'Too far to strike: stand next to it';
    case 'noItem': return 'You have none of that left';
    case 'fullHealth': return 'You are at full health';
    case 'notUsable': return 'That cannot be used';
    case 'notEdge': return 'You can only flee from the edge of the arena';
    case 'noFlee': return 'Your Weeping Stone won’t let you flee';
    default: return `You cannot do that (${reason})`;
  }
}

// ---------------------------------------------------------------- the scene

/** Enemy display names: "Wolf", or "Wolf 1", "Wolf 2" when there are several of a kind (by id). */
export function enemyNames(enemies) {
  const out = new Map();
  for (const type of new Set(enemies.map((e) => e.type))) {
    const same = enemies.filter((e) => e.type === type).sort((a, b) => a.id - b.id);
    same.forEach((e, i) => out.set(e.id, same.length > 1 ? `${ENEMY_TYPES[type].name} ${i + 1}` : ENEMY_TYPES[type].name));
  }
  return out;
}

/**
 * "Turn 2 · Health 18/24 · Block 3 · Deck 4 · Discard 2"; in a waystone's
 * hold (W09) "Hold the stone: turn 2 of 6 · 2 more to come · Health 18/24 · …".
 */
export function describeBattleStatus(battle) {
  const p = battle.player();
  const hold = battle.hold?.() ?? null;
  const turn = hold
    ? `Hold the stone: turn ${Math.min(battle.turn(), hold.turns)} of ${hold.turns}${hold.waiting ? ` · ${hold.waiting} more to come` : ''}`
    : `Turn ${battle.turn()}`;
  return `${turn} · Health ${p.health}/${p.maxHealth}${p.block ? ` · Block ${p.block}` : ''} · Deck ${battle.drawCount()} · Discard ${battle.discardCount()}`;
}

/** The damage `e`'s shown intent would deal if you take no block (cover where you stand counts). */
function intentDamage(battle, e) {
  const p = battle.player();
  const cover = battle.arena().find((h) => hexEquals(h, p.position))?.cover ?? 0;
  return damageOf((e.attack ?? ENEMY_TYPES[e.type].attack) + (e.intent.kind === 'charge' ? CHARGE_BONUS : 0), p.defense + cover);
}

/** What an enemy's intent says: "will attack: 3 damage". */
export function describeIntent(battle, e) {
  switch (e.intent?.kind) {
    case 'attack': return `will attack: ${intentDamage(battle, e)} damage`;
    case 'charge': return `will charge: ${intentDamage(battle, e)} damage`;
    case 'defend': return `will guard (+${e.intent.block} defense)`;
    case 'move': return 'will close in';
    default: return '';
  }
}

/**
 * The living enemies as the scene lists and draws them: `[{ id, type, name,
 * at, health, maxHealth, intent, intentText, intentTo, damage, label }]`
 * (`intentTo`: the hex a move or charge heads for; `damage`: an attack's
 * or charge's, with no block).
 */
export function battleEnemies(battle) {
  const all = battle.enemies();
  const names = enemyNames(all);
  return all.filter((e) => e.health > 0).map((e) => {
    const intent = describeIntent(battle, e);
    return {
      id: e.id, type: e.type, name: names.get(e.id), at: e.position, health: e.health, maxHealth: e.maxHealth,
      intent: e.intent?.kind ?? null, intentText: intent, intentTo: e.intent?.to ?? null,
      damage: e.intent && (e.intent.kind === 'attack' || e.intent.kind === 'charge') ? intentDamage(battle, e) : null,
      label: `${names.get(e.id)} · ${e.health}/${e.maxHealth} · ${intent}`,
    };
  });
}

// ---------------------------------------------------------------- choosing

/**
 * @typedef {{ kind: 'card', index: number } | { kind: 'strike' | 'step' | 'use' | 'flee' }} BattleSource
 * @typedef {{ source: BattleSource, to?: { q: number, r: number } | null, item?: string }} BattlePending
 *   `to` and `item`, once picked (`to: null`: strike from where you stand).
 */

/** The battle's legal actions for `source` (battle module form). */
export function candidatesFor(battle, source) {
  const opts = battle.options();
  if (source.kind === 'card') return opts.filter((a) => a.type === 'card' && a.index === source.index);
  return opts.filter((a) => a.type === source.kind);
}

const sameTo = (a, b) => (a ?? null) === null ? (b ?? null) === null : (b ?? null) !== null && hexEquals(a, b);
const uniqueTos = (cands) => {
  const out = [];
  for (const a of cands) if (!out.some((t) => sameTo(t, a.to))) out.push(a.to ?? null);
  return out;
};

/**
 * Where a pending choice stands:
 *  - `{ stage: 'go', action }`: one action left: take it;
 *  - `{ stage: 'to', tos }`: pick where to step (`null`: stay and strike);
 *  - `{ stage: 'item', items }`: pick what to use;
 *  - `{ stage: 'target', actions }`: pick whom to strike (one action each);
 *  - `{ stage: 'none' }`: nothing can be done with it.
 */
export function resolveChoice(battle, pending) {
  let c = candidatesFor(battle, pending.source);
  if (pending.to !== undefined) c = c.filter((a) => sameTo(a.to, pending.to));
  if (pending.item !== undefined) c = c.filter((a) => a.item === pending.item);
  if (c.length === 0) return { stage: 'none' };
  if (c.length === 1) return { stage: 'go', action: c[0] };
  const tos = uniqueTos(c);
  if (pending.to === undefined && tos.length > 1) return { stage: 'to', tos };
  const items = [...new Set(c.map((a) => a.item).filter(Boolean))];
  if (pending.item === undefined && items.length > 1) return { stage: 'item', items };
  return { stage: 'target', actions: c };
}

/** The attack bonus the source strikes with. */
const bonusOf = (battle, source) => (source.kind === 'card' ? BATTLE_CARDS[battle.hand()[source.index]]?.attack?.bonus ?? 0 : BASIC_STRIKE.bonus);
/** Does the source pierce (G11)? */
const pierceOf = (battle, source) => source.kind === 'card' && !!BATTLE_CARDS[battle.hand()[source.index]]?.pierce;

/**
 * The buttons for the current stage: `[{ key, text, label, pick }]`, where
 * `pick` is what choosing it adds (`{ to }`, `{ item }`, or `{ action }`).
 */
export function choiceButtons(battle, pending) {
  const r = resolveChoice(battle, pending);
  const p = battle.player();
  const names = enemyNames(battle.enemies());
  if (r.stage === 'to') {
    return r.tos.map((to) => {
      if (to === null) return { key: 'stay', text: 'Strike from here', label: 'Do not step: strike from where you stand', pick: { to: null } };
      const d = directionTo(p.position, to);
      return { key: `to${hexKey(to)}`, text: `Step ${DIRECTION_ARROWS[d]}`, label: `Step ${DIRECTION_NAMES[d]}`, pick: { to } };
    });
  }
  if (r.stage === 'item') {
    return r.items.map((id) => {
      const heal = Math.min(ITEMS[id].heal, p.maxHealth - p.health);
      return { key: `item${id}`, text: `${ITEMS[id].verb} ${itemNoun(id)} +${heal}`, label: `${ITEMS[id].verb} ${itemNoun(id)}: +${heal} health (${p.pack[id]} carried)`, pick: { item: id } };
    });
  }
  if (r.stage === 'target') {
    const from = pending.to ?? p.position;
    const bonus = bonusOf(battle, pending.source);
    const pierce = pierceOf(battle, pending.source);
    return r.actions.map((a) => {
      const e = battle.enemies().find((x) => x.id === a.target);
      const blow = battle.previewStrike(a.target, bonus, { pierce });
      const d = directionTo(from, e.position);
      const arrow = d >= 0 ? ` ${DIRECTION_ARROWS[d]}` : '';
      return {
        key: `t${a.target}`,
        text: `${names.get(e.id)}${arrow} −${blow.damage}`,
        label: `Strike the ${names.get(e.id)}${d >= 0 ? ` to the ${DIRECTION_NAMES[d]}` : ''}: ${blow.damage} damage${blow.cover ? ' (it has cover)' : ''}, ${e.health}/${e.maxHealth}`,
        pick: { action: a },
      };
    });
  }
  return [];
}

/** Arena hexes the current stage offers (for the scene's highlights). */
export function choiceHexes(battle, pending) {
  if (!pending) return [];
  const r = resolveChoice(battle, pending);
  if (r.stage === 'to') return r.tos.map((t) => t ?? battle.player().position);
  if (r.stage === 'target') return r.actions.map((a) => battle.enemies().find((e) => e.id === a.target).position);
  return [];
}

/**
 * A tap on arena hex `h` while `pending` is chosen: `{ pending }` (a step
 * picked), `{ action }` (take it), or null (not one of the choices).
 */
export function tapChoice(battle, pending, h) {
  if (!pending || !h) return null;
  const r = resolveChoice(battle, pending);
  if (r.stage === 'to') {
    const to = r.tos.find((t) => (t === null ? hexEquals(h, battle.player().position) : hexEquals(t, h)));
    if (to === undefined) return null;
    return pickChoice(battle, pending, { to });
  }
  if (r.stage === 'target') {
    const a = r.actions.find((x) => hexEquals(battle.enemies().find((e) => e.id === x.target).position, h));
    return a ? { action: a } : null;
  }
  return null;
}

/** Choose `pick` (from choiceButtons): `{ action }` when that settles it, else `{ pending }`. */
export function pickChoice(battle, pending, pick) {
  if (pick.action) return { action: pick.action };
  const next = { ...pending, ...pick };
  const r = resolveChoice(battle, next);
  return r.stage === 'go' ? { action: r.action } : { pending: next };
}

/** Start choosing with `source`: `{ action }` if there is only one thing to do, `{ pending }`, or null if it cannot be used. */
export function startChoice(battle, source) {
  const pending = { source };
  const r = resolveChoice(battle, pending);
  if (r.stage === 'none') return null;
  return r.stage === 'go' ? { action: r.action } : { pending };
}

/** What the scene asks for now. */
export function describeHint(battle, pending) {
  if (!pending) {
    if (battle.rules?.().noFlee) return 'Play a card or take an action; the enemies act after you. Your Weeping Stone won’t let you flee.';
    return battle.isEdge(battle.player().position)
      ? 'Play a card or take an action; the enemies act after you. You are at the arena edge: you can flee.'
      : 'Play a card or take an action; the enemies act after you.';
  }
  switch (resolveChoice(battle, pending).stage) {
    case 'to': return 'Tap a hex to step to (or a button below)';
    case 'item': return 'Choose what to use';
    case 'target': return 'Tap an enemy to strike (or a button below)';
    default: return 'That cannot be done now';
  }
}

/**
 * The hand as buttons: `[{ index, card, name, about, label, enabled, armed, charges }]`.
 * A charged card (G11) shows its uses left: "Whirlwind · 2 uses" (`charges`; null for gear).
 */
export function battleHandButtons(battle, pending) {
  const cards = battle.handCards?.() ?? battle.hand().map((id) => ({ id, charges: null }));
  return cards.map(({ id, charges }, index) => {
    const c = BATTLE_CARDS[id];
    const name = chargedName(id, charges);
    const enabled = candidatesFor(battle, { kind: 'card', index }).length > 0;
    return {
      index, card: id, name, about: c.about, enabled, charges,
      armed: pending?.source.kind === 'card' && pending.source.index === index,
      label: `${name}: ${c.about}${enabled ? '' : ' (not now: nothing in reach)'}`,
    };
  });
}

const BASICS = Object.freeze([
  { kind: 'strike', text: 'Strike', about: 'A weak attack (−1) on an enemy beside you.', not: 'no enemy beside you' },
  { kind: 'step', text: 'Step', about: 'Move one hex.', not: 'nowhere to step' },
  { kind: 'use', text: 'Use item', about: 'Heal with a consumable from your pack.', not: 'nothing to use, or at full health' },
  { kind: 'flee', text: 'Flee', about: 'Escape the battle; only from the arena edge.', not: 'move to the arena edge first' },
]);

/** The basic actions as buttons: `[{ kind, text, label, enabled, armed }]`. */
export function battleBasicButtons(battle, pending) {
  const held = !!battle.rules?.().noFlee; // W04: a Weeping Stone
  return BASICS.map((b) => {
    const enabled = candidatesFor(battle, { kind: b.kind }).length > 0;
    const not = b.kind === 'flee' && held ? 'your Weeping Stone won’t let you' : b.not;
    return {
      kind: b.kind, text: b.text, enabled, armed: pending?.source.kind === b.kind,
      label: `${b.text}: ${b.about}${enabled ? '' : ` (not now: ${not})`}`,
    };
  });
}
