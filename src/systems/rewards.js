/**
 * Reward picks (W04; design: docs/EXPLORATION_REWORK.md §7.1): a `reward`
 * effect offers a pick of 1 of 3 from a pool (data/rewards.js) for the
 * site's distance tier, and the player takes one or none.
 *
 * **Drawing** (`drawPick`): one choice per slot table of the pool, then one
 * more per Hollow Coin (relic rule `pickExtra`, from the pool's `extra`
 * table). Each is a weighted roll by a seeded hash; a roll that would repeat
 * a choice already offered, or offer a relic when none is left to find (or
 * one already offered), is rolled again a few times and then taken from the
 * pool's `fallback` table instead. So a pick never offers the same thing
 * twice, and never a relic you carry. A choice is plain data, kept in the
 * scene while the pick is up (systems/sites.js):
 *   `{ items: { id: n } }`, `{ card: id }` or `{ relic: id }`.
 *
 * **Taking** (`takeChoice`): items go into the pack; a card into the pouch
 * (left behind when it is full, as any found card); a relic is carried, and
 * slotted if a slot is free (systems/relics.js).
 *
 * Pure apart from what taking a choice gives. Simulation only (no DOM).
 */
import { REWARD_POOLS, DECK_POOL_IDS, isRelicEntry } from '../data/rewards.js';
import { MASTERY } from '../data/expeditionTuning.js';
import { drawDeckPick, deckChoiceKind, takeDeckChoice, canTakeTechnique, techniqueCopies, isHoned, isMastered, masteryRank, deckCards, deckSize, deckBuilds, masteryLeft, provenTechniques, masteryCost } from './deck.js';
import { pickWeighted, lootKind } from '../data/items.js';
import { resolveGear } from '../data/gearLoot.js';
import { takeItems, packFullEvent, countOf } from './inventory.js';
import { findCard, fullChargesOf, pouchCapacityOf } from './pouch.js';
import { relicRule, relicsNotCarried, gainRelic } from './relics.js';
import { bandPickItems, bandPickExtra } from './bands.js';

/** Rolls of a choice's own table before it falls back. */
const TRIES = 4;

const keyOf = (c) => JSON.stringify(c);

/** How many choices a pick of `poolId` offers now: the pool's slots plus Hollow Coin and Breaking extras. */
export const pickSizeOf = (game, poolId, tier) => REWARD_POOLS[poolId][tier].slots.length + relicRule(game, 'pickExtra') + bandPickExtra(game);

/**
 * The choices a pick of `poolId` for `tier` offers now, drawn by
 * `hash(n)` (a uint32 for draw number n; the caller seeds it by site and
 * step). See the header. `opts` goes to a deck pick (systems/deck.js
 * drawDeckPick: `minRarity`).
 * @param {(n: number) => number} hash
 * @returns {Array<{ items: Record<string, number> } | { card: string } | { relic: string }>}
 */
export function drawPick(game, poolId, tier, hash, opts = {}) {
  // A deck pick (a technique, a card to hone, a card to cut) is drawn from the deck, not a table.
  const extra = relicRule(game, 'pickExtra') + bandPickExtra(game);
  if (DECK_POOL_IDS.includes(poolId)) return drawDeckPick(game, poolId, hash, extra, Math.max(0, ['inner', 'mid', 'deep'].indexOf(tier)), opts);
  const pool = REWARD_POOLS[poolId]?.[tier];
  if (!pool) throw new RangeError(`no reward pool ${poolId} for tier ${tier}`);
  const tables = [...pool.slots];
  for (let i = 0; i < extra; i++) tables.push(pool.extra);
  const free = relicsNotCarried(game);
  const offered = [];
  const seen = new Set();
  const concrete = (picked, u32) => {
    const entry = resolveGear(picked, u32);
    let choice;
    if (isRelicEntry(entry)) {
      const left = free.filter((id) => !offered.some((c) => c.relic === id));
      if (left.length === 0) return null;
      choice = { relic: left[u32 % left.length] };
    } else if (lootKind(entry) === 'card') choice = { card: entry.card };
    else choice = { items: bandPickItems(game, entry) };
    return seen.has(keyOf(choice)) ? null : choice;
  };
  tables.forEach((table, i) => {
    let choice = null;
    for (let t = 0; t < TRIES && !choice; t++) {
      const u = hash(i * 16 + t) >>> 0;
      choice = concrete(pickWeighted(table, u), hash(i * 16 + 8 + t) >>> 0);
    }
    for (let t = 0; t < TRIES && !choice; t++) choice = concrete(pickWeighted(pool.fallback, hash(i * 16 + 4 + t) >>> 0), hash(i * 16 + 12 + t) >>> 0);
    if (!choice) return; // nothing new left to offer here
    offered.push(choice);
    seen.add(keyOf(choice));
  });
  return offered;
}

