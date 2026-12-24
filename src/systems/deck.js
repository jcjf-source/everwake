/**
 * The run deck: the cards a player fights with on this expedition, and how
 * it grows.
 *
 * **What it is.** `game.player.deck: { techniques, honed, cut }`:
 *  - `techniques`: one entry per copy. A technique can be held once,
 *    or up to MASTERY.maxCopies times after mastery;
 *  - `honed`: the card ids honed this expedition. Honing is by card, not
 *    by copy: every Slash you hold is Slash+ once Slash is honed;
 *  - `cut`: how many copies of each gear card have been cut,
 *    `{ cardId: n }` (a cut technique is simply taken out of `techniques`).
 * The deck itself is derived: the gear's cards, less the cut, plus the
 * techniques (systems/battle.js runCardsFor), so changing gear in the
 * field changes the deck with it. After a safe return, the player can
 * take up to MASTERY.returnLimit different unmastered techniques on the next expedition
 * (systems/expedition.js beginExpedition).
 *
 * **How it grows.** Three picks (systems/rewards.js draws them through
 * these; a choice is `{ technique: id }`, `{ hone: id }` or `{ cut: id }`):
 *  - `technique`: one of three techniques, after every fight won
 *    (systems/battleFlow.js) and wherever an event says. Drawn from the
 *    techniques known, by rarity (data/battleCards.js RARITY_WEIGHT): the
 *    common ones turn up most, and the rarer ones more the further out
 *    the fight was. The pick **leans towards the deck's build**
 *    (buildLean): a technique that shares a build with the techniques
 *    already taken (data/battleCards.js cardTags) turns up more, up to
 *    three times as often, so a run finds its shape;
 *  - `hone`: one of up to three cards in the deck to hone;
 *  - `cut`: one of up to three cards in the deck to cut (never below
 *    MIN_DECK cards);
 *  - `master`: one of up to three techniques in the deck to master, after
 *    beating a site's guard (systems/sites.js offers it after the fight's
 *    technique pick). Not a pick an event can name.
 *
 * **What is permanent.** `game.progress.techniques`: the techniques that
 * can turn up, in the order learned. A new game knows TECHNIQUES_START
 * (data/battleCards.js); a `teach` effect (systems/sites.js) adds one, of
 * a tier the place's distance allows. Kept through defeat, like blueprints.
 * `game.progress.mastered`: the techniques mastered, in the order mastered,
 * MASTERY.most at most, each once. Every expedition's run deck starts with
 * the copies chosen at the Insight stone (`game.progress.masteryCopies`,
 * default one). Extra copies take no places or discipline points.
 * **Proven on the road, mastered at home** (2026-12-18).
 * `game.progress.proven`: the techniques a guard's fall has proven, in the
 * order proven, not yet mastered. The mastery pick after a guard no longer
 * masters: it **proves** the technique, which keeps one of the MASTERY.most
 * places for it. At the sanctuary, between expeditions, a proven technique
 * is mastered for insight (`masterProven`; MASTERY.cost by its rarity), and
 * then its starting count can be set from zero to three. Proven techniques are kept through
 * a defeat, and can be let go like mastered ones (`forgetMastery`). So what
 * the road finds, insight keeps: the two are one system, not two.
 * Techniques mastered before this rule are mastered still.
 * **A mastered technique keeps its edge.** `game.progress.honedMastery`:
 * the mastered techniques that are honed for good. A technique gets there
 * at the sanctuary, for insight (systems/sanctuaryPrep.js `honeMastery`), or
 * as a guard's rank-up (rank II, below). From then on every expedition's
 * deck starts with it honed (`startingDeck`). **A hone taken on the road is
 * this expedition's only**, on a mastered technique as on any other card
 * (until 2026-12-18 the road's hone on a mastered technique was kept for
 * good, which gave away what the sanctuary sells).
 * **Forgetting** (`forgetMastery`, at the sanctuary between expeditions): a
 * mastered technique can be given up. It no longer starts in the deck, and
 * its place is free again, to be filled the way any is: by beating a guard.
 * So a choice made early can be changed, at the price of earning the place
 * back.
 *
 * Simulation only (no DOM).
 */
import { BATTLE_CARDS, TECHNIQUE_IDS, TECHNIQUES_START, RARITIES, battleCardDef, canHone, isTechnique, isChargedCard, GEAR_CARD_IDS, rarityWeight, cardTags, BUILD_TAGS } from '../data/battleCards.js';
import { battleDeckFor, runCardsFor } from './battle.js';
import { MASTERY } from '../data/expeditionTuning.js';
import { tierIndexOf } from '../world/tiers.js';
import { keepersOf } from './keepers.js';
import { checkSlotRelic } from './relics.js';
import { DIRECTIONS, hexDistance, hexEquals, hexNeighbor } from '../world/hex.js';

/** A deck is never cut or set aside below this many cards. */
export const MIN_DECK = 5;
/** How many cards may be set aside at once during an expedition. */
export const ASIDE_MAX = 3;
/** Even a second-nature technique can start with all its copies. */
export const MAX_TECHNIQUES = TECHNIQUE_IDS.length * MASTERY.maxCopies;
/** The picks this module draws (data/rewards.js DECK_POOL_IDS names the same three). */
export const DECK_POOLS = Object.freeze(['technique', 'hone', 'cut', 'master']);
/** Choices a deck pick offers before relics add to it. */
const PICK = 3;
/** How far a pick leans towards the deck's build: a technique's weight is × (LEAN_BASE + shared) / LEAN_BASE, `shared` at most LEAN_MOST. */
export const LEAN_BASE = 2;
export const LEAN_MOST = 4;

