/**
 * Expeditions (Task 12): one trip out from the sanctuary, from setting out
 * until the player returns or falls, and what each ending keeps.
 *
 *   game.expedition = { number, status: 'active' | 'ended', startTurn, knownAtStart, tally,
 *                       wake, wakeCarry, hurtCarry }
 *
 * `wake`, `wakeCarry` and `hurtCarry` are the Wake (W06, systems/wake.js),
 * which replaced G05's stamina, fatigue, hunger and nights and G09's
 * threat. They start at 0 with every expedition (systems/wake.js
 * freshWake), and when an expedition ends they go back to 0 and the
 * transient enemies the Wake brought are removed (systems/bands.js).
 *
 * *Expedition state*: the tally (steps, the farthest point reached and the
 * deepest distance tier entered (G10), the nearest it came to the pass
 * (`passNearest`, reach the pass), the peak Wake (W06), what was gathered
 * and found, enemies defeated, battles won and fled, places discovered and
 * explored (sites visited), charged cards found and left behind, and blueprints learned (G12), and
 * the charges of charged cards played in battle (G14)) is kept by the turn pipeline
 * (core/game.js `recordTurn`) from each turn's events, so it never drifts
 * from what actually happened. Hexes mapped are derived from map memory
 * (`knownCount − knownAtStart`).
 *
 * An expedition ends in one of two ways, both ordinary turns through the
 * pipeline:
 *  - **return**: the `return` action, taken on sanctuary ground (the ward)
 *    once the expedition has taken at least one turn. The pack is kept: the
 *    next expedition sets out with it, topped up with the starting kit's
 *    basics (`resupply`), a refilled battle pouch (G11) and the relics
 *    (W04), slotted as they were. At departure the player can choose
 *    up to two distinct unmastered techniques from the deck they brought home;
 *  - **defeat**: health reaches 0 (systems/combat.js carries the player
 *    home). Everything carried and worn is lost, and the pouch and the relics
 *    with it; the next expedition sets out with the basic starting kit, an
 *    empty pouch and no relics. Which relics are known stays (progress).
 *    W12: the pack and relics are left as remains where the player fell
 *    (systems/leads.js), with the insight not made safe at a waystone, to
 *    be recovered on a later expedition. Every set of remains is kept.
 * Either way the expedition is finished: its report goes into
 * `game.progress.history`, its insight is added to the balance
 * (systems/progression.js), and actions are refused (`noExpedition`) until
 * the player sets out again.
 *
 * What survives an ending is everything that is not expedition state: the
 * world and its seed, map memory (walked ground included), the journal,
 * world changes (spent nodes, used places), fallen enemies (they stay
 * fallen), the clock, insight, upgrades and blueprints (G12). Setting out (`beginExpedition`)
 * resets the rest: a fresh player at the sanctuary at full health (with the
 * Survivor bonus), the pack as above, the Wake at 0, and every
 * surviving enemy back home, healed and unaware.
 *
 * Simulation only (no DOM).
 */
import { relicRule, noteRule } from './relics.js';
import { relicDef } from '../data/relics.js';
import { HOLD, INSIGHT_RULES } from '../data/expeditionTuning.js';
import { createPlayer, PLAYER_BASE, STARTING_KIT } from '../entities/player.js';
import { SIGHT_RADIUS } from '../world/mapMemory.js';
import { hexDistance } from '../world/hex.js';
import { effectsOf } from '../data/upgrades.js';
import { PROJECTS } from '../data/research.js';
import { researchEffect } from './tools.js';
import { enterCountry } from './lords.js';
import { heldTrophies } from '../data/trophies.js';
import { SLOTS } from '../data/items.js';
import { createInventory, addItem, countOf, equip, equippedIn, roomFor, takeItems } from './inventory.js';
import { inSanctuaryWard } from './enemies.js';
import { discoverIn, sightIn, sightWithin } from './pois.js';
import { bringHeartHome } from './heartfall.js';
import { heartPower } from './hearts.js';
import { insightFor, INSIGHT } from './progression.js';
import { tierIndexOf, tierDef } from '../world/tiers.js';
import { clearPouch, leaveSpare, refillPouch } from './pouch.js';
import { startingDeck, deckLeftBehind, returnOffer } from './deck.js';
import { clearRelics } from './relics.js';
import { leaveRemains } from './leads.js';
import { turnLand } from './landShift.js';
import { hearWonders } from './wonders.js';
import { freshWake, bandIndexOf } from './wake.js';
import { weatheredSight } from './weather.js';
import { TERRAIN } from '../data/terrain.js';
import { MIN_SIGHT } from '../data/weather.js';
import { freshTravel } from './travelEvents.js';
import { giftOf } from '../data/wanderer.js';
import { wandererOf } from './wanderer.js';
import { ledgerTotal, ledgerStores, passLedgerSteps } from './ledger.js';

