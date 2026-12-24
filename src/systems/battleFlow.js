/**
 * Battles in the game (G08; decisions in docs/TECHNICAL.md "Standing decisions"):
 * where the world map hands over to a battle scene (systems/battle.js, the
 * rules) and back.
 *
 * **Starting:** in the enemy reaction (systems/enemies.js), a hunting enemy
 * that would strike or charge the player engages instead; once every enemy
 * has acted, `startBattle` begins a battle with the engaged enemies and
 * every other hunting enemy within BATTLE_JOIN_RANGE hexes of the player.
 * A battle has no arena and no positions (systems/battle.js): it is fought
 * where the player stands. Each enemy fights with
 * its derived stats (systems/bands.js: its home tier's health and damage,
 * G10; the Wake band's damage and a boar's longer charge, W06: in a battle a harder one). A site's
 * scene (W03) starts a battle the same way. Travel stops (the
 * reaction's interrupt reason is `battle`). The battle is `game.battle`
 * (the battle module's object) until it ends.
 *
 * **During a battle** the turn pipeline accepts only the battle actions
 * (core/actions.js: `battlePlay { card, target?, kindle? }` and
 * `battleBasic { kind, target?, item? }`; anything else is refused
 * `inBattle`). Each is one turn and costs no stride (standing decision 8);
 * the world's reactions do not run: the battle's own enemy step does. The
 * player stays on the world hex where the battle started. After each battle
 * turn the player's real health is the battle's, and a consumable used is
 * taken from the pack.
 *
 * **Ending** (`endBattle`, run by the battle action that decided it):
 *  - every enemy that fell is removed from the world (`enemies.kill`) and
 *    its loot (enemyPlacement.rollLoot, as on the map before) is added to
 *    the pack, with an `enemyDefeated` event (`battle: true`) for the tally;
 *    a charged card in its loot (G12, enemyPlacement.rollLootCard) goes into
 *    the pouch after the charges below, or is left behind if the pouch is
 *    full (a `cardFound` event either way);
 *  - a guardian (data/enemies.js) that was not beaten leaves the map: it
 *    is back on its stair, whole, the next time its scene is opened;
 *  - a keeper of the stair's seals that fell (systems/keepers.js) breaks its
 *    seal: a `sealBroken { enemy, at, won, of, needed, opened }` event (`opened`: the countries no longer sealed);
 *  - a site's guard that fell (data/guards.js) earns a mastery: after the
 *    fight's technique pick, one technique in the deck can be mastered for
 *    good (systems/deck.js);
 *  - survivors keep the wounds they took (but a keeper in its keep is whole
 *    again, as the Stair-warden is); after a flee they turn for home
 *    (`returning`: standing decision 3, so the battle does not start again on
 *    your next step);
 *  - the pouch (G11, systems/pouch.js) takes the charges its cards have
 *    left; cards at 0 leave it (whatever the outcome; a defeat then empties
 *    it with the pack);
 *  - a `battleEnded { outcome, at, loot }` event (the tally counts battles
 *    won and fled);
 *  - the Wake rises (W06, systems/wake.js): WAKE.battleWon after a win,
 *    WAKE.battleFled after a flee (a `wake` event, source 'battle');
 *  - a battle a site's scene started (W03, systems/sites.js): won, the
 *    scene's outcome goes on; fled or lost, the scene ends;
 *  - a defeat then runs the usual defeat (systems/combat.js `defeat`): the
 *    expedition ends, the pack is lost, and the sanctuary screen opens;
 *  - a waystone's hold (W09, systems/waystones.js): won, the waystone opens
 *    and the expedition ends as a return; otherwise the enemies still
 *    waiting to arrive leave the map.
 *
 * **Relics** (W04, systems/relics.js): a battle is fought under the rules
 * of the relics slotted when it starts (`battleRulesOf`: Weeping Stone's no
 * fleeing, Thornknot's thorns and halved heals; systems/battle.js). A
 * Hollow Coin brings one more enemy, of the first one's type, to the first
 * battle of each expedition (`enemySpawned`, before `battleStarted`). After
 * a battle won or fled, a Weeping Stone heals and an Ember Tooth hurts
 * (never below 1 health): `relicHealth { rule, amount, health }` events. A
 * catch that applies makes its relic known (`relicRevealed`): the Hollow
 * Coin's extra enemy and the Weeping Stone's no fleeing at the start, the
 * Ember Tooth's hurt at the end, and the Thornknot's halved heal when a
 * herb or a potion is used.
 *
 * **Terms** (data/battleModifiers.js): the place sets terms on a fight
 * started there. A scene's battle effect names them (`modifiers`), and the
 * fight with a site's guard takes its kind of site's (SITE_TERMS):
 * `fightTermsOf`. Their rules are part of `battleRulesOf`; `asleep` puts
 * the enemies to sleep for the first turn. `battleStarted` lists them
 * (`terms`).
 *
 * Saving: the battle's own save form is kept in the game save (standing
 * decision 12); `battleFitProblem` checks a restored battle against the
 * rest of the game.
 *
 * Simulation only (no DOM).
 */
