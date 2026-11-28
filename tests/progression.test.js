/**
 * Upgrades (G14, revised for W06: Endurance cut, Scavenger's Gather raises
 * no Wake, Bandolier), each at each level from the next set-out; the
 * report's stats (the peak Wake, charged cards used, the depth part of
 * insight); and the save checks: every stage round-trips, broken invariants
 * are refused with a reason, and a fuzz pass over the checked parts never
 * throws or lets an impossible game through.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hexDistance, hexEquals, hexNeighbors, hexesInRange } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createRng } from '../src/core/rng.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { restoreBattle } from '../src/systems/battle.js';
import { PLAYER_BASE } from '../src/entities/player.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { UPGRADES, UPGRADE_IDS, effectsOf, maxLevel } from '../src/data/upgrades.js';
import { nodeState } from '../src/systems/gathering.js';
import { POUCH, WAKE } from '../src/data/expeditionTuning.js';
import { INSIGHT, buyUpgrade, checkBuy, insightFor } from '../src/systems/progression.js';
import { lastReport, sightRadiusOf, summarize } from '../src/systems/expedition.js';
import { chargeOf, gatherWakeOf, EIGHTHS } from '../src/systems/wake.js';
import { bandSpawns } from '../src/systems/bands.js';
import { addCard, checkAddCard, MAX_POUCH_CAPACITY, pouchCapacityOf } from '../src/systems/pouch.js';
import { detectRangeOf, inSanctuaryWard } from '../src/systems/enemies.js';
import { restoreGame, SAVE_VERSION, serializeGame } from '../src/systems/persistence.js';
import * as X from '../src/ui/expeditionText.js';
import { battleAct, loseBattle, winBattle } from './helpers/battle.js';

const RADIUS = 40;
const SEED = 'everwake';
const world = createWorld(SEED, RADIUS);
const opts = { radius: RADIUS, makeWorld: (s, r) => (s === SEED && r === RADIUS ? world : createWorld(s, r)) };
const newTurns = () => createTurnSystem({ reactions: createCombatReactions() });
const clone = (x) => JSON.parse(JSON.stringify(x));

/** A game whose first expedition has ended at the sanctuary, with `insight` to spend. */
function between(insight = 10_000) {
  const game = createGame(world);
  const turns = newTurns();
  assert.ok(turns.perform(game, { type: 'wait' }).ok);
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  game.progress.insight = insight;
  return { game, turns };
}
/** Buy `id` up to `level` (between expeditions). */
function learn(game, id, level) {
  for (let i = 0; i < level; i++) assert.ok(buyUpgrade(game, id).ok, `${id} ${i + 1}`);
}
function moveTo(game, at) {
  game.player.position = { q: at.q, r: at.r };
  game.memory.observe(at, SIGHT_RADIUS);
  game.memory.markWalked(at);
}
/** Set the Wake (and its peak, as a real expedition would have it). */
function setWake(game, wake) {
  game.expedition.wake = wake;
  game.expedition.tally.peakWake = Math.max(game.expedition.tally.peakWake, wake);
}
/** A quiet, walkable, dry hex just outside the ward with no POI and nobody within 6 hexes. */
function quietSpot(game) {
  for (let d = 3; d <= 9; d++) {
    for (const h of hexesInRange(world.sanctuary, d)) {
      if (hexDistance(h, world.sanctuary) !== d || !world.isWalkable(h) || world.poiAt(h) || inSanctuaryWard(world, h)) continue;
      const t = world.tileAt(h).terrain;
      if (t === 'shallowWater' || t === 'deepWater') continue;
      if (game.enemies.list.some((e) => e.health > 0 && hexDistance(e.position, h) <= 6)) continue;
      if (!hexNeighbors(h).some((n) => world.isWalkable(n) && !inSanctuaryWard(world, n) && !world.poiAt(n))) continue;
      return h;
    }
  }
  throw new Error('no quiet spot');
}
/** Start a battle with the nearest wolf (it notices you beside it). */
function startBattle(game, turns) {
  const wolf = game.enemies.list.find((e) => e.type === 'wolf' && e.health > 0);
  const spot = hexesInRange(wolf.position, 1).find((h) => !hexEquals(h, wolf.position) && world.isWalkable(h) && hexDistance(h, world.sanctuary) >= 3);
  moveTo(game, spot);
  wolf.mode = 'hunting';
  turns.perform(game, { type: 'wait' });
  assert.ok(game.battle, 'a battle starts');
  return wolf;
}
/** Make the battle hand exactly `hand` (charged instances are numbers, gear cards ids). */
function setHand(game, hand) {
  const data = game.battle.serialize();
  const rest = [...data.draw, ...data.hand, ...data.discard].filter((x) => !hand.includes(x));
  Object.assign(data, { hand: hand.slice(), draw: rest, discard: [] });
  const r = restoreBattle(data, world.seedNumber >>> 0);
  assert.ok(r.ok, r.error);
  game.battle = r.battle;
}