/** Sight bonus or penalty at the player's position, or at a hex being inspected. */
export function terrainSightOf(game, at = game?.player?.position) {
  const tile = at ? game?.world?.tileAt?.(at) : null;
  const t = tile?.terrain;
  const mod = tile?.sight ?? TERRAIN[t]?.sightModifier ?? 0;
  return mod < 0 ? (t === 'denseForest' ? -1 : 0) : mod;
}

/** The player's sight radius: base plus Cartographer, Wayfinder, and terrain vantage/cover, then weather. */
export const sightRadiusOf = (game) => game.world?.shipping?.mastSight?.(game.ship) ?? weatheredSight(
  game,
  Math.max(MIN_SIGHT, SIGHT_RADIUS + effectsOf(game).sight + (giftOf(game.player?.background).sight ?? 0) + terrainSightOf(game)),
);

/** The player's maximum health at the start of an expedition: the base plus Survivor and the background chosen (a Hardy one's). */
export const maxHealthOf = (game) => PLAYER_BASE.maxHealth + effectsOf(game).maxHealth + (giftOf(wandererOf(game).background).maxHealth ?? 0);

const emptyTally = () => ({
  steps: 0, farthest: 0, gathered: {}, found: {}, defeated: {}, places: 0, explored: 0, peakWake: 0,
  battlesWon: 0, battlesFled: 0, deepest: 0, cardsFound: {}, cardsLeft: {}, blueprints: [], crafted: {},
  cardsUsed: {}, lore: 0, studied: 0, kept: [], passNearest: null,
  // Insight: the Wake boost so far, in hundredths of a point (`boost`); what a waystone has made safe from
  // a fall (`secured`), and how much had been earned when it last did (`securedOf`: systems/waystones.js).
  boost: 0, secured: 0, securedOf: 0,
  // Spoils (systems/sites.js): the lone beasts beaten, the technique picks running with nothing rare in them, the rooms entered.
  beastWins: 0, dryPicks: 0, rooms: [],
});

/**
 * How far `h` is from the pass (docs/THE_CENTRE.md §4), or null on a map with none. The tally keeps the
 * least of it (`passNearest`): how near the expedition came to the end of the road.
 */
export const passDistanceOf = (game, h) => (game.world.pass ? hexDistance(h, game.world.pass.at) : null);
const nearer = (a, b) => (a === null ? b : b === null ? a : Math.min(a, b));

/**
 * What an event keeps for good, as the report lists it (`tally.kept`), or
 * null: a technique learned or mastered, a waystone attuned, a mark learned,
 * an inscription copied, a lead or lore found, a relic's catch learned, an
 * anomaly studied, a blueprint learned, the pass opened, a quest done. (A tier entered for
 * the first time ever is added by `recordTurn`, which knows the history.)
 */
export function keptOf(e) {
  switch (e.type) {
    case 'techniqueLearned': return { kind: 'technique', id: e.technique };
    case 'techniqueMastered': return { kind: 'mastered', id: e.technique };
    case 'techniqueProven': return { kind: 'proven', id: e.technique };
    case 'masteryRanked': return { kind: 'ranked', id: e.technique, rank: e.rank };
    case 'attuned': return { kind: 'waystone', name: e.name };
    case 'glyphLearned': return { kind: 'mark', id: e.glyph };
    case 'inscriptionCopied': return { kind: 'inscription', id: e.ring };
    case 'leadFound': return { kind: 'lead', id: e.lead };
    case 'loreFound': return { kind: 'lore', id: e.lore, name: e.title };
    case 'relicRevealed': return { kind: 'relic', id: e.relic };
    case 'anomalyStudied': return { kind: 'anomaly', id: e.kind, name: e.name };
    case 'blueprintLearned': return { kind: 'blueprint', id: e.blueprint };
    case 'passOpened': return { kind: 'pass', name: e.name };
    case 'heartKept': return e.gained ? { kind: 'heart', id: e.kind, name: e.name, rank: e.rank } : null;
    case 'lordSlain': return { kind: 'trophy', id: e.enemy };
    case 'countryEntered': return e.first ? { kind: 'country', id: e.country, name: e.name } : null;
    case 'wonderAnswered': return e.gained ? { kind: 'wildsong', id: e.country, rank: e.rank } : null;
    case 'questDone': return { kind: 'quest', id: e.quest, insight: e.insight };
    default: return null;
  }
}