import { disciplineRule } from './deck.js';
import { createAnomalyReaction } from './anomalies.js';
import { createHeartfallReaction, heartfallAfterBattle } from './heartfall.js';
import { createLeadReaction } from './leads.js';
import { createBearingReaction } from './fieldBearings.js';
import { createWeatherReaction } from './weather.js';
import { createWakestormReaction } from './wakestorm.js';
import { hexDistance, hexEquals, hexNeighbors, hexKey } from '../world/hex.js';
import { ITEMS } from '../data/items.js';
import { rollLoot, rollLootCard } from '../world/enemyPlacement.js';
import { createBattle, battlePlayerFrom, battlePackFor, MAX_RULE } from './battle.js';
import { songBattleRules, endBattleSongs } from './wildsongs.js';
import { createEnemyReaction } from './enemies.js';
import { chargeOf, enemyAttackOf } from './bands.js';
import { raiseWake, settleWake } from './wake.js';
import { GUARDIAN, KEEPERS, WAKE } from '../data/expeditionTuning.js';
import { crackedSeals, inKeep, keeperRage, openedBy, sealedFoe, sealsOf } from './keepers.js';
import { claimTrophy } from './lords.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { createConditionReaction, defeat, playerStats, coverAt } from './combat.js';
import { takeItems, packFullEvent, removeItem, gearRule } from './inventory.js';
import { applyBattleCharges, findCard, takeSpare } from './pouch.js';
import { continueScene, offerSpoils } from './sites.js';
import { BATTLE_RULE_DEFAULTS } from '../data/relics.js';
import { backgroundRulesOf } from '../data/wanderer.js';
import { AFFIXES, rewardOf } from '../data/elites.js';
import { RARITIES } from '../data/battleCards.js';
import { relicRule, noteRule } from './relics.js';
import { freeNeighbour, addTransient } from './spawns.js';
import { hashInts } from '../core/rng.js';
import { EVENTS } from '../data/events.js';
import { BATTLE_MODIFIERS, SITE_TERMS, termRules, termsInForce, insideTerms } from '../data/battleModifiers.js';
import { insideLayout } from './interior.js';
import { litFrom } from '../world/interiorGen.js';
import { toolsOf } from './tools.js';
import { createLegReaction } from './travelEvents.js';
import { isAttuned, openWaystone, dismissReserve } from './waystones.js';
import { createHoundReaction, isHound, houndSlain } from './hound.js';

/** Hunting enemies this close to the player join a battle that starts (hex distance). */
export const BATTLE_JOIN_RANGE = 2;

/** The basic battle actions (`battleBasic.kind`). */
export const BATTLE_BASICS = Object.freeze(['attack', 'guard', 'skill', 'use', 'endTurn', 'flee']);

/** The battle rules that are a relic's catch, shown as soon as a fight starts under them. */
const START_CATCHES = Object.freeze(['noFlee', 'drawLess', 'enemyDamage', 'startBleed', 'slowStart', 'blockLess']);

const copy = (h) => ({ q: h.q, r: h.r });
const seedOf = (game) => (game.world.seedNumber ?? 0) >>> 0;

/** The enemies a battle starting now would hold: the engaged ones and hunting enemies within BATTLE_JOIN_RANGE, in id order. */
export function battleEnemiesFor(game, engaged) {
  const ids = new Set(engaged.map((e) => e.id));
  const p = game.player.position;
  return game.enemies.list.filter((e) => e.health > 0
    && (ids.has(e.id) || (!inKeep(e) && e.mode === 'hunting' && hexDistance(e.position, p) <= BATTLE_JOIN_RANGE)));
}