// ---------------------------------------------------------------- the upgrades

test('the upgrades: Endurance is gone (W06), Bandolier +1 pouch card × 2 (35/70)', () => {
  assert.deepEqual([UPGRADES.bandolier.effect, UPGRADES.bandolier.perLevel, [...UPGRADES.bandolier.costs]], ['pouch', 1, [35, 70]]);
  assert.deepEqual(UPGRADE_IDS, ['survivor', 'cartographer', 'pathfinder', 'scavenger', 'bandolier']);
  assert.equal(MAX_POUCH_CAPACITY, POUCH.capacity + 2);
});

/** What each upgrade's effect looks like on a game that has just set out. */
const MEASURE = {
  survivor: (g) => g.player.maxHealth - PLAYER_BASE.maxHealth,
  cartographer: (g) => sightRadiusOf(g) - SIGHT_RADIUS,
  pathfinder: (g) => {
    const wolf = g.enemies.list.find((e) => e.type === 'wolf');
    return Math.min(sightRadiusOf(g), ENEMY_TYPES.wolf.detectRange) - detectRangeOf(g, wolf);
  },
  scavenger: (g) => {
    // The yield bonus is effectsOf; the Gather's Wake is measured away from the ward.
    moveTo(g, quietSpot(g));
    return { yieldBonus: effectsOf(g).gather, wake: chargeOf(g, { type: 'gather', at: g.player.position }).whole };
  },
  bandolier: (g) => pouchCapacityOf(g),
};
const EXPECT = {
  survivor: (l) => 4 * l,
  cartographer: (l) => l,
  pathfinder: (l) => l,
  scavenger: (l) => ({ yieldBonus: l, wake: l > 0 ? 0 : WAKE.gather }),
  bandolier: (l) => POUCH.capacity + l,
};

test('every upgrade, at every level, is in force from the next set-out (and buying is refused on an expedition)', () => {
  for (const id of UPGRADE_IDS) {
    for (let level = 0; level <= maxLevel(id); level++) {
      const { game } = between();
      learn(game, id, level);
      assert.ok(setOut(game).ok);
      assert.deepEqual(MEASURE[id](game), EXPECT[id](level), `${id} level ${level}`);
      if (level < maxLevel(id)) assert.equal(checkBuy(game, id).reason, 'onExpedition', 'not mid-expedition');
    }
  }
});

test('Scavenger: a real Gather raises no Wake and yields its bonus, at any level; in the ward nothing is raised', () => {
  for (const level of [0, 1, 2]) {
    const { game, turns } = between();
    learn(game, 'scavenger', level);
    setOut(game);
    assert.equal(gatherWakeOf(game), level > 0 ? 0 : WAKE.gather);
    const node = world.resourceNodes.find((n) => hexDistance(n, world.sanctuary) > 4);
    const spot = hexNeighbors(node).find((h) => world.isWalkable(h) && !game.enemies.at(h) && !inSanctuaryWard(world, h));
    moveTo(game, spot);
    const before = game.expedition.wake;
    const baseYield = nodeState(game, node).def.yield;
    const r = turns.perform(game, { type: 'gather', at: { q: node.q, r: node.r } });
    assert.ok(r.ok, r.reason);
    assert.equal(game.expedition.wake - before, level > 0 ? 0 : WAKE.gather, `level ${level}`);
    assert.equal(r.events.find((e) => e.type === 'gathered').amount, baseYield + level);
    moveTo(game, world.sanctuary);
    assert.equal(chargeOf(game, { type: 'gather', at: world.sanctuary }).whole, 0);
  }
});

