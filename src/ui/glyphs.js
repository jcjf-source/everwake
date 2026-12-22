/**
 * Glyphs: one small line-drawn mark for each thing the game counts, so a
 * number can be read by its picture before its word (damage, block, Bleed,
 * health, insight, the Wake…). Every glyph is a 24-unit path drawn in
 * `currentColor`, so a chip's colour (gain, loss, Wake) colours its mark.
 *
 * One meaning per glyph: the same mark stands for the same thing on a card,
 * an enemy's plate, an event's option and a sanctuary row. Pure strings
 * (`glyphSvg`), and `glyphNode` for the DOM; resources and items keep their
 * drawn pictures (ui/iconArt.js).
 */

/** 24 × 24 stroked paths, by name. */
export const GLYPHS = Object.freeze({
  // Fighting
  damage: 'M5 19 15 9M15 9l1.5-5.5L22 2l-1.5 5.5ZM4 15l5 5M3 21l2-2',
  block: 'M12 3 4 6v6c0 4.5 3.4 7.8 8 9 4.6-1.2 8-4.5 8-9V6Z',
  ward: 'M12 3 4 6v6c0 4.5 3.4 7.8 8 9 4.6-1.2 8-4.5 8-9V6ZM12 8.5v7M8.5 12h7',
  bleed: 'M12 3c3.5 5 6 8.3 6 11.2A6 6 0 0 1 6 14.2C6 11.3 8.5 8 12 3Z',
  burn: 'M12 21a6.5 6.5 0 0 0 6.5-6.5C18.5 9.5 14 7 13 3c-1 3-4 4.5-4 8a2.5 2.5 0 0 1-3-1c-1 1.3-1.5 3-1.5 4.5A6.5 6.5 0 0 0 12 21Z',
  exposed: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM12 1v4M12 19v4M1 12h4M19 12h4',
  staggered: 'M12 12a2 2 0 1 1 2-2M12 12a4 4 0 1 1 4-4M14 10a6 6 0 1 1-6-6',
  asleep: 'M5 6h6l-6 7h6M14 13h5l-5 6h5',
  might: 'M7 21V11l5-7 5 7v10M9.5 14h5',
  focus: 'M12 2.5l2.6 6.1 6.4.5-4.9 4.2 1.5 6.3L12 16.3l-5.6 3.3 1.5-6.3L3 9.1l6.4-.5Z',
  // A step aside, and the blow's line going past: Dodging.
  dodge: 'M4 20 20 4M15 4h5v5M6 5.5a2 2 0 1 0 4 0 2 2 0 0 0-4 0ZM8 9.5v5l-3 4M8 14.5l3 3.5',
  energy: 'M13 2 5 13.5h6L10 22l8-11.5h-6Z',
  // A lantern with its flame: the Glow.
  glow: 'M9 7h6l2 4v7a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-7ZM10 7V5a2 2 0 0 1 4 0v2M12 12.5c1.2 1.4 1.6 2.3 1.6 3a1.6 1.6 0 0 1-3.2 0c0-.7.4-1.6 1.6-3Z',
  fight: 'M5 19 19 5M6.5 14.5l3 3M19 19 5 5M17.5 14.5l-3 3',
  intent: 'M12 3 21 12 12 21 3 12Z',
  // A helm: an enemy's armour. A skull: a blow that would fell it.
  armour: 'M5 20v-8a7 7 0 0 1 14 0v8h-4.5v-5h-5v5ZM12 5v6',
  skull: 'M12 3a7.5 7.5 0 0 0-4.5 13.5V20h9v-3.5A7.5 7.5 0 0 0 12 3ZM8.2 11.5a1.3 1.3 0 1 0 2.6 0 1.3 1.3 0 0 0-2.6 0ZM13.2 11.5a1.3 1.3 0 1 0 2.6 0 1.3 1.3 0 0 0-2.6 0ZM10.5 20v-2M13.5 20v-2',
  // Enemy traits (data/enemies/types.js): a doubled hide, a cracked stone, a flock breaking apart, a scowl.
  thickHide: 'M12 3 4 6v6c0 4.5 3.4 7.8 8 9 4.6-1.2 8-4.5 8-9V6ZM12 7.5 8 9v3c0 2.3 1.6 4 4 5 2.4-1 4-2.7 4-5V9Z',
  brittle: 'M12 3 20 12 12 21 4 12ZM12 3l-2 5 3 3-3 4 2 6',
  scatter: 'M12 9V3M9.5 5.5 12 3l2.5 2.5M9.5 13.5 4 17M4 13.5V17h3.5M14.5 13.5 20 17M20 13.5V17h-3.5M11.5 12h1',
  provoked: 'M5 7l5 3M19 7l-5 3M7.5 13.5a1 1 0 1 0 2 0 1 1 0 0 0-2 0ZM14.5 13.5a1 1 0 1 0 2 0 1 1 0 0 0-2 0ZM8 19c2.5-2 5.5-2 8 0',
  // The keepers' traits: an empty hood, a standing stone with a crack, a shoot with two leaves.
  emptyMail: 'M6 21v-9a6 6 0 0 1 12 0v9M9 21v-8a3 3 0 0 1 6 0v8M6 16h3M15 16h3',
  standingStone: 'M8 21 7 6l4-3 5 2 1 16ZM11 3l1 6-2 4 2 4',
  regrowth: 'M12 21v-9M12 14c-4 0-6-2-6-6 4 0 6 2 6 6ZM12 11c0-4 2-6 6-6 0 4-2 6-6 6Z',
  // The countries' creatures: a snowflake, spores drifting off a cap, a closed hand; a figure rising from a mound, a coal bursting.
  chill: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5',
  spores: 'M4 13a8 8 0 0 1 16 0ZM10 13v7h4v-7M6 4.5v.5M11 2v.5M17 3.5v.5M20.5 7v.5',
  held: 'M7 12V7a1.5 1.5 0 0 1 3 0v4M10 10.5V5.5a1.5 1.5 0 0 1 3 0v5M13 10.5V6.5a1.5 1.5 0 0 1 3 0v5M16 11V9a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7c-3.5 0-5-1.5-6.5-4.5L4 13.5a1.5 1.5 0 0 1 3-1.5',
  unrested: 'M3 20c3-5 15-5 18 0ZM12 14V5M8.5 8.5 12 5l3.5 3.5',
  embers: 'M12 9a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM12 2v3.5M4.5 6l2.5 2.3M19.5 6 17 8.3M3 14h2.5M18.5 14H21M6.5 20.5l1.8-2.3M17.5 20.5l-1.8-2.3',
  // Affixes (data/elites.js)
  enraged: 'M6 20 12 4l6 16M8.6 13h6.8',
  warded: 'M12 3 4 6v6c0 4.5 3.4 7.8 8 9 4.6-1.2 8-4.5 8-9V6ZM9 12.5l2 2 4-4.5',
  vengeful: 'M9 7 4 12l5 5M4 12h11a5 5 0 0 0 5-5V5',
  wakeful: 'M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6ZM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM12 2v2M5 4l1.4 1.4M19 4l-1.4 1.4',
  hushed: 'M4 9.5h4L13 5v14l-5-4.5H4ZM16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11',
  shrouded: 'M4 20V11a8 8 0 0 1 16 0v9M4 20c2.7-2 5.3-2 8 0s5.3 2 8 0M9 11.5h.01M15 11.5h.01',
  rallying: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2.5 20c0-3.5 2.5-6 5.5-6s5.5 2.5 5.5 6M17 10a2.5 2.5 0 1 0 0-5M16 14c3 0 5.5 2.4 5.5 6',
  // The wanderer and the land
  health: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z',
  insight: 'M12 3v3M12 18v3M3 12h3M18 12h3M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
  wake: 'M3 14c3-3 6-3 9 0s6 3 9 0M3 19c3-3 6-3 9 0s6 3 9 0M12 3v6M9 6l3-3 3 3',
  settle: 'M3 14c3-3 6-3 9 0s6 3 9 0M3 19c3-3 6-3 9 0s6 3 9 0M12 3v6M9 6l3 3 3-3',
  stir: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7.5v6M12 16.5v.5',
  find: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8ZM18.5 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7Z',
  card: 'M7 3h10a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 17 21H7a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 7 3ZM9 8h6M9 12h6',
  relic: 'M12 3 19 9l-7 12L5 9ZM5 9h14M9 9l3 12 3-12',
  learn: 'M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5v13c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5ZM12 6v13.5',
  map: 'M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20ZM9 4v13.5M15 6.5V20',
  more: 'M5 12h.5M12 12h.5M19 12h.5',
  tool: 'M8 14a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM10.8 11H20M17 11v3M20 11v2',
  leave: 'M19 12H7M11 8l-4 4 4 4M19.5 5v14',
  new: 'M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8',
  lock: 'M6 11h12v9H6ZM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2',
});

