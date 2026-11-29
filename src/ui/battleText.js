/**
 * Text and controls for the battle scene (G08; no arena since the combat
 * rework): battle events as sentences, the scene's status line, the enemies
 * and their intents, the hand and the basic actions, and the choice of a
 * target.
 *
 * Choosing is staged and pure, so the browser check can mirror it. A card
 * or a basic action is the *source*; the candidates are the battle's own
 * legal actions for it (systems/battle.js `options`). One candidate: it is
 * taken at once. Several: the player picks what to use (`item`) or whom to
 * strike (`target`), by tapping an enemy in the scene or a choice button.
 * The pending choice is UI state only: nothing is saved and no turn passes
 * until an action is taken.
 */
import { ENEMY_TYPES } from '../data/enemies.js';
import { ITEMS } from '../data/items.js';
import { BATTLE_CARDS, BASIC_STRIKE, battleCardDef } from '../data/battleCards.js';
import { describeBundle, itemNoun } from './itemText.js';
import { chargedName } from './pouchText.js';

const lower = (s) => s[0].toLowerCase() + s.slice(1);
const nameOf = (type) => lower(ENEMY_TYPES[type].name);
const The = (type) => `The ${nameOf(type)}`;
const cardName = (id) => battleCardDef(id)?.name ?? 'Strike';

const cap = (t) => t[0].toUpperCase() + t.slice(1);
const a = (type) => { const n = nameOf(type); return `${/^[aeiou]/i.test(n) ? 'an' : 'a'} ${n}`; };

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
      const notes = [e.pierce ? 'pierces' : '', e.block ? 'guarded' : ''].filter(Boolean);
      return `${cardName(e.card)}: the ${nameOf(e.enemy)} takes ${e.damage}${notes.length ? ` (${notes.join(', ')})` : ''} · ${e.health}/${e.maxHealth}`;
    }
    case 'battleEnemyDown': return `${The(e.enemy)} falls`;
    // Charged cards (G11).
    case 'battleSplash': return `${cardName(e.card)} splashes the ${nameOf(e.enemy)}: ${e.damage} · ${e.health}/${e.maxHealth}`;
    case 'battleHeal': return `${cardName(e.card)}: +${e.healed} health · ${e.health}/${e.maxHealth}`;
    case 'battleCardSpent': return `${cardName(e.card)} is spent`;
    case 'battleBlock': return `${cardName(e.card)}: +${e.block} defense until your next turn`;
    case 'battleDodge': return `${cardName(e.card)}: the next blow will miss`;
    case 'battleUsed': return `You use ${itemNoun(e.item)}: +${e.healed} health${e.halved ? ' (halved)' : ''} · ${e.health}/${e.maxHealth}`;
    case 'battleThorns': return `${The(e.enemy)} catches on your thorns: ${e.damage} · ${e.health}/${e.maxHealth}`;
    case 'battleEnemyAttack': {
      const what = e.charge ? `${The(e.enemy)} charges into you` : `${The(e.enemy)} attacks`;
      return `${what}: ${e.damage} damage${e.block ? ' (blocked)' : ''} · health ${e.health}/${e.maxHealth}`;
    }
    case 'battleEnemyMissed': return e.charge ? `${The(e.enemy)} charges past you` : `${The(e.enemy)} misses`;
    case 'battleEnemyWindUp': return `${The(e.enemy)} gathers itself to charge`;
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
    case 'noTarget': return 'No enemy there to strike';
    case 'noItem': return 'You have none of that left';
    case 'fullHealth': return 'You are at full health';
    case 'notUsable': return 'That cannot be used';
    case 'noFlee': return 'Your Weeping Stone won’t let you flee';
    default: return `You cannot do that (${reason})`;
  }
}

// ---------------------------------------------------------------- the scene