/** A run deck with nothing in it. */
export const emptyDeck = () => ({ techniques: [], honed: [], cut: {} });

/**
 * **Mastery ranks** (2026-12). A mastered technique has a rank:
 *  - **I**, mastered: it starts with one copy by default;
 *  - **II**, honed for good (`honedMastery`): it starts honed;
 *  - **III**, second nature (`game.progress.secondNature`): it no longer
 *    takes one of the MASTERY.most places, and counts twice towards its
 *    disciplines (below).
 * A technique that can't be honed goes from I to III. Beating a guard
 * again offers, beside techniques to prove, mastered ones to rank up
 * (a `{ master: id }` choice naming one already mastered: `drawDeckPick`).
 * A guard's rank-up is free: the guard was its price.
 *
 * **Disciplines** (`disciplinesOf`): each mastered technique counts once
 * (rank III twice) towards each of its build tags (data/battleCards.js
 * cardTags). At MASTERY.discipline points a tag's discipline is held, and
 * every battle starts with its rule (MASTERY.disciplines; systems/battleFlow.js
 * battleRulesOf).
 */

/** The mastered techniques that are second nature (rank III), in the order they became so. */
export const secondNature = (game) => (game.progress?.secondNature ?? []).filter((id) => isMastered(game, id));

/** The rank of technique `id`: 0 (not mastered), 1, 2 (honed for good) or 3 (second nature). */
export function masteryRank(game, id) {
  if (!isMastered(game, id)) return 0;
  return 1 + (isHonedForGood(game, id) ? 1 : 0) + (secondNature(game).includes(id) ? 1 : 0);
}

/** The highest rank technique `id` can reach: 3, or 2 for one that can't be honed. */
export const maxRank = (id) => (canHone(id) ? 3 : 2);

/** Can mastered technique `id` be ranked up? */
export const canRankUp = (game, id) => isMastered(game, id) && masteryRank(game, id) < maxRank(id);

/** The disciplines: `[{ tag, points, held, rule }]` for every build tag a mastered technique counts towards, most points first. */
export function disciplinesOf(game) {
  const points = {};
  for (const id of masteredTechniques(game)) {
    const n = secondNature(game).includes(id) ? 2 : 1;
    for (const tag of cardTags(id)) points[tag] = (points[tag] ?? 0) + n;
  }
  return BUILD_TAGS.filter((t) => points[t]).map((tag) => ({ tag, points: points[tag], held: points[tag] >= MASTERY.discipline, rule: MASTERY.disciplines[tag] }))
    .sort((a, b) => b.points - a.points || BUILD_TAGS.indexOf(a.tag) - BUILD_TAGS.indexOf(b.tag));
}

/** What the disciplines held add to battle rule `k` (a number; 0 for none). */
export function disciplineRule(game, k) {
  return disciplinesOf(game).filter((d) => d.held && d.rule && k in d.rule).reduce((n, d) => n + d.rule[k], 0);
}

/** The techniques mastered, in the order mastered (a copy). */
export const masteredTechniques = (game) => [...(game.progress?.mastered ?? [])];

/** The mastered techniques that are honed for good (a copy), in the order they became so. */
export const honedMastery = (game) => (game.progress?.honedMastery ?? []).filter((id) => isMastered(game, id));

/** Is mastered technique `id` honed for good? */
export const isHonedForGood = (game, id) => honedMastery(game).includes(id);

/** Counts default to one, including for masteries in older saves. */
const validCopies = (n) => Number.isInteger(n) && n >= 0 && n <= MASTERY.maxCopies;
function startingCopies(game, id) {
  const n = game.progress?.masteryCopies?.[id];
  return validCopies(n) ? n : 1;
}

/** A free change between expeditions. Ranks and disciplines still count distinct masteries. */
export function setMasteryCopies(game, id, copies) {
  if (game.expedition?.status === 'active') return { ok: false, reason: 'onExpedition' };
  if (!isMastered(game, id)) return { ok: false, reason: 'notMastered' };
  if (!validCopies(copies)) return { ok: false, reason: 'badCopies' };
  (game.progress.masteryCopies ??= {})[id] = copies;
  return { ok: true };
}

/** Keep permanent hones even at zero copies so a copy found on the road gets the upgrade. */
export function startingDeck(game) {
  const techniques = masteredTechniques(game).flatMap((id) => Array(startingCopies(game, id)).fill(id));
  return { techniques, honed: honedMastery(game), cut: {} };
}

/** Count the whole deck, including copies temporarily set aside at the Keeper's Hall. */
export function techniqueCopies(game, id) {
  let held = 0;
  for (const card of game.player.deck?.techniques ?? []) if (card === id) held += 1;
  return held;
}

export function canTakeTechnique(game, id) {
  const max = isMastered(game, id) ? MASTERY.maxCopies : 1;
  return isTechnique(id) && techniqueCopies(game, id) < max;
}

/** Preview the bonus on the road, then recheck at departure after any new masteries. */
export function returnOffer(game) {
  const eligible = game.expedition?.status === 'active' || game.progress?.history?.at(-1)?.outcome === 'returned';
  const choices = eligible ? [...new Set(game.player.deck?.techniques ?? [])].filter((id) => !isMastered(game, id)) : [];
  return { choices, limit: Math.min(choices.length, MASTERY.returnLimit) };
}

/** The techniques proven against a guard and not yet mastered (a copy), in the order proven. */
export const provenTechniques = (game) => (game.progress?.proven ?? []).filter((id) => !isMastered(game, id));