/** The glyph `name` as SVG markup (nothing for an unknown name). */
export function glyphSvg(name, cls = 'glyph') {
  const d = GLYPHS[name];
  if (!d) return '';
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** The glyph `name` as a DOM node (an empty span for an unknown name). */
export function glyphNode(name, cls = 'glyph') {
  if (!GLYPHS[name]) return document.createElement('span');
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const [k, v] of Object.entries({ fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) svg.setAttribute(k, v);
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', GLYPHS[name]);
  svg.append(path);
  return svg;
}

/**
 * A chip: a glyph (or a drawn item picture) and a few words, in a tone:
 * 'gain', 'loss', 'wake', 'settle', 'fight' or 'plain'. `maybe` chips (an
 * outcome that may or may not happen) are drawn dashed. `chip` is
 * `{ glyph?, icon?, image?, text, tone, maybe? }` (`icon`: SVG markup in a 100 × 100 box;
 * `image`: the address of its painted icon, shown in place of the drawn one).
 */
export function chipNode(chip) {
  const span = document.createElement('span');
  span.className = 'chip';
  span.dataset.tone = chip.tone ?? 'plain';
  if (chip.maybe) span.dataset.maybe = '';
  if (chip.image || chip.icon) {
    const art = document.createElement('span');
    art.className = 'chip__art';
    art.innerHTML = chip.image
      ? `<img src="${chip.image}" alt="" decoding="async" draggable="false">`
      : `<svg viewBox="0 0 100 100" aria-hidden="true">${chip.icon}</svg>`;
    span.append(art);
  } else if (chip.glyph) span.append(glyphNode(chip.glyph, 'glyph chip__glyph'));
  const words = document.createElement('span');
  words.className = 'chip__text';
  words.textContent = chip.maybe ? `maybe ${chip.text}` : chip.text;
  span.append(words);
  return span;
}

/** A price and, if needed, the gap to close. Shared by the Workbench and Armoury. */
export function costChip(mark, name, need, have) {
  const gap = Math.max(0, need - have);
  return { ...mark, text: `${need} ${name}${gap ? ` · ${gap} short` : ''}`, tone: gap ? 'loss' : 'gain' };
}

/** A row of chips. */
export function chipRow(chips, cls = 'chips') {
  const row = document.createElement('span');
  row.className = cls;
  row.append(...chips.map(chipNode));
  return row;
}
