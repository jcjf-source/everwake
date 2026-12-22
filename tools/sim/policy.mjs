/**
 * The simulated player's choices (G15): where to go, when to turn for home,
 * when to head home, how to fight, and what to buy and craft between
 * expeditions. Every choice is made from the game's own state and readouts
 * (homeEstimate, battle.options, craftView, upgradeView), and
 * every action goes through the real turn pipeline, so the sim plays the
 * game as it is. Deterministic: no randomness of its own.
 */
import { insideLayout, chambersOf, collapseOf, isWalkedInto } from '../../src/systems/interior.js';
import { checkWinch, mechanismsOf } from '../../src/systems/mechanisms.js';
import { ringsOf } from '../../src/systems/collapse.js';
import { findPath } from '../../src/world/pathfinding.js';
import { DIRECTIONS, hexDistance, hexEquals, hexKey, hexNeighbor, hexesInRange } from '../../src/world/hex.js';
import { TERRAIN } from '../../src/data/terrain.js';
import { WAKE_BANDS, MASTERY } from '../../src/data/expeditionTuning.js';
import { battleCardDef, cardTags, GEAR_CARD_IDS, RARITIES } from '../../src/data/battleCards.js';
import { ENEMY_TYPES } from '../../src/data/enemies.js';
import { ITEMS, SLOTS, itemDef, slotOf, baseOf } from '../../src/data/items.js';
import { planRoute } from '../../src/systems/movement.js';
import { homeEstimate, routeEstimate, planningCost, stepWake, stepContext, bandIndexOf } from '../../src/systems/wake.js';
import { anomalyAvoidCost, wakingOf } from '../../src/systems/anomalies.js';
import { recoverOptions, remainsOf, leadsOf, searchOptions } from '../../src/systems/leads.js';
import { LEAD } from '../../src/data/leads.js';
import { bearingOf } from '../../src/ui/bearings.js';
import { attunedOf, isAttuned, secureOptions } from '../../src/systems/waystones.js';
import { groundOf } from '../../src/systems/tools.js';
import { gatherOptions } from '../../src/systems/gathering.js';
import { interactOptions } from '../../src/systems/pois.js';
import { attackOptions, inSanctuaryWard, shiesFrom } from '../../src/systems/enemies.js';
import { threatOf, THREATS } from '../../src/systems/threat.js';
import { isSealedAt, keepersOf, sealsOf, wardenHealth } from '../../src/systems/keepers.js';
import { isPassOpen, relicSlotsOf } from '../../src/systems/relics.js';
import { heartsOf, setHeart } from '../../src/systems/hearts.js';
import { POI_TYPES } from '../../src/data/pois.js';
import { roomFor, countOf } from '../../src/systems/inventory.js';
import { fromBattleAction } from '../../src/systems/battleFlow.js';
import { playerStats } from '../../src/systems/combat.js';
import { craft, craftView } from '../../src/systems/crafting.js';
import { buyUpgrade, upgradeView } from '../../src/systems/progression.js';
import { doResearch, needsOf, researchView, study } from '../../src/systems/research.js';
import { PROJECT_IDS } from '../../src/data/research.js';
import { isMastered, masteryLeft, masteryRank, disciplinesOf, masteryView, masterProven, returnOffer, setMasteryCopies, asidePlace, asideList, checkSetAside, deckCards, deckSize, ASIDE_MAX, MIN_DECK } from '../../src/systems/deck.js';
import { spareOffer } from '../../src/systems/pouch.js';
import { checkRequisition, buyRequisition, equipAtSanctuary, slotRelicAtSanctuary, checkSalvage, salvageAtSanctuary, checkTemper, temperAtSanctuary } from '../../src/systems/sanctuaryPrep.js';
export { masteryRank, disciplinesOf };
import { tierIndexOf } from '../../src/world/tiers.js';
import { sceneEvent, scenePick } from '../../src/systems/sites.js';
import { isTriedDoor, doorChoices, inscriptionsOf, watchwordOf, knowsGlyph } from '../../src/systems/script.js';
import { checkCamp, campWakeOf } from '../../src/systems/camp.js';
import { carriedHeart, liftRankOf } from '../../src/systems/heartfall.js';
import { optionsOf, eventContextOf } from '../../src/systems/events.js';
import { wakestormOf } from '../../src/systems/wakestorm.js';
import { readerChoice } from './battleBots.mjs';
import { WILDSONGS } from '../../src/data/wildsongs.js';
import { answered, checkSong, songRanks, voices } from '../../src/systems/wildsongs.js';
import { activeWonder, heard, wonderGift } from '../../src/systems/wonders.js';
// The puzzles are played by the answer the tests use (tests/helpers/wonders.js): the bots never get one wrong,
// so they answer faster than a player who has to work each out.
import { nextWonderAction } from '../../tests/helpers/wonders.js';

/**
 * The strategies (W06: the Wake in place of G15's stamina and nights; W14
 * tunes them against docs/EXPLORATION_REWORK.md §14):
 *  - `turnAt`: head home once the Wake on reaching home (the Home
 *    estimate's `wakeAfter`) would be this or more;
 *  - `homeHealth`: head home below this share of health;
 *  - `harmShare`: past Breaking, head home once the way home would cost
 *    this share of the health left;
 *  - `rush`: frontier targets are scored by distance from home, and the
 *    Wake rule only applies once the Deep Frontier has been reached;
 *  - `holdHealth`: a known waystone nearer than the sanctuary is taken as
 *    the way home (its hold fought) only at this share of health or more,
 *    and when it is reached below Surging (`exitPlan`);
 *  - `leaveAt`: a site met with the Wake this far below `turnAt` (or less)
 *    is left be when it holds nothing the Workshop wants (sceneChoice).
 *  - `dare`: the hardest reading (systems/threat.js) of the Stair-warden
 *    it will go down the stair to (`campaignGoal`);
 *  - `keeper`: the build it wants before it sets out for a keeper of the
 *    stair's seals: this much maximum health and this many techniques
 *    mastered. Not the threat word: that reads every keeper as beyond
 *    nearly any build (it counts plain strikes, and a keeper is made to
 *    shrug those off), though the battle lab's built deck beats all three.
 *  - `build` (the build bots only): a build tag (data/battleCards.js BUILD_TAGS)
 *    it commits to. Cards that carry it come before any rarity in every pick;
 *    it masters and hones those first, starts with more copies of them, and
 *    leaves its other masteries out of the starting deck (0 copies) once two
 *    on-build ones are mastered. Off-build cards are cut before anything else
 *    but starter gear. `bleeder` and `caster` take greedy's risks, so they read
 *    against greedy. They are not in the default run: name them with --strategy.
 *  - `favour`, `favourFocus`, `weapon` (the drainer): cards it puts before even
 *    its build (the `favour` ids, and with `favourFocus` any card that gives
 *    Focus), and gear it wears first (the `weapon` base, and pieces that bring a
 *    favoured card or start a fight with Focus). `drainer` is a spell build
 *    around Siphon, Hollow Out and Focus, with the Ash staff.
 * Every strategy sets out from the attuned waystone farthest from the
 * sanctuary, as a player would once they have one, or from the one nearest
 * what it has set out for (`setOutFrom`).
 */
// ---------------------------------------------------------------- Wildsongs

/** How far off (in hexes) a wonder it has heard is worth walking to, and the share of health it wants first. */
const WONDER_REACH = 15;
const WONDER_HEALTH = 0.7;
/** Walked away from (as a player gives up): a puzzle still open after this many of its own actions, or below this share of health. */
const WONDER_ACTIONS = 60;
const WONDER_GIVE_UP = 0.5;
/** A wonder is worth its walk while it still teaches (rank under II) or still leaves a piece (systems/wonders.js wonderGift). */
export const wonderWorth = (game, w) => !answered(game, w.id) && ((songRanks(game)[w.country] ?? 0) < 2 || !!wonderGift(game, w.country));

/** The costs a piece the land made carries (data/items/landmade.js): counted against it when gear is weighed. */
const COST_RULES = Object.freeze(['slowStart', 'blockLess', 'enemyDamage', 'startBleed', 'loudMore', 'drawLess']);

/**
 * A song to sing now, before `action`, or null. Fight songs (Starfire, then Graveguard) are kept for a fight it is
 * about to start or that is coming for it, read above "beneath you"; the road songs only with a voice to spare
 * beyond one kept for a fight: Hartstride on a long way home, Reedveil with a beast hunting it while hurt or on the
 * way home, Nightbloom when nothing near is left to find. Snowprint is not sung: the bots have no use for a return point.
 */
export function songChoice(game, action, { mode, pathLength = 0 } = {}) {
  if (game.interior || game.battle || game.scene || game.expedition?.wonder) return null;
  const ranks = songRanks(game);
  if (!Object.keys(ranks).length || voices(game, ranks).left <= 0) return null;
  const can = (country) => checkSong(game, { country, recall: false }).ok;
  const sing = (country) => ({ type: 'sing', country, recall: false });
  const s = game.expedition.songs ?? {};
  const here = game.player.position;
  const fightSongs = ['ashlands', 'barrowdowns'].filter((c) => ranks[c]);
  // A fight ahead: a held site it is about to open, or a beast hunting it close by, either read above "beneath you".
  const guard = action?.type === 'interact' ? interactOptions(game).find((o) => hexEquals(o.at, action.at))?.guard : null;
  const hunter = game.enemies.list.find((e) => e.health > 0 && e.mode === 'hunting' && hexDistance(e.position, here) <= 2 && threatOf(game, e) !== 'beneath');
  const fightAhead = (guard && guard.threat !== 'beneath') || !!hunter;
  if (fightAhead && !s.guard && !s.star) {
    const song = fightSongs.find(can);
    if (song) return sing(song);
  }
  const spare = voices(game, ranks).left - (fightSongs.length ? 1 : 0);
  if (spare <= 0) return null;
  if (mode === 'home' && pathLength >= 8 && ranks.emberwood && can('emberwood')) return sing('emberwood');
  const stalker = game.enemies.list.find((e) => e.health > 0 && e.mode === 'hunting' && e.type !== 'hound' && !e.site && hexDistance(e.position, here) <= 4);
  if (stalker && (mode === 'home' || game.player.health < 0.7 * game.player.maxHealth) && ranks.drownmoor && can('drownmoor')) return sing('drownmoor');
  if (mode === 'explore' && pathLength > 10 && ranks.gloamwood && can('gloamwood')) return sing('gloamwood');
  return null;
}

/** The share of health at which an explorer sets on a wary beast beside it (the `attack` action). */
const WARY_HEALTH = 0.7;
/** How far off (in hexes) a wary beast in sight is worth walking up to. */
const WARY_REACH = 3;

/** The strategies a run plays when none are named: the build bots are opt-in. */
export const BASE_STRATEGIES = Object.freeze(['cautious', 'greedy', 'rusher']);

/** Does card `id` carry build tag `build`? (False without a build.) */
export const onBuild = (build, id) => !!build && cardTags(id).includes(build);

/** Is card `id` one a build bot's `plan` (a strategy) puts first: its `favour` ids, or with `favourFocus` any card that gives Focus? */
export const favoured = (plan, id) => !!plan && (!!plan.favour?.includes(id) || (!!plan.favourFocus && !!battleCardDef(id)?.focus));

