/**
 * Text for stride and the movement deck: the hand bar (G04), route costs,
 * the Home estimate, played cards and refusals. Pure; unit tested, and
 * mirrored by the browser check (tools/browser/check-world.mjs).
 */
import { cardDef } from '../data/movementCards.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * The pool: "Stride 7", then what is in effect: the stride in use if its
 * card has a stride effect ("Climb: 4", the stride left on it), free
 * Gathers, a sight bonus.
 * @param {object} deck the movement deck (systems/movementDeck.js)
 */
export function describePool(deck) {
  const parts = [`Stride ${deck.pool()}`];
  const first = deck.portions()[0];
  if (first?.effect && first.card) parts.push(`${cardDef(first.card).name}: ${first.stride}`);
  if (deck.freeGathers() > 0) parts.push(plural(deck.freeGathers(), 'free Gather', 'free Gathers'));
  if (deck.sightBonus() > 0) parts.push(`sight +${deck.sightBonus()}`);
  return parts.join(' · ');
}

/** The pool for screen readers: "7 stride to spend, Climb: 4, hills and rocky ground at half cost". */
export function describePoolLabel(deck) {
  const parts = [`${deck.pool()} stride to spend`];
  const first = deck.portions()[0];
  if (first?.effect && first.card) {
    const def = cardDef(first.card);
    parts.push(`${def.name}: ${first.stride} left, ${def.about.replace(/\.$/, '').toLowerCase()}`);
  }
  if (deck.freeGathers() > 0) parts.push(plural(deck.freeGathers(), 'free Gather', 'free Gathers'));
  if (deck.sightBonus() > 0) parts.push(`sight +${deck.sightBonus()} today`);
  return parts.join(', ');
}

/** "Deck 7 · Discard 2" */
export const describeCounts = (deck) => `Deck ${deck.deckCount()} · Discard ${deck.discardCount()}`;

/** A card's effect in a word or two, for the card face (null for plain cards). */
export function cardTag(id) {
  const def = cardDef(id);
  if (!def.playable) return 'no stride';
  const e = def.effect;
  if (!e) return null;
  if (e.halfCostOn) return 'hills ½';
  if (e.shallowAsGrass) return 'wading';
  if (e.freeGather) return `+${e.freeGather} Gather`;
  if (e.drawOne) return '+1 card';
  if (e.sightBonus) return `+${e.sightBonus} sight`;
  return null;
}

/** A card's accessible name: "Walk, 6 stride. A steady day on foot." / "Weary, no stride, cannot be played". */
export function cardLabel(id) {
  const def = cardDef(id);
  if (!def.playable) return `${def.name}, no stride, cannot be played`;
  return `${def.name}, ${def.stride} stride. ${def.about}`;
}

/**
 * One button per card in the hand, in hand order:
 * `[{ index, card, name, stride, tag, label, playable, suggested }]`. Weary
 * shows, but cannot be played. `suggested` marks the short-on-stride
 * prompt's card (hand index, or -1).
 */
export function handButtons(hand, suggested = -1) {
  return hand.map((id, index) => {
    const def = cardDef(id);
    const isSuggested = index === suggested;
    return {
      index, card: id, name: def.name, stride: def.stride, tag: cardTag(id), playable: def.playable,
      suggested: isSuggested,
      label: cardLabel(id) + (isSuggested ? ' Suggested.' : ''),
    };
  });
}

const youHave = (e) => `(you have ${e.pool} stride + ${plural(e.playable, 'card', 'cards')})`;

/**
 * The route cost from systems/stride.js routeEstimate:
 * "9 stride, about 2 cards (you have 3 stride + 4 cards)",
 * "9 stride, no card needed (…)", or "9 stride, not today: 5 stride short (…)".
 */
export function describeRouteStride(e) {
  let need;
  if (e.shortfall === 0) need = 'no card needed';
  else if (e.covered) need = `about ${plural(e.cards, 'card', 'cards')}`;
  else need = `not today: ${e.short} stride short`;
  return `${e.stride} stride, ${need} ${youHave(e)}`;
}

/**
 * The Home estimate (systems/stride.js homeEstimate): "Home 14 stride, about
 * 2 cards", "Home 14 stride, in your pool", "Home 30 stride, not today: 9
 * short", "Home: free from here" (the next hex is sanctuary ground),
 * "Home: you are on sanctuary ground", "Home: no known route".
 */
export function describeHome(h) {
  if (h.status === 'home') return 'Home: you are on sanctuary ground';
  if (h.status !== 'ok') return 'Home: no known route';
  if (h.stride === 0) return 'Home: free from here';
  let need;
  if (h.shortfall === 0) need = 'in your pool';
  else if (h.covered) need = `about ${plural(h.cards, 'card', 'cards')}`;
  else need = `not today: ${h.short} short`;
  return `Home ${h.stride} stride, ${need}`;
}

/** A `cardPlayed` event: "You play Walk: +6 stride, 6 to spend", then what else it did. */
export function describeCardPlayed(e) {
  const def = cardDef(e.card);
  const parts = [`You play ${def.name}: +${e.stride} stride, ${e.pool} to spend`];
  if (e.freeGathers) parts.push(`${plural(e.freeGathers, 'free Gather', 'free Gathers')} today`);
  if (e.sight) parts.push(`sight +${e.sight} today`);
  if ('drew' in e) parts.push(e.drew ? `you draw ${cardDef(e.drew).name}` : 'no card left to draw');
  return parts.join(' · ');
}

/** A `cardFound` event (G06): "You find a Wade card · into your discard pile (3)". */
export const describeCardFound = (e) => `You find a ${cardDef(e.card).name} card · into your discard pile (${e.discard})`;

/** "a Scout card" (a card found in a place). */
export const cardNoun = (id) => `a ${cardDef(id).name} card`;

/** Why a card cannot be played. */
export function describeCardRefused(reason) {
  switch (reason) {
    case 'unplayable': return 'Weary cannot be played: it gives no stride';
    case 'noCard': return 'That card is no longer in your hand';
    case 'noExpedition': return 'Set out on an expedition first';
    default: return `Cannot play that card (${reason})`;
  }
}

/** An action the pool cannot pay for: "Forest · q 3, r −2 · needs 4 stride, you have 1 · play a card". */
export const describeNoStride = (label, cost, pool) =>
  `${label} · needs ${cost} stride, you have ${pool} · play a card`;

/** Travel stopped before a step the pool cannot pay for; the rest of the route stays previewed. */
export const describeNeedStride = (label, done, total, cost, pool) =>
  `Out of stride after ${done} of ${plural(total, 'step', 'steps')}: the next step needs ${cost}, you have ${pool} · play a card to go on to ${label}`;

/**
 * The short-on-stride prompt in the hand bar (G04): the line, and the
 * suggested card's button text and accessible name (null if no card can be
 * played).
 * @returns {{ text: string, button: { text: string, label: string } | null }}
 */
export function stridePrompt(cost, pool, hand, suggested) {
  const text = `Next step needs ${cost} stride, you have ${pool}`;
  if (suggested < 0) return { text: `${text} · no card left to play`, button: null };
  const def = cardDef(hand[suggested]);
  return {
    text,
    button: { text: `Play ${def.name} +${def.stride} and go on`, label: `Play ${def.name} for ${def.stride} stride and go on` },
  };
}
