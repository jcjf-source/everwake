/**
 * How a reward pick is opened: the fanfare ladder. Every find runs the same
 * sequence (a neutral sealed box, a rarity climb along its seam, the opening,
 * the reveal) and its rarity only changes how far it climbs and how much room
 * it takes, so a plain find stays out of the way and a rare one has room to
 * land. This decides what happens and when; ui/eventPanel.js shows it,
 * css/loot.css draws it and audio/sfx.js sounds it.
 *
 * - **Sealed.** A cache and a reliquary come shut (`sealed`) with a faint,
 *   neutral light along the lid's seam—never spoiling what is inside.
 * - **The climb & opening.** Tapped, the seam flashes up the rarity ladder
 *   (`climb`) until it reaches the best thing inside (`tier`), rattles briefly
 *   from rare up (`rattle`), then opens for `hold` ms with a `word` over it.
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

/** Neutral line while a box is shut (never spoils the rarity inside). */
export const SEALED_HINT = 'A faint light stirs beneath the lid. Unlatch it to see what lies within.';

/** How long each rung of the seam climb holds (ms) before advancing or opening; slower near the top for tension. */
const CLIMB_STEP = Object.freeze([80, 240, 300, 360, 440]);

/**
 * Each rung: the box's `hold` and `rattle` (ms), the gap before the best
 * choice comes in (`last`, ms), the taps to start it, the word over the box,
 * the line when open, and the sound of what is inside (audio/sfx.js).
 */
export const LADDER = Object.freeze({
  common: Object.freeze({ hold: 120, rattle: 0, last: 110, taps: 1, word: '', sting: null, hint: SEALED_HINT }),
  uncommon: Object.freeze({ hold: 320, rattle: 0, last: 180, taps: 1, word: '', sting: 'lootNote', hint: SEALED_HINT }),
  rare: Object.freeze({ hold: 640, rattle: 180, last: 320, taps: 1, word: 'Rare', sting: 'lootRare', hint: SEALED_HINT }),
  epic: Object.freeze({ hold: 960, rattle: 380, last: 480, taps: 1, word: 'Epic', sting: 'lootEpic', hint: SEALED_HINT }),
  legendary: Object.freeze({ hold: 1380, rattle: 480, last: 660, taps: 1, word: 'Legendary', sting: 'lootLegend', hint: SEALED_HINT }),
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
 * The seam-climb steps up to `tier`: `[{ tier, at }]` (ms from the tap) and
 * the total climb time `climbMs` before any rattle / lift.
 */
function climbFor(tier) {
  const target = rank(tier);
  const steps = [];
  let at = 0;
  for (let i = 0; i <= target; i++) {
    steps.push({ tier: FANFARE[i], at });
    at += CLIMB_STEP[i];
  }
  return { climb: steps, climbMs: at };
}

/**
 * How the pick of `pool` whose choices have `faces` is opened, or null when
 * it is not (see the header).
 * @param {string} pool
 * @param {object[]} faces the choices' faces, in the order they are offered
 * @returns {null | { sealed: boolean, box: string | null, tier: string, taps: number, title: string | null,
 *   hint: string | null, word: string, climb: Array<{ tier: string, at: number }>, climbMs: number,
 *   hold: number, rattle: number, guarded: boolean,
 *   order: Array<{ index: number, at: number, best: boolean }>, total: number }}
 */
export function openingOf(pool, faces) {
  if (!LOOT_POOLS.includes(pool) || !Array.isArray(faces) || faces.length === 0) return null;
  const rungs = faces.map(fanfareOf);
  const tier = FANFARE[Math.max(...rungs.map(rank))];
  const shut = BOXES[pool] ?? null;
  if (!shut && tier === 'common') return null;
  const rung = LADDER[tier];
  const { climb, climbMs } = shut ? climbFor(tier) : { climb: [], climbMs: 0 };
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
    climb,
    climbMs,
    hold: shut ? rung.hold : 0,
    rattle: shut ? rung.rattle : 0,
    order,
    guarded: rank(tier) >= rank('rare'),
    total: order[order.length - 1].at + REVEAL.rise,
  };
}

/**
 * The sounds of an opening (`{ at, name }`, ms from the tap; for a pick with
 * no box, from when it is shown): each climb step, any rattle, the lid
 * opening, and what is inside.
 */
export function openingSounds(o) {
  if (!o) return [];
  const sting = LADDER[o.tier].sting;
  if (!o.sealed) return sting ? [{ at: 0, name: sting }] : [];
  const out = [];
  for (let i = 1; i < o.climb.length; i++) out.push({ at: o.climb[i].at, name: SEAL_TAP_SOUND });
  if (o.rattle > 0) out.push({ at: o.climbMs, name: 'sealRattle' });
  const openAt = o.climbMs + o.rattle;
  out.push({ at: openAt, name: 'sealBreak' });
  if (sting) out.push({ at: openAt + 110, name: sting });
  return out;
}

/**
 * The climb of something held up with no box round it (spoils won in a fight: ui/spoils.js): the same rungs,
 * held as long, up to `tier`: `{ climb: [{ tier, at }], climbMs }`.
 */
export const climbOf = (tier) => climbFor(FANFARE.includes(tier) ? tier : 'common');

/** The sound of a tick as the seal climbs a rarity rung. */
export const SEAL_TAP_SOUND = 'sealTap';

/** The sound of gear that arrives with no pick (a drop, a find), by its rarity, or null (audio/sfx.js `gear` is heard either way). */
export const stingOf = (rarity) => (rank(rarity) >= rank('rare') ? LADDER[rarity].sting : null);