/** A card's standing in a build bot's `plan`: 2 favoured, 1 on its build, 0 neither (always 0 without a build). */
const planRank = (plan, id) => (!plan?.build ? 0 : favoured(plan, id) ? 2 : onBuild(plan.build, id) ? 1 : 0);

export const STRATEGIES = Object.freeze({
  cautious: Object.freeze({ id: 'cautious', style: 'defender', turnAt: 60, homeHealth: 0.5, harmShare: 0.2, rush: false, holdHealth: 0.8, leaveAt: 10, dare: 'fair', keeper: Object.freeze({ health: 40, mastered: 6 }) }),
  greedy: Object.freeze({ id: 'greedy', style: 'neutral', turnAt: 100, homeHealth: 0.3, harmShare: 0.5, rush: false, holdHealth: 0.6, leaveAt: 15, dare: 'dangerous', keeper: Object.freeze({ health: 36, mastered: 4 }) }),
  rusher: Object.freeze({ id: 'rusher', style: 'attacker', turnAt: 110, homeHealth: 0.3, harmShare: 0.5, rush: true, holdHealth: 0.5, leaveAt: 15, dare: 'dangerous', keeper: Object.freeze({ health: 32, mastered: 3 }) }),
  bleeder: Object.freeze({ id: 'bleeder', style: 'neutral', turnAt: 100, homeHealth: 0.3, harmShare: 0.5, rush: false, holdHealth: 0.6, leaveAt: 15, dare: 'dangerous', keeper: Object.freeze({ health: 36, mastered: 4 }), build: 'bleed' }),
  caster: Object.freeze({ id: 'caster', style: 'neutral', turnAt: 100, homeHealth: 0.3, harmShare: 0.5, rush: false, holdHealth: 0.6, leaveAt: 15, dare: 'dangerous', keeper: Object.freeze({ health: 36, mastered: 4 }), build: 'spell' }),
  drainer: Object.freeze({ id: 'drainer', style: 'neutral', turnAt: 100, homeHealth: 0.3, harmShare: 0.5, rush: false, holdHealth: 0.6, leaveAt: 15, dare: 'dangerous', keeper: Object.freeze({ health: 36, mastered: 4 }), build: 'spell', favour: Object.freeze(['siphon', 'hollowOut']), favourFocus: true, weapon: 'ashStaff' }),
});

const ruleScore = (rules) => Object.entries(rules ?? {}).reduce((a, [k, n]) => a + (COST_RULES.includes(k) ? -n : n), 0);

/** Rough worth of a gear piece: attack and defense counted twice, rule points once (landmade costs counted against, active verses half-weighted). */
const gearWorth = (id, game = null, plan = null) => {
  const d = itemDef(id);
  if (!d) return -1;
  let score = 2 * (d.attack ?? 0) + 2 * (d.defense ?? 0) + ruleScore(d.rules);
  // A plan's weapon comes first; then pieces that bring a favoured card, or start a fight with Focus for a Focus plan.
  if (plan?.weapon && baseOf(id) === plan.weapon) score += 20;
  if (plan?.build) for (const [card, n] of Object.entries(d.battleCards ?? {})) if (favoured(plan, card)) score += 2 * n;
  if (plan?.favourFocus) score += 2 * (d.rules?.startFocus ?? 0);
  if (game && d.verse) {
    const rank = songRanks(game)[d.verse.song] ?? 0;
    if (rank > 0) score += 0.5 * ruleScore(d.verse.ranks[rank - 1]);
  }
  return score;
};

/** Score a pouch card `{ id, charges }` for full-pouch swap decisions. */
const pouchCardWorth = (c) => ((battleCardDef(c.id)?.tier ?? 1) * 2 + (PACK.includes(c.id) ? 2 : 0)) * c.charges;

/**
 * When a charged card waits for room in a full pouch (`spareOffer`), swap it in for the weakest carried card
 * if it scores higher, otherwise leave it cleanly.
 */
export function spareChoice(game) {
  const spare = spareOffer(game);
  if (!spare) return null;
  const pouch = game.player.pouch ?? [];
  if (!pouch.length) return { type: 'swapCard', index: null, card: spare.id };
  let worst = 0;
  for (let i = 1; i < pouch.length; i++) {
    if (pouchCardWorth(pouch[i]) < pouchCardWorth(pouch[worst])) worst = i;
  }
  if (pouchCardWorth(spare) > pouchCardWorth(pouch[worst])) {
    return { type: 'swapCard', index: worst, card: spare.id, out: pouch[worst].id };
  }
  return { type: 'swapCard', index: null, card: spare.id };
}

/**
 * At a place that allows setting cards aside (camp, attuned waystone, fallen keep, lair, pass, sanctuary),
 * set aside up to ASIDE_MAX starter/gear cards to thin the deck toward stronger cards (down to MIN_DECK).
 */
export function setAsideChoice(game) {
  if (!asidePlace(game) || asideList(game).length >= ASIDE_MAX || deckSize(game) <= MIN_DECK) return null;
  const cards = deckCards(game);
  const techCount = game.player.deck?.techniques?.length ?? 0;
  // Thin duplicate starter slash/brace first; with techniques in the deck, thin remaining slash/brace and then other gear cards.
  const candidates = [
    ...CUT_FIRST.filter((id) => (cards[id] ?? 0) > 1),
    ...(techCount >= 2 ? CUT_FIRST.filter((id) => (cards[id] ?? 0) === 1) : []),
    ...(techCount >= 4 ? GEAR_CARD_IDS.filter((id) => !CUT_FIRST.includes(id) && (cards[id] ?? 0) > 0) : []),
  ];
  for (const card of candidates) {
    if (checkSetAside(game, card, true).ok) return { type: 'setAside', card, aside: true };
  }
  return null;
}

/**
 * Pick up to `limit` distinct unmastered techniques to carry into the next expedition after a safe return
 * (`returnOffer`), rarest first with discipline synergy tie-breaking.
 */
export function returnCarry(game, plan = null) {
  const { choices, limit } = returnOffer(game);
  if (!limit) return [];
  const pool = [...choices];
  const out = [];
  while (out.length < limit && pool.length) {
    const idx = bestCardPick(game, pool.map((_, i) => i), (i) => pool[i], plan);
    out.push(pool.splice(idx, 1)[0]);
  }
  return out;
}

/** Relic slotting priority in `prepare()`: strongest combat/exploration upsides first. */
const RELIC_RANK = Object.freeze([
  'wardensSeal', 'coalHeart', 'crowFeather', 'standingStone', 'ironSeed', 'twinFang',
  'stillHourglass', 'windVane', 'hollowCoin', 'weepingStone', 'thornknot',
  'whettedShard', 'hushBell', 'redThread', 'cinderGlass', 'emberTooth', 'glassMoth',
]);

/** Heart preference when breaking rank ties in `prepare()`. */
const HEART_PREF = Object.freeze(['drift', 'mirefog', 'stillwater', 'hollowLight']);

/** The healing items in `inventory`, biggest heal first. */
const healingItems = (inventory) => Object.keys(ITEMS)
  .filter((id) => ITEMS[id].kind === 'consumable' && ITEMS[id].heal > 0 && countOf(inventory, id) > 0)
  .sort((a, b) => ITEMS[b].heal - ITEMS[a].heal || a.localeCompare(b));

/** Materials worth gathering up to this many (for crafting, and food for the road; food's cap is 6). */
const WANT = Object.freeze({ food: 6, herbs: 6, wood: 5, stone: 5 });
/** Upgrades the sim buys, cheapest next level first among these (ties in this order): every upgrade there is. */
const BUY = Object.freeze(['survivor', 'pathfinder', 'bandolier', 'scavenger', 'wayfarer', 'cartographer']);
/**
 * The pouch's better cards a bot packs for the fight it means to pick (a keeper or the stair: campaignGoal), one of
 * each in this order while there is room and insight (systems/sanctuaryPrep.js REQUISITIONS).
 */
export const PACK = Object.freeze(['keenOil', 'sleepDust', 'wardStone']);
/** What one supplies requisition gives (systems/sanctuaryPrep.js), and how many the bot buys at most a visit (a nudge to research, not where the insight goes). */
const SUPPLIES = Object.freeze({ wood: 3, stone: 3, herbs: 2 });
const SUPPLIES_MOST = 2;

// ---------------------------------------------------------------- the map

/** A small binary heap keyed by `cost`. */
function heap() {
  const a = [];
  return {
    get size() { return a.length; },
    push(x) {
      a.push(x);
      let i = a.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (a[p].cost <= a[i].cost) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
    },
    pop() {
      const top = a[0];
      const last = a.pop();
      if (a.length) {
        a[0] = last;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1; const r = l + 1; let m = i;
          if (l < a.length && a[l].cost < a[m].cost) m = l;
          if (r < a.length && a[r].cost < a[m].cost) m = r;
          if (m === i) break;
          [a[m], a[i]] = [a[i], a[m]]; i = m;
        }
      }
      return top;
    },
  };
}

/**
 * An enemy the player can see at `h`: the game routes around enemies in sight only
 * (src/main.js `enemyInfo`), so the bots must not dodge ones the fog hides.
 */
const seenEnemyAt = (game, h) => (game.memory.isVisible(h) ? game.enemies.at(h) : null);

/**
 * Sites the explorer never opens on its way: an attuned waystone (its hold, won, ends the
 * expedition; a player keeps it for when they mean to leave) and the pass, unless the
 * stair is what it set out for (`goal`: campaignGoal). Neither is ever spent, so they would pull it forever.
 * A waystone not yet attuned is touched on the way, as any site is: that attunes it,
 * and the expedition goes on.
 */
/**
 * The door-choice index (0..3) that the player's own journal uniquely identifies for the warden door at `h`,
 * or null if the ring's inscription hasn't been copied or more than one choice still fits the known glyphs.
 */
export function doorAnswer(game, h) {
  if (!h || !game.world) return null;
  const { ring, choices } = doorChoices(game, h);
  if (!inscriptionsOf(game).some((x) => x.ring === ring)) return null;
  const word = watchwordOf(game, ring);
  const matching = [];
  for (let i = 0; i < choices.length; i++) {
    const c = choices[i];
    let ok = true;
    for (let j = 0; j < word.length; j++) {
      if (knowsGlyph(game, word[j]) && c[j] !== word[j]) { ok = false; break; }
    }
    if (ok) matching.push(i);
  }
  return matching.length === 1 ? matching[0] : null;
}

const skippedSite = (game, h, goal = null) => {
  const type = game.world.poiAt?.(h)?.type;
  // Heartfall: a field's heart is not spent by looking at it (only by lifting its Heart), so it is looked at once
  // an expedition (`tally.heartsOpened`, systems/pois.js) and then left.
  if (type === 'anomaly') return !!game.expedition?.tally?.heartsOpened?.includes(`${h.q},${h.r}`);
  // A warden door left be stays unspent (systems/sites.js); once tried it is left until the journal can solve it.
  if (isTriedDoor(game, h) && doorAnswer(game, h) === null) return true;
  if (type === 'pass') return !(goal?.kind === 'stair' && !isPassOpen(game) && dares(goal.strategy, wardenThreat(game)));
  return type === 'waystone' && isAttuned(game, h);
};