/** Is technique `id` proven and waiting to be mastered? */
export const isProven = (game, id) => provenTechniques(game).includes(id);

/** Only a proven technique actually carried on this trip can earn insight at a guard. */
export const heldProofs = (game) => provenTechniques(game).filter((id) => game.player.deck?.techniques?.includes(id));

/** What mastering technique `id` costs in insight (MASTERY.cost, by its rarity). */
export const masteryCost = (id) => MASTERY.cost[BATTLE_CARDS[id]?.rarity] ?? MASTERY.cost.common;

/**
 * May proven technique `id` be mastered now? Changes nothing. Refusals: `onExpedition` (only at the
 * sanctuary, between expeditions), `notProven`, `tooCostly` (with `cost`).
 */
export function checkMaster(game, id) {
  if (game.expedition?.status === 'active') return { ok: false, reason: 'onExpedition' };
  if (!isProven(game, id)) return { ok: false, reason: 'notProven' };
  const cost = masteryCost(id);
  if ((game.progress?.insight ?? 0) < cost) return { ok: false, reason: 'tooCostly', cost };
  return { ok: true, cost };
}

/**
 * Master proven technique `id` for its insight (see the header). Returns `{ ok: true, event }` with a
 * `techniqueMastered { technique, cost, mastered, most }` event, or `{ ok: false, reason }` having changed
 * nothing. Not a turn: the caller saves.
 */
export function masterProven(game, id) {
  const v = checkMaster(game, id);
  if (!v.ok) return v;
  game.progress.insight -= v.cost;
  game.progress.proven = provenTechniques(game).filter((x) => x !== id);
  game.progress.mastered = [...masteredTechniques(game), id];
  return { ok: true, event: { type: 'techniqueMastered', technique: id, cost: v.cost, mastered: game.progress.mastered.length, most: MASTERY.most } };
}

/** Keep mastered technique `id`'s hone for good, if it is not kept already. */
function keepHone(game, id) {
  if (!game.progress || !canHone(id) || isHonedForGood(game, id)) return false;
  game.progress.honedMastery = [...honedMastery(game), id];
  return true;
}

/**
 * What of the run deck does not outlast this expedition: `{ techniques, honed }`,
 * the copies beyond the chosen starting deck and the temporary hones.
 * For the report (systems/expedition.js), before a safe return's choice.
 */
export function deckLeftBehind(game) {
  const d = game.player.deck ?? emptyDeck();
  const kept = new Map(masteredTechniques(game).map((id) => [id, startingCopies(game, id)]));
  let techniques = 0;
  for (const id of d.techniques ?? []) {
    if (kept.get(id)) kept.set(id, kept.get(id) - 1);
    else techniques += 1;
  }
  const honed = (d.honed ?? []).filter((id) => !isHonedForGood(game, id)).length;
  return { techniques, honed };
}

/** Is technique `id` mastered? */
export const isMastered = (game, id) => (game.progress?.mastered ?? []).includes(id);

/** How many more techniques can be proven: the places neither a mastered technique (second nature takes none) nor a proven one holds. */
export const masteryLeft = (game) => Math.max(0, MASTERY.most - masteredTechniques(game).filter((id) => !secondNature(game).includes(id)).length - provenTechniques(game).length);

/** Would beating a guard grow mastery now: a place free to master one (the fight's own technique pick may give one), or a mastered one in the deck to rank up? */
export const canGrowMastery = (game, site = game.player.position) => masteryLeft(game) > 0 || rankable(game, tierIndexOf(game.world, site)).length > 0;

/**
 * May mastered (or proven) technique `id` be given up now? Changes nothing. Refusals:
 * `onExpedition` (only at the sanctuary, between expeditions), `notMastered`.
 */
export function checkForget(game, id) {
  if (game.expedition?.status === 'active') return { ok: false, reason: 'onExpedition' };
  if (!isMastered(game, id) && !isProven(game, id)) return { ok: false, reason: 'notMastered' };
  return { ok: true };
}

/**
 * Give up mastered technique `id` (see the header). Returns `{ ok: true,
 * event }` with a `masteryForgotten { technique, mastered, most }` event
 * (`mastered`: how many are left), or `{ ok: false, reason }` having changed
 * nothing. Not a turn: the caller saves.
 */
export function forgetMastery(game, id) {
  const v = checkForget(game, id);
  if (!v.ok) return v;
  game.progress.mastered = (game.progress.mastered ?? []).filter((x) => x !== id);
  if (Array.isArray(game.progress.proven)) game.progress.proven = game.progress.proven.filter((x) => x !== id);
  // Its copies, hone and rank go with it.
  if (game.progress.masteryCopies) delete game.progress.masteryCopies[id];
  if (Array.isArray(game.progress.honedMastery)) game.progress.honedMastery = game.progress.honedMastery.filter((x) => x !== id);
  if (Array.isArray(game.progress.secondNature)) game.progress.secondNature = game.progress.secondNature.filter((x) => x !== id);
  return { ok: true, event: { type: 'masteryForgotten', technique: id, mastered: game.progress.mastered.length, most: MASTERY.most } };
}

/**
 * The sanctuary's mastery list: `{ most, mastered: [{ id, copies, honed, check }] }` in the
 * order mastered (`honed`: it is honed for good; `check`: checkForget's answer).
 */
export function masteryView(game) {
  return {
    most: MASTERY.most, left: masteryLeft(game), disciplines: disciplinesOf(game),
    mastered: masteredTechniques(game).map((id) => ({ id, copies: startingCopies(game, id), honed: isHonedForGood(game, id), rank: masteryRank(game, id), max: maxRank(id), check: checkForget(game, id) })),
    // Proven against a guard and waiting for insight (`master`: checkMaster's answer; `cost`: what it takes).
    proven: provenTechniques(game).map((id) => ({ id, cost: masteryCost(id), master: checkMaster(game, id), check: checkForget(game, id) })),
  };
}