/**
 * What the pick panel needs to know to show choices truthfully
 * (ui/eventText.js pickView): which relics' catches are known, how many
 * charges a card taken now would have, whether the pouch is full, and
 * which techniques are proven, mastered or honed.
 */
export function pickContextOf(game) {
  const known = new Set(game.progress?.knownRelics ?? []);
  return {
    known: (id) => known.has(id),
    charges: (id) => fullChargesOf(game, id),
    pouchFull: (game.player.pouch ?? []).length >= pouchCapacityOf(game),
    honed: (id) => isHoned(game, id),
    // Proven cards wait for insight at home. A road copy of one is still a legal technique pick.
    proven: provenTechniques(game),
    mastered: (id) => isMastered(game, id),
    canTake: (id) => canTakeTechnique(game, id),
    heldCopies: (id) => techniqueCopies(game, id),
    // Mastery ranks: the rank a mastered technique is at (0 when not mastered).
    rank: (id) => masteryRank(game, id),
    // For the pick's words (ui/eventText.js): the deck's size and copies, the builds it holds, the
    // mastery places taken and left, and what the pack holds of a thing.
    deckSize: () => deckSize(game),
    copies: (id) => deckCards(game)[id] ?? 0,
    builds: () => deckBuilds(game),
    masteryLeft: () => masteryLeft(game),
    carried: (id) => (game.player.inventory ? countOf(game.player.inventory, id) : 0),
  };
}

/** Is `c` a well-formed choice? (shape only; saves check it further) */
export function choiceKind(c) {
  // (Only a sentry of the Reach offers these: systems/sites.js sentryPick.)
  if (c && typeof c === 'object' && !Array.isArray(c) && Object.keys(c).sort().join() === 'for,swap') return 'swap';
  if (!c || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).length !== 1) return null;
  if ('items' in c) return 'items';
  if ('card' in c) return 'card';
  if ('relic' in c) return 'relic';
  if ('room' in c) return 'room';
  if ('proofInsight' in c) return 'proofInsight';
  if ('silver' in c) return 'silver';
  return deckChoiceKind(c);
}

/**
 * Take choice `c` (from a pick): what it gave, `{ applied, events, found }`.
 * `applied` is `{ kind: 'items', items }`, `{ kind: 'card', card, left? }`
 * or `{ kind: 'relic', relic, slotted }`; `events` the `cardFound` or
 * `relicFound` event it made; `found` the items added to the pack.
 * @param {object} where context for the events (`at`, `poi`, `name`)
 */
export function takeChoice(game, c, where = {}) {
  switch (choiceKind(c)) {
    case 'items': {
      // What doesn't fit (a healing item's `carry`) is left behind, and said so.
      const { taken, left } = takeItems(game.player.inventory, c.items);
      const full = packFullEvent(left, where.at);
      return { applied: { kind: 'items', items: { ...c.items } }, events: full ? [full] : [], found: taken };
    }
    case 'card': {
      const e = findCard(game, c.card, where);
      return { applied: { kind: 'card', card: c.card, ...(e.left ? { left: true } : {}) }, events: [e], found: {} };
    }
    case 'relic': {
      const e = gainRelic(game, c.relic, where);
      return { applied: { kind: 'relic', relic: c.relic, slotted: e.slotted }, events: [e], found: {} };
    }
    case 'technique': case 'hone': case 'cut': {
      const applied = takeDeckChoice(game, c);
      return { applied, events: applied.learned ? [{ type: 'techniqueLearned', technique: applied.card, ...where }] : [], found: {} };
    }
    // A technique for a card: the deck stays the size it was.
    case 'swap': {
      const { learned } = takeDeckChoice(game, { technique: c.swap });
      takeDeckChoice(game, { cut: c.for });
      return { applied: { kind: 'swap', card: c.swap, out: c.for }, events: learned ? [{ type: 'techniqueLearned', technique: c.swap, ...where }] : [], found: {} };
    }
    case 'silver':
      game.ship.bank += c.silver;
      return { applied: { kind: 'silver', silver: c.silver }, events: [], found: {} };
    // Counted by recordTurn alongside other field insight. The save names
    // the card only: the amount is fixed by the game's tuning.
    case 'proofInsight':
      return { applied: { kind: 'proofInsight', card: c.proofInsight, insight: MASTERY.proofInsight }, events: [], found: {} };
    case 'master': {
      const applied = takeDeckChoice(game, c);
      // A rank-up (systems/deck.js mastery ranks) is told as one.
      // A technique proven waits at the sanctuary to be mastered for insight (systems/deck.js masterProven).
      const e = applied.rank ? { type: 'masteryRanked', technique: applied.card, rank: applied.rank, ...where } : { type: 'techniqueProven', technique: applied.card, cost: masteryCost(applied.card), ...where };
      return { applied, events: [e], found: {} };
    }
    default:
      throw new Error('takeChoice: not a reward choice');
  }
}
