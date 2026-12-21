/**
 * The wardens' script (data/glyphs.js): what the player has learned of it,
 * the inscriptions they have copied, and the doors it opens.
 *
 * **Knowledge** kept through defeat
 *  - `progress.glyphs: [id]`: the glyphs whose meaning is known, in the order learned
 *    (a `glyph` effect, systems/sites.js, teaches one);
 *  - `zoneProgress.inscriptions: [{ ring, q, r }]`: the inscriptions copied into the
 *    journal (an `inscription` effect), one per ring at most, with where
 *    it was copied.
 * An inscription is a ring's mark and its watchword's three marks. It is
 * kept as what was seen, never as what it means: the journal draws it with
 * the glyphs known *now* (`inscriptionMarks`), so one copied on the first
 * expedition slowly becomes readable. Nothing ever tells the player what
 * an inscription is for.
 *
 * **Watchwords.** Each ring's is three different word glyphs, fixed by the
 * world's seed (`watchwordOf`). The rings are the distance tiers.
 *
 * **Doors.** A warden door (an event with `puzzle: 'door'`, data/events)
 * shows the mark of the ring it stands in and offers four watchwords in
 * plain words, one of them the ring's (`doorChoices`, seeded by the door's
 * hex, so a door always offers the same four). The right one opens it.
 * The wrong one costs DOOR_FAILURE and shuts the door until the land next
 * turns over (`zoneProgress.shut`, systems/landShift.js turnLand; it stays on
 * that list, and on the map, until it is opened), so
 * guessing is slow and costly, and knowing is free. What the player needs
 * is which mark means which word, and that is learned, or worked out.
 *
 * Simulation only (no DOM).
 */
import { hashInts } from '../core/rng.js';
import { GLYPH_IDS, RING_IDS, WORD_IDS, WATCHWORD_LENGTH, DOOR_CHOICES, glyphDef } from '../data/glyphs.js';
import { tierIndexOf } from '../world/tiers.js';
import { EVENTS } from '../data/events.js';

const SALT = 0x61a9f5c3;
const seedOf = (game) => (((game.world?.seedNumber ?? 0) >>> 0) ^ SALT) >>> 0;

// ---------------------------------------------------------------- watchwords

/** The ring a place at `h` stands in: the ring glyph of its distance tier. */
export const ringAt = (world, h) => RING_IDS[Math.min(RING_IDS.length - 1, tierIndexOf(world, h))];

/** `n` different ids from `ids`, in an order seeded by `hash(i)`. */
function draw(ids, n, hash) {
  const left = [...ids];
  const out = [];
  for (let i = 0; i < n && left.length; i++) out.push(left.splice((hash(i) >>> 0) % left.length, 1)[0]);
  return out;
}

/** The watchword of `ring` in this world: WATCHWORD_LENGTH different word glyph ids, in order. */
export function watchwordOf(game, ring) {
  const r = RING_IDS.indexOf(ring);
  if (r < 0) throw new RangeError(`no ring ${ring}`);
  const seed = seedOf(game);
  return draw(WORD_IDS, WATCHWORD_LENGTH, (i) => hashInts(seed, r, i, 1));
}

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * What the door at `h` offers: `{ ring, choices, answer }`. `choices` are
 * DOOR_CHOICES different watchwords (each a list of word glyph ids) and
 * `answer` the index of the ring's own. The wrong ones are near misses: the
 * right words in another order, or with one word changed.
 */
export function doorChoices(game, h) {
  const ring = ringAt(game.world, h);
  const right = watchwordOf(game, ring);
  const seed = hashInts(seedOf(game), h.q, h.r, 2);
  const wrong = [];
  for (let n = 0; wrong.length < DOOR_CHOICES - 1 && n < 200; n++) {
    const u = hashInts(seed, n, 0, 3);
    let w = [...right];
    if (n % 2 === 0) {
      // The same words in another order.
      const i = u % w.length;
      const j = (i + 1 + ((u >>> 8) % (w.length - 1))) % w.length;
      [w[i], w[j]] = [w[j], w[i]];
    } else {
      // One word changed for one that isn't in it.
      const others = WORD_IDS.filter((id) => !right.includes(id));
      w[u % w.length] = others[(u >>> 8) % others.length];
    }
    if (!same(w, right) && !wrong.some((x) => same(x, w))) wrong.push(w);
  }
  const answer = hashInts(seed, 0, 0, 4) % DOOR_CHOICES;
  const choices = [...wrong];
  choices.splice(answer, 0, right);
  return { ring, choices, answer };
}

// ---------------------------------------------------------------- what is known

/** The glyphs whose meaning is known, in the order learned. */
export const knownGlyphs = (game) => game.progress?.glyphs ?? [];

/** Is the meaning of glyph `id` known? */
export const knowsGlyph = (game, id) => knownGlyphs(game).includes(id);

/** The inscriptions copied: `[{ ring, q, r }]`, in the order copied. */
export const inscriptionsOf = (game) => game.zoneProgress?.inscriptions ?? [];