/** The techniques in the run deck that a guard's fall could prove now: each once, none mastered or proven already, none once the MASTERY.most places are taken. */
export const masterable = (game) => (masteryLeft(game) > 0
  ? [...new Set(game.player.deck?.techniques ?? [])].filter((id) => !isMastered(game, id) && !isProven(game, id))
  : []);

/** The region of the guarded site determines the highest rank it can award. */
export function masteryTier(game, scene = game.scene) {
  // A guard may stand across the border from its site. Older spoils only recorded the player hex.
  const site = scene?.guardId == null ? null : game.enemies.list.find((e) => e.id === scene.guardId)?.site;
  return tierIndexOf(game.world, site ?? game.player.position);
}

// Cards without a hone go straight to second nature, also a Deep Frontier reward.
export const rankTier = (game, id) => canHone(id) && !isHonedForGood(game, id) ? 1 : 2;
export const rankable = (game, tier = masteryTier(game)) => [...new Set(game.player.deck?.techniques ?? [])]
  .filter((id) => canRankUp(game, id) && tier >= rankTier(game, id));

const deckOf = (game) => {
  const d = game.player.deck;
  if (!d || typeof d !== 'object') game.player.deck = emptyDeck();
  return game.player.deck;
};

// ---------------------------------------------------------------- set aside

/** Cards currently set aside, in the order set aside (a copy). */
export const asideList = (game) => [...(game.player.deck?.aside ?? [])];

/** All cards in the run deck before `aside` is subtracted: gear minus cut, plus techniques. */
function rawDeckCards(player) {
  const cards = battleDeckFor(player.inventory);
  for (const [id, n] of Object.entries(player.deck?.cut ?? {})) {
    if (!cards[id]) continue;
    cards[id] = Math.max(0, cards[id] - n);
    if (cards[id] === 0) delete cards[id];
  }
  for (const id of player.deck?.techniques ?? []) cards[id] = (cards[id] ?? 0) + 1;
  return cards;
}

/**
 * Drop any set-aside entry that the deck no longer carries (e.g. after swapping gear or cutting a card).
 */
export function pruneAside(game) {
  const aside = game.player.deck?.aside;
  if (!aside?.length) return;
  const raw = rawDeckCards(game.player);
  const kept = [];
  const used = {};
  for (const id of aside) {
    const n = (used[id] ?? 0) + 1;
    if (n <= (raw[id] ?? 0)) {
      used[id] = n;
      kept.push(id);
    }
  }
  if (kept.length !== aside.length) {
    if (kept.length) game.player.deck.aside = kept;
    else delete game.player.deck.aside;
  }
}

/**
 * Where the player may change which cards are set aside: at a camp, an attuned
 * waystone, a fallen keep, a lair, the pass, or on sanctuary ground.
 * Returns `{ kind, name }` or `null` when on the open road.
 */
export function asidePlace(game) {
  if (game.interior) return null;
  const world = game.world;
  const here = game.player?.position;
  if (!world || !here) return null;
  // The Reach has none of the land's safe places: a secured dock stands for them.
  if (world.harbour && game.ship) return world.shipping?.safeDock?.(game) ?? null;
  const attuned = game.zoneProgress?.attuned ?? [];
  const keepers = keepersOf(game);
  const hexes = [here, ...DIRECTIONS.map((_, i) => hexNeighbor(here, i))];
  for (const h of hexes) {
    const poi = world.poiAt?.(h);
    if (!poi) continue;
    if (poi.type === 'camp') return { kind: 'camp', name: poi.name || 'Abandoned camp' };
    if (poi.type === 'waystone' && attuned.some((a) => hexEquals(a, poi))) return { kind: 'waystone', name: poi.name || 'Waystone' };
    if (poi.type === 'lair') return { kind: 'lair', name: poi.name || 'Lair' };
    if (poi.type === 'pass') return { kind: 'pass', name: poi.name || 'Pass' };
    if (poi.type === 'ruins' && keepers.some((k) => k.site.q === poi.q && k.site.r === poi.r)) {
      return { kind: 'keep', name: poi.name || 'Fallen keep' };
    }
  }
  if (world.sanctuary && hexDistance(here, world.sanctuary) < 2) return { kind: 'sanctuary', name: 'Sanctuary' };
  return null;
}

/** Away from any such place: which places to name. A captain of the Reach has docks, not camps. */
export const awayReason = (game) => (game.world?.harbour && game.ship ? 'notDocked' : 'notHere');

/**
 * May a relic be slotted or unslotted on an expedition? Only where the deck may be changed (`asidePlace`):
 * on the open road a relic could be put on for its gift and off again before its catch came due.
 * Refusals: those of `checkSlotRelic`, and `notHere` (in the Reach, `notDocked`).
 */
export function checkSlotRelicHere(game, index, relic, slotted) {
  const v = checkSlotRelic(game, index, relic, slotted);
  if (!v.ok && v.reason !== 'slotsFull') return v;
  return asidePlace(game) ? v : { ok: false, reason: awayReason(game) };
}

/**
 * May the player set `card` aside (`aside: true`) or bring it back (`aside: false`)?
 * Refusals: `badAction`, `notHere` (in the Reach, `notDocked`), `asideFull`, `minDeck`, `noCard`, `notAside`.
 */