// Reusable flat buffers for `costsFrom` (avoids per-call Map/string/object allocations).
let cfSpan = 0;
let cfGen = 0;
let cfStamp = null;
let cfCost = null;
let cfOrder = null;
let cfStepStamp = null;
let cfStep = null;
let cfHeapIdx = new Int32Array(256);
let cfHeapCost = new Float64Array(256);

/** Wake-cheapest costs (in Wake units) from the player to every reachable known hex (seen enemies' hexes avoided). */
function costsFrom(game) {
  const { world, memory } = game;
  const radius = world.radius;
  const span = 2 * radius + 1;
  if (span !== cfSpan) {
    cfSpan = span;
    cfGen = 0;
    const size = span * span;
    cfStamp = new Uint32Array(size);
    cfCost = new Float64Array(size);
    cfOrder = new Int32Array(size);
    cfStepStamp = new Uint32Array(size);
    cfStep = new Float64Array(size);
  }
  const gen = ++cfGen;
  if (gen === 0) { cfStamp.fill(0); cfStepStamp.fill(0); cfGen = 1; }
  const idxOf = (q, r) => (r + radius) * span + (q + radius);

  // Precompute visible living enemy hex indices once instead of calling `seenEnemyAt` on every edge.
  let seenEnemies = null;
  for (const e of game.enemies.list) {
    if (e.health > 0 && memory.isVisible(e.position)) {
      if (!seenEnemies) seenEnemies = new Set();
      seenEnemies.add(idxOf(e.position.q, e.position.r));
    }
  }

  const ctx = stepContext(game); // W13: tools and the Ward Charm
  const start = game.player.position;
  const sIdx = idxOf(start.q, start.r);
  cfStamp[sIdx] = cfGen;
  cfCost[sIdx] = 0;
  cfOrder[sIdx] = 0;
  let nextOrder = 1;

  // Flat typed-array binary min-heap keyed by cost (zero object allocations).
  let heapSize = 0;
  const heapPush = (idx, cost) => {
    if (heapSize >= cfHeapIdx.length) {
      const nextIdx = new Int32Array(cfHeapIdx.length * 2);
      const nextCost = new Float64Array(cfHeapCost.length * 2);
      nextIdx.set(cfHeapIdx);
      nextCost.set(cfHeapCost);
      cfHeapIdx = nextIdx;
      cfHeapCost = nextCost;
    }
    let i = heapSize++;
    cfHeapIdx[i] = idx;
    cfHeapCost[i] = cost;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (cfHeapCost[p] <= cost) break;
      cfHeapIdx[i] = cfHeapIdx[p];
      cfHeapCost[i] = cfHeapCost[p];
      i = p;
    }
    cfHeapIdx[i] = idx;
    cfHeapCost[i] = cost;
  };

  const frontiers = [];
  heapPush(sIdx, 0);
  const probe = { q: 0, r: 0 };
  while (heapSize > 0) {
    const idx = cfHeapIdx[0];
    const cost = cfHeapCost[0];
    heapSize -= 1;
    if (heapSize > 0) {
      const lastIdx = cfHeapIdx[heapSize];
      const lastCost = cfHeapCost[heapSize];
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        let mCost = lastCost;
        if (l < heapSize && cfHeapCost[l] < mCost) { m = l; mCost = cfHeapCost[l]; }
        if (r < heapSize && cfHeapCost[r] < mCost) { m = r; mCost = cfHeapCost[r]; }
        if (m === i) break;
        cfHeapIdx[i] = cfHeapIdx[m];
        cfHeapCost[i] = cfHeapCost[m];
        i = m;
      }
      cfHeapIdx[i] = lastIdx;
      cfHeapCost[i] = lastCost;
    }
    if (cfCost[idx] < cost) continue;
    const cr = Math.floor(idx / span) - radius;
    const cq = (idx % span) - radius;
    let frontier = false;
    for (let i = 0; i < 6; i++) {
      const d = DIRECTIONS[i];
      const nq = cq + d.q;
      const nr = cr + d.r;
      probe.q = nq;
      probe.r = nr;
      if (!memory.isKnown(probe)) {
        if (!frontier && world.has(probe)) frontier = true;
        continue;
      }
      const nIdx = idxOf(nq, nr);
      if (seenEnemies && seenEnemies.has(nIdx)) continue;
      let step;
      if (cfStepStamp[nIdx] === cfGen) {
        step = cfStep[nIdx];
      } else {
        const raw = stepWake(ctx, probe);
        step = Number.isFinite(raw) ? Math.max(raw, 0.5) : -1;
        cfStep[nIdx] = step;
        cfStepStamp[nIdx] = cfGen;
      }
      if (step < 0) continue;
      const c = cost + step;
      if (cfStamp[nIdx] !== cfGen) {
        cfStamp[nIdx] = cfGen;
        cfCost[nIdx] = c;
        cfOrder[nIdx] = nextOrder++;
        heapPush(nIdx, c);
      } else if (cfCost[nIdx] > c) {
        cfCost[nIdx] = c;
        heapPush(nIdx, c);
      }
    }
    if (frontier && cost > 0) frontiers.push({ q: cq, r: cr, cost, order: cfOrder[idx] });
  }
  const get = (h) => {
    const i = idxOf(h.q, h.r);
    if (i < 0 || i >= cfStamp.length || cfStamp[i] !== cfGen) return null;
    return { h: { q: h.q, r: h.r }, cost: cfCost[i], order: cfOrder[i] };
  };
  return { get, frontiers, idxOf, gen: cfGen };
}

/**
 * How many of `resource` the next Workshop project could use: the most any
 * unfinished project's next level asks for, among those whose other needs
 * (lore read, research done, relics known) are already met.
 */
const researchWant = (game, resource, wants = researchWants(game)) => wants.get(resource) ?? 0;

/**
 * Every resource a project could use, with how many (`researchWant`). Asking the Workshop is the dearest
 * thing the explorer does, so one answer serves a whole choice of target (`pickTarget`).
 */
function researchWants(game) {
  const most = new Map();
  for (const id of PROJECT_IDS) {
    const needs = needsOf(game, id);
    if (!needs || needs.some((n) => n.kind !== 'item' && n.have < n.need)) continue;
    for (const n of needs) if (n.kind === 'item') most.set(n.id, Math.max(most.get(n.id) ?? 0, n.need));
  }
  return most;
}

/** Worth gathering: under what the bot wants (for crafting, the road, or the next project), and (data/items.js `carry`) room for it in the pack. */
const wanted = (game, resource, wants) => countOf(game.player.inventory, resource) < Math.max(WANT[resource] ?? 0, researchWant(game, resource, wants))
  && roomFor(game.player.inventory, resource) > 0;

// ---------------------------------------------------------------- the campaign

/** Would `strategy` set out for a fight that reads `threat`? */
const dares = (strategy, threat) => !!strategy?.dare && THREATS.indexOf(threat) <= THREATS.indexOf(strategy.dare);

/** How the pass's guardian reads now (systems/threat.js), with the health the seals broken leave it (systems/keepers.js). */
export function wardenThreat(game) {
  const type = POI_TYPES.pass?.guardian;
  const def = ENEMY_TYPES[type];
  if (!def) return 'beyond';
  return threatOf(game, { type, health: wardenHealth(game, def.health), maxHealth: def.health, elite: [] });
}

/** How strong the wanderer is, as one number: what a keeper that beat it is measured against before it is tried again. */
export const strengthOf = (game) => {
  const { attack, defense } = playerStats(game.player);
  return game.player.maxHealth + 2 * (attack + defense) + 2 * (game.progress.mastered ?? []).length;
};

/**
 * What an expedition sets out for, beyond exploring: the game's own goal (docs/THE_CENTRE.md).
 *  - With the seals the stair needs broken: the stair, when its warden reads within the strategy's `dare`.
 *  - Else (or while the warden reads too hard, for the spare seal that weakens it): the nearest keep still
 *    held, one on open ground before one in sealed ground (systems/keepers.js), once the build is what the strategy wants for a keeper (`keeper`). A keeper that beat it or
 *    drove it off (`lost`: `{ type: strengthOf then }`, kept by the run) is left until it is stronger.
 *    The bot builds no deck against a keeper's weakness, so its fights are a deck met as it happens to be.
 * `{ kind: 'stair' | 'keep', at, enemy, strategy }`, or null: nothing it is ready for, the stair is open,
 * or the world has no pass. It is asked once, as the expedition sets out (in full health).
 */
export function campaignGoal(game, strategy, from = game.player.position, lost = {}) {
  const stair = game.world.pass?.at ?? game.world.pass;
  if (!strategy?.dare || !stair || isPassOpen(game)) return null;
  const seals = sealsOf(game);
  if (seals.won >= seals.needed && dares(strategy, wardenThreat(game))) {
    return { kind: 'stair', at: { q: stair.q, r: stair.r }, enemy: POI_TYPES.pass.guardian, strategy };
  }
  const ready = game.player.maxHealth >= strategy.keeper.health && (game.progress.mastered ?? []).length >= strategy.keeper.mastered;
  if (!ready) return null;
  const strength = strengthOf(game);
  // (A keep on open ground before one in sealed ground: systems/keepers.js.)
  const sealed = (e) => (isSealedAt(game, e.site) ? 1 : 0);
  const keep = keepersOf(game).filter((e) => e.health > 0 && !(lost[e.type] >= strength))
    .sort((a, b) => sealed(a) - sealed(b) || hexDistance(a.site, from) - hexDistance(b.site, from) || (a.type < b.type ? -1 : 1))[0];
  return keep ? { kind: 'keep', at: { q: keep.site.q, r: keep.site.r }, enemy: keep.type, strategy } : null;
}

/**
 * The next exploration target: the nearest remains it left where it fell, if
 * they can be reached (not those left by a fight it lost while it is no stronger than then: `fellIn`,
 * `{ [expedition]: strengthOf then }`, kept by the run; it would walk back into the same fight); else the cheapest frontier hex (or, for the
 * rusher, the one farthest out for its cost), with a pull towards unused
 * places and wanted resource nodes. Null when nothing is left to explore.
 * With a `goal` (campaignGoal): the hex beside it once one can be reached; until then the frontier is
 * scored by how much nearer the goal it is than here, so the fog is opened towards it.
 * Without one, a lead comes next (`leadAims`: hexes its site may lie on, or the site once found): the
 * cheapest hex beside one, so the circle is swept as a player sweeps it; until one can be reached, the
 * frontier is opened towards the nearest, as for a goal.
 */
