/**
 * The wardens' script. Gameplay data only: the rules are in
 * systems/script.js, the words on screen in ui/scriptText.js.
 *
 * The order that put the land to sleep wrote in marks, not letters. There
 * are nine. Three name the **rings** the land was divided into, which are
 * the distance tiers (data/expeditionTuning.js TIERS): the outer ring is
 * the Inner Wilds, nearest the sanctuary, and the inner ring the Deep
 * Frontier, nearest the centre (the wardens counted from the centre out).
 * Six are **words**. Each ring has a watchword of three of the six, fixed
 * by the world's seed, and the wardens' doors open to it.
 *
 * A glyph has an `id`, the `mark` it is cut as, the `word` it means (shown
 * once the glyph is known: `game.progress.glyphs`, kept for good) and a
 * `kind`. Marks are from Unicode's Geometric Shapes block, which every
 * system font has.
 */
export const GLYPHS = Object.freeze([
  { id: 'outer', kind: 'ring', mark: '◯', word: 'outer' },
  { id: 'middle', kind: 'ring', mark: '◎', word: 'middle' },
  { id: 'inner', kind: 'ring', mark: '◉', word: 'inner' },
  { id: 'sleep', kind: 'word', mark: '◡', word: 'sleep' },
  { id: 'stone', kind: 'word', mark: '▲', word: 'stone' },
  { id: 'song', kind: 'word', mark: '◈', word: 'song' },
  { id: 'thread', kind: 'word', mark: '◊', word: 'thread' },
  { id: 'watch', kind: 'word', mark: '◬', word: 'watch' },
  { id: 'hollow', kind: 'word', mark: '◌', word: 'hollow' },
].map((g) => Object.freeze(g)));

export const GLYPH_IDS = Object.freeze(GLYPHS.map((g) => g.id));
const BY_ID = Object.freeze(Object.fromEntries(GLYPHS.map((g) => [g.id, g])));

/** The glyph `id`, or null. */
export const glyphDef = (id) => (typeof id === 'string' && Object.hasOwn(BY_ID, id) ? BY_ID[id] : null);

/** The ring glyph ids, outermost first: the same order as the distance tiers (inner, mid, deep). */
export const RING_IDS = Object.freeze(GLYPHS.filter((g) => g.kind === 'ring').map((g) => g.id));

/** The word glyph ids. */
export const WORD_IDS = Object.freeze(GLYPHS.filter((g) => g.kind === 'word').map((g) => g.id));

/** How many words a ring's watchword has. */
export const WATCHWORD_LENGTH = 3;

/** How many watchwords a door offers (one of them the ring's). */
export const DOOR_CHOICES = 4;

/** What speaking the wrong words at a door costs. */
export const DOOR_FAILURE = Object.freeze({ wake: 6, damage: 3 });