/** Enemy display names: "Wolf", or "Wolf 1", "Wolf 2" when there are several of a kind (by id). */
export function enemyNames(enemies) {
  const out = new Map();
  for (const type of new Set(enemies.map((e) => e.type))) {
    const same = enemies.filter((e) => e.type === type).sort((x, y) => x.id - y.id);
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

/** What an enemy's intent says: "will attack: 3 damage". */
export function describeIntent(battle, e) {
  switch (e.intent?.kind) {
    case 'attack': return `will attack: ${battle.previewIntent(e.id)} damage`;
    case 'charge': return `will charge: ${battle.previewIntent(e.id)} damage`;
    case 'windUp': return 'is gathering itself: it charges next turn';
    case 'defend': return `will guard (+${e.intent.block} defense)`;
    default: return '';
  }
}

/**
 * The living enemies as the scene lists and draws them, in line order:
 * `[{ id, type, name, health, maxHealth, intent, intentText, damage, label }]`
 * (`damage`: an attack's or charge's, with no block; null otherwise).
 */
export function battleEnemies(battle) {
  const all = battle.enemies();
  const names = enemyNames(all);
  return all.filter((e) => e.health > 0).map((e) => {
    const intent = describeIntent(battle, e);
    return {
      id: e.id, type: e.type, name: names.get(e.id), health: e.health, maxHealth: e.maxHealth,
      intent: e.intent?.kind ?? null, intentText: intent,
      damage: battle.previewIntent(e.id),
      label: `${names.get(e.id)} · ${e.health}/${e.maxHealth} · ${intent}`,
    };
  });
}

// ---------------------------------------------------------------- choosing

/**
 * @typedef {{ kind: 'card', index: number } | { kind: 'strike' | 'use' | 'flee' }} BattleSource
 * @typedef {{ source: BattleSource, item?: string }} BattlePending
 */

/** The battle's legal actions for `source` (battle module form). */
export function candidatesFor(battle, source) {
  const opts = battle.options();
  if (source.kind === 'card') return opts.filter((o) => o.type === 'card' && o.index === source.index);
  return opts.filter((o) => o.type === source.kind);
}

/**
 * Where a pending choice stands:
 *  - `{ stage: 'go', action }`: one action left: take it;
 *  - `{ stage: 'item', items }`: pick what to use;
 *  - `{ stage: 'target', actions }`: pick whom to strike (one action each);
 *  - `{ stage: 'none' }`: nothing can be done with it.
 */
export function resolveChoice(battle, pending) {
  let c = candidatesFor(battle, pending.source);
  if (pending.item !== undefined) c = c.filter((o) => o.item === pending.item);
  if (c.length === 0) return { stage: 'none' };
  if (c.length === 1) return { stage: 'go', action: c[0] };
  const items = [...new Set(c.map((o) => o.item).filter(Boolean))];
  if (pending.item === undefined && items.length > 1) return { stage: 'item', items };
  return { stage: 'target', actions: c };
}

/** The attack bonus the source strikes with. */
const bonusOf = (battle, source) => (source.kind === 'card' ? BATTLE_CARDS[battle.hand()[source.index]]?.attack?.bonus ?? 0 : BASIC_STRIKE.bonus);
/** Does the source pierce (G11)? */
const pierceOf = (battle, source) => source.kind === 'card' && !!BATTLE_CARDS[battle.hand()[source.index]]?.pierce;

/**
 * The buttons for the current stage: `[{ key, text, label, pick }]`, where
 * `pick` is what choosing it adds (`{ item }` or `{ action }`).
 */
export function choiceButtons(battle, pending) {
  const r = resolveChoice(battle, pending);
  const p = battle.player();
  const names = enemyNames(battle.enemies());
  if (r.stage === 'item') {
    return r.items.map((id) => {
      const heal = Math.min(ITEMS[id].heal, p.maxHealth - p.health);
      return { key: `item${id}`, text: `${ITEMS[id].verb} ${itemNoun(id)} +${heal}`, label: `${ITEMS[id].verb} ${itemNoun(id)}: +${heal} health (${p.pack[id]} carried)`, pick: { item: id } };
    });
  }
  if (r.stage === 'target') {
    const bonus = bonusOf(battle, pending.source);
    const pierce = pierceOf(battle, pending.source);
    return r.actions.map((act) => {
      const e = battle.enemies().find((x) => x.id === act.target);
      const blow = battle.previewStrike(act.target, bonus, { pierce });
      return {
        key: `t${act.target}`,
        text: `${names.get(e.id)} −${blow.damage}`,
        label: `Strike the ${names.get(e.id)}: ${blow.damage} damage${blow.block ? ' (it is guarding)' : ''}, ${e.health}/${e.maxHealth}`,
        pick: { action: act },
      };
    });
  }
  return [];
}

/** The enemy ids the current stage offers as targets (for the scene's highlights). */
export function choiceTargets(battle, pending) {
  if (!pending) return [];
  const r = resolveChoice(battle, pending);
  return r.stage === 'target' ? r.actions.map((act) => act.target) : [];
}

/**
 * A tap on enemy `id` in the scene while `pending` is chosen: `{ action }`
 * (take it), or null (not one of the choices).
 */
export function tapChoice(battle, pending, id) {
  if (!pending || id === null || id === undefined) return null;
  const r = resolveChoice(battle, pending);
  if (r.stage !== 'target') return null;
  const act = r.actions.find((x) => x.target === id);
  return act ? { action: act } : null;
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
    return battle.rules?.().noFlee
      ? 'Play a card or take an action; the enemies then do what they show. Your Weeping Stone won’t let you flee.'
      : 'Play a card or take an action; the enemies then do what they show.';
  }
  switch (resolveChoice(battle, pending).stage) {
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
    const held = !!c.fleeAnywhere && !!battle.rules?.().noFlee;
    return {
      index, card: id, name, about: c.about, enabled, charges,
      armed: pending?.source.kind === 'card' && pending.source.index === index,
      label: `${name}: ${c.about}${enabled ? '' : ` (not now${held ? ': your Weeping Stone won’t let you' : ''})`}`,
    };
  });
}

const BASICS = Object.freeze([
  { kind: 'strike', text: 'Strike', about: 'A weak attack (−1).', not: 'no enemy to strike' },
  { kind: 'use', text: 'Use item', about: 'Heal with a consumable from your pack.', not: 'nothing to use, or at full health' },
  { kind: 'flee', text: 'Flee', about: 'Get away, after the enemies do what they show.', not: 'you can’t' },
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