function pickTarget(game, strategy, goal = null, fellIn = {}, leadAims = []) {
  const { world, memory, changes } = game;
  const home = world.sanctuary;
  const dist = costsFrom(game);
  const wants = researchWants(game);
  // What was left where it fell comes first, as it would for a player: of every set of remains still
  // out there, the hex beside one (or on it) that is cheapest to reach.
  const strength = strengthOf(game);
  const fallen = remainsOf(game).filter((r) => r.expedition < game.expedition.number && !(fellIn[r.expedition] >= strength)).map((r) => r.at);
  if (fallen.length) {
    const by = fallen.flatMap((at) => [at, ...DIRECTIONS.map((_, i) => hexNeighbor(at, i))]).map((h) => dist.get(h)).filter((d) => d && d.cost > 0)
      .sort((a, b) => a.cost - b.cost)[0];
    if (by) return by.h;
  }
  if (goal) {
    const beside = DIRECTIONS.map((_, i) => dist.get(hexNeighbor(goal.at, i))).filter((d) => d && d.cost > 0).sort((a, b) => a.cost - b.cost)[0];
    if (beside) return beside.h;
  }
  if (!goal && leadAims.length) {
    const near = leadAims.flatMap((at) => [at, ...DIRECTIONS.map((_, i) => hexNeighbor(at, i))]).map((h) => dist.get(h)).filter((d) => d && d.cost > 0)
      .sort((a, b) => a.cost - b.cost || a.order - b.order)[0];
    if (near) return near.h;
  }
  const here = game.player.position;
  const aim = goal ? goal.at : leadAims.length ? leadAims.reduce((a, b) => (hexDistance(b, here) < hexDistance(a, here) ? b : a)) : null;
  const aimFar = aim ? hexDistance(here, aim) : 0;
  let best = null;
  const consider = (q, r, score, order) => {
    if (!best || score < best.score || (score === best.score && order < best.order)) best = { h: { q, r }, score, order };
  };
  for (const f of dist.frontiers) {
    const score = aim ? f.cost + 3 * (hexDistance(f, aim) - aimFar) : strategy.rush ? f.cost - 3 * hexDistance(f, home) : f.cost;
    consider(f.q, f.r, score, f.order);
  }
  const checkAround = (at, bonus) => {
    const i0 = dist.idxOf(at.q, at.r);
    if (i0 >= 0 && i0 < cfStamp.length && cfStamp[i0] === dist.gen && cfCost[i0] > 0) {
      consider(at.q, at.r, cfCost[i0] - bonus, cfOrder[i0]);
    }
    for (let i = 0; i < 6; i++) {
      const nq = at.q + DIRECTIONS[i].q;
      const nr = at.r + DIRECTIONS[i].r;
      const ni = dist.idxOf(nq, nr);
      if (ni >= 0 && ni < cfStamp.length && cfStamp[ni] === dist.gen && cfCost[ni] > 0) {
        consider(nq, nr, cfCost[ni] - bonus, cfOrder[ni]);
      }
    }
  };
  for (const poi of world.pois) {
    if (memory.isKnown(poi) && !skippedSite(game, poi, goal) && poi.uses > changes.poiUsesTaken(poi)) checkAround(poi, 8);
  }
  const wantedRes = new Set();
  for (const r of Object.keys(WANT)) if (wanted(game, r, wants)) wantedRes.add(r);
  for (const r of wants.keys()) if (wanted(game, r, wants)) wantedRes.add(r);
  if (wantedRes.size) {
    for (const node of world.resourceNodes) {
      if (wantedRes.has(node.resource) && memory.isKnown(node) && node.uses > changes.gathersTaken(node)) checkAround(node, 4);
    }
  }
  return best?.h ?? null;
}

/** The route to `to` the game itself would plan (by the Wake, around the enemies in sight). */
function routeTo(game, to) {
  const avoid = (h) => !!seenEnemyAt(game, h);
  return planRoute(groundOf(game), game.player.position, to, { knows: game.memory.isKnown, avoid, stepCost: planningCost(game) });
}

// ---------------------------------------------------------------- the way home

/** A waystone is the way home only when it is reached below Breaking (a hold of two waves at most). */
const HOLD_BELOW = WAKE_BANDS[4].from;

/**
 * The cheapest way to leave from here, by the Wake on arrival: the sanctuary
 * (the Home estimate) or, at `holdHealth` or more, a known waystone nearer
 * than the sanctuary reached below Breaking (HOLD_BELOW), whose hold won ends the
 * expedition (one not yet attuned is touched first, to attune it). `{ status: 'home' | 'noRoute' }`, or
 * `{ status: 'ok', at, waystone, steps, wakeAfter, health, … }`.
 */
export function exitPlan(game, strategy, tried = new Set(), precomputedHome = null) {
  const { world, player, memory } = game;
  const home = precomputedHome ?? homeEstimate(game);
  if (home.status === 'home') return home;
  let best = home.status === 'ok' ? { ...home, at: world.sanctuary, waystone: false } : null;
  // A hold is a fight, and a bigger one the higher the Wake (systems/waystones.js holdWaves): taken in good health only.
  if (player.health < strategy.holdHealth * player.maxHealth) return best ?? home;
  const far = hexDistance(player.position, world.sanctuary);
  const ground = groundOf(game);
  const stepCost = planningCost(game);
  for (const w of world.pois) {
    if (w.type !== 'waystone' || tried.has(hexKey(w)) || !memory.isKnown(w) || hexDistance(player.position, w) >= far) continue;
    const r = planRoute(ground, player.position, w, { knows: memory.isKnown, stepCost });
    if (r.status !== 'ok') continue;
    const path = r.path.slice(0, -1); // the stone is opened from beside it
    const est = { status: 'ok', steps: path.length, ...routeEstimate(game, path), at: { q: w.q, r: w.r }, waystone: true };
    if (est.wakeAfter >= HOLD_BELOW) continue;
    if (!best || est.wakeAfter < best.wakeAfter || (est.wakeAfter === best.wakeAfter && est.steps < best.steps)) best = est;
  }
  return best ?? home;
}

/**
 * Where to set out from: the attuned waystone farthest from the sanctuary, else the sanctuary (null).
 * With a `goal` (campaignGoal): whichever of them, the sanctuary included, is nearest it.
 * `fell`: `{ [hexKey]: strengthOf then }`, kept by the run, for each waystone it set out from and then lost a
 * fight: that one is left until the build is stronger, as campaignGoal leaves a keeper that beat it. Without
 * it a run that attuned a deep stone early set out from it into the same fight, expedition after expedition.
 */
export function setOutFrom(game, goal = null, fell = {}) {
  const s = game.world.sanctuary;
  const strength = strengthOf(game);
  const open = attunedOf(game).filter((w) => !(fell[hexKey(w)] >= strength));
  if (goal) {
    const near = open.sort((a, b) => hexDistance(a, goal.at) - hexDistance(b, goal.at) || a.r - b.r || a.q - b.q)[0];
    return near && hexDistance(near, goal.at) < hexDistance(s, goal.at) ? near : null;
  }
  return open.sort((a, b) => hexDistance(b, s) - hexDistance(a, s) || a.r - b.r || a.q - b.q)[0] ?? null;
}

// ---------------------------------------------------------------- one expedition's choices

/**
 * The world-map player for one expedition. `next(game)` gives the next
 * action; `note(result)` tells it what happened. `goal`: what it set out
 * for (campaignGoal), if anything. It is given up for the expedition once a
 * fight has been had there, or once it stands beside it and won't start one
 * (it is hurt, or the reading has turned), and then it explores as ever.
 */
