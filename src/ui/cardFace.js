/**
 * A battle card's face as DOM: its cost, name, picture, text and kind. The
 * hand (ui/battleHand.js) makes each of its cards with this, and the event
 * panel (ui/eventPanel.js) shows the cards a pick offers the same way, so a
 * card looks the same wherever it is met. Styles: css/battle.css
 * (`.battle-card`, sized by `--card-w`).
 */

/** Each card's picture, by what it mainly does (battleText.js `cardArt`). */
const GLYPHS = Object.freeze({
  attack: 'M24 82 80 22M44 86 86 44M16 62 58 16',
  block: 'M50 12 82 24V50C82 70 66 84 50 90 34 84 18 70 18 50V24Z',
  dodge: 'M26 24 50 50 26 76M52 24 76 50 52 76',
  heal: 'M50 90C18 70 18 30 50 10 82 30 82 70 50 90ZM50 84V34',
  trick: 'M50 12 60 40 88 50 60 60 50 88 40 60 12 50 40 40Z',
});
const SVG = 'http://www.w3.org/2000/svg';

function span(cls, text) {
  const s = document.createElement('span');
  s.className = cls;
  if (text !== undefined) s.textContent = text;
  return s;
}

/** The line at a card's foot: its kind, and a charged card's uses as pips. */
export function cardFoot(c) {
  if (c.kind === 'charged') return `Charged ${'◆'.repeat(c.charges ?? 0)}`.trim();
  return `${c.honed ? 'Honed ' : ''}${c.kind === 'technique' ? 'technique' : 'gear'}`;
}

/**
 * @param {{ title: string, cost: number, about: string, art: string,
 *   kind: 'gear' | 'technique' | 'charged', honed?: boolean, charges?: number | null }} c
 * @param {'button' | 'span'} [tag] a button in the hand; a span where the card is only shown
 * @returns {HTMLElement}
 */
export function createCardFace(c, tag = 'span') {
  const el = document.createElement(tag);
  if (tag === 'button') el.type = 'button';
  el.className = `battle-card battle-card--${c.kind} battle-card--${c.art}${c.honed ? ' battle-card--honed' : ''}`;
  const cost = span('battle-card__cost', String(c.cost));
  cost.setAttribute('aria-hidden', 'true');
  const art = span('battle-card__art');
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', GLYPHS[c.art] ?? GLYPHS.trick);
  svg.append(path);
  art.append(svg);
  el.append(cost, span('battle-card__name', c.title), art, span('battle-card__about', c.about), span('battle-card__foot', cardFoot(c)));
  return el;
}