/**
 * Learn the meaning of one glyph not yet known, picked by `u32`: first
 * among those that appear in an inscription already copied (so study pays
 * off where the player has something to read), else among the rest.
 * Returns a `glyphLearned { glyph, …where }` event, or null when every
 * glyph is known.
 */
export function learnGlyph(game, u32, where = {}) {
  const known = knownGlyphs(game);
  const unknown = GLYPH_IDS.filter((id) => !known.includes(id));
  if (!unknown.length) return null;
  const seen = new Set(inscriptionsOf(game).flatMap((x) => [x.ring, ...watchwordOf(game, x.ring)]));
  const first = unknown.filter((id) => seen.has(id));
  const pool = first.length ? first : unknown;
  const id = pool[(u32 >>> 0) % pool.length];
  game.progress.glyphs = [...known, id];
  return { type: 'glyphLearned', glyph: id, ...where };
}

/**
 * Copy the inscription that stands at `at` (its ring's) into the journal.
 * Returns `{ ring, already, events }`: `already` when that ring's was
 * copied before (nothing changes), else an `inscriptionCopied { ring, at,
 * …where }` event.
 */
export function copyInscription(game, at, where = {}) {
  const ring = ringAt(game.world, at);
  if (inscriptionsOf(game).some((x) => x.ring === ring)) return { ring, already: true, events: [] };
  game.zoneProgress.inscriptions = [...inscriptionsOf(game), { ring, q: at.q, r: at.r }];
  return { ring, already: false, events: [{ type: 'inscriptionCopied', ring, ...where, at: { q: at.q, r: at.r } }] };
}

/**
 * An inscription as it is read now: `[{ id, mark, word }]`, the ring first,
 * then its watchword. `word` is the glyph's meaning if it is known, else null.
 */
export function inscriptionMarks(game, ring) {
  return [ring, ...watchwordOf(game, ring)].map((id) => {
    const g = glyphDef(id);
    return { id, mark: g.mark, word: knowsGlyph(game, id) ? g.word : null };
  });
}

// ---------------------------------------------------------------- doors shut

const sameHex = (a, b) => a.q === b.q && a.r === b.r;

/**
 * The warden doors the player has stood at and not opened, for the map (main.js mapLandmarks):
 * `[{ q, r, shut }]`. `shut`: it heard the wrong words this expedition, and will not hear any more until the
 * next. A door only sighted from afar is not here: its event is drawn on sight (systems/sites.js
 * noteSiteEvent), but the map does not tell what a place holds before the player has been there.
 */
export function doorsToTry(game) {
  const out = [];
  for (const d of shutDoors(game)) {
    const poi = game.world.poiAt?.(d);
    if (!poi || EVENTS.byId[game.changes.siteEvent(d)?.id]?.puzzle !== 'door') continue;
    out.push({ q: d.q, r: d.r, shut: game.changes.poiUsesTaken(d) >= poi.uses });
  }
  return out;
}

/**
 * The doors stood at and not opened since: `[{ q, r }]` (saved as `zoneProgress.shut`). One that heard the
 * wrong words is spent until the land next turns over (systems/landShift.js turnLand); one left be is not
 * spent at all (systems/sites.js chooseOption). Each stays here until it is opened (`openDoor`).
 */
export const shutDoors = (game) => game.zoneProgress?.shut ?? [];

/** Has the player stood at the door at `h` before, and not opened it? */
export const isTriedDoor = (game, h) => shutDoors(game).some((x) => sameHex(x, h));

/** Note the door at `h` as stood at and not opened (wrong words, or left be). */
export function shutDoor(game, h) {
  if (isTriedDoor(game, h)) return;
  game.zoneProgress.shut = [...shutDoors(game), { q: h.q, r: h.r }];
}

/** The door at `h` is opened (the right words): it is off the list. */
export function openDoor(game, h) {
  if (game.zoneProgress) game.zoneProgress.shut = shutDoors(game).filter((x) => !sameHex(x, h));
}

// ---------------------------------------------------------------- saves

/** Problem with the saved script knowledge for `world`, or null. */
export function scriptProblem(progress, zoneProgress, world) {
  const { glyphs } = progress;
  const { inscriptions, shut } = zoneProgress;
  if (!Array.isArray(glyphs) || glyphs.some((id) => !glyphDef(id)) || new Set(glyphs).size !== glyphs.length) return 'known glyphs must be glyphs, each once';
  if (!Array.isArray(inscriptions)) return 'inscriptions must be a list';
  const rings = new Set();
  for (const x of inscriptions) {
    if (!x || typeof x !== 'object' || !RING_IDS.includes(x.ring) || !Number.isSafeInteger(x.q) || !Number.isSafeInteger(x.r)) return 'an inscription must be { ring, q, r }';
    if (rings.has(x.ring) || !world.has(x)) return 'an inscription is copied once per ring, somewhere on the map';
    rings.add(x.ring);
  }
  if (!Array.isArray(shut) || shut.some((x) => !x || !Number.isSafeInteger(x.q) || !Number.isSafeInteger(x.r) || !world.poiAt?.(x))) return 'shut doors must be places on the map';
  return null;
}