export function createExplorer(strategy, { goal = null, fellIn = {} } = {}) {
  let mode = 'explore';
  let target = null;
  let path = [];
  let turnedAt = null; // { wake, reason } when it headed home
  let failures = 0;
  let exit = null; // the waystone it means to leave by, while heading home
  const tried = new Set(); // waystones whose hold it has started (one fled is not tried again)
  let quarry = null; // the wary beast it is walking up to (its id)
  const passed = new Set(); // wary beasts it has walked up to, or couldn't
  let wonder = null; // the wonder it is walking to (its id)
  let wonderActions = 0; // actions spent on the puzzle under way
  const givenUp = new Set(); // wonders it has walked away from, or couldn't reach
  // Leads (systems/leads.js): for each lead whose site is not found yet, the hexes of its circle it may still lie on
  // (by hexKey), narrowed only as a player can narrow them: by each trail sign's bearing and distance word
  // (ui/leadText.js), by every hex walked beside without the site showing, and by ground seen to be unwalkable.
  const leadSigns = new Map();
  const distanceWord = (d) => (d <= 2 ? 0 : d <= 4 ? 1 : 2); // "very close", "signs of the trail", "faint traces"

  function signsOf(game, l) {
    if (!leadSigns.has(l.id)) {
      const m = new Map();
      for (const h of hexesInRange(l.centre, l.radius)) if (game.world.has(h)) m.set(hexKey(h), h);
      leadSigns.set(l.id, m);
    }
    return leadSigns.get(l.id);
  }

  /** Where to look for the open leads: the site of each one found, else every hex its site may still lie on. */
  function leadAims(game) {
    const out = [];
    for (const l of leadsOf(game)) {
      if (l.done) continue;
      if (l.revealed) { out.push(l.at); continue; }
      const signs = signsOf(game, l);
      for (const [k, h] of signs) {
        if (game.memory.isKnown(h) && !game.world.isWalkable(h)) signs.delete(k);
        else out.push(h);
      }
    }
    return out;
  }

  /** Narrow each open lead's hexes by what this turn showed. True when a trail sign was read (the way is planned again). */
  function narrowLeads(game, events) {
    const here = game.player.position;
    let read = false;
    for (const l of leadsOf(game)) {
      if (l.done || l.revealed) continue;
      const signs = signsOf(game, l);
      for (const [k, h] of signs) if (hexDistance(h, here) <= LEAD.reveal) signs.delete(k);
      for (const e of events) {
        if (e.type !== 'leadTrail' || e.lead !== l.id) continue;
        read = true;
        const word = distanceWord(e.distance);
        const way = bearingOf(e.from, e.to);
        for (const [k, h] of signs) if (distanceWord(hexDistance(e.from, h)) !== word || bearingOf(e.from, h) !== way) signs.delete(k);
      }
    }
    return read;
  }

  function headHome(game, reason) {
    if (mode === 'home') return;
    mode = 'home';
    turnedAt = { wake: game.expedition.wake, reason };
    path = [];
  }

  let lastHomePath = null;
  let lastHomePos = null;
  let lastHomeBand = -1;
  let lastHomeStudied = -1;
  let lastHomeProbed = -1;

  function shouldTurn(game) {
    const p = game.player;
    if (p.health < strategy.homeHealth * p.maxHealth) return 'health';
    const here = p.position;
    if (inSanctuaryWard(game.world, here)) { lastHomePath = null; return null; }
    const rushNotDeep = strategy.rush && (game.expedition.tally.deepest ?? 0) < 2;
    const band = bandIndexOf(game);
    const studiedLen = game.progress?.studied?.length ?? 0;
    const probedLen = game.zoneProgress?.probed?.length ?? 0;
    // Upper-bound fast path: extend the last known anomaly-free path home by 1 step and evaluate in O(path).
    // If even that path stays below `turnAt` with zero harm, neither the optimal route nor any waystone can turn us.
    if (lastHomePath && band === lastHomeBand && studiedLen === lastHomeStudied && probedLen === lastHomeProbed && !wakingOf(game)) {
      if (hexEquals(here, lastHomePos)) {
        // unchanged position
      } else if (hexDistance(here, lastHomePos) === 1 && anomalyAvoidCost(game, lastHomePos) === 0) {
        if (lastHomePath.length && hexEquals(lastHomePath[0], here)) lastHomePath = lastHomePath.slice(1);
        else lastHomePath = [lastHomePos, ...lastHomePath];
        lastHomePos = { q: here.q, r: here.r };
      } else {
        lastHomePath = null;
      }
      if (lastHomePath) {
        const est = routeEstimate(game, lastHomePath);
        if (est.health === 0 && (rushNotDeep || est.wakeAfter < strategy.turnAt)) return null;
      }
    }
    const r = planRoute(groundOf(game), here, game.world.sanctuary, { knows: game.memory.isKnown, stepCost: planningCost(game) });
    const home = r.status === 'ok' ? { status: 'ok', steps: r.path.length, ...routeEstimate(game, r.path) } : { status: 'noRoute' };
    if (r.status === 'ok') {
      lastHomePath = r.path;
      lastHomePos = { q: here.q, r: here.r };
      lastHomeBand = band;
      lastHomeStudied = studiedLen;
      lastHomeProbed = probedLen;
      // A waystone can only lower wakeAfter (and never adds harm), so if sanctuary itself wouldn't turn us, skip waystones.
      if (home.health === 0 && (rushNotDeep || home.wakeAfter < strategy.turnAt)) return null;
    }
    // The way out it would take: the sanctuary or a nearer waystone.
    const best = exitPlan(game, strategy, tried, home);
    if (best.status !== 'ok') return null;
    if (best.health > 0 && best.health >= strategy.harmShare * p.health) return 'harm';
    if (rushNotDeep) return null;
    return best.wakeAfter >= strategy.turnAt ? 'wake' : null;
  }

  /** Gear found on the way is worn at once when it is better (`gearWorth`). */
  function better(game) {
    const inv = game.player.inventory;
    for (const item of Object.keys(inv.items)) {
      const slot = slotOf(item);
      if (!slot || countOf(inv, item) < 1) continue;
      if (gearWorth(item, game, strategy) > gearWorth(inv.equipped[slot], game, strategy)) return { type: 'equip', item };
    }
    return null;
  }

  /**
   * Heal on the map from the pack, under 60% health: the small heals that nothing is wasted of
   * (rations and food: they don't work in a fight anyway); a potion only under 40%; else the
   * smallest heal there is.
   */
  function heal(game) {
    const p = game.player;
    if (p.health >= 0.6 * p.maxHealth) return null;
    const missing = p.maxHealth - p.health;
    const have = healingItems(p.inventory);
    const small = have.filter((id) => id !== 'healingPotion');
    const fits = small.filter((id) => ITEMS[id].heal <= missing);
    if (fits.length) return { type: 'use', item: fits[0] };
    if (p.health < 0.4 * p.maxHealth && have.includes('healingPotion')) return { type: 'use', item: 'healingPotion' };
    if (small.length) return { type: 'use', item: small.at(-1) };
    return null;
  }

  /**
   * The wonder under way, played by its answer, or walked away from when it drags on or hurts; else, in good health
   * while exploring, the nearest one heard within reach that is still worth it: listen at it, or walk there.
   */
  function wonderChoice(game) {
    const here = game.player.position;
    const w = activeWonder(game);
    if (w) {
      if (mode === 'home' || ++wonderActions > WONDER_ACTIONS || game.player.health < WONDER_GIVE_UP * game.player.maxHealth) {
        givenUp.add(w.id);
        wonder = null;
        const away = routeTo(game, game.world.sanctuary);
        return away.status === 'ok' && away.path.length ? { type: 'move', to: away.path[0] } : null;
      }
      // Realistic puzzle pacing: a brief observation pause on the wonder's hex after listening (2 turns unseen, 1 for rank II).
      const pause = (songRanks(game)[w.country] ?? 0) > 0 ? 1 : 2;
      if (wonderActions <= pause && hexEquals(here, w.at)) return { type: 'wait' };
      return nextWonderAction(w, game.expedition.wonder, here);
    }
    wonderActions = 0;
    if (mode !== 'explore' || game.player.health < WONDER_HEALTH * game.player.maxHealth) { wonder = null; return null; }
    const worthIt = (v) => v && !givenUp.has(v.id) && wonderWorth(game, v);
    const at = game.world.wonders?.find((v) => hexEquals(v.at, here));
    if (worthIt(at)) { wonder = null; path = []; return nextWonderAction(at, null, here); }
    let current = wonder && game.world.wonders.find((v) => v.id === wonder);
    if (!worthIt(current)) {
      current = (game.world.wonders ?? []).filter((v) => heard(game, v) && worthIt(v) && hexDistance(v.at, here) <= WONDER_REACH)
        .sort((a, b) => hexDistance(a.at, here) - hexDistance(b.at, here))[0];
      wonder = current?.id ?? null;
      if (current) path = [];
    }
    // (A fight or a stop on the way clears the path: the way there is found again.)
    if (current && !path.length) {
      const way = wayToward(game, current.at);
      if (!way) { givenUp.add(current.id); wonder = null; return null; }
      path = way;
    }
    return null;
  }

  /**
   * A way towards `to`: the route there over known ground, or else to the known hex in reach nearest it (a call
   * pins a bearing and reveals nothing: the way is found by walking into the mist and looking again). Null for none
   * nearer than where it stands.
   */
  function wayToward(game, to) {
    const direct = routeTo(game, to);
    if (direct.status === 'ok' && direct.path.length && direct.path.length <= WONDER_REACH + 5) return direct.path;
    const here = game.player.position;
    const ground = groundOf(game);
    const nearer = hexesInRange(here, WONDER_REACH).filter((h) => game.memory.isKnown(h) && ground.isWalkable(h) && hexDistance(h, to) < hexDistance(here, to))
      .sort((a, b) => hexDistance(a, to) - hexDistance(b, to) || hexDistance(a, here) - hexDistance(b, here));
    for (const h of nearer.slice(0, 6)) {
      const r = routeTo(game, h);
      if (r.status === 'ok' && r.path.length) return r.path;
    }
    return null;
  }

  function next(game) {
    const action = plan(game);
    return songChoice(game, action, { mode, pathLength: path.length }) ?? action;
  }

  function plan(game) {
    const x = game.expedition;
    const here = game.player.position;
    // A place coming down about the wanderer (systems/collapse.js): out first, before gear or a heal (each a turn, so a ring).
    if (game.interior && collapseOf(game)?.falling) return interiorChoice(game);
    const spare = spareChoice(game);
    if (spare) return spare;
    const gear = better(game);
    if (gear) return gear;
    const h = heal(game);
    if (h) return h;
    // Inside a cave (systems/interior.js): its chambers, then out.
    if (game.interior) return interiorChoice(game);
    // At a camp, attuned waystone, keep, lair, pass, or sanctuary: thin starter gear cards for free.
    // A step that began a fight isn't noted (`note` waits for the fight to end): it was taken, so plan again.
    if (path.length && hexEquals(path[0], game.player.position)) path = [];
    const aside = setAsideChoice(game);
    if (aside) return aside;
    // Heartfall: once a Heart is lifted, sprint straight home out of the waking rings.
    if (carriedHeart(game)) headHome(game, 'heart');
    // Make camp once an expedition: when hurt in shelter/rain (or with food), or cheaply in shelter/rain to hone/study.
    if (checkCamp(game).ok && !carriedHeart(game)) {
      const p = game.player;
      const cost = campWakeOf(game);
      const hurt = p.health <= 0.65 * p.maxHealth;
      const hasFood = countOf(p.inventory, 'food') >= 1;
      const room = x.wake + cost < strategy.turnAt;
      if ((hurt && (cost <= 2 || (hasFood && p.health <= 0.55 * p.maxHealth)) && (room || mode === 'home'))
        || (mode === 'explore' && cost <= 2 && x.wake >= 25 && x.wake + cost < strategy.turnAt - 10)) {
        return { type: 'camp' };
      }
    }
    // The Wakestorm coming: wait it out in a shelter in reach, else go on as before.
    const storm = wakestormOf(game);
    if (storm?.shelter && storm.shelter.steps <= storm.left) {
      path = [];
      if (storm.shelter.steps === 0) return { type: 'wait' };
      const r = routeTo(game, storm.shelter.at);
      if (r.status === 'ok' && r.path.length) return { type: 'move', to: r.path[0] };
    }
    if (mode === 'home' && inSanctuaryWard(game.world, here) && game.clock.turn > x.startTurn) return { type: 'return' };
    // (Whether to turn home is asked before a wonder: one is never a reason to stay out.)
    if (mode === 'explore') {
      const why = shouldTurn(game);
      if (why) headHome(game, why);
    }
    // A wonder (Wildsongs): the puzzle under way, or one worth walking to (it sets the path).
    const song = wonderChoice(game);
    if (song) return song;
    // What was left where it last fell, when in reach.
    const remains = recoverOptions(game)[0];
    if (remains) return { type: 'recoverRemains', at: remains.at };
    // Insight earned since the last time is made safe at an attuned waystone in reach.
    const stone = secureOptions(game)[0];
    if (stone) return { type: 'secureInsight', at: stone.at };
    // A lead's site found and in reach: searched, on the way out or home alike (a turn and a site's Wake).
    const lead = !carriedHeart(game) && searchOptions(game)[0];
    if (lead) return { type: 'searchLead', at: lead.at };

    if (mode === 'explore') {
      // Use what is in reach first.
      // (Not a waystone or the pass: `skippedSite`.)
      // Nor a held site whose guard reads beyond it, or dangerous while it is hurt (systems/threat.js).
      const hurt = game.player.health < 0.7 * game.player.maxHealth;
      // Nor a place walked into while it would only turn round at the mouth (interiorChoice): going in and out again for ever.
      const tooHurtInside = (at) => game.player.health < 0.6 * game.player.maxHealth && isWalkedInto(game, game.world.poiAt(at));
      // (The keep it set out for is fought for whatever its keeper reads, in good health: `campaignGoal`.)
      const poi = interactOptions(game).find((o) => !skippedSite(game, o.at, goal) && !tooHurtInside(o.at) && (goal?.kind === 'keep' && hexEquals(o.at, goal.at) ? !hurt
        : !(o.guard && (o.guard.threat === 'beyond' || (hurt && o.guard.threat === 'dangerous')))));
      if (poi) {
        if (goal && hexEquals(poi.at, goal.at)) { goal = null; path = []; }
        return { type: 'interact', at: poi.at };
      }
      // Beside what it set out for, and not starting it: given up for today.
      if (goal && hexDistance(here, goal.at) <= 1) { goal = null; path = []; }
      const node = gatherOptions(game).find((n) => wanted(game, n.node.resource));
      if (node) return { type: 'gather', at: node.at };
      // A wary beast beside it (systems/enemies.js shiesFrom: one that reads "beneath you" and won't start the
      // fight itself): set on it for what it leaves, while in good health. Not an elite holding back on the
      // first expedition: that reads above "beneath".
      if (game.player.health >= WARY_HEALTH * game.player.maxHealth) {
        const prey = attackOptions(game).find((o) => game.memory.isVisible(o.at) && shiesFrom(game, o.enemy) && threatOf(game, o.enemy) === 'beneath');
        if (prey) { path = []; quarry = null; return { type: 'attack', at: prey.at }; }
        // One in sight a few steps off: walk up to it (once each: one it can't reach is left be).
        if (!quarry) {
          const near = game.enemies.list.find((e) => e.health > 0 && !passed.has(e.id) && hexDistance(e.position, here) <= WARY_REACH
            && game.memory.isVisible(e.position) && shiesFrom(game, e) && threatOf(game, e) === 'beneath');
          if (near) {
            passed.add(near.id);
            const ways = DIRECTIONS.map((_, i) => routeTo(game, hexNeighbor(near.position, i))).filter((r) => r.status === 'ok' && r.path.length && r.path.length <= WARY_REACH + 1)
              .sort((x, y) => x.path.length - y.path.length);
            if (ways[0]) { quarry = near.id; path = ways[0].path; }
          }
        } else if (!path.length) quarry = null;
      }
      if (!path.length) {
        target = pickTarget(game, strategy, goal, fellIn, leadAims(game));
        if (!target) { headHome(game, 'explored'); return plan(game); }
        const r = routeTo(game, target);
        path = r.status === 'ok' ? r.path : [];
        if (!path.length) { failures += 1; if (failures > 20) headHome(game, 'stuck'); return { type: 'wait' }; }
      }
    } else {
      // The waystone it means to leave by, once beside it: open it (the hold), after attuning it with a first touch if need be.
      const stone = exit && interactOptions(game).find((o) => hexEquals(o.at, exit));
      if (stone && !isAttuned(game, stone.at)) { path = []; return { type: 'interact', at: stone.at }; }
      if (stone) { tried.add(hexKey(exit)); exit = null; path = []; return { type: 'interact', at: stone.at }; }
      if (!path.length) {
        const plan = exitPlan(game, strategy, tried);
        exit = plan.status === 'ok' && plan.waystone ? plan.at : null;
        if (exit) {
          const r = routeTo(game, exit);
          path = r.status === 'ok' && r.path.length ? r.path : [];
          if (path.length && hexEquals(path.at(-1), exit)) path = path.slice(0, -1);
          // Beside it already: open it.
          const beside = !path.length && interactOptions(game).find((o) => hexEquals(o.at, exit));
          if (beside && !isAttuned(game, beside.at)) return { type: 'interact', at: beside.at };
          if (beside) { tried.add(hexKey(exit)); exit = null; return { type: 'interact', at: beside.at }; }
          // No way to it, or it can't be opened (something stands on it): home on foot.
          if (!path.length) { tried.add(hexKey(exit)); exit = null; }
        }
        if (!exit) {
          const r = routeTo(game, game.world.sanctuary);
          path = r.status === 'ok' ? r.path : [];
        }
        if (!path.length) { failures += 1; return { type: 'wait' }; }
      }
    }
    return { type: 'move', to: path[0] };
  }

  function note(game, action, result) {
    if (action.type === 'move') {
      if (result.ok) path.shift();
      else path = [];
    }
    if (!result.ok && action.type !== 'move') failures += 1;
    if (result.ok && (result.interrupt || game.battle)) path = [];
    // A trail sign narrows where a lead's site may be: the sweep is planned again (while exploring, not on a wonder's way).
    if (result.ok && narrowLeads(game, result.events) && mode === 'explore' && !wonder && !quarry) path = [];
  }

  return { next, note, get turnedAt() { return turnedAt; }, get mode() { return mode; } };
}