export function checkSetAside(game, card, aside) {
  if (typeof card !== 'string' || !BATTLE_CARDS[card] || isChargedCard(card) || typeof aside !== 'boolean') {
    return { ok: false, reason: 'badAction' };
  }
  if (!asidePlace(game)) return { ok: false, reason: awayReason(game) };
  if (aside) {
    if (asideList(game).length >= ASIDE_MAX) return { ok: false, reason: 'asideFull' };
    if (deckSize(game) <= MIN_DECK) return { ok: false, reason: 'minDeck' };
    if (!((deckCards(game)[card] ?? 0) > 0)) return { ok: false, reason: 'noCard' };
  } else {
    if (!asideList(game).includes(card)) return { ok: false, reason: 'notAside' };
  }
  return { ok: true };
}

/** Set one copy of `card` aside or bring one back (validated). */
export function setAsideCard(game, card, aside) {
  const d = deckOf(game);
  if (aside) {
    (d.aside ??= []).push(card);
  } else if (d.aside) {
    const idx = d.aside.lastIndexOf(card);
    if (idx >= 0) d.aside.splice(idx, 1);
    if (d.aside.length === 0) delete d.aside;
  }
  return [{ type: 'cardSetAside', card, aside }];
}

/**
 * Build-tag counts for display: `[{ tag, active, total }]` sorted by active count descending.
 * Counts every card in the deck (gear + techniques) so the player sees what is in play now.
 */
export function activeDeckBuilds(game) {
  const raw = rawDeckCards(game.player);
  const active = deckCards(game);
  const all = {};
  const now = {};
  for (const [id, n] of Object.entries(raw)) {
    for (const t of cardTags(id)) all[t] = (all[t] ?? 0) + n;
  }
  for (const [id, n] of Object.entries(active)) {
    for (const t of cardTags(id)) now[t] = (now[t] ?? 0) + n;
  }
  return BUILD_TAGS.filter((t) => all[t] > 0)
    .map((tag) => ({ tag, active: now[tag] ?? 0, total: all[tag] }))
    .sort((a, b) => b.active - a.active || b.total - a.total || BUILD_TAGS.indexOf(a.tag) - BUILD_TAGS.indexOf(b.tag));
}

// ---------------------------------------------------------------- reading

/** The deck as counts, `{ cardId: n }` (the pouch's charged cards aside). */
export const deckCards = (game) => runCardsFor(game.player);

/** How many cards the deck holds. */
export const deckSize = (game) => Object.values(deckCards(game)).reduce((a, b) => a + b, 0);

/** Is card `id` honed this expedition? */
export const isHoned = (game, id) => (game.player.deck?.honed ?? []).includes(id);

/**
 * The deck for display, gear cards first, then techniques, each in data
 * order: `[{ id, count, honed, kind: 'gear' | 'technique', mastered, kept }]`
 * (`mastered`: its starting count can be chosen; `kept`: and honed).
 */
export function deckList(game) {
  const cards = deckCards(game);
  const order = [...GEAR_CARD_IDS, ...TECHNIQUE_IDS].filter((id) => cards[id] > 0);
  return order.map((id) => ({ id, count: cards[id], honed: isHoned(game, id), kind: isTechnique(id) ? 'technique' : 'gear', mastered: isMastered(game, id), kept: isHonedForGood(game, id), ...(isProven(game, id) ? { proven: true } : {}) }));
}

// ---------------------------------------------------------------- what is known

/** The techniques a new game knows (a copy). */
export const startingTechniques = () => [...TECHNIQUES_START];

/** The techniques that can turn up now, in the order learned. */
export const knownTechniques = (game) => game.progress?.techniques ?? startingTechniques();

/**
 * The techniques a place of distance tier `tierIndex` (0 inner, 1 mid,
 * 2 deep) could teach now: not yet known, tier ≤ tierIndex + 2 (so the
 * Inner Wilds teach tier 2, and anywhere beyond teaches everything), in
 * TECHNIQUE_IDS order.
 */
export function learnableTechniques(game, tierIndex) {
  const known = knownTechniques(game);
  return TECHNIQUE_IDS.filter((id) => !known.includes(id) && BATTLE_CARDS[id].tier <= tierIndex + 2);
}

/**
 * Learn a technique at a place of tier `tierIndex`, picked by hash `u32`
 * among those it could teach: a `techniqueLearned { technique, …where }`
 * event, or null when there is nothing left to learn there.
 */
/**
 * The techniques a fight in distance tier `tierIndex` can show for the
 * first time: those not yet known, of that tier or lower (the Inner Wilds
 * the first tier, the Deep Frontier all three). One is offered beside the
 * known ones after a fight won; taking it learns it for good.
 */
export function discoverable(game, tierIndex) {
  const known = knownTechniques(game);
  return TECHNIQUE_IDS.filter((id) => !known.includes(id) && BATTLE_CARDS[id].tier <= tierIndex + 1);
}

/**
 * **Short of the Deep Frontier an epic is earned** (2026-12-18). The top of the deck's power was arriving in the
 * mid lands by luck: from the Wake's step in a plain pick, from an elite's prize, from a dry run's pity, from a
 * place that teaches. Now, in the Inner and Mid Wilds:
 *  - a technique met for the first time is an **epic only as the prize of a lord, a keeper or a champion** (a
 *    pick whose `minRarity` is epic): never from a plain pick, an elite's or pity's rare prize, or a place that
 *    teaches;
 *  - **no legendary** is met for the first time at all (docs/GAME_DESIGN.md: they are the Deep Frontier's).
 * One already known is offered as before, wherever you are: it was earned once. The Deep Frontier is unchanged.
 */
