/**
 * How a reward pick is opened: the fanfare ladder. Every find runs the same
 * sequence (a tell, the opening, the reveal) and its rarity only changes how
 * much of it there is, so a plain find stays out of the way and a rare one
 * has room to land. This decides what happens and when; ui/eventPanel.js
 * shows it, css/loot.css draws it and audio/sfx.js sounds it.
 *
 * - **The tell.** A cache and a reliquary come shut (`sealed`): a box whose
 *   wax is the colour of the best thing inside (`tier`), and a line that says
 *   so. It says how good, never what. A legendary seal takes three taps.
 * - **The opening.** The box is open for `hold` ms (after `rattle` ms of the
 *   lid shaking, for an epic), with a `word` over it from rare up.
 * - **The reveal.** The choices come in one after another, the best last
 *   (`order`: when each comes in, in ms; `total`: when the last has). From
 *   rare up a tap meanwhile skips to the end and takes nothing (`guarded`);
 *   below that the choices can be taken as they come.
 *
 * A satchel and a bundle of materials have no box: their choices are simply
 * there, unless one is better than plain, when they get the reveal alone.
 * A deck pick, a way on and a trade are never opened (null).
 *
 * Pure; unit tested.
 */

/** The rungs of the ladder, from the plainest. */
export const FANFARE = Object.freeze(['common', 'uncommon', 'rare', 'epic', 'legendary']);

/** The pools that come shut, and what each is called while it is. */
const BOXES = Object.freeze({
  cache: { box: 'strongbox', title: 'A strongbox, sealed' },
  reliquary: { box: 'reliquary', title: 'A reliquary, sealed' },
});
/** The pools that are opened at all (data/rewards.js REWARD_POOL_IDS). */
const LOOT_POOLS = Object.freeze(['satchel', 'cache', 'reliquary', 'materials']);

/**
 * Each rung: the box's `hold` and `rattle` (ms), the gap before the best
 * choice comes in (`last`, ms), the taps its seal takes, the word over the
 * box, the seal's line, and the sound of what is inside (audio/sfx.js).
 */
export const LADDER = Object.freeze({
  common: Object.freeze({ hold: 140, rattle: 0, last: 110, taps: 1, word: '', sting: null, hint: 'Plain grey wax on the lock. Useful things, nothing more.' }),
  uncommon: Object.freeze({ hold: 260, rattle: 0, last: 180, taps: 1, word: '', sting: 'lootNote', hint: 'Green wax on the lock: something a little better than plain.' }),
  rare: Object.freeze({ hold: 650, rattle: 0, last: 320, taps: 1, word: 'Rare', sting: 'lootRare', hint: 'Blue wax on the lock: something rare is inside.' }),
  epic: Object.freeze({ hold: 1000, rattle: 420, last: 480, taps: 1, word: 'Epic', sting: 'lootEpic', hint: 'Violet wax on the lock: something that changes how you fight.' }),
  legendary: Object.freeze({ hold: 1500, rattle: 0, last: 700, taps: 3, word: 'Legendary', sting: 'lootLegend', hint: 'Gold wax, still warm to the touch. It will not give at the first knock.' }),
});

/** The gap between two choices coming in (ms), and how long one takes to (css/loot.css agrees). */
export const REVEAL = Object.freeze({ step: 110, rise: 450 });

const rank = (r) => Math.max(0, FANFARE.indexOf(r));

/**
 * The rung a choice stands on, from its face (ui/eventText.js choiceFace):
 * gear by its rarity, a charged card by its own, a relic as an epic (it
 * bends a rule), anything else plain.
 */
export function fanfareOf(face) {
  if (!face) return 'common';
  if (face.kind === 'gear') return FANFARE.includes(face.rarity) ? face.rarity : 'common';
  if (face.kind === 'card') return FANFARE.includes(face.card?.rarity) ? face.card.rarity : 'common';
  if (face.kind === 'relic') return 'epic';
  return 'common';
}

/**
 * How the pick of `pool` whose choices have `faces` is opened, or null when
 * it is not (see the header).
 * @param {string} pool
 * @param {object[]} faces the choices' faces, in the order they are offered
 * @returns {null | { sealed: boolean, box: string | null, tier: string, taps: number, title: string | null,
 *   hint: string | null, word: string, hold: number, rattle: number, guarded: boolean,
 *   order: Array<{ index: number, at: number, best: boolean }>, total: number }}
 */
export function openingOf(pool, faces) {
  if (!LOOT_POOLS.includes(pool) || !Array.isArray(faces) || faces.length === 0) return null;
  const rungs = faces.map(fanfareOf);
  const tier = FANFARE[Math.max(...rungs.map(rank))];
  const shut = BOXES[pool] ?? null;
  if (!shut && tier === 'common') return null;
  const rung = LADDER[tier];
  // The plainest first; of two alike, the one offered first. The last is the best.
  const sorted = rungs.map((r, index) => ({ index, r: rank(r) })).sort((a, b) => a.r - b.r || a.index - b.index);
  const order = sorted.map(({ index }, i) => {
    const best = i === sorted.length - 1;
    return { index, at: i * REVEAL.step + (best && sorted.length > 1 ? rung.last : 0), best };
  });
  return {
    sealed: !!shut,
    box: shut?.box ?? null,
    tier,
    taps: shut ? rung.taps : 0,
    title: shut?.title ?? null,
    hint: shut ? rung.hint : null,
    // A reliquary's best is its relics, which have no rarity to name.
    word: shut?.box === 'reliquary' && tier === 'epic' ? 'Relics' : rung.word,
    hold: shut ? rung.hold : 0,
    rattle: shut ? rung.rattle : 0,
    order,
    guarded: rank(tier) >= rank('rare'),
    total: order[order.length - 1].at + REVEAL.rise,
  };
}

/**
 * The sounds of an opening (`{ at, name }`, ms from the seal's last tap; for
 * a pick with no box, from when it is shown): the seal giving, and what is
 * inside.
 */
export function openingSounds(o) {
  if (!o) return [];
  const sting = LADDER[o.tier].sting;
  if (!o.sealed) return sting ? [{ at: 0, name: sting }] : [];
  const out = [];
  if (o.rattle > 0) out.push({ at: 0, name: 'sealRattle' });
  out.push({ at: o.rattle, name: 'sealBreak' });
  if (sting) out.push({ at: o.rattle + 120, name: sting });
  return out;
}

/** The sound of a tap on a seal that has not given yet (a legendary's first two). */
export const SEAL_TAP_SOUND = 'sealTap';

/** The sound of gear that arrives with no pick (a drop, a find), by its rarity, or null (audio/sfx.js `gear` is heard either way). */
export const stingOf = (rarity) => (rank(rarity) >= rank('rare') ? LADDER[rarity].sting : null);