// ---------------------------------------------------------------- inside a cave

/** The insides whose sleeper the sim has looked at and let lie (`sceneChoice`): it does not go back to ask again. */
const letLie = new WeakSet();

/**
 * Would the way `path` (hexes, the first where the wanderer stands) stay ahead of the fall under way? Each step
 * brings a ring down once the wait is out (systems/collapse.js).
 */
function aheadOfFall(game, path) {
  const c = game.interior.collapse;
  const rings = ringsOf(insideLayout({ ...game, interior: { ...game.interior, collapse: null } }));
  return path.every((h, n) => n === 0 || n === path.length - 1 || rings.of(h) >= c.fallen + Math.max(0, n - c.wait));
}

/**
 * The sim's way to what stands beside the rooms (systems/mechanisms.js), or null: a winch it has seen, as soon as its
 * room is done with; the strongbox once the gates are up; a sleeper it has seen and not let lie.
 */
function besideTheRooms(game, wayTo) {
  const works = mechanismsOf(game);
  const known = game.interior.memory.isKnown;
  const share = game.player.health / game.player.maxHealth;
  if (checkWinch(game).ok && share >= 0.5) return { type: 'turnWinch' };
  const { winch, sleeper } = works;
  const layout = insideLayout(game);
  const targets = [];
  if (winch && !works.raised && share >= 0.5 && known(winch.at) && game.interior.opened.some((o) => o.chamber === winch.room)) targets.push(winch.at);
  if (works.raised && works.strongbox && !works.strongboxTaken) targets.push(works.strongbox);
  if (sleeper?.find && known(sleeper.at) && (sleeper.state === 'fled' || (share >= 0.6 && !letLie.has(game.interior)))) targets.push(sleeper.at);
  for (const to of targets) {
    if (!layout.isWalkable(to)) continue;
    const way = wayTo(to);
    if (way.length > 1) return { type: 'interiorMove', to: way[1] };
  }
  return null;
}

/**
 * The sim's move inside a cave (systems/interior.js): what stands beside
 * the rooms first (`besideTheRooms`), then a step towards the
 * nearest chamber not yet opened while in good health (as it takes the way
 * on: `sceneChoice`), else a step back towards the mouth, and out from it.
 */
export function interiorChoice(game) {
  const layout = insideLayout(game);
  const from = game.interior.position;
  const costOf = (h) => (layout.isWalkable(h) ? 1 : Infinity);
  const wayTo = (to) => findPath(from, to, { costOf }).path ?? []; // (empty: no way there, as past a fall)
  // The place coming down (systems/collapse.js): straight for the mouth, never deeper.
  if (collapseOf(game)?.falling) {
    const out = wayTo(layout.mouth);
    // What a sleeper left as it fled, if there are the steps to spare for it.
    const s = mechanismsOf(game).sleeper;
    if (s?.find && game.interior.memory.isKnown(s.at) && layout.isWalkable(s.at)) {
      const there = wayTo(s.at);
      const back = findPath(s.at, layout.mouth, { costOf }).path ?? [];
      if (there.length > 1 && back.length > 1 && aheadOfFall(game, [...there, ...back.slice(1)])) return { type: 'interiorMove', to: there[1] };
    }
    if (out.length > 1) return { type: 'interiorMove', to: out[1] };
    // Cut off from the mouth: wait for it (being caught throws the wanderer clear).
    return hexEquals(from, layout.mouth) ? { type: 'interiorLeave' } : { type: 'wait' };
  }
  const aside = besideTheRooms(game, wayTo);
  if (aside) return aside;
  const on = game.player.health >= 0.6 * game.player.maxHealth
    // (A chamber part-buried by a fall that has stopped is walked to by what still stands of it; one buried whole is lost.)
    ? chambersOf(game).filter((c) => !c.opened && !c.lost)
      .map((c) => (layout.isWalkable(c.at) ? [c.at] : c.hexes.filter(layout.isWalkable)).map(wayTo).filter((p) => p.length > 1).sort((a, b) => a.length - b.length)[0])
      .filter(Boolean).sort((a, b) => a.length - b.length)[0] : null;
  const way = on ?? wayTo(layout.mouth);
  return way.length > 1 ? { type: 'interiorMove', to: way[1] } : { type: 'interiorLeave' };
}

// ---------------------------------------------------------------- site scenes (W03)

/**
 * The option the sim takes over a sleeper or a strongbox (data/events/inside.js), or null in any other scene. Hurt, it
 * lets a sleeper lie. The cautious one only tries a boar, and breaks a box open while the Wake is low; the
 * rusher, in good health, sets on anything but a bear; the rest take the odds.
 */
function nookChoice(game, strategy) {
  const s = game.scene;
  if (s?.nook === undefined || s.stage !== 'choose') return null;
  const choose = (option) => ({ type: 'eventChoose', option });
  if (s.id === 'ruinsStrongbox') return choose(strategy && game.expedition.wake >= strategy.turnAt - strategy.leaveAt ? 1 : 0);
  const sleeper = mechanismsOf(game).sleeper;
  if (sleeper?.state !== 'asleep') return choose(0);
  const share = game.player.health / game.player.maxHealth;
  if (share < 0.6 || (strategy?.id === 'cautious' && sleeper.beast !== 'boar')) {
    letLie.add(game.interior);
    return choose(2);
  }
  return choose(strategy?.rush && share >= 0.8 && sleeper.beast !== 'bear' ? 1 : 0);
}

/**
 * Of the choice indexes `at`, the one whose card (`idOf(i)`) is rarest, breaking ties by discipline synergy
 * with the deck's current tags (`disciplinesOf`), then the first of equals. With a build bot's `plan`, a favoured
 * card comes first, then one that carries its build's tag, whatever the rarity (`planRank`).
 */
function bestCardPick(game, at, idOf, plan = null) {
  const activeTags = new Set(disciplinesOf(game).filter((d) => d.points > 0).map((d) => d.tag));
  const score = (i) => {
    const id = idOf(i);
    const def = battleCardDef(id);
    const rarity = RARITIES.indexOf(def?.rarity);
    const synergy = cardTags(id).some((t) => activeTags.has(t)) ? 1 : 0;
    return planRank(plan, id) * 100 + rarity * 2 + synergy;
  };
  return at.reduce((best, i) => (score(i) > score(best) ? i : best), at[0]);
}

/**
 * A build bot's starting copies of mastered technique `m` (masteryView): a favoured one 3 (2 if it exhausts); the
 * rarest other on-build one 3, the rest 2 (1 if they exhaust); an off-build one 0 once two on-build or favoured
 * ones are mastered, else 1.
 */
function buildCopies(game, plan, m) {
  const most = Math.min(3, MASTERY.maxCopies);
  const exhausts = !!battleCardDef(m.id)?.exhaust;
  const mine = masteryView(game).mastered.filter((x) => planRank(plan, x.id) > 0);
  const rank = planRank(plan, m.id);
  if (rank === 0) return mine.length >= 2 ? 0 : 1;
  if (rank === 2) return exhausts ? 2 : most;
  if (exhausts) return 1;
  const rarest = mine.filter((x) => planRank(plan, x.id) === 1)
    .sort((a, b) => RARITIES.indexOf(battleCardDef(b.id)?.rarity) - RARITIES.indexOf(battleCardDef(a.id)?.rarity) || b.rank - a.rank)[0];
  return rarest?.id === m.id ? most : 2;
}

/** Starter gear cards preferred for cutting when offered a `cut` pick. */
const CUT_FIRST = Object.freeze(['slash', 'brace']);

/**
 * The option the sim takes in a site's scene: the first it can take that
 * isn't a gamble while health is under half, else the first it can take;
 * in a reward pick (W04), a heal when under half health, else the first.
 * (A stand-in until W14 tunes the sim for events: it plays them, it
 * doesn't weigh them.) `mastery: false` declines every mastery pick, to
 * measure a run without it. With a `strategy`, a site's first choice is
 * left be (the Wake settles) when the Wake is within its `leaveAt` of
 * turning home, or while under half health with nothing safe to take,
 * unless the site holds something the Workshop wants.
 */