/**
 * Terrain battle modifiers where the player fights: woods grant opening Ward
 * (2 per point of cover: Forest +2, Dense Forest +4) and high ground (Hills,
 * Mountains) lets your first card of the fight not count (`firstQuick`).
 */
export function terrainBattleRules(world, at) {
  if (!world?.tileAt || !at) return {};
  const out = {};
  const cover = coverAt(world, at);
  if (cover > 0) out.startWard = cover * 2;
  const terrain = world.tileAt(at)?.terrain;
  if (terrain === 'hills' || terrain === 'mountains') out.firstQuick = 1;
  return out;
}

/**
 * The terms the place sets on a fight with `foes` (roster enemies, or a
 * battle's: anything with an `id`) starting or under way now, as ids
 * (data/battleModifiers.js), those a researched tool undoes left out:
 *  - a fight a scene started: its battle effect's `modifiers`;
 *  - a fight with a site's guard: its kind of site's (SITE_TERMS);
 *  - a fight inside a cave or a ruin: the hex's (`insideFightTerms`).
 * Derived from the scene, the roster and the inside, so a restored battle reads the same.
 */
export function fightTermsOf(game, foes = game.battle?.enemies() ?? []) {
  const ids = [];
  const s = game.scene;
  if (s && s.stage === 'battle' && s.after) {
    const effect = EVENTS.byId[s.id]?.options[s.after.option]?.outcomes[s.after.outcome]?.effects[s.after.from - 1];
    ids.push(...(effect?.battle?.modifiers ?? []));
  }
  for (const f of foes) {
    const site = game.enemies?.list.find((x) => x.id === f.id)?.site;
    const kind = site ? game.world.poiAt?.(site)?.type : null;
    if (kind && SITE_TERMS[kind]) ids.push(...SITE_TERMS[kind]);
  }
  const inside = insideFightTerms(game, foes.length);
  ids.push(...inside);
  // A lamp lit there holds the dark back, whoever set it.
  return termsInForce(inside.includes('lit') ? ids.filter((id) => id !== 'dark') : ids, toolsOf(game));
}

/** How far a lamp lit inside shines (systems/interior.js, a `light` nook claimed). */
export const LAMP_REACH = 3;

/**
 * The terms the hex the wanderer stands on inside sets on a fight with
 * `foes` enemies (data/battleModifiers.js insideTerms), or none on the map.
 * Read from `game.interior` (where they stand, the nooks claimed) and the
 * layout, which is made again from the seed.
 */
export function insideFightTerms(game, foes = 1) {
  const layout = insideLayout(game);
  if (!layout) return [];
  const at = game.interior.position;
  const chamber = layout.chamberAt(at);
  const claimed = game.interior.claimed ?? [];
  const lit = (layout.nooks ?? []).some((n) => n.kind === 'light' && claimed.includes(n.index)
    && litFrom(layout, n.at, LAMP_REACH).some((h) => hexKey(h) === hexKey(at)));
  return insideTerms({
    kind: layout.kind,
    floorRound: hexNeighbors(at).filter(layout.isWalkable).length,
    heart: chamber >= 0 && layout.chambers[chamber].heart,
    lit,
    foes,
  });
}

/**
 * The rules of a battle starting now: what the relics slotted say (W04;
 * systems/battle.js NO_RULES for their shape), and for a number rule, what
 * the gear worn, the disciplines held, the terrain fought on and the terms
 * of the place (`fightTermsOf`, for `foes`) add, up to MAX_RULE. A term's
 * flag switches a flag rule on. A fight song (systems/wildsongs.js
 * songBattleRules) adds to them too.
 */
export function battleRulesOf(game, foes = undefined) {
  const inv = game.player.inventory;
  // (Inside a cave or a ruin the land's ground is not underfoot: the place's terms are.)
  const terrain = game.interior ? {} : terrainBattleRules(game.world, game.player?.position);
  const bg = backgroundRulesOf(game.player?.background);
  const terms = termRules(fightTermsOf(game, foes));
  const songs = songBattleRules(game);
  const landing = game.ship?.raid && game.ship.mate ? game.world.shipping.landingRules(game.ship) : {};
  return Object.fromEntries(Object.keys(BATTLE_RULE_DEFAULTS).map((k) => {
    const v = relicRule(game, k);
    if (typeof v === 'boolean') return [k, v || terms[k] === true || landing[k] === true];
    return [k, typeof v === 'number' ? Math.min(MAX_RULE, v + gearRule(inv, k) + disciplineRule(game, k) + (terrain[k] ?? 0) + (bg[k] ?? 0) + (terms[k] ?? 0) + (songs[k] ?? 0) + (landing[k] ?? 0)) : v];
  }));
}