const EARNED_FROM = RARITIES.indexOf('epic');
const rarityIndex = (id) => RARITIES.indexOf(BATTLE_CARDS[id].rarity);
/** May technique `id` be met for the first time in tier `tierIndex`, in a pick whose prize is `minRarity` or rarer (null: no prize)? */
export function mayMeet(id, tierIndex, minRarity = null) {
  if (tierIndex >= 2 || rarityIndex(id) < EARNED_FROM) return true;
  return BATTLE_CARDS[id].rarity === 'epic' && minRarity !== null && RARITIES.indexOf(minRarity) >= EARNED_FROM;
}

export function teachTechnique(game, tierIndex, u32, where = {}) {
  const options = learnableTechniques(game, tierIndex).filter((id) => mayMeet(id, tierIndex));
  if (!options.length) return null;
  const [id] = sampleByRarity(options, 1, () => u32, tierIndex);
  game.progress.techniques = [...knownTechniques(game), id];
  return { type: 'techniqueLearned', technique: id, ...where };
}

// ---------------------------------------------------------------- picks

/** The card ids in the deck that could be honed now. */
export const honeable = (game) => Object.keys(deckCards(game)).filter((id) => canHone(id) && !isHoned(game, id));

/**
 * The gear cards that could make way for a technique just taken (a **trade**,
 * systems/sites.js): each kind of gear card in the deck, in data order; none
 * once the deck is down to MIN_DECK.
 */
export const tradeable = (game) => (deckSize(game) > MIN_DECK ? GEAR_CARD_IDS.filter((id) => deckCards(game)[id] > 0) : []);

/** A land deck this big gains nothing from one more card: a sentry of the Reach then offers a swap, a hone or silver (systems/sites.js sentryPick). */
export const FULL_DECK = 18;

/** The card a swap takes out: the gear card there are most of, or with none left the plainest technique but `id`. Null with nothing to spare. */
export function spareCard(game, id) {
  const cards = deckCards(game);
  const most = (ids) => ids.sort((a, b) => cards[b] - cards[a])[0];
  const plain = (x) => RARITIES.indexOf(BATTLE_CARDS[x].rarity);
  return most(tradeable(game)) ?? Object.keys(cards).filter((x) => x !== id && isTechnique(x)).sort((a, b) => plain(a) - plain(b) || cards[b] - cards[a])[0] ?? null;
}

/** The card ids in the deck that could be cut now (none once the deck is down to MIN_DECK). */
export const cuttable = (game) => (deckSize(game) > MIN_DECK ? Object.keys(deckCards(game)) : []);

/**
 * How many builds the deck holds, `{ tag: n }`: for each build, how many of
 * this expedition's techniques belong to it (gear cards don't count: every
 * deck has them).
 */
export function deckBuilds(game) {
  const builds = {};
  for (const id of game.player.deck?.techniques ?? []) for (const t of cardTags(id)) builds[t] = (builds[t] ?? 0) + 1;
  return builds;
}

/**
 * How much a pick leans towards technique `id`, given the deck's `builds`:
 * for each build it shares, the techniques of that build held (two at most
 * count), LEAN_MOST in all. 0: nothing shared.
 */
export function buildLean(id, builds) {
  const shared = cardTags(id).reduce((n, t) => n + Math.min(2, builds[t] ?? 0), 0);
  return Math.min(LEAN_MOST, shared);
}

/** Up to `n` of `ids`, in an order seeded by `hash(i)` (a uint32 for draw i). */
function sample(ids, n, hash) {
  const left = [...ids];
  const out = [];
  for (let i = 0; i < n && left.length; i++) out.push(left.splice((hash(i) >>> 0) % left.length, 1)[0]);
  return out;
}

/**
 * Up to `n` of the cards `ids`, each drawn with the weight of its rarity
 * at distance tier `tierIndex` (data/battleCards.js rarityWeight), by
 * `hash(i)`; with `builds` (deckBuilds), leaning towards the deck's build
 * (buildLean). Function declaration: teachTechnique, above, draws with it.
 */
function sampleByRarity(ids, n, hash, tierIndex, builds = null) {
  const weight = (id) => rarityWeight(id, tierIndex) * (builds ? LEAN_BASE + buildLean(id, builds) : 1);
  const left = [...ids];
  const out = [];
  for (let i = 0; i < n && left.length; i++) {
    const total = left.reduce((sum, id) => sum + weight(id), 0);
    let at = 0;
    if (total > 0) {
      let roll = (hash(i) >>> 0) % total;
      while (roll >= weight(left[at])) { roll -= weight(left[at]); at += 1; }
    }
    out.push(left.splice(at, 1)[0]);
  }
  return out;
}

/**
 * The choices a deck pick of `pool` offers now, drawn by `hash(n)`; `extra`
 * more than the usual three (a Hollow Coin). Fewer, or none, when the deck
 * has less to offer. `minRarity` (a technique pick after an elite fell,
 * data/elites.js): the last technique offered is of that rarity or rarer,
 * one not yet known if the ground can teach one (learnableTechniques: a
 * tier further than a plain fight shows), else one already known.
 * `rarityStep` (a technique pick; data/expeditionTuning.js SPOILS): the pick
 * reads as that many distance tiers further out for how rare its techniques
 * are, and with any step the one not yet known may be of the next tier
 * (never an epic or a legendary short of the Deep Frontier: `mayMeet`).
 * @returns {Array<{ technique: string } | { hone: string } | { cut: string } | { master: string }>}
 */
