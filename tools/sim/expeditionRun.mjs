/**
 * One run of the expedition sim (tools/sim/expeditions.mjs): several
 * expeditions on one seeded world by one strategy, through the real turn
 * pipeline, and a record of each. Kept apart from the report so a run can be
 * played on a worker thread (tools/sim/runWorker.mjs): a run is seeded and the
 * policy has no randomness of its own, so where it is played changes nothing.
 */
import { createWorld } from '../../src/world/world.js';
import { WORLD } from '../../src/data/expeditionTuning.js';
import { createGame, createTurnSystem, setOut } from '../../src/core/game.js';
import { createCombatReactions, battleRulesOf } from '../../src/systems/battleFlow.js';
import { battlePlayerFrom } from '../../src/systems/battle.js';
import { ENEMY_TYPES } from '../../src/data/enemies.js';
import { lastReport } from '../../src/systems/expedition.js';
import { PACK, STRATEGIES, createExplorer, battleChoice, sceneChoice, prepare, chargesOf, masteryRank, disciplinesOf, setOutFrom, campaignGoal, strengthOf, returnCarry, onBuild, favoured } from './policy.mjs';
import { sealsOf, isKeeper } from '../../src/systems/keepers.js';
import { isPassOpen } from '../../src/systems/relics.js';
import { tierOf } from '../../src/world/tiers.js';
import { sceneEvent, scenePick, LEAVE_HINT } from '../../src/systems/sites.js';
import { songRanks, voices } from '../../src/systems/wildsongs.js';
import { SLOTS, itemDef, baseOf } from '../../src/data/items.js';
import { hexKey } from '../../src/world/hex.js';
import { leadsOf } from '../../src/systems/leads.js';

const WORLD_RADIUS = WORLD.radius; // as src/main.js
/** Safety cap: actions per expedition (a stuck policy is reported, not looped forever). */
const MAX_ACTIONS = 6000;