/** The `relicRevealed` events for the catches a battle starting under `rules` shows at once. */
export const startCatches = (game, rules) => START_CATCHES.filter((k) => rules[k]).flatMap((k) => noteRule(game, k));

/** The player's Focus before a fight adds to it: what plain card numbers start from (ui/cardNumbers.js). */
export const focusBefore = (game) => battlePlayerFrom(game.player).focus ?? 0;

/** Is a battle starting now the first of this expedition? (none won or fled yet; a defeat ends the expedition) */
const isFirstBattle = (game) => {
  const t = game.expedition?.tally;
  return !!t && (t.battlesWon ?? 0) + (t.battlesFled ?? 0) === 0;
};

/**
 * Start a battle with `engaged` (the enemy reaction calls this). Sets
 * `game.battle`; returns the `battleStarted` event, after an
 * `enemySpawned` one for a Hollow Coin's extra enemy and before any
 * `relicRevealed` (W04, see the header).
 */
export function startBattle(game, engaged) {
  const before = [];
  const after = [];
  let joined = engaged;
  if (relicRule(game, 'firstBattleExtraEnemy') && isFirstBattle(game) && engaged.length) {
    const p = game.player.position;
    const h = freeNeighbour(game, p, hashInts(seedOf(game), p.q, p.r, game.clock.turn));
    if (h) {
      const extra = addTransient(game, engaged[0].type, h, 'hunting');
      before.push({ type: 'enemySpawned', id: extra.id, enemy: extra.type, at: copy(h), transient: true, pair: false, relic: 'hollowCoin' });
      after.push(...noteRule(game, 'firstBattleExtraEnemy'));
      joined = [...engaged, extra];
    }
  }
  // A rallying elite's company (data/elites.js): more of its kind beside it, unless they are already there.
  for (const leader of joined.filter((e) => e.elite?.includes('rallying'))) {
    const { pack } = AFFIXES.rallying;
    const there = game.enemies.list.filter((x) => x.transient && x.health > 0 && x.type === leader.type && hexDistance(x.position, leader.position) <= BATTLE_JOIN_RANGE).length;
    for (let i = there; i < pack; i++) {
      const h = freeNeighbour(game, leader.position, hashInts(seedOf(game), leader.id, i, game.clock.turn));
      if (!h) break;
      const extra = addTransient(game, leader.type, h, 'hunting');
      extra.health = Math.max(1, Math.ceil(extra.maxHealth * AFFIXES.rallying.health));
      before.push({ type: 'enemySpawned', id: extra.id, enemy: extra.type, at: copy(h), transient: true, pair: false, rally: leader.id });
      joined = [...joined, extra];
    }
  }
  const foes = battleEnemiesFor(game, joined);
  for (const e of foes) e.mode = 'hunting';
  const at = copy(game.player.position);
  const terms = fightTermsOf(game, foes);
  const rules = battleRulesOf(game, foes);
  game.battle = createBattle({
    asleep: terms.some((id) => BATTLE_MODIFIERS[id].asleep),
    seedNumber: seedOf(game),
    origin: at,
    player: battlePlayerFrom(game.player),
    enemies: foes.map((e) => ({
      id: e.id, type: e.type, health: e.health, home: copy(e.home),
      maxHealth: e.maxHealth, attack: enemyAttackOf(game, e), charge: chargeOf(game, e), affixes: [...(e.elite ?? [])],
      startingRage: keeperRage(game, e),
      // The seals the player has broken are cracked on the guardian that wears them.
      ...(ENEMY_TYPES[e.type].guardian ? { cracked: crackedSeals(game) } : {}),
      // A beast of sealed ground keeps raising its block (systems/keepers.js sealedFoe).
      ...(sealedFoe(game, e) ? { sealed: true } : {}),
    })),
    rules,
  });
  after.push(...startCatches(game, rules));
  return [...before, { type: 'battleStarted', at, ids: foes.map((e) => e.id), enemies: foes.map((e) => e.type), hand: game.battle.hand(), ...(terms.length ? { terms } : {}) }, ...after];
}