export function drawDeckPick(game, pool, hash, extra = 0, tierIndex = pool === 'master' ? masteryTier(game) : 0, { minRarity = null, rarityStep = 0 } = {}) {
  const n = PICK + extra;
  const data = (ids) => ids.sort((a, b) => TECHNIQUE_IDS.concat(GEAR_CARD_IDS).indexOf(a) - TECHNIQUE_IDS.concat(GEAR_CARD_IDS).indexOf(b));
  switch (pool) {
    case 'technique': {
      // The last of them is one not yet known, if the ground here has one to show (systems/deck.js discoverable).
      const last = (i) => hash(i + 101);
      // Apply the cap before sampling, including an elite's guaranteed prize.
      const available = (id) => canTakeTechnique(game, id);
      const known = knownTechniques(game).filter(available);
      const builds = deckBuilds(game);
      // The Wake's step: rarer weights, and a look one tier further for the one not yet known.
      const lean = Math.min(2, tierIndex + Math.max(0, rarityStep));
      const further = rarityStep > 0 ? Math.min(2, tierIndex + 1) : tierIndex;
      const near = (id) => tierIndex >= 2 || BATTLE_CARDS[id].rarity !== 'legendary';
      let fresh = [];
      if (minRarity) {
        const atLeast = (id) => RARITIES.indexOf(BATTLE_CARDS[id].rarity) >= RARITIES.indexOf(minRarity);
        // (Short of the Deep Frontier only a lord's, keeper's or champion's prize is an epic: `mayMeet`.)
        const prize = learnableTechniques(game, tierIndex).filter((id) => available(id) && atLeast(id) && mayMeet(id, tierIndex, minRarity));
        fresh = sampleByRarity(prize.length ? prize : known.filter(atLeast), 1, last, lean, builds);
      }
      if (!fresh.length) fresh = sampleByRarity(discoverable(game, further).filter((id) => available(id) && (further === tierIndex || near(id)) && mayMeet(id, tierIndex)), 1, last, lean, builds);
      return [...sampleByRarity(known.filter((id) => !fresh.includes(id)), n - fresh.length, hash, lean, builds), ...fresh].map((id) => ({ technique: id }));
    }
    case 'hone': return sample(data(honeable(game)), n, hash).map((id) => ({ hone: id }));
    case 'cut': return sample(data(cuttable(game)), n, hash).map((id) => ({ cut: id }));
    case 'master': {
      // Techniques to prove, and one mastered to rank up when there is one (more of those when there are few to prove).
      const ranks = sample(data(rankable(game, tierIndex)), n, (i) => hash(i + 211));
      const fresh = sample(data(masterable(game)), n, hash);
      const take = Math.max(n - Math.min(1, ranks.length), n - ranks.length);
      const picked = fresh.slice(0, take);
      return [...picked, ...ranks.slice(0, n - picked.length)].map((id) => ({ master: id }));
    }
    default: throw new RangeError(`no deck pick ${pool}`);
  }
}

/** Which kind of deck choice `c` is (`technique`, `hone`, `cut`, `master`), or null. */
export function deckChoiceKind(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).length !== 1) return null;
  return DECK_POOLS.find((k) => k in c) ?? null;
}

/**
 * Take deck choice `c` (checked by the caller as a current choice): what
 * it did, `{ kind: 'technique' | 'hone' | 'cut' | 'master', card }`, with
 * `proven: true` when a mastery pick proved a technique (it waits at the
 * sanctuary for its insight), or `rank` when it ranked a mastered one up.
 */
export function takeDeckChoice(game, c) {
  const kind = deckChoiceKind(c);
  if (kind === 'technique' && !canTakeTechnique(game, c.technique)) throw new RangeError('takeDeckChoice: cannot add another copy of this technique');
  // Never let a stale choice spend another place or announce a second proof.
  if (kind === 'master' && deckChoiceProblem(c, game)) throw new RangeError('takeDeckChoice: cannot prove or rank up this technique');
  const d = deckOf(game);
  const id = c[kind];
  let learned = false;
  let proven = false;
  if (kind === 'technique') {
    d.techniques.push(id);
    // One met for the first time is learned for good.
    if (game.progress && !knownTechniques(game).includes(id)) {
      game.progress.techniques = [...knownTechniques(game), id];
      learned = true;
    }
  }
  else if (kind === 'hone') {
    // (This expedition's only, on a mastered technique too: keeping a hone is the sanctuary's to sell.)
    if (!d.honed.includes(id)) d.honed.push(id);
  }
  // Proven: it is in this deck already, and waits at the sanctuary to be mastered for insight (`masterProven`).
  // One already mastered is ranked up: to II (honed for good, and honed in this deck too), or to III (second nature).
  else if (kind === 'master') {
    if (game.progress && isMastered(game, id)) {
      if (canHone(id) && !isHonedForGood(game, id)) {
        keepHone(game, id);
        if (!d.honed.includes(id)) d.honed.push(id);
      } else if (!secondNature(game).includes(id)) game.progress.secondNature = [...secondNature(game), id];
      return { kind, card: id, rank: masteryRank(game, id) };
    }
    if (game.progress) game.progress.proven = [...provenTechniques(game), id];
    proven = true;
  }
  else if (kind === 'cut') {
    const at = d.techniques.indexOf(id);
    if (at >= 0) d.techniques.splice(at, 1);
    else d.cut[id] = (d.cut[id] ?? 0) + 1;
    pruneAside(game);
  } else if (kind !== 'technique') throw new Error('takeDeckChoice: not a deck choice');
  return { kind, card: id, ...(learned ? { learned: true } : {}), ...(proven ? { proven: true } : {}) };
}

