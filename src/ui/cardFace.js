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
import { cardImage, cardScene, ensureCardArtDefs } from './cardArt.js';
import { glyphNode } from './glyphs.js';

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

/**
 * The keywords a card may carry, and what each means (the glossary a tap or a
 * hover shows). On the face the keyword stays and its explanation goes: "Reach:
 * a countering enemy can't answer it." reads "Reach.".
 */
export const KEYWORDS = Object.freeze({
  Reach: 'Reach: a countering enemy can’t answer it.',
  Retain: 'Retain: it stays in hand until played.',
  Exhaust: 'Exhaust: once played, it is gone for the rest of the fight.',
  Quick: 'Quick: it doesn’t count towards the two cards you may play in a turn.',
  Ward: 'Ward: block that isn’t lost between turns.',
  Bleed: 'Bleed: damage at the start of its turn, 1 less each turn.',
  Burn: 'Burn: damage each turn, losing a third each time.',
  Expose: 'Exposed: each strike on it lands harder.',
  Stagger: 'Staggered: it hits softer.',
  Focus: 'Focus: your spells deal that much more, for the rest of the fight.',
  Might: 'Might: your strikes deal that much more, for the rest of the fight.',
  'Follow-up': 'Follow-up: better if you have already struck this turn.',
  Glow: 'Glow: your lantern’s light, up to 5. Attack and Guard give 1; your weapon’s skill spends it.',
  Loud: 'Loud: the land hears it. The fight’s noise is added to the Wake when it ends.',
});
const KEYWORD_RE = new RegExp(`\\b(${Object.keys(KEYWORDS).map((k) => k.replace('-', '\\-')).join('|')})\\b`, 'g');

/** A card's text as shown on its face: the explanations its keywords carry are left to the glossary. */
export function faceText(about) {
  return String(about ?? '')
    .replace(/\b(Reach|Retain|Exhaust): [^.]*\./g, '$1.')
    .replace(/\b(Ward \d+): it soaks damage like block, and isn’t lost between turns\./g, '$1.')
    .replace(/\b(\d+ (?:Might|Focus)): your (?:strikes|spells) deal \d+ more for the rest of the fight\./g, '$1.');
}

/** A clause of a card's text that a number line already says, by the number it stands for (`aboutLines`). */
const SAID = Object.freeze({
  damage: [/^Strike(?: every enemy| twice| \d+ times)?$/, /^[+−-]\d+ attack$/, /^A spell: \d+ damage(?: to every enemy)?$/, /^twice$/, /^\d+ times$/],
  block: [/^\d+ block(?: now)?$/],
  ward: [/^Ward \d+$/],
  bleed: [/^Bleed \d+(?: on each)?$/],
  burn: [/^Burn \d+(?: on an enemy| to every enemy)?$/],
  exposed: [/^Expose (?:an enemy |it )?for \d+(?: turns?)?$/],
  staggered: [/^Stagger (?:an enemy |each |it )?for \d+(?: turns?)?$/],
});
const TURNS = (n) => (n === 1 ? 'turn' : 'turns');
/** Sentences whose numbers are a maybe (a Follow-up, a Kindled card's extra, next turn's): never taken for said. */
const MAYBE = /^(?:Follow-up|Kindled|Next turn)\b/;

/**
 * A card's text in a fight, its numbers worked out: `{ lines: [{ tone, before, value, after, lethal? }], rest }`.
 * `lines`: one for each thing `numbers` (ui/battleText.js faceNumbers) says it comes to now, "Deal 4", "Block 5",
 * "Bleed 3"; `rest`: what is left of its text once the clauses those lines say are taken out ("Strike, and Bleed 3."
 * leaves nothing; "Strike; +2 attack for each Bleed on the enemy." leaves the second half). Only a sentence's
 * opening clauses are taken, and only ones known to be said: anything else stays as written.
 */