/**
 * The reactions the game registers, in order: the enemies (starting battles), the player's
 * condition, then (W07) the leg: travel events and band crossings (systems/travelEvents.js); last, a change of weather.
 */
export const createCombatReactions = () => [
  createEnemyReaction({ startBattle }), createAnomalyReaction(), createHeartfallReaction(), runsInside(createWakestormReaction()), // before the condition: waking ground and a strike can kill
  runsInside(createConditionReaction()), createLegReaction(), createHoundReaction(),
  createLeadReaction(), // W12: lead sites near the player are revealed
  createBearingReaction(), // a field a bearing points at is in sight
  runsInside(createWeatherReaction()), // a change of weather is told
  runsInside(createStrengthReaction()), // last: whatever the turn did to the Wake
];

/**
 * A battle begins in the enemies' reaction, and the same turn may still move the Wake into another band after it
 * (a leg with a Heart carried, a Wakestorm's strike). Its enemies are then as strong as the land is at the turn's
 * end, which is also what a save is checked against (`battleFitProblem`). Battle turns run no reactions, so this
 * only ever changes a battle that has just begun.
 */
function createStrengthReaction() {
  return (game) => {
    const foeOf = (e) => game.enemies.list.find((x) => x.id === e.id);
    game.battle?.matchStrength((e) => {
      const foe = foeOf(e);
      return foe ? { attack: enemyAttackOf(game, foe), charge: chargeOf(game, foe) } : { attack: e.attack, charge: e.charge };
    });
    return null;
  };
}

/**
 * Mark a reaction as one that runs on a turn taken inside a cave too
 * (core/game.js; systems/interior.js): time passes there, so a Wakestorm
 * counts down and strikes, health at 0 is a defeat and the weather turns.
 * The rest (the enemies, anomalies, a Heart's waking ground, travel events,
 * the Hound, leads) wait for the wanderer to come out.
 */
function runsInside(reaction) {
  reaction.inside = true;
  return reaction;
}

// ---------------------------------------------------------------- battle actions

/**
 * The battle module's action for a pipeline battle action, or null if it is
 * malformed: `battlePlay { card, target? }` → `{ type: 'card', index }`,
 * `battleBasic { kind, target?, item?, keep? }` → `{ type: kind, … }`
 * (`keep`: the hand indexes End turn keeps).
 */
export function toBattleAction(action) {
  if (!action || typeof action !== 'object') return null;
  const extra = {};
  if (action.target !== undefined) extra.target = action.target;
  if (action.keep !== undefined) extra.keep = action.keep;
  if (action.kindle !== undefined) extra.kindle = action.kindle;
  if (action.type === 'battlePlay') return { type: action.pouch ? 'pouch' : 'card', index: action.card, ...extra };
  if (action.type === 'battleBasic' && BATTLE_BASICS.includes(action.kind)) {
    if (action.kind === 'use') return { type: 'use', item: action.item };
    return { type: action.kind, ...extra };
  }
  return null;
}

/** The pipeline action for a battle module action (the inverse of toBattleAction). */
export function fromBattleAction(a) {
  const extra = {};
  if (a.target !== undefined) extra.target = a.target;
  if (a.keep !== undefined) extra.keep = a.keep;
  if (a.kindle !== undefined) extra.kindle = a.kindle;
  if (a.type === 'card') return { type: 'battlePlay', card: a.index, ...extra };
  if (a.type === 'pouch') return { type: 'battlePlay', card: a.index, pouch: true, ...extra };
  if (a.type === 'use') return { type: 'battleBasic', kind: 'use', item: a.item };
  return { type: 'battleBasic', kind: a.type, ...extra };
}

/** May the player take battle `action` now? Changes nothing. Refusals: `noBattle`, `badAction`, or the battle's own. */
export function checkBattleAction(game, action) {
  if (!game.battle) return { ok: false, reason: 'noBattle' };
  const a = toBattleAction(action);
  if (!a) return { ok: false, reason: 'badAction' };
  const v = game.battle.check(a);
  return v.ok ? { ok: true } : { ok: false, reason: v.reason };
}

/**
 * Take battle `action` (checked): the battle turn, then the player's health
 * and pack follow the battle's; a battle that ends here is ended.
 * @returns {object[]} events
 */