/** Problem with one saved deck choice against the game, or null. */
export function deckChoiceProblem(c, game) {
  const kind = deckChoiceKind(c);
  if (!kind) return 'a pick choice is malformed';
  const id = c[kind];
  // An older save may be on a technique pick that is now at the cap. The
  // panel hides those choices and checkPick still blocks stale actions.
  if (kind === 'technique') return isTechnique(id) ? null : 'a pick offers an unknown technique';
  // Use the same two pools as the draw, including when a technique has several copies.
  if (kind === 'master') return isTechnique(id) && (masterable(game).includes(id) || rankable(game).includes(id)) ? null : 'a pick offers a technique that can’t be proven or ranked up';
  const cards = deckCards(game);
  if (!(cards[id] > 0)) return 'a pick names a card that is not in the deck';
  if (kind === 'hone' && (!canHone(id) || isHoned(game, id))) return 'a pick offers a card that can’t be honed';
  return null;
}

// ---------------------------------------------------------------- saves

/**
 * Problem with a saved run deck, or null. (The cut may name gear no longer
 * worn: it then cuts nothing, systems/battle.js runCardsFor.)
 */
export function deckProblem(deck) {
  if (!deck || typeof deck !== 'object' || Array.isArray(deck)) return 'the deck must be an object';
  const keys = Object.keys(deck).filter((k) => k !== 'aside').sort().join();
  if (keys !== 'cut,honed,techniques') return 'the deck must be { techniques, honed, cut }';
  if (!Array.isArray(deck.techniques) || deck.techniques.length > MAX_TECHNIQUES || deck.techniques.some((id) => !isTechnique(id))) return 'the deck holds unknown techniques';
  if (!Array.isArray(deck.honed) || deck.honed.some((id) => !canHone(id)) || new Set(deck.honed).size !== deck.honed.length) return 'the deck’s honed cards are impossible';
  if (!deck.cut || typeof deck.cut !== 'object' || Array.isArray(deck.cut)) return 'the deck’s cut cards must be an object';
  for (const [id, n] of Object.entries(deck.cut)) {
    if (!GEAR_CARD_IDS.includes(id) || !Number.isSafeInteger(n) || n < 1 || n > 20) return 'the deck’s cut cards are impossible';
  }
  if (deck.aside !== undefined) {
    if (!Array.isArray(deck.aside) || deck.aside.length > ASIDE_MAX || deck.aside.some((id) => typeof id !== 'string' || !BATTLE_CARDS[id] || isChargedCard(id))) {
      return 'the deck’s set-aside cards are impossible';
    }
  }
  return null;
}

/** Problem with a saved list of known techniques, or null: technique ids, each once, the starting ones among them. */
export function techniquesProblem(list) {
  if (!Array.isArray(list)) return 'known techniques must be a list';
  if (list.some((id) => !isTechnique(id)) || new Set(list).size !== list.length) return 'known techniques must be techniques, each once';
  if (TECHNIQUES_START.some((id) => !list.includes(id))) return 'the starting techniques must be known';
  return null;
}

/**
 * Problem with a saved list of mastered techniques, or null: techniques that are known (`known`), each once,
 * MASTERY.most at most. A save from before mastery has none.
 */
export function masteredProblem(list, known, second = []) {
  if (list === undefined) return null;
  const free = Array.isArray(second) ? second : [];
  // Second-nature techniques (rank III) take no place.
  if (!Array.isArray(list) || list.filter((id) => !free.includes(id)).length > MASTERY.most) return `mastered techniques must be a list of at most ${MASTERY.most}`;
  if (list.some((id) => !isTechnique(id) || !known.includes(id)) || new Set(list).size !== list.length) return 'mastered techniques must be known techniques, each once';
  return null;
}

/** Optional per-technique starting counts. Older saves use the default of one. */
export function masteryCopiesProblem(copies, mastered = []) {
  if (copies === undefined) return null;
  if (!copies || typeof copies !== 'object' || Array.isArray(copies)) return 'mastery copies must be an object';
  for (const [id, n] of Object.entries(copies)) {
    if (!mastered.includes(id) || !validCopies(n)) return `only mastered techniques may have 0–${MASTERY.maxCopies} starting copies`;
  }
  return null;
}

/** Problem with a saved list of proven techniques (optional: a save from before there were any has none), or null. */
export function provenProblem(list, known = [], mastered = []) {
  if (list === undefined) return null;
  if (Array.isArray(list) && list.length > MASTERY.most) return `proven techniques must be a list of at most ${MASTERY.most}`;
  if (!Array.isArray(list) || list.some((id) => !isTechnique(id) || !(known ?? []).includes(id) || (mastered ?? []).includes(id)) || new Set(list).size !== list.length) return 'proven techniques must be known ones not yet mastered, each once';
  return null;
}

export function honedMasteryProblem(list, mastered = []) {
  if (list === undefined) return null;
  if (!Array.isArray(list) || list.some((id) => !(mastered ?? []).includes(id) || !canHone(id)) || new Set(list).size !== list.length) return 'techniques honed for good must be mastered ones, each once';
  return null;
}

/** Problem with a saved list of second-nature techniques (rank III), or null: mastered ones, each once. A save from before has none. */
export function secondNatureProblem(list, mastered = []) {
  if (list === undefined) return null;
  if (!Array.isArray(list) || list.some((id) => !(mastered ?? []).includes(id)) || new Set(list).size !== list.length) return 'second-nature techniques must be mastered ones, each once';
  return null;
}

/** The name of card `id` as the deck shows it ("Slash+", when honed). */
export const cardNameIn = (game, id) => `${battleCardDef(id)?.name ?? id}${isHoned(game, id) ? '+' : ''}`;