test('Bandolier: the pouch holds 2, 3, then 4 cards; crafting and finds respect it; capacity never drops', () => {
  for (let level = 0; level <= 2; level++) {
    const { game } = between();
    learn(game, 'bandolier', level);
    assert.equal(pouchCapacityOf(game), POUCH.capacity + level, 'at the sanctuary, ready for crafting');
    for (let i = 0; i < POUCH.capacity + level; i++) assert.ok(addCard(game, 'smokeBomb').ok);
    assert.equal(checkAddCard(game, 'smokeBomb').reason, 'full');
    setOut(game);
    assert.equal(game.player.pouch.length, POUCH.capacity + level, 'the pouch sets out whole');
    assert.equal(pouchCapacityOf(game), POUCH.capacity + level);
  }
});

test('the sanctuary shows every upgrade\'s effect text', () => {
  assert.equal(X.effectText('bandolier', 1), '+1 card in the pouch');
  assert.equal(X.effectText('bandolier', 2), '+2 cards in the pouch');
  assert.equal(X.effectText('scavenger', 1), '+1 per gather, Gather raises no Wake');
  const { game } = between(30);
  const row = X.upgradeRow({ id: 'scavenger', def: UPGRADES.scavenger, level: 0, max: 2, cost: 30, now: 0, next: 1, check: checkBuy(game, 'scavenger') });
  assert.deepEqual([row.name, row.detail, row.button], ['Scavenger', 'Not learned · next: +1 per gather, Gather raises no Wake', 'Learn · 30']);
  const e = buyUpgrade(game, 'scavenger').event;
  assert.equal(X.describeUpgraded(e), 'Scavenger level 1: +1 per gather, Gather raises no Wake, from your next expedition · 0 insight left');
});

// ---------------------------------------------------------------- the report

test('the report keeps the peak Wake and the charged cards used; depth earns insight', () => {
  const { game, turns } = between();
  learn(game, 'bandolier', 1);
  setOut(game);
  game.player.pouch = [{ id: 'whirlwind', charges: 2 }, { id: 'piercingThrust', charges: 3 }];
  // A fight where one charge of Whirlwind is played, then won.
  startBattle(game, turns);
  setHand(game, [0, 'slash']);
  const play = game.battle.options().find((a) => a.type === 'card' && a.index === 0);
  assert.ok(play, 'Whirlwind can be played');
  assert.ok(battleAct(turns, game, play).ok);
  const won = winBattle(turns, game);
  const ended = won.events.find((e) => e.type === 'battleEnded');
  assert.equal(ended.chargesUsed.whirlwind, 1);
  assert.equal(game.expedition.tally.cardsUsed.whirlwind, 1);
  assert.equal(game.expedition.wake, WAKE.battleWon, 'a battle won raises the Wake');
  // A real step onto new ground adds eighths of a Wake.
  const carry = game.expedition.wakeCarry;
  const step = hexNeighbors(game.player.position).find((h) => world.isWalkable(h) && !game.enemies.at(h) && !inSanctuaryWard(world, h) && !game.memory.isWalked(h));
  assert.ok(turns.perform(game, { type: 'move', to: step }).ok);
  assert.ok(game.expedition.wake * EIGHTHS + game.expedition.wakeCarry > WAKE.battleWon * EIGHTHS + carry);
  // The peak stays when the Wake falls (an event can lower it).
  setWake(game, 40);
  game.expedition.wake = 30;
  game.expedition.tally.deepest = 2;
  const s = summarize(game);
  assert.equal(s.peakWake, 40);
  assert.equal(s.insight.depth, 2 * INSIGHT.tier);
  assert.equal(s.insight.total, s.insight.mapping + s.insight.places + s.insight.explored + s.insight.enemies + s.insight.depth);
  // The rows a finished report shows.
  const rows = Object.fromEntries(X.reportRows({ ...s, outcome: 'returned', cause: null, pack: { items: {}, equipped: {} } }).map((r) => [r.key, r.value]));
  assert.equal(rows.wake, '40 · Stirring');
  assert.equal('stamina' in rows, false);
  assert.match(rows.battles, /^1 won$/);
  assert.equal(rows.used, X.describeChargesUsed(s.cardsUsed));
  assert.equal(rows.deepest, 'the Deep Frontier');
  assert.match(X.describeInsight(s.insight), new RegExp(`, depth ${2 * INSIGHT.tier}$`));
});