export function applyBattleAction(game, action) {
  const b = game.battle;
  const usedBefore = b.used();
  const r = b.act(toBattleAction(action));
  if (!r.ok) throw new Error(`a checked battle action was refused (${r.reason})`);
  const events = [...r.events];
  game.player.health = b.player().health;
  // W04: a Thornknot's halved heal is its catch showing itself.
  if (r.events.some((e) => e.type === 'battleUsed' && e.halved)) events.push(...noteRule(game, 'halfHeal'));
  for (const [id, n] of Object.entries(b.used())) {
    const more = n - (usedBefore[id] ?? 0);
    if (more > 0) removeItem(game.player.inventory, id, more);
  }
  if (r.outcome) events.push(...endBattle(game, r.events));
  return events;
}

/**
 * End the battle that has just been decided (see the header). `turnEvents`:
 * the deciding turn's battle events (a defeat names the last blow's enemy).
 * @returns {object[]} events
 */
export function endBattle(game, turnEvents = []) {
  const b = game.battle;
  const outcome = b.outcome();
  const at = b.origin();
  const hold = b.hold();
  const waiting = b.reserve();
  const noise = b.noise();
  // An elite or a champion that fell (data/elites.js): the technique offered for the fight is a better one, the best any of them earns.
  // A guardian that fell earns GUARDIAN.reward.
  // A keeper of the stair's seals, or a country's lord, earns KEEPERS.reward.
  const reward = b.enemies().filter((e) => e.health <= 0).map((e) => (ENEMY_TYPES[e.type].guardian ? GUARDIAN.reward : ENEMY_TYPES[e.type].keeper || ENEMY_TYPES[e.type].lord ? KEEPERS.reward : rewardOf(e.affixes)))
    .reduce((best, r) => (r && RARITIES.indexOf(r) > RARITIES.indexOf(best) ? r : best), null);
  game.battle = null;
  endBattleSongs(game);
  // G14: charges spent in this battle, per card (the pouch still holds what it had when the battle began).
  const chargesUsed = {};
  const left = b.charged().map((c) => c.charges);
  (game.player.pouch ?? []).forEach((c, i) => {
    const n = c.charges - left[i];
    if (n > 0) chargesUsed[c.id] = (chargesUsed[c.id] ?? 0) + n;
  });
  applyBattleCharges(game, left);
  // A card found before the fight that waited for room has it now, if the fight spent one.
  const events = outcome === 'won' || outcome === 'fled' ? takeSpare(game) : [];
  const loot = {};
  let hound = false;
  // A site's guard that fell (data/guards.js): a technique can be mastered (systems/sites.js offerSpoils).
  let guardId;
  // The beasts the Wake brought (transient, never the Hound) slain: each settles the Wake (below).
  let slain = 0;
  for (const e of b.enemies()) {
    const foe = game.enemies.list.find((x) => x.id === e.id);
    if (!foe || foe.health <= 0) continue;
    if (e.health <= 0) {
      // The keeper's old spawn is only its save identity. The fight and its spoils belong to the keep.
      const fallenAt = inKeep(foe) ? foe.site : foe.position;
      // Only the lair's guard is the country's lord. A Hollow Coin copy has no site.
      const lord = !!foe.site && !!ENEMY_TYPES[foe.type].lord;
      if (isHound(game, foe)) hound = true;
      if (foe.site) guardId = foe.id;
      if (foe.transient && !ENEMY_TYPES[foe.type].hunter) slain += 1;
      const l = rollLoot(seedOf(game), foe);
      const card = rollLootCard(seedOf(game), foe);
      game.enemies.kill(foe);
      const { taken, left } = takeItems(game.player.inventory, l); // what doesn't fit is left on the body
      for (const [id, n] of Object.entries(taken)) loot[id] = (loot[id] ?? 0) + n;
      // What it was, for the report's toughest foe (systems/expedition.js): its rank, and whether it held a site or a pass.
      events.push({
        type: 'enemyDefeated', id: foe.id, enemy: foe.type, at: copy(fallenAt), loot: taken, battle: true,
        affixes: [...(e.affixes ?? [])], guard: !!foe.site, guardian: !!ENEMY_TYPES[foe.type].guardian, maxHealth: e.maxHealth,
        ...(ENEMY_TYPES[foe.type].keeper ? { keeper: true } : {}),
        ...(lord ? { lord: true } : {}),
      });
      // A keeper of the stair's seals (systems/keepers.js): its seal breaks with it, for good.
      if (ENEMY_TYPES[foe.type].keeper && foe.site) {
        const seals = sealsOf(game);
        // (And the countries it opens: sealed ground, systems/keepers.js. Told once the fight is over.)
        events.push({ type: 'sealBroken', enemy: foe.type, at: copy(foe.site), ...seals, opened: openedBy(game.world, seals.won) });
      }
      // A country's lord (systems/lords.js): its trophy is the wanderer's for good.
      const trophy = lord ? claimTrophy(game, foe.type, foe.position) : null;
      if (trophy) events.push(trophy, ...takeSpare(game)); // (the King's Ring is room in the pouch for a card left waiting by one that fell before)
      const full = packFullEvent(left, fallenAt);
      if (full) events.push(full);
      // G12: a card it carried goes into the pouch (after the battle's charges are back), or is left behind.
      if (card) events.push(findCard(game, card, { at: copy(fallenAt), enemy: foe.type }));
    } else if (ENEMY_TYPES[foe.type].guardian || (foe.transient && ENEMY_TYPES[foe.type].keeper)) {
      // A Hollow Coin's extra keeper cannot follow us out through the gate.
      game.enemies.remove(foe);
    } else {
      // (A keeper left standing is whole when you come back: its fight is won in one go.)
      foe.health = inKeep(foe) ? e.maxHealth : e.health;
      // (A site's guard never left its post: it simply holds again.)
      if (outcome === 'fled') foe.mode = foe.site ? 'idle' : 'returning';
    }
  }
  events.push({ type: 'battleEnded', outcome, at, loot, chargesUsed });
  // Heartfall: the waking ground of a Heart carried did not wait for the fight (systems/heartfall.js).
  if ((outcome === 'won' || outcome === 'fled') && !hold) events.push(...heartfallAfterBattle(game));
  // W04: relics that act after a fight (won or fled): a Weeping Stone heals, an Ember Tooth hurts (never below 1).
  if (outcome === 'won' || outcome === 'fled') {
    const p = game.player;
    const relicHeal = relicRule(game, 'healAfterBattle');
    if (relicHeal > 0) {
      const heal = Math.min(relicHeal, p.maxHealth - p.health);
      p.health += heal;
      events.push({ type: 'relicHealth', rule: 'healAfterBattle', amount: heal, health: p.health, maxHealth: p.maxHealth });
    }
    const bgHeal = backgroundRulesOf(p.background).healAfterBattle ?? 0;
    if (bgHeal > 0 && p.health < p.maxHealth) p.health = Math.min(p.maxHealth, p.health + bgHeal);
    const hurt = Math.min(relicRule(game, 'hurtAfterBattle'), p.health - 1);
    if (relicRule(game, 'hurtAfterBattle') > 0) {
      p.health -= hurt;
      events.push({ type: 'relicHealth', rule: 'hurtAfterBattle', amount: -hurt, health: p.health, maxHealth: p.maxHealth });
      events.push(...noteRule(game, 'hurtAfterBattle'));
    }
  }
  // W06: a fight wakes the land, a flight more so.
  // A Crow Feather (`battleWake`) makes every fight wake it more: its catch.
  // Loud cards (spells, mostly) add the fight's noise.
  const more = relicRule(game, 'battleWake') + noise;
  // Each beast the Wake brought (transient, never the Hound) slain settles it: the fight counted first, so
  // a fight that slays them lowers the Wake on the whole (never below its floor, systems/wake.js settleWake).
  const net = WAKE.battleWon + more - WAKE.slainSettle * slain;
  const silver = game.ship?.raid ? game.world.shipping.sentryPay?.(game.ship) ?? 0 : 0;
  if (game.ship?.raid) events.push(...game.world.shipping.settleShore(game,outcome));
  else if (outcome === 'won' && net < 0) events.push(...settleWake(game, -net, 'slain'));
  else if (outcome === 'won') events.push(...raiseWake(game, net, 'battle'));
  else if (outcome === 'fled') events.push(...raiseWake(game, WAKE.battleFled + more, 'battle'));
  if (more > noise && outcome !== 'defeated') events.push(...noteRule(game, 'battleWake'));
  // W10: the Hound slain: a relic, and the Wake set back.
  if (hound && game.expedition?.status === 'active') events.push(...houndSlain(game));
  // W03: a battle a site's scene started; won, the scene goes on (systems/sites.js).
  // A fight won offers a technique (systems/deck.js): in the scene that started it, or in a scene of its own.
  // (Not after a hold: the stone carries you home, and the run deck ends with the expedition.)
  if (game.scene) events.push(...continueScene(game, outcome, { reward }));
  // (What it pays depends on the fight: a lone plain beast, supplies; anything more, a technique. systems/sites.js)
  else if (outcome === 'won' && !hold && game.expedition?.status === 'active') events.push(...offerSpoils(game, { reward, guardId, lone: !hound && b.enemies().length === 1, silver }));
  // W09: a hold lived through opens the waystone; otherwise those still waiting never come.
  if (hold) {
    dismissReserve(game, waiting);
    if (outcome === 'won') {
      // An occupied stone is held from beside it. Waystone spacing guarantees
      // only one attuned stone in reach, including for saves made mid-hold.
      const stone = isAttuned(game, at) ? at : hexNeighbors(at).find((h) => isAttuned(game, h));
      events.push(...openWaystone(game, stone ?? at));
    }
  }
  if (outcome === 'defeated' && !game.ship) {
    // (Or the burst of one that fell; with neither, the last of them to act: its spores, or its bite bled out.)
    const last = [...turnEvents].reverse();
    const blow = last.find((e) => e.type === 'battleEnemyAttack' || e.type === 'battleEmbers') ?? last.find((e) => e.type === 'battleEnemyWait' || e.type === 'battleAfflicted') ?? null;
    events.push(defeat(game, blow && { id: blow.id, enemy: blow.enemy }));
  }
  return events;
}