// The report counts newly charted ground on both sides of the stair.
const mappedTotal = game => game.memory.knownCount + ((game.inactiveZone ?? game.keptZone)?.knownCount ?? 0);

/** A new active expedition starting now (after the start's sight has been observed). */
export function createExpedition(game, number) {
  return {
    number, status: 'active', startTurn: game.clock.turn, knownAtStart: mappedTotal(game),
    tally: { ...emptyTally(), passNearest: passDistanceOf(game, game.player.position) },
    hound: null, // W10: systems/hound.js
    wakestorm: null, // systems/wakestorm.js
    camped: false, // the one camp of the expedition (systems/camp.js)
    heart: null, // Heartfall: the Heart carried (systems/heartfall.js)
    ...freshWake(),
    ...freshTravel(),
  };
}

const isActive = (game) => game.expedition?.status === 'active';
const add = (bundle, id, n) => { bundle[id] = (bundle[id] ?? 0) + n; };
const addBundle = (bundle, from) => { for (const [id, n] of Object.entries(from ?? {})) add(bundle, id, n); };
const copyPack = (inv) => ({ items: { ...inv.items }, equipped: { ...inv.equipped } });

/**
 * How hard a foe was to fell, to pick the run's toughest: the Stair-warden above a keeper or a champion above an
 * elite above a site's guard above the rest, then by its health.
 */
function foeWeight(f) {
  const rank = f.guardian ? 4 : f.keeper || f.lord || f.affixes.length >= 2 ? 3 : f.affixes.length === 1 ? 2 : f.guard ? 1 : 0;
  return rank * 1000 + f.maxHealth;
}

/** The expedition so far, as a report would show it (also used for the finished report). */
export function summarize(game) {
  const x = game.expedition;
  const t = x.tally;
  const mapped = Math.max(0, mappedTotal(game) - x.knownAtStart); // (less, where a voyage was put aside: persistence.js)
  const summary = {
    number: x.number, startTurn: x.startTurn, endTurn: game.clock.turn, turns: game.clock.turn - x.startTurn,
    steps: t.steps, farthest: t.farthest, mapped, passNearest: t.passNearest ?? null,
    gathered: { ...t.gathered }, found: { ...t.found }, defeated: { ...t.defeated },
    places: t.places, explored: t.explored, peakWake: t.peakWake ?? 0,
    battlesWon: t.battlesWon ?? 0, battlesFled: t.battlesFled ?? 0, deepest: t.deepest ?? 0,
    cardsFound: { ...(t.cardsFound ?? {}) }, cardsLeft: { ...(t.cardsLeft ?? {}) }, blueprints: [...(t.blueprints ?? [])],
    crafted: { ...(t.crafted ?? {}) }, cardsUsed: { ...(t.cardsUsed ?? {}) },
    lore: t.lore ?? 0, studied: t.studied ?? 0, boost: t.boost ?? 0,
    ...(t.proofInsight ? { proofInsight: t.proofInsight } : {}),
    // What the expedition kept for good (`keptOf`), in the order it happened.
    kept: (t.kept ?? []).map((k) => ({ ...k })),
    // The run's highlights (ui/expeditionText.js reportHighlights): its heaviest blow and the toughest foe it felled.
    bestHit: t.bestHit ? { ...t.bestHit } : null, felled: t.felled ? { ...t.felled, affixes: [...t.felled.affixes] } : null,
  };
  summary.insight = insightFor(summary);
  return summary;
}

// ---------------------------------------------------------------- returning

/** Can the player end the expedition here by returning? (changes nothing) */
export function checkReturn(game) {
  if (!isActive(game)) return { ok: false, reason: 'noExpedition' };
  if (game.world.harbour || !inSanctuaryWard(game.world, game.player.position)) return { ok: false, reason: 'notAtSanctuary' };
  if (game.clock.turn === game.expedition.startTurn) return { ok: false, reason: 'notStarted' };
  return { ok: true };
}