export function sceneChoice(game, { mastery = true, strategy = null, picks = 'first' } = {}) {
  const spare = spareChoice(game);
  if (spare) return spare;
  const beside = nookChoice(game, strategy);
  if (beside) return beside;
  // A mastery pick (systems/deck.js): the first technique offered, or none when the run is played without mastery.
  const build = strategy?.build ?? null;
  const plan = build ? strategy : null;
  if (scenePick(game)?.pool === 'master') {
    if (!mastery) return { type: 'eventPick', choice: null };
    // A build bot: a favoured or on-build technique to master first, else one to rank up (favoured first), else as below.
    if (build) {
      const choices = scenePick(game).choices;
      const on = choices.map((c, i) => (c.master && planRank(plan, c.master) > 0 ? i : -1)).filter((i) => i >= 0);
      const fresh = on.filter((i) => !isMastered(game, choices[i].master));
      if (fresh.length) return { type: 'eventPick', choice: bestCardPick(game, fresh, (i) => choices[i].master, plan) };
      if (on.length) return { type: 'eventPick', choice: on.reduce((best, i) => (planRank(plan, choices[i].master) > planRank(plan, choices[best].master) ? i : best), on[0]) };
    }
    // Mastery ranks: with four or more mastered (or no place left), a rank-up first, else the first offered.
    const choices = scenePick(game).choices;
    // `picks: 'rarest'`: the rarest technique not yet mastered (breaking ties by discipline synergy).
    if (picks === 'rarest') {
      const fresh = choices.map((c, i) => (c.master && !isMastered(game, c.master) ? i : -1)).filter((i) => i >= 0);
      if (fresh.length) return { type: 'eventPick', choice: bestCardPick(game, fresh, (i) => choices[i].master, plan) };
    }
    const ranks = choices.map((c, i) => (isMastered(game, c.master) ? i : -1)).filter((i) => i >= 0);
    const many = (game.progress.mastered ?? []).length >= 4 || masteryLeft(game) === 0;
    const fresh = choices.findIndex((c) => c.master && !isMastered(game, c.master));
    return { type: 'eventPick', choice: many && ranks.length ? ranks[0] : fresh >= 0 ? fresh : 0 };
  }
  // W04: a reward pick. A heal when under half health, else the first choice; never nothing.
  const offer = scenePick(game);
  // Card cutting: thin starter gear cards (slash/brace first, then any gear card, then common); never cut uncommon+.
  if (offer && offer.pool === 'cut') {
    const starter = offer.choices.findIndex((c) => CUT_FIRST.includes(c.cut));
    if (starter >= 0) return { type: 'eventPick', choice: starter };
    // A build bot cuts off-build cards next: gear, then commons, then uncommons.
    if (build) {
      const off = (c) => c.cut && planRank(plan, c.cut) === 0;
      for (const test of [(c) => GEAR_CARD_IDS.includes(c.cut), (c) => battleCardDef(c.cut)?.rarity === 'common', (c) => battleCardDef(c.cut)?.rarity === 'uncommon']) {
        const at = offer.choices.findIndex((c) => off(c) && test(c));
        if (at >= 0) return { type: 'eventPick', choice: at };
      }
    }
    const gear = offer.choices.findIndex((c) => GEAR_CARD_IDS.includes(c.cut));
    if (gear >= 0) return { type: 'eventPick', choice: gear };
    const common = offer.choices.findIndex((c) => battleCardDef(c.cut)?.rarity === 'common');
    return { type: 'eventPick', choice: common >= 0 ? common : null };
  }
  // The way further in: on while in good health, else out.
  if (offer && offer.pool === 'rooms') return { type: 'eventPick', choice: game.player.health >= 0.6 * game.player.maxHealth ? 0 : null };
  // A technique or hone pick: the rarest (with discipline synergy) when `picks: 'rarest'`, else the first offered.
  if (offer && offer.pool === 'technique' && picks === 'rarest') return { type: 'eventPick', choice: bestCardPick(game, offer.choices.map((_, i) => i), (i) => offer.choices[i].technique, plan) };
  if (offer && offer.pool === 'hone' && picks === 'rarest') return { type: 'eventPick', choice: bestCardPick(game, offer.choices.map((_, i) => i), (i) => offer.choices[i].hone, plan) };
  if (offer && (offer.pool === 'technique' || offer.pool === 'hone')) {
    if (!build) return { type: 'eventPick', choice: 0 };
    const key = offer.pool;
    return { type: 'eventPick', choice: bestCardPick(game, offer.choices.map((_, i) => i), (i) => offer.choices[i][key], plan) };
  }
  if (offer) {
    const low = game.player.health < 0.5 * game.player.maxHealth;
    const heals = (c) => !!c.items && ['healingPotion', 'food', 'rations'].some((id) => c.items[id] > 0);
    const at = low ? offer.choices.findIndex(heals) : -1;
    return { type: 'eventPick', choice: at >= 0 ? at : 0 };
  }
  const event = sceneEvent(game);
  // The campfire (systems/camp.js): heal when hurt (Cook if we have food, else Rest), else study unknown inscription
  // glyphs to unlock warden doors, else hone a card.
  if (event.id === 'campfire') {
    const avail = optionsOf(event, eventContextOf(game)).filter((o) => o.available);
    const has = (i) => avail.some((o) => o.index === i);
    if (game.player.health <= 0.75 * game.player.maxHealth) {
      if (has(1)) return { type: 'eventChoose', option: 1 }; // Cook a warm meal (+14 heal, -3 wake)
      if (has(0)) return { type: 'eventChoose', option: 0 }; // Rest (+8 heal)
    }
    const unreadGlyph = inscriptionsOf(game).some((x) => watchwordOf(game, x.ring).some((id) => !knowsGlyph(game, id)));
    if (unreadGlyph && has(3)) return { type: 'eventChoose', option: 3 }; // Sit with the marks
    if (has(2)) return { type: 'eventChoose', option: 2 }; // Go over how you fight (hone)
    return { type: 'eventChoose', option: avail[0].index };
  }
  // The cliff stair (data/events/pass.js): down it, and so into the fight with its warden, only when the seals
  // are broken and the warden reads within what the strategy dares; else back.
  const down = event.options.findIndex((o) => o.requires?.seals !== undefined);
  if (down >= 0) {
    const can = optionsOf(event, eventContextOf(game)).find((o) => o.index === down)?.available;
    return { type: 'eventChoose', option: can && dares(strategy, wardenThreat(game)) ? down : event.options.length - 1 };
  }
  // A warden door: speak the watchword only when the copied inscription and known glyphs uniquely identify it.
  if (event.puzzle === 'door') {
    const ans = doorAnswer(game, game.scene?.at);
    if (ans !== null) {
      const idx = event.options.findIndex((o) => o.speak === ans);
      if (idx >= 0) return { type: 'eventChoose', option: idx };
    }
    return { type: 'eventChoose', option: event.options.findIndex((o) => o.speak === undefined) };
  }
  const options = optionsOf(event, eventContextOf(game)).filter((o) => o.available);
  const low = game.player.health < 0.5 * game.player.maxHealth;
  // The Workshop's wants first: an option that gives what a project still needs (an anomaly sample,
  // mostly), else one that studies a kind not yet studied.
  const effectsOf = (o) => event.options[o.index].outcomes.flatMap((x) => x.effects);
  // Heartfall: lift the Heart when in good health and it improves our owned rank for this kind; otherwise skip lifting.
  const liftOpt = options.find((o) => effectsOf(o).some((e) => e.lift));
  const wantLift = liftOpt && game.player.health >= 0.7 * game.player.maxHealth
    && (heartsOf(game).owned[event.anomaly] ?? 0) < liftRankOf(game)
    && (!strategy || game.expedition.wake < strategy.turnAt);
  if (wantLift) return { type: 'eventChoose', option: liftOpt.index };
  const pool = liftOpt ? options.filter((o) => o !== liftOpt) : options;
  const wants = researchWants(game);
  const forResearch = pool.find((o) => effectsOf(o).some((e) => e.items && Object.keys(e.items).some((id) => countOf(game.player.inventory, id) < researchWant(game, id, wants))));
  const studies = pool.find((o) => effectsOf(o).some((e) => e.study && !(game.progress.studied ?? []).includes(e.study)));
  // Leaving it be (systems/sites.js LEAVE_OPTION): the Wake settles, the site is forgone.
  const leave = pool.find((o) => effectsOf(o).some((e) => 'settle' in e));
  if (strategy && leave && !forResearch && !studies) {
    const late = game.expedition.wake >= strategy.turnAt - strategy.leaveAt;
    const cornered = low && !pool.some((o) => o !== leave && !o.risk);
    if (late || cornered) return { type: 'eventChoose', option: leave.index };
  }
  const pick = (low && pool.find((o) => !o.risk && o !== leave)) || forResearch || studies || pool.find((o) => o !== leave) || pool[0];
  return { type: 'eventChoose', option: pick.index };
}

// ---------------------------------------------------------------- battles

const living = (b) => b.enemies().filter((e) => e.health > 0);
const cardOf = (b, a) => (a.type === 'card' ? b.cardAt(a.index) : a.type === 'pouch' ? b.pouchCardAt?.(a.index)
  : a.type === 'skill' ? battleCardDef(b.turnState().skill?.card) : null);
/**
 * The next battle action to take (pipeline form); called again and again
 * until the turn is ended. In order:
 *  - in danger (30% health or less, with a blow coming): a Smoke Bomb when
 *    the blow would kill, else a heal card, else the biggest heal in the pack;
 *  - a fight dragging on (turn 40): Flee;
 *  - **the turn itself: the reader's search** (tools/sim/battleBots.mjs
 *    `readerChoice`). It plays out every order of the bar, the Skill, the
 *    cards and the enemies' answer on copies of the fight and takes the first
 *    step of the best line, so what an enemy's trait does to a blow (Scatter,
 *    Thick hide, Brittle), what blocking a Provoked one costs, a counter and
 *    the Glow a Skill spends are all weighed as they fall;
 *  - nothing left to do, at a quarter health with a blow coming that won't
 *    kill: Flee.
 *
 * (Until 2026-12-08 the turn was a list of rules: Guard whenever a blow was
 * coming, then blocks, then strikes. It never used the bar's Attack or the
 * Skill while anything threatened, so it lost to a flock beside anything
 * else: two crow flocks 23% won, a bear and crows 1%; the search wins both.)
 *
 * Charged cards (the pouch: few uses for the whole expedition) are kept for
 * **hard fights** (`hardFight`): a guard, an elite, a champion, the Hound,
 * a guardian, three foes or more, foes with half again your health between
 * them, or you at half health. There (and always with `spend: 'free'`)
 * the search may play them like any other card; elsewhere it leaves them be.
 */

