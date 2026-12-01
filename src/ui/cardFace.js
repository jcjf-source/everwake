/**
 * A battle card's face as DOM: its cost, name, picture, text and kind. The
 * hand (ui/battleHand.js) makes each of its cards with this, and the event
 * panel (ui/eventPanel.js) shows the cards a pick offers the same way, so a
 * card looks the same wherever it is met. Styles: css/battle.css
 * (`.battle-card`, sized by `--card-w`).
 *
 * A card with a drawn scene (ui/cardArt.js, by its id: `id` or `card`) shows
 * it; any other shows the glyph of what it mainly does.
 */
import { cardScene, ensureCardArtDefs } from './cardArt.js';

/** Each card's picture, by what it mainly does (battleText.js `cardArt`). */
const GLYPHS = Object.freeze({
  attack: 'M24 82 80 22M44 86 86 44M16 62 58 16',
  block: 'M50 12 82 24V50C82 70 66 84 50 90 34 84 18 70 18 50V24Z',
  dodge: 'M26 24 50 50 26 76M52 24 76 50 52 76',
  heal: 'M50 90C18 70 18 30 50 10 82 30 82 70 50 90ZM50 84V34',
  trick: 'M50 12 60 40 88 50 60 60 50 88 40 60 12 50 40 40Z',
  // A flame: a spell. Three chevrons rising: a lasting gift.
  spell: 'M50 8C62 28 80 40 76 62 73 80 61 92 50 92 39 92 27 80 24 62 22 48 32 40 38 30 40 44 46 48 50 50 46 34 46 22 50 8ZM50 62C44 68 42 76 50 84 58 76 56 68 50 62Z',
  power: 'M20 44 50 18 80 44M20 66 50 40 80 66M20 88 50 62 80 88',
});
const SVG = 'http://www.w3.org/2000/svg';

function span(cls, text) {
  const s = document.createElement('span');
  s.className = cls;
  if (text !== undefined) s.textContent = text;
  return s;
}

/** The line at a card's foot: its rarity and kind, and a charged card's uses as pips. */
export function cardFoot(c) {
  const rarity = c.rarity && c.rarity !== 'common' ? `${c.rarity} ` : '';
  if (c.kind === 'charged') return `${rarity}charged ${'◆'.repeat(c.charges ?? 0)}`.trim();
  return `${rarity}${c.school === 'magic' ? 'spell' : c.kind === 'technique' ? 'technique' : 'gear'}`;
}

/** How loud each noise word says a card is (data/battleCards.js `loud`). */
const NOISE_WORDS = Object.freeze({ 'Loud.': 1, 'Very loud.': 2, 'Deafening.': 3 });

/**
 * A card's text in parts, its noise words picked out so the card can show
 * them: `[{ text, loud? }]`, `loud` 1–3 on "Loud.", "Very loud." and "Deafening.".
 */
export function aboutParts(about) {
  return about.split(/(Very loud\.|Deafening\.|Loud\.)/).filter(Boolean)
    .map((text) => (NOISE_WORDS[text] ? { text, loud: NOISE_WORDS[text] } : { text }));
}

/** The card's text, its noise words marked (`battle-card__loud`, `data-loud` 1–3). */
function aboutOf(about) {
  const el = span('battle-card__about');
  for (const p of aboutParts(about ?? '')) {
    if (!p.loud) { el.append(p.text); continue; }
    const b = span('battle-card__loud', p.text);
    b.dataset.loud = String(p.loud);
    el.append(b);
  }
  return el;
}

/**
 * @param {{ id?: string, card?: string, title: string, cost: number, about: string, art: string,
 *   kind: 'gear' | 'technique' | 'charged', honed?: boolean, charges?: number | null,
 *   rarity?: string, school?: string | null }} c `rarity`: its gem, edge and foot (data/battleCards.js RARITIES)
 * @param {'button' | 'span'} [tag] a button in the hand; a span where the card is only shown
 * @returns {HTMLElement}
 */
export function createCardFace(c, tag = 'span') {
  const el = document.createElement(tag);
  if (tag === 'button') el.type = 'button';
  el.className = `battle-card battle-card--${c.kind} battle-card--${c.art}${c.honed ? ' battle-card--honed' : ''}${c.school === 'magic' ? ' battle-card--magic' : ''}${c.rarity ? ` battle-card--${c.rarity}` : ''}`;
  const cost = span('battle-card__cost', String(c.cost));
  cost.setAttribute('aria-hidden', 'true');
  const art = span('battle-card__art');
  const scene = cardScene(c.id ?? c.card);
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  if (scene) {
    ensureCardArtDefs(document);
    svg.setAttribute('viewBox', '0 0 134 100');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    svg.setAttribute('class', 'battle-card__scene');
    svg.innerHTML = scene;
  } else {
    svg.setAttribute('viewBox', '0 0 100 100');
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', GLYPHS[c.art] ?? GLYPHS.trick);
    svg.append(path);
  }
  art.append(svg);
  const gem = span('battle-card__gem');
  gem.setAttribute('aria-hidden', 'true');
  el.append(cost, gem, span('battle-card__name', c.title), art, aboutOf(c.about), span('battle-card__foot', cardFoot(c)));
  return el;
}