test('report text: battles, charges used, old reports\' ambushes and stamina, and insight with no depth', () => {
  assert.equal(X.describeBattles(0, 0), 'none');
  assert.equal(X.describeBattles(0, 0, 1), 'none · 1 night ambush', 'a report from before W06');
  assert.equal(X.describeBattles(2, 1, 2), '2 won, 1 fled · 2 night ambushes');
  assert.equal(X.describeChargesUsed({ fireFlask: 1, whirlwind: 3 }), 'Whirlwind ×3, Fire Flask ×1', 'in card order');
  assert.equal(X.describeChargesUsed({}), '');
  assert.equal(X.describeInsight({ mapping: 1, places: 2, explored: 3, enemies: 4, depth: 0, total: 10 }), '+10 insight · mapping 1, places 2, explored 3, enemies 4');
  // Reports from before G14 have no ambushes or charges used, and no rows for them.
  const old = { steps: 1, farthest: 1, turns: 1, nights: 0, mapped: 1, places: 0, explored: 0, gathered: {}, found: {}, defeated: {}, battlesWon: 0, battlesFled: 0, outcome: 'returned', cause: null, pack: { items: {}, equipped: {} } };
  const keys = X.reportRows(old).map((r) => r.key);
  assert.equal(keys.includes('used'), false);
  assert.equal(keys.includes('stamina'), false);
  assert.equal(keys.includes('wake'), false, 'no Wake row before W06');
  assert.equal(X.reportRows(old).find((r) => r.key === 'time').value, '1 day, 0 nights camped · 1 turn', 'an old report keeps its days');
  assert.equal(X.reportRows({ ...old, stride: 9, cards: 2 }).find((r) => r.key === 'battles').value, 'none');
  // Insight never rewards nights.
  assert.equal(insightFor({ mapped: 0, places: 0, explored: 0, defeated: {}, nights: 5 }).total, 0);
});

test('a defeat files the charges used and the peak Wake, and the ending settles the Wake', () => {
  const { game, turns } = between();
  setOut(game);
  game.player.pouch = [{ id: 'herbalSurge', charges: 2 }];
  startBattle(game, turns);
  setWake(game, 12);
  setHand(game, [0]);
  game.player.health = Math.max(1, game.player.health - 3);
  const play = game.battle.options().find((a) => a.type === 'card' && a.index === 0);
  assert.ok(battleAct(turns, game, play).ok);
  loseBattle(turns, game);
  const r = lastReport(game);
  assert.equal(r.outcome, 'defeated');
  assert.deepEqual(r.cardsUsed, { herbalSurge: 1 });
  assert.equal(r.peakWake, 12);
  assert.equal('ambushes' in r, false);
  assert.deepEqual([game.expedition.wake, game.expedition.wakeCarry, game.expedition.hurtCarry], [0, 0, 0], 'an ending settles the expedition');
});

// ---------------------------------------------------------------- saves at every stage

/** A game with Bandolier 2 owned, then played through every stage; returns the saves. */
function stages() {
  const out = {};
  const { game, turns } = between();
  learn(game, 'bandolier', 2);
  out.between = clone(serializeGame(game, { savedAt: 'x' }));
  setOut(game);
  game.player.pouch = [
    { id: 'whirlwind', charges: 2 }, { id: 'piercingThrust', charges: 3 }, { id: 'smokeBomb', charges: 1 },
    { id: 'herbalSurge', charges: 2 },
  ];
  assert.equal(game.player.pouch.length, MAX_POUCH_CAPACITY);
  for (let i = 0; i < 3; i++) {
    const next = hexNeighbors(game.player.position).find((h) => world.isWalkable(h) && !game.enemies.at(h) && hexDistance(h, world.sanctuary) > hexDistance(game.player.position, world.sanctuary));
    assert.ok(turns.perform(game, { type: 'move', to: next }).ok);
  }
  out.underWay = clone(serializeGame(game, { savedAt: 'x' }));
  // Restless, with the transient enemies a site brings.
  moveTo(game, quietSpot(game));
  setWake(game, 55);
  game.expedition.wakeCarry = 5;
  assert.ok(bandSpawns(game).length >= 1);
  out.restless = clone(serializeGame(game, { savedAt: 'x' }));
  startBattle(game, turns);
  out.midBattle = clone(serializeGame(game, { savedAt: 'x' }));
  winBattle(turns, game);
  moveTo(game, world.sanctuary);
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  out.returned = clone(serializeGame(game, { savedAt: 'x' }));
  setOut(game);
  startBattle(game, turns);
  loseBattle(turns, game);
  out.defeated = clone(serializeGame(game, { savedAt: 'x' }));
  return out;
}
const STAGES = stages();

