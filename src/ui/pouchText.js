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
      detail: `${def.cost} energy · ${def.about}${c.kind !== 'technique' ? '' : c.mastered ? ' (mastered: it starts in your deck on every expedition)' : ' (a technique: lost when the expedition ends)'}`,
    };
  });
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
