/**
 * Upgrades (G14, revised for W06: Endurance cut, Scavenger's Gather raises
 * no Wake, Bandolier), each at each level from the next set-out; the
 * report's stats (the peak Wake, charged cards used, the depth part of
 * insight); and the save checks: every stage round-trips, broken invariants
 * are refused with a reason, and a fuzz pass over the checked parts never
 * throws or lets an impossible game through.
 */
import { test } from 'node:test';
import { singleWorldSave } from './helpers/saves.js';
import assert from 'node:assert/strict';
import { giftOf } from '../src/data/wanderer.js';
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
import { POUCH, WAKE, WORLD } from '../src/data/expeditionTuning.js';
import { INSIGHT, buyUpgrade, checkBuy, insightFor } from '../src/systems/progression.js';
import { lastReport, sightRadiusOf, summarize } from '../src/systems/expedition.js';
import { chargeOf, gatherWakeOf, stepContext, WAKE_UNITS } from '../src/systems/wake.js';
import { bandSpawns } from '../src/systems/bands.js';
import { addCard, checkAddCard, MAX_POUCH_CAPACITY, pouchCapacityOf } from '../src/systems/pouch.js';
import { detectRangeOf, inSanctuaryWard } from '../src/systems/enemies.js';
import { restoreGame, SAVE_VERSION, serializeGame } from '../src/systems/persistence.js';
import * as X from '../src/ui/expeditionText.js';
import { battleAct, loseBattle, winBattle, patchHealth } from './helpers/battle.js';

const RADIUS = WORLD.radius;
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
  const wolf = game.enemies.list.find((e) => e.type === 'wolf' && e.health > 0 && !e.site);
  const spot = hexesInRange(wolf.position, 1).find((h) => !hexEquals(h, wolf.position) && world.isWalkable(h) && hexDistance(h, world.sanctuary) >= 3);
  moveTo(game, spot);
  wolf.mode = 'hunting';
  turns.perform(game, { type: 'wait' });
  assert.ok(game.battle, 'a battle starts');
  return wolf;
}
/** Make the battle hand exactly `hand` (gear card ids; the pouch is on the belt, never in hand). */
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
  assert.deepEqual(UPGRADE_IDS, ['survivor', 'cartographer', 'pathfinder', 'scavenger', 'bandolier', 'wayfarer']);
  assert.deepEqual([UPGRADES.wayfarer.effect, UPGRADES.wayfarer.perLevel, [...UPGRADES.wayfarer.costs]], ['pace', 25, [40, 80]]);
  assert.equal(MAX_POUCH_CAPACITY, POUCH.capacity + 3, 'and one with the King’s Ring (data/trophies.js)');
});