/** Play one expedition (the game is between expeditions, or at the start of the first). Returns its record. */
function playExpedition(game, turns, strategy, spend, mastery = true, from = null, goal = null, fellIn = {}) {
  const explorer = createExplorer(STRATEGIES[strategy], { goal, fellIn });
  const x = game.expedition;
  const rec = {
    number: x.number, chargesStart: chargesOf(game), pouchStart: game.player.pouch.length,
    atRestless: null, battles: [], stuck: false, refused: {}, used: {}, wakestorm: null,
    // Where it set out from (the sanctuary or a waystone's tier), how it came home, what it left be and took back.
    from: from ? `waystone (${tierOf(game.world, from)})` : 'sanctuary', via: null, leftBe: 0, recovered: false,
    // Mastery (systems/deck.js): how many techniques this expedition's deck started with.
    mastered: (game.progress.mastered ?? []).length,
    // The campaign (policy.mjs campaignGoal): what it set out for, if anything ('keep' or 'stair', and whose).
    goal: goal ? { kind: goal.kind, enemy: goal.enemy } : null,
    // Wildsongs: songs sung (by country), wonders answered, and the pieces they left.
    sung: {}, answered: 0, gifts: [], songFights: 0,
    // Tactics: road camp, Hearts lifted, warden doors solved, cards cut, set aside, and pouch swaps.
    camped: false, heartsLifted: 0, doorsSolved: 0, cardsCut: 0, cardsAside: 0, cardsSwapped: 0,
    // Leads (systems/leads.js): given by a scene, and their sites searched.
    leadsFound: 0, leadsSearched: 0,
  };
  let battle = null;
  let actions = 0;
  let holding = false; // a waystone's hold has just begun
  while (game.expedition.status === 'active') {
    if (++actions > MAX_ACTIONS) { rec.stuck = true; break; }
    if (game.battle && !battle) {
      battle = {
        wake: game.expedition.wake, health: game.player.health, maxHealth: game.player.maxHealth,
        pouch: chargesOf(game), enemies: game.battle.enemies().map((e) => e.type), tier: null,
        // Was it a fight for a held site (data/guards.js)?
        guard: game.battle.enemies().some((e) => !!game.enemies.list.find((x) => x.id === e.id)?.site),
        hold: holding,
        // A fight song held for it (systems/wildsongs.js: the rank it was sung at).
        song: game.expedition.songs?.star ? 'ashlands' : game.expedition.songs?.guard ? 'barrowdowns' : null,
        // How close it was: the lowest health in the fight, and the health healed by items used in it.
        lowest: game.player.health, healed: 0,
      };
      holding = false;
      // The Stair-warden or a keeper of the stair's seals: what the wanderer brought to it, to be fought again in the
      // lab (tools/sim/warden.mjs, tools/sim/keepers.mjs). A keeper's Rage for the seals already broken is kept.
      if (game.battle.enemies().some((e) => ENEMY_TYPES[e.type]?.guardian || ENEMY_TYPES[e.type]?.keeper)) {
        const ids = new Set(game.battle.enemies().map((e) => e.id));
        battle.arrival = {
          player: battlePlayerFrom(game.player),
          rules: battleRulesOf(game, game.enemies.list.filter((e) => ids.has(e.id))),
          enemies: game.battle.serialize().enemies.map(({ id, type, home, health, maxHealth, attack, charge, affixes, cracked, rage }) => ({ id, type, home, health, maxHealth, attack, charge, affixes, cracked, startingRage: rage ?? 0 })),
        };
      }
    }
    const scene = !game.battle && game.scene;
    // Set out for a keeper or the stair: the cards packed for it are kept for that fight until it has been had.
    const reserve = goal && !rec.battles.some((b) => b.enemies.some((t) => isKeeper(t) || ENEMY_TYPES[t]?.guardian)) ? PACK : [];
    const action = game.battle ? battleChoice(game, { spend, style: STRATEGIES[strategy].style, reserve }) : scene ? sceneChoice(game, { mastery, strategy: STRATEGIES[strategy], picks: 'rarest' }) : explorer.next(game);
    const ev = scene ? sceneEvent(game) : null;
    const pk = scene ? scenePick(game) : null;
    if (scene && action.type === 'eventChoose' && ev?.options[action.option]?.risk === LEAVE_HINT) rec.leftBe += 1;
    const isDoorSpeak = scene && action.type === 'eventChoose' && ev?.puzzle === 'door' && ev.options[action.option]?.speak !== undefined;
    const isCardCut = scene && action.type === 'eventPick' && action.choice !== null && pk?.pool === 'cut';
    const r = turns.perform(game, action);
    if (!r.ok) {
      rec.refused[r.reason] = (rec.refused[r.reason] ?? 0) + 1;
      if (game.battle) throw new Error(`battle action refused: ${r.reason}`);
      if (scene) throw new Error(`scene option refused: ${r.reason}`);
    } else {
      if (isDoorSpeak) rec.doorsSolved += 1;
      if (isCardCut) rec.cardsCut += 1;
      if (battle) battle.lowest = Math.min(battle.lowest, game.player.health);
      for (const e of r.events) {
        if (e.type === 'battleUsed' && battle) battle.healed += e.healed ?? 0;
        if (e.type === 'wakeBand' && e.band === 'restless' && !rec.atRestless) {
          rec.atRestless = { sites: game.expedition.tally.explored, farthest: game.expedition.tally.farthest, charges: chargesOf(game) };
        }
        if (e.type === 'used' || e.type === 'battleUsed') rec.used[e.item] = (rec.used[e.item] ?? 0) + 1;
        if (e.type === 'wakestormStruck') rec.wakestorm = e.shelter ? 'sheltered' : 'caught';
        if (e.type === 'returned') rec.via = e.via ?? 'sanctuary';
        if (e.type === 'holdStarted') holding = true;
        if (e.type === 'remainsRecovered') rec.recovered = true;
        if (e.type === 'campMade') rec.camped = true;
        if (e.type === 'heartLifted') rec.heartsLifted += 1;
        if (e.type === 'leadFound') rec.leadsFound += 1;
        if (e.type === 'leadSearched') rec.leadsSearched += 1;
        if (e.type === 'cardSetAside' && e.aside) rec.cardsAside += 1;
        if (e.type === 'cardSwapped' && e.out) rec.cardsSwapped += 1;
        if (e.type === 'songSung') rec.sung[e.country] = (rec.sung[e.country] ?? 0) + 1;
        if (e.type === 'wonderAnswered') { rec.answered += 1; if (e.gift) rec.gifts.push(e.gift); }
        if (e.type === 'battleEnded' && battle) {
          rec.battles.push({ ...battle, outcome: e.outcome, healthAfter: game.player.health, used: Object.values(e.chargesUsed ?? {}).reduce((a, b) => a + b, 0),
            // The cards packed for a picked fight (policy.mjs PACK) that were spent in it, packed or crafted.
            packedUsed: Object.keys(e.chargesUsed ?? {}).filter((id) => PACK.includes(id)) });
          battle = null;
        }
      }
    }
    if (!game.battle && !scene) explorer.note(game, action, r);
  }
  if (game.expedition.status === 'active') return { ...rec, outcome: 'stuck' };
  const rep = lastReport(game);
  return {
    ...rec, outcome: rep.outcome, cause: rep.cause, peakWake: rep.peakWake, sites: rep.explored, mapped: rep.mapped,
    turns: rep.turns, deepest: rep.deepest, farthest: rep.farthest, passNearest: rep.passNearest, insight: rep.insight.banked,
    // Insight (systems/expedition.js finishExpedition): earned, left with the remains or lost on a defeat, taken back from remains.
    earned: rep.insight.total, insightLeft: rep.insight.left ?? 0, insightLost: rep.insight.lost ?? 0, insightRecovered: rep.insight.recovered ?? 0,
    // The Wake boost's share of what was earned, and what a waystone had made safe.
    insightWake: rep.insight.wake ?? 0, insightSecured: rep.insight.secured ?? 0,
    chargesLeft: chargesOf(game), turnedAt: explorer.turnedAt,
    cardsFound: Object.values(rep.cardsFound).reduce((a, b) => a + b, 0),
    // What lasts: things kept for good, and the Company's Ledger after this expedition (systems/ledger.js).
    kept: (rep.kept ?? []).length, keptKinds: (rep.kept ?? []).map((k) => k.kind),
    ledger: rep.ledger?.after ?? 0, ledgerSteps: (rep.ledger?.steps ?? []).map((e) => e.step),
    // The stair (systems/keepers.js): its seals broken by the end of this expedition, how many it needs, and whether it is open.
    seals: sealsOf(game).won, sealsNeeded: sealsOf(game).needed, stairOpen: isPassOpen(game),
    // Wildsongs after this expedition: the songs known and at rank II, the voices, and the pieces the land made being worn.
    songs: Object.keys(songRanks(game)), songsII: Object.entries(songRanks(game)).filter(([, r]) => r === 2).map(([c]) => c), voices: voices(game).max,
    wornGifts: SLOTS.map((s) => game.player.inventory.equipped[s]).filter((id) => itemDef(id)?.wonder),
    heartSocket: game.progress?.hearts?.set ?? null,
    // Lore fragments read by the end of this expedition, and the leads still open (found, their site not searched).
    lore: (game.progress.lore ?? []).length, leadsOpen: leadsOf(game).filter((l) => !l.done).length,
    slottedRelics: (game.player.relics ?? []).filter((r) => r.slotted).map((r) => r.id),
  };
}