test('saves from every stage round-trip: under way, Restless, mid-battle, between expeditions, after a defeat', () => {
  assert.deepEqual(Object.keys(STAGES), ['between', 'underWay', 'restless', 'midBattle', 'returned', 'defeated']);
  for (const [name, data] of Object.entries(STAGES)) {
    assert.equal(data.version, SAVE_VERSION);
    const r = restoreGame(clone(data), opts);
    assert.ok(r.ok, `${name}: ${r.error}`);
    assert.deepEqual(clone(serializeGame(r.game, { savedAt: 'x' })), data, `${name} saves again the same`);
  }
  assert.equal(STAGES.underWay.player.pouch.length, POUCH.capacity + 2, 'a pouch above POUCH.capacity is allowed with Bandolier');
  assert.ok(STAGES.restless.enemies.transient.length >= 1);
  assert.ok(STAGES.midBattle.battle);
});

/** Restore `data` changed by `mutate`; it must be refused with an error matching `re`. */
function refuses(data, mutate, re) {
  const d = clone(data);
  mutate(d);
  const r = restoreGame(d, opts);
  assert.equal(r.ok, false, `should be refused: ${re}`);
  assert.match(r.error, re);
}

test('corrupted saves are refused with a clear reason', () => {
  const { underWay, restless, midBattle, returned, between: home } = STAGES;
  // The Wake: whole, carries in range, not above its peak.
  refuses(restless, (d) => { d.expedition.wake = -2; }, /Wake must be a whole number/);
  refuses(restless, (d) => { d.expedition.wakeCarry = EIGHTHS; }, /carries are out of range/);
  refuses(restless, (d) => { d.expedition.hurtCarry = WAKE.hurtCost; }, /carries are out of range/);
  refuses(restless, (d) => { d.expedition.tally.peakWake = 10; }, /above its peak/);
  // The pouch fits its capacity, with charges in range.
  refuses(underWay, (d) => { d.player.pouch.push({ id: 'smokeBomb', charges: 1 }); }, /more than 4 cards/);
  refuses(underWay, (d) => { d.progress.upgrades.bandolier = 1; }, /more than 3 cards/);
  refuses(underWay, (d) => { d.player.pouch[0].charges = 4; }, /impossible charges/);
  refuses(underWay, (d) => { d.player.pouch[0].charges = 0; }, /impossible charges/);
  refuses(underWay, (d) => { d.progress.upgrades.endurance = 1; }, /unknown upgrade endurance/);
  // Between expeditions: no battle, the Wake at 0, no transient enemy.
  refuses(returned, (d) => { d.expedition.wake = 4; d.expedition.tally.peakWake = 4; }, /Wake must be 0 between expeditions/);
  refuses(returned, (d) => { d.expedition.wakeCarry = 1; }, /Wake must be 0 between expeditions/);
  refuses(returned, (d) => { d.battle = midBattle.battle; }, /battle is under way between expeditions/);
  refuses(returned, (d) => { d.enemies = restless.enemies; }, /transient enemies are saved between expeditions|enemy/);
  // Walked ground is known ground.
  refuses(home, (d) => { d.memory.walked = btoa(String.fromCharCode(...atob(d.memory.walked).split('').map(() => 255))); }, /not on the map/);
  // The tally and report parts.
  refuses(underWay, (d) => { d.expedition.tally.peakWake = -1; }, /tally peakWake/);
  refuses(underWay, (d) => { d.expedition.tally.cardsUsed = { slash: 1 }; }, /cardsUsed names unknown slash/);
  refuses(underWay, (d) => { delete d.expedition.tally.cardsUsed; }, /cardsUsed must be an object/);
  refuses(returned, (d) => { d.progress.history[0].insight.depth = 5; }, /insight does not add up/);
  refuses(returned, (d) => { d.progress.history[0].insight.depth = -1; }, /insight is malformed/);
  refuses(returned, (d) => { d.progress.history[1].peakWake = 0.5; }, /peakWake must be a whole number/);
  refuses(returned, (d) => { d.progress.history[1].cause = 'boredom'; d.progress.history[1].outcome = 'defeated'; }, /impossible cause/);
});