export function aboutLines(about, numbers) {
  const text = faceText(about);
  if (!numbers) return { lines: [], rest: text };
  const n = numbers;
  const lines = [];
  if (n.damage !== undefined) {
    lines.push({ tone: n.spell ? 'spell' : 'damage', before: 'Deal ', value: n.hits > 1 ? `${n.damage}×${n.hits}` : String(n.damage), after: /every enemy|them all/.test(text) ? ' to all' : '', lethal: !!n.lethal });
  }
  // Word first, like every other line, so two lines side by side never read as one number ("Deal 4 · 4 block" as "Deal 44 block").
  if (n.block !== undefined) lines.push({ tone: 'block', before: 'Block ', value: String(n.block), after: '' });
  if (n.ward !== undefined) lines.push({ tone: 'ward', before: 'Ward ', value: String(n.ward), after: '' });
  const st = n.status ?? {};
  if (st.bleed) lines.push({ tone: 'status', before: 'Bleed ', value: String(st.bleed), after: '' });
  if (st.burn) lines.push({ tone: 'status', before: 'Burn ', value: String(st.burn), after: '' });
  if (st.exposed) lines.push({ tone: 'status', before: 'Expose ', value: String(st.exposed), after: ` ${TURNS(st.exposed)}` });
  if (st.staggered) lines.push({ tone: 'status', before: 'Stagger ', value: String(st.staggered), after: ` ${TURNS(st.staggered)}` });
  if (st.lulled) lines.push({ tone: 'status', before: 'Sleeps ', value: String(st.lulled), after: ` ${TURNS(st.lulled)}` });
  const said = [n.damage !== undefined && 'damage', n.block !== undefined && 'block', n.ward !== undefined && 'ward', ...Object.keys(st)]
    .flatMap((k) => SAID[k] ?? []);
  const later = said.filter((re) => !SAID.damage.includes(re));
  const rest = text.split(/(?<=\.)\s+/).map((sentence) => {
    const body = sentence.replace(/\.$/, '');
    if (MAYBE.test(body) || !sentence.endsWith('.')) return sentence;
    const clauses = body.split(/,\s+and\s+|,\s+|;\s+|\s+and\s+/);
    let taken = 0;
    while (taken < clauses.length && said.some((re) => re.test(clauses[taken]))) taken += 1;
    if (taken === clauses.length) return '';
    // And from its end, what a line says of block, Ward or a status (never an attack's: "and every other, −1 attack" is another blow).
    let kept = clauses.length;
    while (kept > taken + 1 && later.some((re) => re.test(clauses[kept - 1]))) kept -= 1;
    if (!taken && kept === clauses.length) return sentence;
    // What is left runs from where the last clause taken ended to where the first one dropped begins.
    let at = 0;
    for (let i = 0; i < taken; i++) at = body.indexOf(clauses[i], at) + clauses[i].length;
    let end = at;
    for (let i = taken; i < kept; i++) end = body.indexOf(clauses[i], end) + clauses[i].length;
    const left = body.slice(at, end).replace(/^(?:,\s+and\s+|,\s+|;\s+|\s+and\s+)/, '');
    return `${left[0].toUpperCase()}${left.slice(1)}.`;
  }).filter(Boolean).join(' ');
  return { lines, rest };
}

/** Write a card's text into `el`: its number lines first (in a fight), then its words, noise words marked and keywords explained on hover. */
function fillAbout(el, about, numbers = null) {
  const { lines, rest } = aboutLines(about, numbers);
  const notes = [];
  el.replaceChildren();
  el.classList.toggle('has-lines', lines.length > 0);
  // Three numbers, or two and a sentence under them: the lines go two abreast, so all of it has room.
  el.toggleAttribute('data-dense', lines.length >= 3 || (lines.length === 2 && rest.length > 26));
  for (const l of lines) {
    const row = span('battle-card__line');
    row.dataset.tone = l.tone;
    const word = (l.before + l.after).trim().split(' ')[0];
    const kw = (t) => {
      if (!t.trim()) return;
      if (!KEYWORDS[word] || !t.includes(word)) { row.append(t); return; }
      const k = span('battle-card__kw', word);
      k.title = KEYWORDS[word];
      notes.push(KEYWORDS[word]);
      row.append(t.slice(0, t.indexOf(word)), k, t.slice(t.indexOf(word) + word.length));
    };
    kw(l.before);
    const b = document.createElement('b');
    b.textContent = l.value;
    row.append(b);
    if (l.lethal) row.append(glyphNode('skull', 'glyph'));
    kw(l.after);
    el.append(row);
  }
  // The words are one run of their own, so they wrap as a sentence: `el` is a flex box, and loose in it each
  // keyword and the text either side would be items apart, their spaces lost ("Strike, andBurn6.").
  const into = rest ? el.appendChild(span(lines.length ? 'battle-card__rest' : 'battle-card__words')) : el;
  for (const p of aboutParts(rest)) {
    if (p.loud) {
      const b = span('battle-card__loud', p.text);
      b.dataset.loud = String(p.loud);
      into.append(b);
      notes.push(KEYWORDS.Loud);
      continue;
    }
    const bits = p.text.split(KEYWORD_RE).filter(Boolean);
    bits.forEach((bit, i) => {
      if (!KEYWORDS[bit]) {
        // A keyword and its number stay on one line ("Burn 6", "2 Might"): the space between them doesn't break.
        let t = bit;
        if (KEYWORDS[bits[i - 1]]) t = t.replace(/^ (?=\d)/, ' ');
        if (KEYWORDS[bits[i + 1]]) t = t.replace(/(\d) $/, '$1 ');
        into.append(t);
        return;
      }
      const k = span('battle-card__kw', bit);
      k.title = KEYWORDS[bit];
      into.append(k);
      notes.push(KEYWORDS[bit]);
    });
  }
  if (notes.length) el.dataset.glossary = [...new Set(notes)].join('\n'); else delete el.dataset.glossary;
  return el;
}

