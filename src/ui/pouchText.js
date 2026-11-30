/**
 * Text for charged battle cards and the pouch (G11): uses left ("2 uses"),
 * a card as the battle panel and the Pack dialog name it ("Whirlwind · 2
 * uses"), the pouch's rows in the Pack dialog, and the pouch's events. Pure;
 * unit tested, and mirrored by the browser check.
 */
import { battleCardDef, cardAs } from '../data/battleCards.js';
import { withArticle } from './craftText.js';

/** "1 use", "2 uses". */
export const describeUses = (n) => `${n} ${n === 1 ? 'use' : 'uses'}`;

/** "Whirlwind · 2 uses" (a gear card: just its name). */
export function chargedName(id, charges) {
  const name = battleCardDef(id)?.name ?? id;
  return charges === null || charges === undefined ? name : `${name} · ${describeUses(charges)}`;
}

/** "Pouch · 2/3 cards". */
export const describePouchHeading = (count, capacity) => `Pouch · ${count}/${capacity} ${capacity === 1 ? 'card' : 'cards'}`;

/**
 * The pouch's rows for the Pack dialog: `[{ index, card, name, detail, drop: { text, label } }]`.
 * @param {{ id: string, charges: number }[]} pouch
 */
export function pouchRows(pouch) {
  return pouch.map((c, index) => {
    const def = battleCardDef(c.id);
    const name = chargedName(c.id, c.charges);
    return {
      index, card: c.id, name, detail: `${def.about} (of ${describeUses(def.charges)} when new)`,
      drop: { text: 'Drop', label: `Drop ${name}: it is gone for good` },
    };
  });
}

/**
 * A found charged card (G12): "You find a Fire Flask (1 use) · into your
 * pouch", or, with the pouch full, "You find a Fire Flask · your pouch is
 * full, so you leave it" (standing decision 20).
 */
export function describeCardFound(e) {
  const a = withArticle(battleCardDef(e.card)?.name ?? e.card);
  return e.left ? `You find ${a} · your pouch is full, so you leave it` : `You find ${a} (${describeUses(e.charges)}) · into your pouch`;
}

/** "Deck · 10 cards". */
export const describeDeckHeading = (size) => `Deck · ${size} ${size === 1 ? 'card' : 'cards'}`;

/**
 * The run deck as rows (systems/deck.js deckList): `[{ card, name, detail }]`,
 * "Slash+ ×4" with what the card does as it now plays.
 */
export function deckRows(deck) {
  return deck.map((c) => {
    const def = cardAs(c.id, c.honed);
    return {
      card: c.id, name: `${def.name}${c.count > 1 ? ` ×${c.count}` : ''}`,
      detail: `${def.cost} energy · ${def.about}${c.kind !== 'technique' ? '' : c.mastered ? (c.kept ? ' (mastered and honed for good: it starts in your deck honed on every expedition)' : ' (mastered: it starts in your deck on every expedition)') : ' (a technique: lost when the expedition ends)'}${c.honed && !c.kept ? ' Its hone is this expedition’s only.' : ''}`,
    };
  });
}

/** "Mastered · 2 of 8". */
export const describeMasteryHeading = (count, most) => `Mastered · ${count} of ${most}`;

/** What the sanctuary says when nothing is mastered. */
export const NO_MASTERY = 'Nothing mastered yet. Beat the guard of a site and you can master a technique from your deck: it then starts in your deck on every expedition, and keeps any hone you give it.';

/**
 * The mastered techniques as rows (systems/deck.js masteryView): `[{ id, name, detail, forget: { text, label, disabled } }]`.
 * `armed`: the id whose Forget has been pressed once; its button then asks to be pressed again.
 */
export function masteryRows(view, armed = null) {
  return view.mastered.map((m) => {
    const def = cardAs(m.id, !!m.honed) ?? battleCardDef(m.id);
    const name = `${battleCardDef(m.id)?.name ?? m.id}${m.honed ? '+' : ''}`;
    const sure = armed === m.id;
    return {
      id: m.id, name, detail: `${def.cost} energy · ${def.about}${m.honed ? ' (honed for good)' : ' (hone it on an expedition and it stays honed)'}`,
      forget: {
        text: sure ? 'Forget for good?' : 'Forget',
        label: sure ? `Press again to forget ${name}: it will no longer start in your deck`
          : `Forget ${name}: it will no longer start in your deck, and its place is free for another`,
        disabled: !m.check.ok,
      },
    };
  });
}

/** What pressing Forget once says: it must be pressed again. */
export const describeForgetArmed = (id) => `Forget ${battleCardDef(id)?.name ?? id}? It will no longer start in your deck, and the place must be earned back from a guard. Press again to forget it.`;

/** A `masteryForgotten` event as a sentence. */
export const describeForgotten = (e) => `You let ${battleCardDef(e.technique)?.name ?? e.technique} go · ${e.mastered} of ${e.most} mastered: beat a guard to master another`;

/** Why forgetting was refused. */
export function describeForgetRefused(reason) {
  switch (reason) {
    case 'onExpedition': return 'Only at the sanctuary, between expeditions';
    case 'notMastered': return 'That technique is not mastered';
    default: return `You cannot do that (${reason})`;
  }
}

/** One pouch event as a sentence, or null if it is not one. */
export function describePouchEvent(e) {
  switch (e.type) {
    case 'cardDropped': return `You drop ${chargedName(e.card, e.charges)}`;
    case 'cardFound': return describeCardFound(e);
    default: return null;
  }
}

/** Why dropping a card was refused. */
export function describePouchRefused(reason) {
  switch (reason) {
    case 'noCard': return 'That card is not in your pouch';
    case 'inBattle': return 'Not during a battle';
    case 'noExpedition': return 'Set out first';
    default: return `You cannot drop that (${reason})`;
  }
}