/** `data` as it would have been saved before W06 (version `version`). */
function beforeW06(data, version, { active }) {
  const old = clone(data);
  old.version = version;
  const x = old.expedition;
  for (const k of ['wake', 'wakeCarry', 'hurtCarry']) delete x[k];
  Object.assign(x, active
    ? { nights: 2, threat: 2, hungry: true, fatigue: 8, stamina: 6, dayStamina: 18, dawnPending: null }
    : { nights: 0, threat: 0, hungry: false, fatigue: 0, stamina: 28, dayStamina: 28, dawnPending: null });
  delete x.tally.peakWake;
  Object.assign(x.tally, { stamina: 40, ambushes: 0 });
  for (const r of old.progress.history) delete r.peakWake;
  return old;
}

test('saves from before version 10 load: the tally gains its new parts, and the Wake comes in', () => {
  const old = beforeW06(STAGES.returned, 9, { active: false });
  for (const r of old.progress.history) { delete r.ambushes; delete r.cardsUsed; delete r.insight.depth; r.insight.total = r.insight.mapping + r.insight.places + r.insight.explored + r.insight.enemies; }
  delete old.expedition.tally.ambushes;
  delete old.expedition.tally.cardsUsed;
  old.expedition.fatigue = 8; // endings before G14 left fatigue as it was
  old.expedition.hungry = true;
  const r = restoreGame(old, opts);
  assert.ok(r.ok, r.error);
  assert.deepEqual([r.game.expedition.wake, r.game.expedition.tally.peakWake, r.game.expedition.tally.cardsUsed], [0, 0, {}]);
  for (const k of ['fatigue', 'threat', 'hungry', 'nights']) assert.equal(k in r.game.expedition, false, k);
  assert.equal('used' in Object.fromEntries(X.reportRows(r.game.progress.history[0]).map((x) => [x.key, 1])), false, 'old reports show no cards-used row');
  assert.ok(restoreGame(clone(serializeGame(r.game, { savedAt: 'x' })), opts).ok, 'saved again in the new form');
});

test('an expedition under way in a save from before W06 ends on load as a return, mid-battle or not', () => {
  for (const stage of ['underWay', 'restless', 'midBattle']) {
    const data = STAGES[stage];
    const old = beforeW06(data, 12, { active: true });
    const r = restoreGame(old, opts);
    assert.ok(r.ok, `${stage}: ${r.error}`);
    const g = r.game;
    assert.equal(g.expedition.status, 'ended', stage);
    assert.equal(g.battle, null, `${stage}: no battle`);
    assert.equal(g.enemies.list.some((e) => e.transient), false, `${stage}: the transient enemies are gone`);
    const report = g.progress.history.at(-1);
    assert.deepEqual([report.outcome, report.number], ['returned', data.expedition.number]);
    assert.deepEqual(report.pack.items, data.player.inventory.items, `${stage}: the pack is kept`);
    assert.ok(hexEquals(g.player.position, world.sanctuary));
    assert.ok(restoreGame(clone(serializeGame(g, { savedAt: 'x' })), opts).ok, `${stage}: saved again in the new form`);
  }
});

test('a version 5 save under way loads with its expedition ended', () => {
  const v5 = beforeW06(STAGES.underWay, 5, { active: true });
  delete v5.progress.upgrades.bandolier;
  delete v5.progress.blueprints;
  delete v5.progress.prepared;
  v5.player.pouch = [];
  for (const k of ['fatigue', 'stamina', 'dayStamina', 'dawnPending']) delete v5.expedition[k];
  const t = v5.expedition.tally;
  for (const k of ['stamina', 'deepest', 'cardsFound', 'cardsLeft', 'crafted', 'blueprints', 'ambushes', 'cardsUsed']) delete t[k];
  t.stride = 4;
  v5.deck = { pool: [['walk', 60], ['trek', 9]] };
  v5.enemies = { version: 1, list: v5.enemies.list };
  const r = restoreGame(v5, opts);
  assert.ok(r.ok, r.error);
  assert.equal(r.game.expedition.status, 'ended');
  assert.equal('stride' in r.game.progress.history.at(-1), false, 'the old pool is dropped');
});