// Single-entry cache for the immutable generated world: running multiple strategies on the same seed reuses it.
let cachedSeed = null;
let cachedWorld = null;
function worldFor(seed) {
  if (seed !== cachedSeed) {
    cachedSeed = seed;
    cachedWorld = createWorld(seed, WORLD_RADIUS);
  }
  return cachedWorld;
}

/**
 * A run: `expeditions` expeditions on world `seed`, buying and crafting between them.
 * `endgame`: each expedition sets out for a keeper or the stair once the strategy dares it (policy.mjs
 * campaignGoal); without it the bots only explore, as they did before the keepers.
 */
export function playRun(seed, strategy, { expeditions, spend, mastery = true, endgame = true }) {
  // The keepers that beat it or drove it off, and how strong it was then (policy.mjs campaignGoal).
  const lost = {};
  const goalFor = (game) => (endgame ? campaignGoal(game, STRATEGIES[strategy], game.world.sanctuary, lost) : null);
  const noteKeepers = (rec, strength) => {
    for (const b of rec.battles ?? []) if (b.outcome !== 'won') for (const t of b.enemies) if (isKeeper(t)) lost[t] = strength;
  };
  // The waystones it set out from and then lost a fight, and how strong it was then (policy.mjs setOutFrom);
  // the expeditions lost to a fight, and how strong it was then (their remains: policy.mjs pickTarget).
  const fell = {};
  const fellIn = {};
  const noteFall = (rec, from, strength) => {
    if (!rec.battles.some((b) => b.outcome === 'defeated')) return;
    fellIn[rec.number] = strength;
    if (from) fell[hexKey(from)] = strength;
  };
  const game = createGame(worldFor(seed));
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const out = [];
  for (let i = 0; i < expeditions; i++) {
    if (i > 0) {
      const prep = prepare(game, { goalFor, plan: STRATEGIES[strategy] });
      const goal = goalFor(game);
      const from = setOutFrom(game, goal, fell);
      const carry = returnCarry(game, STRATEGIES[strategy]);
      const v = setOut(game, { from, carry });
      if (!v.ok) throw new Error(`could not set out: ${v.reason}`);
      // How focused the deck it set out with is: technique copies, and those carrying the build bots' tags.
      const techs = game.player.deck?.techniques ?? [];
      const plan = STRATEGIES[strategy];
      const focus = {
        total: techs.length, bleed: techs.filter((id) => onBuild('bleed', id)).length, spell: techs.filter((id) => onBuild('spell', id)).length,
        // The drainer's own: its favoured technique copies, and the weapon it wore.
        ...(plan.favour || plan.favourFocus ? { favoured: techs.filter((id) => favoured(plan, id)).length, weapon: baseOf(game.player.inventory.equipped.weapon ?? '') || null } : {}),
      };
      const strength = strengthOf(game);
      const rec = playExpedition(game, turns, strategy, spend, mastery, from, goal, fellIn);
      noteKeepers(rec, strength);
      noteFall(rec, from, strength);
      out.push({
        seed, strategy, ...rec, focus, carried: carry, bought: prep.bought, crafted: prep.crafted, researched: prep.researched, studied: prep.studied,
        salvaged: prep.salvaged, tempered: prep.tempered, slotted: prep.slotted, packed: prep.packed, supplies: prep.supplies.length,
        upgrades: { ...game.progress.upgrades }, research: { ...(game.progress.research ?? {}) },
        ranks: (game.progress.mastered ?? []).map((id) => masteryRank(game, id)), disciplines: disciplinesOf(game).filter((d) => d.held).map((d) => d.tag),
      });
    } else {
      const strength = strengthOf(game);
      out.push({
        seed, strategy, ...playExpedition(game, turns, strategy, spend, mastery, null, goalFor(game), fellIn),
        carried: [], bought: [], crafted: [], researched: [], studied: [], salvaged: [], tempered: [], slotted: [], packed: [], supplies: 0, upgrades: {}, research: {},
      });
      noteKeepers(out.at(-1), strength);
      noteFall(out.at(-1), null, strength);
    }
    if (out.at(-1).outcome === 'stuck') break;
  }
  return out;
}