// ---------------------------------------------------------------- saves

const samePack = (a, b) => {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k]);
};

/**
 * Does a restored battle fit the rest of the restored game? A problem
 * (string) or null. It must be under way on an active expedition, centred
 * on the player's hex, with the player's health and stats, the pack's
 * consumables, the pouch's cards (G11: the same cards in the same order,
 * with no more charges than the pouch holds), and enemies that are alive in the world as the same type,
 * with the strength they have now (G10 tiers, W06 bands).
 */
export function battleFitProblem(battle, game) {
  if (game.expedition?.status !== 'active') return 'a battle is saved between expeditions';
  if (battle.outcome() !== null) return 'the saved battle is already over';
  if (!hexEquals(battle.origin(), game.player.position)) return 'the battle is not where the player stands';
  const bp = battle.player();
  const stats = playerStats(game.player);
  if (bp.health !== game.player.health || bp.maxHealth !== game.player.maxHealth) return 'the battle has the wrong health';
  if (bp.attack !== stats.attack || bp.defense !== stats.defense) return 'the battle has the wrong attack or defense';
  if (!samePack(bp.pack, battlePackFor(game.player.inventory))) return 'the battle pack does not match the pack';
  const pouch = game.player.pouch ?? [];
  const charged = battle.charged();
  // W04: the rules it is fought under are the slotted relics' (they can't change during a battle).
  if (JSON.stringify(battle.rules()) !== JSON.stringify(battleRulesOf(game))) return 'the battle\'s rules do not match the relics slotted';
  if (JSON.stringify([...battle.honed()].sort()) !== JSON.stringify([...(game.player.deck?.honed ?? [])].sort())) return 'the battle\'s honed cards do not match the deck';
  if (charged.length !== pouch.length || charged.some((c, i) => c.id !== pouch[i].id || c.charges > pouch[i].charges)) {
    return 'the battle\'s charged cards do not match the pouch';
  }
  // W09: a hold's enemies still to arrive are on the map too, waiting.
  for (const e of [...battle.enemies(), ...battle.reserve()]) {
    const foe = game.enemies.list.find((x) => x.id === e.id);
    if (!foe || foe.type !== e.type || foe.health <= 0) return `battle enemy ${e.id} is not alive in this world`;
    if (!hexEquals(foe.home, e.home)) return `battle enemy ${e.id} has the wrong home`;
    if ((e.maxHealth !== foe.maxHealth || e.attack !== enemyAttackOf(game, foe) || e.charge !== chargeOf(game, foe) || JSON.stringify(e.affixes ?? []) !== JSON.stringify(foe.elite ?? []) || !!e.sealed !== sealedFoe(game, foe))) {
      return `battle enemy ${e.id} has the wrong strength`;
    }
  }
  for (const id of Object.keys(bp.pack)) if (!ITEMS[id]) return `unknown item ${id}`;
  return null;
}