/** Is the battle under way a hard one, worth spending charges on? */
export function hardFight(game) {
  const b = game.battle;
  const p = b.player();
  const foes = living(b);
  if (p.health <= p.maxHealth / 2 || foes.length >= 3) return true;
  if (foes.reduce((n, e) => n + e.health, 0) >= p.health * 1.5) return true;
  return foes.some((e) => e.affixes.length > 0 || ENEMY_TYPES[e.type].hunter || ENEMY_TYPES[e.type].guardian || ENEMY_TYPES[e.type].keeper
    || !!game.enemies.list.find((x) => x.id === e.id)?.site);
}
export function battleChoice(game, { spend = 'frugal', style = 'neutral', reserve = [] } = {}) {
  const b = game.battle;
  const opts = b.options();
  const p = b.player();
  const share = p.health / p.maxHealth;
  const foes = living(b);
  const pick = (a) => fromBattleAction(a);
  const find = (f) => opts.find(f);
  // Charged cards play as any other in a hard fight (or with spend: 'free').
  const useCharged = spend === 'free' || hardFight(game);
  // Cards packed for a keeper or the Stair-warden (`reserve`) are kept for that fight, unless it is in danger.
  const keep = foes.some((e) => ENEMY_TYPES[e.type].keeper || ENEMY_TYPES[e.type].guardian) || share <= 0.3 ? [] : reserve;
  const allowed = (o) => o.type !== 'pouch' || (useCharged && !keep.includes(b.pouchCardAt?.(o.index)?.id));
  /** What the enemies' shown attacks would take past your block and dodge. */
  const blows = foes.map((e) => b.previewIntent(e.id)?.total ?? 0).sort((x, y) => y - x);
  const coming = blows.slice(p.dodge).reduce((n, x) => n + x, 0);
  const need = Math.max(0, coming - p.block);

  // Danger: get out, or heal.
  if (share <= 0.3 && need > 0) {
    const bomb = find((a) => cardOf(b, a)?.fleeAnywhere);
    if (bomb && need >= p.health) return pick(bomb);
    const surge = find((a) => cardOf(b, a)?.heal);
    if (surge) return pick(surge);
    // The biggest heal in the pack.
    const potion = opts.filter((a) => a.type === 'use' && ITEMS[a.item]?.heal).sort((x, y) => ITEMS[y.item].heal - ITEMS[x.item].heal)[0];
    if (potion) return pick(potion);
  }
  // A fight dragging on: leave.
  if (b.turn() >= 40) {
    const flee = find((a) => a.type === 'flee');
    if (flee) return pick(flee);
  }

  // The turn itself: the reader's search (tools/sim/battleBots.mjs), which plays out every order of the bar, the
  // cards and the enemies' answer on copies of the fight, so a trait, a counter and a Skill are weighed as they
  // fall. A pouch card is left out of it unless this is a hard fight.
  const choice = readerChoice(b, allowed, `pouch:${useCharged ? 1 : 0}:${keep.join('+')}`, style);
  // Nothing left to do and the fight going badly: flee it.
  if (choice.type === 'endTurn' && share <= 0.25 && need > 0 && need < p.health) {
    const flee = find((x) => x.type === 'flee');
    if (flee) return pick(flee);
  }
  return pick(choice);
}

// ---------------------------------------------------------------- the sanctuary

/**
 * Between expeditions: master what was proven and hone the mastered, while
 * insight lasts; when the next expedition sets out for a keeper or the stair
 * (`goalFor`, usually campaignGoal), pack PACK's cards for it; buy upgrades
 * (cheapest next level among BUY, while affordable); in the Workshop, study
 * every relic and sample that can be studied and do every project level that
 * can be done, requisitioning supplies for one short only of wood, stone or
 * herbs (it lasts, so it comes before crafting, which spends the same
 * materials); then craft cards, highest tier first, while the pouch has room.
 * Returns `{ bought: [id], researched: [id:level], studied: [relic|sample], crafted: [id], packed: [card], supplies: ['materials'], … }`.
 */
export function prepare(game, { goalFor = null, plan = null } = {}) {
  const build = plan?.build ?? null;
  // Equip any better carried gear first, then salvage spare gear for wood, stone and insight.
  const inv = game.player.inventory;
  for (const item of Object.keys(inv.items)) {
    const slot = slotOf(item);
    if (slot && countOf(inv, item) > 0 && gearWorth(item, game, plan) > gearWorth(inv.equipped[slot], game, plan)) equipAtSanctuary(game, item);
  }
  const salvaged = [];
  for (const item of Object.keys(inv.items)) {
    if (!slotOf(item)) continue;
    while (checkSalvage(game, item).ok) {
      if (!salvageAtSanctuary(game, item).ok) break;
      salvaged.push(item);
    }
  }
  const bought = [];
  // First what the road found: master every proven technique it can afford, the rarest first (systems/deck.js
  // masterProven), then hone the mastered ones for good (systems/sanctuaryPrep.js), then the upgrades.
  const mastered = [];
  for (;;) {
    const can = masteryView(game).proven.filter((m) => m.master.ok).sort((a, b) => planRank(plan, b.id) - planRank(plan, a.id) || b.cost - a.cost)[0];
    if (!can) break;
    masterProven(game, can.id);
    mastered.push(can.id);
  }
  const honed = [];
  while (checkRequisition(game, 'honeMastery').ok) {
    // A build bot hones its favoured, then on-build, masteries first, rarest first.
    const first = build ? masteryView(game).mastered.filter((m) => planRank(plan, m.id) > 0 && checkRequisition(game, 'honeMastery', m.id).ok)
      .sort((a, b) => planRank(plan, b.id) - planRank(plan, a.id) || RARITIES.indexOf(battleCardDef(b.id)?.rarity) - RARITIES.indexOf(battleCardDef(a.id)?.rarity))[0]?.id : undefined;
    const r = buyRequisition(game, 'honeMastery', first);
    if (!r.ok) break;
    honed.push(r.event.technique);
  }
  // Set 2 starting copies for the top 2 rarest/honed non-exhaust mastered techniques (1 for the rest).
  const doubleEligible = masteryView(game).mastered
    .filter((m) => {
      const def = battleCardDef(m.id);
      return def && !def.exhaust && (m.honed || RARITIES.indexOf(def.rarity) >= 2);
    })
    .sort((a, b) => (RARITIES.indexOf(battleCardDef(b.id)?.rarity) - RARITIES.indexOf(battleCardDef(a.id)?.rarity)) || (b.rank - a.rank));
  const doubled = new Set(doubleEligible.slice(0, 2).map((m) => m.id));
  for (const m of masteryView(game).mastered) {
    const want = build ? buildCopies(game, plan, m) : doubled.has(m.id) ? 2 : 1;
    if (m.copies !== want && !setMasteryCopies(game, m.id, want).ok && want === 0) setMasteryCopies(game, m.id, 1);
  }
  // Packing for the fight it means to pick (`goalFor`: campaignGoal) comes before the upgrades, or they would
  // spend the insight first; a goal the upgrades make it ready for (Survivor's health) is packed for after them.
  const packed = [];
  const goal = goalFor?.(game) ?? null;
  if (goal) packed.push(...packFor(game));
  for (;;) {
    const can = upgradeView(game).filter((u) => BUY.includes(u.id) && u.check.ok).sort((a, b) => a.cost - b.cost || BUY.indexOf(a.id) - BUY.indexOf(b.id))[0];
    if (!can) break;
    buyUpgrade(game, can.id);
    bought.push(can.id);
  }
  if (!goal && goalFor?.(game)) packed.push(...packFor(game));
  const researched = [];
  const supplies = [];
  for (;;) {
    let can = researchView(game).projects.find((p) => p.check.ok);
    // A project short only of wood, stone or herbs: supplies requisitioned for it.
    if (!can) {
      const times = supplyFor(game, SUPPLIES_MOST - supplies.length);
      if (times) { supplies.push(...Array(times).fill('materials')); can = researchView(game).projects.find((p) => p.check.ok); }
    }
    if (!can) break;
    const r = doResearch(game, can.id);
    researched.push(`${can.id}:${r.event.level}`);
  }
  // Studies after research: a sample a project still wants is kept for it.
  const studied = [];
  for (const s of researchView(game).studies) {
    const sample = s.target.sample;
    if (sample && countOf(game.player.inventory, sample) <= researchWant(game, sample)) continue;
    if (s.check.ok && study(game, s.target).ok) studied.push(s.target.relic ?? sample);
  }
  // Temper equipped gear (weapon, armor, charm) after research so Workshop projects always get materials first.
  const tempered = [];
  for (const slot of SLOTS) {
    while (checkTemper(game, slot).ok) {
      const r = temperAtSanctuary(game, slot);
      if (!r.ok) break;
      tempered.push(`${slot}:${r.event.to}`);
    }
  }
  const crafted = [];
  for (;;) {
    const can = craftView(game).filter((c) => c.check.ok).sort((a, b) => b.def.tier - a.def.tier)[0];
    if (!can) break;
    craft(game, can.id);
    crafted.push(can.id);
  }
  // Slot the best carried relics up to `relicSlotsOf(game)` (fills slots opened by Relic Case and swaps upgrades in).
  const carried = game.player.relics ?? [];
  const slots = relicSlotsOf(game);
  const rankOf = (id) => { const i = RELIC_RANK.indexOf(id); return i >= 0 ? i : RELIC_RANK.length; };
  const wantIdx = new Set(carried.map((r, i) => ({ i, rank: rankOf(r.id) }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i).slice(0, slots).map((x) => x.i));
  for (let i = 0; i < carried.length; i++) {
    if (carried[i].slotted && !wantIdx.has(i)) slotRelicAtSanctuary(game, i, carried[i].id, false);
  }
  const slotted = [];
  for (let i = 0; i < carried.length; i++) {
    if (!carried[i].slotted && wantIdx.has(i) && slotRelicAtSanctuary(game, i, carried[i].id, true).ok) {
      slotted.push(carried[i].id);
    }
  }
  // Socket the highest-ranked Heart owned (breaking ties by HEART_PREF).
  const hearts = heartsOf(game);
  const ownedKinds = Object.keys(hearts.owned).filter((k) => hearts.owned[k] > 0);
  let heart = hearts.set;
  if (ownedKinds.length) {
    const bestHeart = ownedKinds.sort((a, b) => (hearts.owned[b] - hearts.owned[a])
      || ((HEART_PREF.indexOf(a) + 1 || 99) - (HEART_PREF.indexOf(b) + 1 || 99)))[0];
    if (bestHeart !== hearts.set && setHeart(game, bestHeart).ok) heart = bestHeart;
  }
  return { bought, researched, studied, crafted, mastered, honed, salvaged, tempered, slotted, heart, packed, supplies };
}

/** Pack the cards of PACK, one of each while the pouch has room and insight lasts. Returns the cards packed. */
function packFor(game) {
  const out = [];
  for (const card of PACK) if (buyRequisition(game, card).ok) out.push(card);
  return out;
}

/**
 * Requisition supplies for the first Workshop project whose only unmet needs are wood, stone or herbs, when
 * `most` requisitions or fewer cover them and the insight is there. How many it bought (0: none).
 */
function supplyFor(game, most) {
  for (const id of PROJECT_IDS) {
    const unmet = (needsOf(game, id) ?? []).filter((n) => n.have < n.need);
    if (!unmet.length || !unmet.every((n) => n.kind === 'item' && SUPPLIES[n.id])) continue;
    const times = Math.max(...unmet.map((n) => Math.ceil((n.need - n.have) / SUPPLIES[n.id])));
    if (times > most || !checkRequisition(game, 'materials').ok || game.progress.insight < times * checkRequisition(game, 'materials').def.cost) continue;
    for (let i = 0; i < times; i++) buyRequisition(game, 'materials');
    return times;
  }
  return 0;
}

/** Distance tier of the player's hex (0 inner, 1 mid, 2 deep). */
export const tierHere = (game) => tierIndexOf(game.world, game.player.position);

/** Total charges in the pouch. */
export const chargesOf = (game) => (game.player.pouch ?? []).reduce((n, c) => n + c.charges, 0);

export { TERRAIN };