/** The `return` action's effect (validated): step onto the sanctuary itself. */
export function returnHome(game) {
  const s = game.world.sanctuary;
  game.player.position = { q: s.q, r: s.r };
  return [{ type: 'returned', number: game.expedition.number }];
}

/**
 * A `tierEntered { tier, name, index }` event (G10) if the player now stands
 * in a distance tier further out than any this expedition has reached, else
 * null. The move action reports it; the tally records it.
 */
export function tierEnteredEvent(game) {
  if (!isActive(game)) return null;
  const index = tierIndexOf(game.world, game.player.position);
  if (index <= (game.expedition.tally.deepest ?? 0)) return null;
  const def = tierDef(index);
  return { type: 'tierEntered', tier: def.id, name: def.name, index };
}

// ---------------------------------------------------------------- the tally and the ending

/**
 * Add one successful turn to the tally (the turn pipeline calls this after
 * logging). A `returned` or `defeated` event finishes the expedition; the
 * finished report is returned, else null.
 * @param {object} game
 * @param {{ action: object, events: object[] }} turn
 */
export function recordTurn(game, { action, events }) {
  if (!isActive(game)) return null;
  const t = game.expedition.tally;
  const home = game.world.sanctuary;
  if (action.type === 'move') t.steps += 1;
  t.farthest = Math.max(t.farthest, hexDistance(game.player.position, home));
  t.passNearest = nearer(t.passNearest ?? null, passDistanceOf(game, game.player.position));
  let ending = null;
  // The Wake boost (INSIGHT_RULES.boostByBand): what this turn found is worth more by the band the land is in now.
  const boost = INSIGHT_RULES.boostByBand[bandIndexOf(game)] ?? 0;
  const boosted = (points) => { if (boost > 0 && points > 0) t.boost = (t.boost ?? 0) + points * boost; };
  for (const e of events) {
    const kept = keptOf(e);
    if (kept) (t.kept ??= []).push(kept);
    // A tier entered for the first time ever (no expedition before reached it) is kept for good too.
    if (e.type === 'tierEntered' && e.index > (t.deepest ?? 0) && game.progress.history.every((r) => (r.deepest ?? 0) < e.index)) {
      (t.kept ??= []).push({ kind: 'tier', id: e.tier, name: e.name });
    }
    switch (e.type) {
      case 'gathered': add(t.gathered, e.resource, e.amount); break;
      case 'discovered': t.places += 1; boosted(INSIGHT.place); break;
      case 'interacted':
        if (!e.again) { t.explored += 1; boosted(INSIGHT.explored); }
        addBundle(t.found, e.found);
        break;
      case 'enemyDefeated': {
        add(t.defeated, e.enemy, 1);
        addBundle(t.found, e.loot);
        const foe = { enemy: e.enemy, affixes: [...(e.affixes ?? [])], guard: !!e.guard, guardian: !!e.guardian, ...(e.keeper ? { keeper: true } : {}), ...(e.lord ? { lord: true } : {}), maxHealth: e.maxHealth ?? 0 };
        if (!t.felled || foeWeight(foe) > foeWeight(t.felled)) t.felled = foe;
        break;
      }
      // A blow of yours in a battle: the heaviest is kept.
      case 'battleStrike': case 'battleBurst': case 'battleSplash':
        // (`verb`: the bar's Attack, by the weapon's word for it.)
        if (e.damage > (t.bestHit?.damage ?? 0)) t.bestHit = { damage: e.damage, card: e.card ?? null, ...(e.verb ? { verb: e.verb } : {}) };
        break;
      // What a site's scene or a find on its floor actually added to the pack.
      case 'eventResolved': case 'eventContinued': case 'rewardPicked': case 'nookFound':
        addBundle(t.found, e.found);
        if (e.type === 'rewardPicked') {
          for (const a of e.applied ?? []) if (a.kind === 'proofInsight') t.proofInsight = (t.proofInsight ?? 0) + a.insight;
        }
        break;
      case 'defeated':
        t.farthest = Math.max(t.farthest, hexDistance(e.at, home));
        t.passNearest = nearer(t.passNearest ?? null, passDistanceOf(game, e.at));
        ending = e;
        break;
      case 'returned': ending = e; break;
      case 'tierEntered':
        boosted(Math.max(0, e.index - (t.deepest ?? 0)) * INSIGHT.tier);
        t.deepest = Math.max(t.deepest ?? 0, e.index);
        break;
      // W13: lore read and anomaly kinds studied earn insight (systems/progression.js).
      case 'loreFound': t.lore = (t.lore ?? 0) + 1; boosted(INSIGHT.lore); break;
      case 'anomalyStudied': t.studied = (t.studied ?? 0) + 1; boosted(INSIGHT.studied); break;
      // Out of a place ahead of its fall (systems/collapse.js): the last to see it, which counts as one more place explored.
      case 'collapseEscaped':
      case 'wonderAnswered': t.explored += 1; boosted(INSIGHT.explored); break;
      // Insight taken back from your remains (systems/leads.js): banked when this expedition ends, whatever its end.
      case 'remainsRecovered': if (e.insight > 0) t.recovered = (t.recovered ?? 0) + e.insight; break;
      // G12: charged cards found (into the pouch, or left behind when it was full) and blueprints learned.
      case 'cardFound': add(e.left ? (t.cardsLeft ??= {}) : (t.cardsFound ??= {}), e.card, 1); break;
      // One that waited for room, put in after all: found, not left.
      case 'cardSwapped':
        if (t.cardsLeft?.[e.card] > 1) t.cardsLeft[e.card] -= 1; else if (t.cardsLeft) delete t.cardsLeft[e.card];
        add((t.cardsFound ??= {}), e.card, 1);
        break;
      case 'blueprintLearned': (t.blueprints ??= []).push(e.blueprint); break;
      case 'battleEnded':
        addBundle((t.cardsUsed ??= {}), e.chargesUsed);
        if (e.outcome === 'won') t.battlesWon = (t.battlesWon ?? 0) + 1;
        else if (e.outcome === 'fled') t.battlesFled = (t.battlesFled ?? 0) + 1;
        break;
      default: break;
    }
  }
  return ending ? finishExpedition(game, ending) : null;
}