/** What each upgrade's effect looks like on a game that has just set out. */
const MEASURE = {
  survivor: (g) => g.player.maxHealth - PLAYER_BASE.maxHealth - (giftOf(g.player.background).maxHealth ?? 0),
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
  wayfarer: (g) => stepContext(g).pace,
};
const EXPECT = {
  survivor: (l) => 4 * l,
  cartographer: (l) => 3 * l,
  pathfinder: (l) => l,
  scavenger: (l) => ({ yieldBonus: l, wake: l > 0 ? 0 : WAKE.gather }),
  bandolier: (l) => POUCH.capacity + l,
  wayfarer: (l) => 25 * l,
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
    const node = world.resourceNodes.find((n) => hexDistance(n, world.sanctuary) > 4 && hexNeighbors(n).some((h) => world.isWalkable(h) && !inSanctuaryWard(world, h)));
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
  assert.equal(X.effectText('scavenger', 2), '+2 per gather, Gather raises no Wake and heals 3 health');
  assert.equal(X.effectText('wayfarer', 50), '50% less Wake from every step');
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
  setHand(game, ['slash']);
  const play = game.battle.options().find((a) => a.type === 'pouch' && a.index === 0);
  assert.ok(play, 'Whirlwind can be played');
  assert.ok(battleAct(turns, game, play).ok);
  // (The wolf is left on its last legs, so the fight ends before the Whirlwind comes round again.)
  patchHealth(game, (data) => { for (const e of data.enemies) e.health = Math.min(e.health, 1); });
  const won = winBattle(turns, game);
  const ended = won.events.find((e) => e.type === 'battleEnded');
  assert.equal(ended.chargesUsed.whirlwind, 1);
  assert.equal(game.expedition.tally.cardsUsed.whirlwind, 1);
  assert.equal(game.expedition.wake, WAKE.battleWon, 'a battle won raises the Wake');
  // A real step onto new ground adds units of a Wake.
  const carry = game.expedition.wakeCarry;
  const step = hexNeighbors(game.player.position).find((h) => world.isWalkable(h) && !game.enemies.at(h) && !inSanctuaryWard(world, h) && !game.memory.isWalked(h));
  assert.ok(turns.perform(game, { type: 'move', to: step }).ok);
  assert.ok(game.expedition.wake * WAKE_UNITS + game.expedition.wakeCarry > WAKE.battleWon * WAKE_UNITS + carry);
  // The peak stays when the Wake falls (an event can lower it).
  setWake(game, 40);
  game.expedition.wake = 30;
  game.expedition.tally.deepest = 2;
  const s = summarize(game);
  assert.equal(s.peakWake, 40);
  assert.equal(s.insight.depth, 2 * INSIGHT.tier);
  assert.equal(s.insight.total, s.insight.places + s.insight.explored + s.insight.lore + s.insight.studied + s.insight.depth);
  // The rows a finished report shows.
  const rows = Object.fromEntries(X.reportRows({ ...s, outcome: 'returned', cause: null, pack: { items: {}, equipped: {} } }).map((r) => [r.key, r.value]));
  assert.equal(rows.wake, '40 · Stirring');
  assert.equal('stamina' in rows, false);
  assert.match(rows.battles, /^1 won$/);
  assert.equal(rows.used, X.describeChargesUsed(s.cardsUsed));
  assert.equal(rows.deepest, 'the Deep Frontier');
  assert.match(X.describeInsight(s.insight), new RegExp(`, depth ${2 * INSIGHT.tier}$`));
});

test('a defeat files the charges used and the peak Wake, and the ending settles the Wake', () => {
  const { game, turns } = between();
  setOut(game);
  game.player.pouch = [{ id: 'herbalSurge', charges: 2 }];
  startBattle(game, turns);
  setWake(game, 12);
  game.player.health = Math.max(1, game.player.health - 3);
  const play = game.battle.options().find((a) => a.type === 'pouch' && a.index === 0);
  assert.ok(battleAct(turns, game, play).ok);
  loseBattle(turns, game);
  const r = lastReport(game);
  assert.equal(r.outcome, 'defeated');
  assert.deepEqual(r.cardsUsed, { herbalSurge: 1 });
  assert.equal(r.peakWake, 12);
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
  assert.equal(game.player.pouch.length, POUCH.capacity + 2);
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
  assert.ok(STAGES.restless.zones.firstLand.enemies.transient.length >= 1);
  assert.ok(STAGES.midBattle.battle);
});

test('format 52 keeps the whole expedition at every stage, including an active fight', () => {
  for (const [name, data] of Object.entries(STAGES)) {
    const old = singleWorldSave(clone(data));
    const r = restoreGame(old, opts);
    assert.ok(r.ok, `${name}: ${r.error}`);
    assert.equal(r.carried, undefined);
    assert.deepEqual(serializeGame(r.game, { savedAt: r.savedAt }), data, name);
    assert.deepEqual(old, singleWorldSave(data), 'input unchanged');
  }
});

/** Restore `data` changed by `mutate`; it must be refused with an error matching `re`. */
function refuses(data, mutate, re) {
  const d = clone(data);
  mutate(d);
  const r = restoreGame(d, opts);
  assert.equal(r.ok, false, `should be refused: ${re}`);
  assert.match(r.error, re);
}

test('a save that would break the game is refused with a reason', () => {
  const { underWay, restless, midBattle, returned } = STAGES;
  refuses(restless, (d) => { d.expedition.wake = -2; }, /Wake must be a whole number/);
  refuses(restless, (d) => { d.expedition.wakeCarry = WAKE_UNITS; }, /carries are out of range/);
  refuses(underWay, (d) => { d.player.pouch.push({ id: 'smokeBomb', charges: 1 }); }, /more than 4 cards/);
  refuses(underWay, (d) => { d.player.pouch[0].charges = 0; }, /impossible charges/);
  refuses(underWay, (d) => { d.progress.upgrades.endurance = 1; }, /unknown upgrade endurance/);
  refuses(returned, (d) => { d.battle = midBattle.battle; }, /between expeditions/);
});