/** The glyph of each status a card would give (systems/battle.js statuses). */
const STATUS_GLYPHS = Object.freeze({ bleed: 'bleed', burn: 'burn', exposed: 'exposed', staggered: 'staggered', lulled: 'asleep' });

/**
 * What a card comes to now on the enemy selected (ui/battleText.js battleHandButtons `numbers`), big on its
 * picture: what that enemy would lose (a skull beside it if that fells it), the block or Ward you would
 * take up, and a small chip for each status it would be given.
 */
function numbersOf(n) {
  const box = span('battle-card__numbers');
  box.setAttribute('aria-hidden', 'true');
  const one = (glyph, value, tone) => {
    const s = span('battle-card__number');
    s.dataset.tone = tone;
    s.append(glyphNode(glyph, 'glyph'), String(value));
    box.append(s);
    return s;
  };
  if (n.damage !== undefined) {
    const s = one(n.spell ? 'burn' : 'damage', n.hits > 1 ? `${n.damage}×${n.hits}` : n.damage, n.spell ? 'spell' : 'damage');
    if (n.lethal) { s.dataset.lethal = ''; s.append(glyphNode('skull', 'glyph')); }
  }
  if (n.block !== undefined) one('block', n.block, 'block');
  if (n.ward !== undefined) one('ward', n.ward, 'ward');
  for (const [status, amount] of Object.entries(n.status ?? {})) one(STATUS_GLYPHS[status] ?? 'intent', amount, 'status').dataset.status = status;
  return box;
}

/**
 * Card `cardId`'s picture, as a node: its painted art (`assets/cards`), else its drawn scene, else the glyph of
 * its `art` kind. Also the weapon card's picture (its skill's: ui/battlePanel.js renderWeapon).
 */
export function cardPicture(cardId, artKind = 'trick') {
  const imgUrl = cardImage(cardId);
  if (imgUrl) {
    const img = document.createElement('img');
    img.className = 'battle-card__img';
    img.src = imgUrl;
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    img.setAttribute('aria-hidden', 'true');
    return img;
  }
  const scene = cardScene(cardId);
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
    path.setAttribute('d', GLYPHS[artKind] ?? GLYPHS.trick);
    svg.append(path);
  }
  return svg;
}

/**
 * @param {{ id?: string, card?: string, title: string, cost: number, about: string, art: string,
 *   kind: 'gear' | 'technique' | 'charged', honed?: boolean, charges?: number | null,
 *   rarity?: string, school?: string | null, numbers?: object | null }} c `rarity`: its gem, edge and foot (data/battleCards.js RARITIES);
 *   `numbers`: what it comes to in the fight now (ui/battleText.js battleHandButtons), shown big on its picture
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
  art.append(cardPicture(c.id ?? c.card, c.art));
  setCardNumbers(el, c.numbers ?? null, art);
  const gem = span('battle-card__gem');
  gem.setAttribute('aria-hidden', 'true');
  const name = span('battle-card__name', c.title);
  // A long name is set smaller on one line in the hand (css/clarity.css), so it never covers the numbers under it.
  if (String(c.title).length > 12) name.dataset.long = '';
  const about = span('battle-card__about');
  about.dataset.about = c.about ?? '';
  el.append(cost, gem, name, art, fillAbout(about, c.about, c.numbers ?? null));
  return el;
}

/**
 * Show what card face `el` comes to now (`numbers`: ui/battleText.js battleHandButtons, or null for nothing):
 * in its text, a line for each number, and as chips on its picture for a card too small to show its text
 * (the pouch belt; css/battle.css hides the chips where the text is read).
 */
export function setCardNumbers(el, numbers, art = el.querySelector('.battle-card__art')) {
  if (!art) return;
  const key = numbers ? JSON.stringify(numbers) : '';
  if (art.dataset.numbers === key) return;
  art.dataset.numbers = key;
  const about = el.querySelector('.battle-card__about');
  if (about) fillAbout(about, about.dataset.about ?? '', numbers);
  art.querySelector('.battle-card__numbers')?.remove();
  if (numbers) art.append(numbersOf(numbers));
}