/** The bonus for bringing this expedition home now. A preview never pays it. */
export function returnYield(game) {
  const rewards = {};
  if (!isActive(game)) return rewards;
  const tally = game.expedition.tally;
  const earned = { herbGarden: tally.gathered?.herbs > 0, stoneYard: tally.battlesWon > 0, scribeDesk: tally.explored > 0 };
  for (const [id, deed] of Object.entries(earned)) {
    const level = researchEffect(game, id);
    if (deed && level) addBundle(rewards, PROJECTS[id].yields[level - 1]);
  }
  return rewards;
}

/** The pack in the report remains a record of what came in from the field. */
function collectHomeYield(game, report) {
  const { insight, ...materials } = returnYield(game);
  const { taken } = takeItems(game.player.inventory, materials);
  if (insight) {
    taken.insight = insight;
    report.insight.banked += insight;
  }
  if (Object.keys(taken).length) report.homeYield = taken;
}

/**
 * End the active expedition with the `returned` or `defeated` event `e`.
 * The report records what the pack held when it ended: kept on a return,
 * lost (and emptied) on a defeat.
 *
 * Insight (`report.insight`, besides what earned it): a return banks all
 * the expedition earned (`total`). A defeat banks only what a waystone had
 * made safe (`secured`, systems/waystones.js secureInsight) and leaves all
 * the rest with the remains (`left`), or loses it (`lost`) when no remains
 * are left (a fall inside the ward). Insight taken back from older remains
 * on this expedition (`recovered`) is banked whole either way. `banked` is
 * what goes on the balance and in the Company's Ledger (systems/ledger.js).
 */