// ---------------------------------------------------------------- fuzz

/** Paths into a save that the checks cover, each with how to corrupt it. */
const TARGETS = [
  ['expedition', 'wake'], ['expedition', 'wakeCarry'], ['expedition', 'hurtCarry'], ['expedition', 'tally', 'peakWake'],
  ['expedition', 'status'], ['expedition', 'tally', 'cardsUsed'],
  ['progress', 'upgrades', 'endurance'], ['progress', 'upgrades', 'bandolier'], ['progress', 'upgrades', 'scavenger'],
  ['player', 'pouch'], ['player', 'pouch', 0, 'charges'], ['player', 'pouch', 0, 'id'], ['battle'], ['version'],
  ['progress', 'history', 0, 'insight', 'depth'], ['progress', 'history', 0, 'peakWake'], ['progress', 'history', 0, 'cardsUsed'],
];
function valueFor(rng) {
  switch (rng.int(0, 10)) {
    case 0: return rng.int(-3, 3);
    case 1: return rng.int(0, 130);
    case 2: return rng.next() * 10;
    case 3: return null;
    case 4: return 'active';
    case 5: return 'ended';
    case 6: return { whirlwind: rng.int(0, 3) };
    case 7: return Array.from({ length: rng.int(0, 7) }, () => ({ id: 'smokeBomb', charges: rng.int(0, 2) }));
    case 8: return STAGES.midBattle.battle;
    case 9: return undefined;
    default: return rng.int(1, 12);
  }
}
function setPath(obj, path, value) {
  let o = obj;
  for (const k of path.slice(0, -1)) {
    if (o === null || typeof o !== 'object' || !(k in o)) return false;
    o = o[k];
  }
  if (o === null || typeof o !== 'object') return false;
  if (value === undefined) delete o[path.at(-1)];
  else o[path.at(-1)] = value;
  return true;
}

test('fuzz: corrupting the checked parts never throws, and anything accepted is a possible game', () => {
  const rng = createRng(0x14);
  const saves = Object.values(STAGES);
  let accepted = 0;
  let refused = 0;
  for (let i = 0; i < 600; i++) {
    const data = clone(saves[rng.int(0, saves.length - 1)]);
    for (let n = rng.int(1, 3); n > 0; n--) setPath(data, TARGETS[rng.int(0, TARGETS.length - 1)], valueFor(rng));
    let r;
    assert.doesNotThrow(() => { r = restoreGame(data, opts); });
    if (!r.ok) {
      assert.equal(typeof r.error, 'string');
      assert.ok(r.error.length > 0);
      refused++;
      continue;
    }
    accepted++;
    const g = r.game;
    const x = g.expedition;
    assert.ok(Number.isInteger(x.wake) && x.wake >= 0 && x.wake <= x.tally.peakWake, `Wake ${x.wake}/${x.tally.peakWake}`);
    assert.ok(x.wakeCarry >= 0 && x.wakeCarry < EIGHTHS && x.hurtCarry >= 0 && x.hurtCarry < WAKE.hurtCost);
    assert.ok(g.player.pouch.length <= pouchCapacityOf(g), 'the pouch fits');
    for (const c of g.player.pouch) assert.ok(c.charges >= 1);
    if (x.status === 'ended') {
      assert.equal(g.battle, null);
      assert.deepEqual([x.wake, x.wakeCarry, x.hurtCarry], [0, 0, 0]);
      assert.equal(g.enemies.list.some((e) => e.transient), false);
    }
    const again = restoreGame(clone(serializeGame(g, { savedAt: 'x' })), opts);
    assert.ok(again.ok, `an accepted save saves again: ${again.error}`);
  }
  assert.ok(accepted > 20 && refused > 200, `both kinds seen: ${accepted} accepted, ${refused} refused`);
});