export function finishExpedition(game, e) {
  if (!isActive(game)) return null;
  game.interior = null; // (a fall inside a cave leaves it: systems/interior.js)
  const outcome = e.type === 'defeated' ? 'defeated' : 'returned';
  const report = {
    ...summarize(game), outcome, cause: outcome === 'defeated' ? e.enemy ?? (e.wake ? 'wake' : e.wakestorm ? 'wakestorm' : e.heartfall ? 'heartfall' : e.mirefog ? 'mirefog' : null) : null,
    pack: copyPack(game.player.inventory),
    // What of the run deck goes with the expedition (systems/deck.js): techniques not mastered, hones not kept.
    deckLeft: deckLeftBehind(game),
  };
  const earned = report.insight.total;
  const recovered = game.expedition.tally.recovered ?? 0;
  const secured = Math.min(earned, game.expedition.tally.secured ?? 0);
  const share = outcome === 'defeated' ? fallenShare(earned, secured) : { banked: earned, left: 0 };
  report.insight = { ...report.insight, recovered, secured, banked: share.banked + recovered, left: 0, lost: 0 };
  // Heartfall: a Heart carried home is kept for good (systems/heartfall.js); one that fell with you stays with your remains.
  const carried = game.expedition.heart ?? null;
  let heartInsight = 0;
  if (carried && outcome === 'returned') {
    const home = bringHeartHome(game);
    heartInsight = home.insight;
    report.heart = { kind: home.event.kind, rank: home.event.rank, gained: home.event.gained, set: home.event.set, insight: home.insight };
    if (home.event.gained) report.kept = [...report.kept, { kind: 'heart', id: home.event.kind, name: home.event.name, rank: home.event.rank }];
  }
  if (outcome === 'defeated') {
    // W12: the pack, the relics and the insight not made safe stay where you fell.
    const remains = leaveRemains(game, e.at, share.left, carried ? { kind: carried.kind, rank: carried.rank } : null);
    if (carried) report.heart = { kind: carried.kind, rank: carried.rank, left: !!remains, lost: !remains };
    game.expedition.heart = null;
    report.insight[remains ? 'left' : 'lost'] = share.left;
    game.player.inventory = createInventory();
    game.player.deck = startingDeck(game); // no temporary cards, cuts or hones in a fallen pack
    clearPouch(game); // G11: the pouch is lost with the pack
    clearRelics(game); // W04: and so are the relics, slotted or not
  }
  // A card found on the last turn with the pouch full (a hold's last beast) was left, as its find said. Kept waiting, it
  // would spoil every save made at home from the moment the pouch had room for it (systems/pouch.js spareProblem).
  leaveSpare(game);
  if (outcome === 'returned') collectHomeYield(game, report);
  // Home safe, the cards that came back in the pouch are made up to their full charges (systems/pouch.js).
  if (outcome === 'returned') refillPouch(game);
  game.expedition.status = 'ended';
  delete game.expedition.wonder;
  delete game.expedition.songs;
  // A scene still open goes with the expedition: a fall on the turn a site's scene opened (the Wakestorm
  // striking as it is opened) left it open into the next one, at a site the land may since have turned over.
  if (game.scene) game.scene = null;
  // W06: the land settles. The Wake is back to 0 and the extra enemies it brought are gone
  // (the next set-out resets it anyway; the save checks rely on it).
  Object.assign(game.expedition, freshWake(), freshTravel());
  game.enemies.removeTransient();
  if (heartInsight) report.insight = { ...report.insight, heart: heartInsight, banked: report.insight.banked + heartInsight };
  const banked = report.insight.banked;
  game.progress.insight += banked;
  // The Company's Ledger (systems/ledger.js): lifetime insight banked, and the steps this expedition's passed.
  const before = ledgerTotal(game);
  report.ledger = { before, after: before + banked, steps: passLedgerSteps(game, before, before + banked) };
  game.progress.history.push(report);
  return report;
}

/**
 * A defeat's insight: `{ banked, left }`. Only what a waystone made safe
 * (`secured`) is banked; all the rest is left where you fell.
 */
export function fallenShare(earned, secured = 0) {
  const banked = Math.max(0, Math.min(earned, secured));
  return { banked, left: earned - banked };
}

/** The last finished expedition's report, or null. */
export const lastReport = (game) => game.progress.history.at(-1) ?? null;

// ---------------------------------------------------------------- setting out

/**
 * The pack a returning player sets out with again: what they brought back,
 * topped up to the starting kit's supplies, and the kit's gear worn in any
 * empty slot (a spare one carried is put on first). Changes `inventory`.
 */
export function resupply(inventory) {
  for (const [id, n] of Object.entries(STARTING_KIT.items)) {
    const have = countOf(inventory, id);
    if (have < n) addItem(inventory, id, n - have);
  }
  for (const slot of SLOTS) {
    const id = STARTING_KIT.equipped[slot];
    if (!id || equippedIn(inventory, slot)) continue;
    if (countOf(inventory, id) === 0) addItem(inventory, id, 1);
    equip(inventory, id);
  }
  return inventory;
}

/** Can a new expedition set out now? (changes nothing) */
export function checkSetOut(game, carry = []) {
  if (isActive(game)) return { ok: false, reason: 'onExpedition' };
  if (!Array.isArray(carry)) return { ok: false, reason: 'badTechnique' };
  if (carry.length) {
    const { choices, limit } = returnOffer(game);
    if (carry.length > limit) return { ok: false, reason: 'badTechnique' };
    // Remove each choice as we check it so a second copy is never eligible.
    const available = new Set(choices);
    for (const id of carry) if (!available.delete(id)) return { ok: false, reason: 'badTechnique' };
  }
  return { ok: true };
}

/**
 * Start the next expedition (checked). Resets expedition state only: a new
 * player at the sanctuary (Survivor health; the pack kept on a return,
 * the starting kit after a defeat), surviving enemies home and unaware.
 * W09: `from`, an attuned waystone (systems/waystones.js checkStartAt), sets
 * out from there instead, with the Wake at HOLD.setOutWake. `carry` lists
 * the techniques chosen after a safe return, without their road hones.
 */
export function beginExpedition(game, { from = null, carry = [] } = {}) {
  const last = lastReport(game);
  const number = (game.expedition?.number ?? 0) + 1;
  const kept = last?.outcome === 'returned';
  // On defeat, finishExpedition emptied the pack; resupply tops up STARTING_KIT while preserving any Sanctuary requisitions.
  const inventory = resupply(kept ? game.player.inventory : game.player.inventory ?? createInventory());
  // The Company's Ledger's stores (systems/ledger.js), on top of the kit, as far as the pack holds them.
  for (const [id, n] of Object.entries(ledgerStores(game))) {
    const fits = Math.min(n, roomFor(inventory, id));
    if (fits > 0) addItem(inventory, id, fits);
  }
  // The pouch as it is now: a defeat emptied it (finishExpedition), and crafting at the sanctuary (G13) may have added to it.
  const pouch = game.player.pouch ?? [];
  // W04: the relics as they are now (a defeat lost them), slotted as they were.
  const relics = game.player.relics ?? [];
  // W10: a slotted Iron Seed (`maxHealth`) adds to maximum health (relics carry over on a return).
  const relicHealth = (relics ?? []).filter((r) => r.slotted).reduce((n, r) => n + (relicDef(r.id)?.rules.maxHealth ?? 0), 0);
  const deck = startingDeck(game);
  deck.techniques.push(...carry);
  // The background chosen at the sanctuary (systems/wanderer.js) is taken on now, for the whole expedition.
  game.player = createPlayer(from ?? game.world.sanctuary, {
    maxHealth: maxHealthOf(game) + relicHealth, inventory, pouch, relics, deck, background: wandererOf(game).background, trophies: heldTrophies(game.progress),
  });
  game.enemies.reset();
  game.battle = null;
  game.interior = null;
  const newly = game.memory.observe(game.player.position, sightRadiusOf(game)).newly;
  // The land has turned over since the last expedition: some spent sites have changed (systems/landShift.js).
  const turned = turnLand(game, number);
  game.expedition = createExpedition(game, number);
  enterCountry(game); // (the country it sets out in is not news)
  // W09: from a waystone the Wake starts at HOLD.setOutWake; W10: an Iron Seed (`startWake`) starts it higher.
  const startWake = Math.max(from ? HOLD.setOutWake : 0, relicRule(game, 'startWake'));
  game.expedition.wake = startWake;
  game.expedition.tally.peakWake = startWake;
  const seedCatch = relicRule(game, 'startWake') > 0 ? noteRule(game, 'startWake') : [];
  // W05: discovered after the expedition begins, so a site's event is drawn for this expedition.
  // The Noon-seed (a Heart in the socket, systems/hearts.js): every site within its reach is sighted from the start.
  const found = [...discoverIn(game, newly), ...sightIn(game), ...sightWithin(game, heartPower(game, 'hollowLight')), ...hearWonders(game)];
  // G13: the cards crafted at the sanctuary since the last ending go into this expedition's report.
  game.expedition.tally.crafted = { ...(game.progress.prepared ?? {}) };
  game.progress.prepared = {};
  const start = from ? { from: { q: from.q, r: from.r }, fromName: game.world.poiAt(from)?.name ?? 'Waystone' } : {};
  return [{ type: 'setOut', number, maxHealth: game.player.maxHealth, sight: sightRadiusOf(game), ...(carry.length ? { carry: [...carry] } : {}), ...(startWake ? { wake: startWake } : {}), ...start }, ...turned, ...seedCatch, ...found];
}
