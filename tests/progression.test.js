/**
 * G14: upgrades tied to stamina and the pouch (Endurance, Bandolier,
 * Scavenger's cheaper Gather), each at each level from the next set-out;
 * the report's new stats (stamina spent, ambushes, charged cards used, the
 * depth part of insight); and the save checks: every stage round-trips,
 * broken invariants are refused with a reason, and a fuzz pass over the new
 * parts never throws or lets an impossible game through.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexEquals, hexNeighbors, hexesInRange } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createRng } from '../src/core/rng.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { restoreBattle } from '../src/systems/battle.js';
import { PLAYER_BASE } from '../src/entities/player.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { UPGRADES, UPGRADE_IDS, effectsOf, maxLevel, maxEffects } from '../src/data/upgrades.js';
import { nodeState } from '../src/systems/gathering.js';
import { ACTION_COSTS, BASE_STAMINA, MIN_DAY_STAMINA, NIGHT, POUCH } from '../src/data/expeditionTuning.js';
import { INSIGHT, buyUpgrade, checkBuy, insightFor } from '../src/systems/progression.js';
import { lastReport, sightRadiusOf, summarize } from '../src/systems/expedition.js';
import { gatherStaminaOf, maxStaminaOf, staminaCost } from '../src/systems/stamina.js';
import { addCard, checkAddCard, MAX_POUCH_CAPACITY, pouchCapacityOf } from '../src/systems/pouch.js';
import { detectRangeOf, inSanctuaryWard } from '../src/systems/enemies.js';
import { ambushChance } from '../src/systems/threat.js';
import { ambushRoll, campSite, CAMP_RISK, dawnStamina } from '../src/systems/night.js';
import { addItem } from '../src/systems/inventory.js';
import { restoreGame, SAVE_VERSION } from '../src/systems/persistence.js';
import * as X from '../src/ui/expeditionText.js';
import { battleAct, loseBattle, winBattle } from './helpers/battle.js';
import { giveStamina, saveGame } from './helpers/stamina.js';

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
/** Ready tonight's camp at a quiet spot so the ambush roll hits. Returns the night. */
function ambushTonight(game) {
  const at = quietSpot(game);
  moveTo(game, at);
  const x = game.expedition;
  const chance = ambushChance(CAMP_RISK[campSite(world, at)], x.threat + NIGHT.threatPerNight);
  let night = 1;
  while (!(ambushRoll(game, night) < chance)) night++;
  x.nights = night - 1;
  x.fatigue = 0;
  addItem(game.player.inventory, 'food', 3);
  return night;
}

// ---------------------------------------------------------------- the upgrades

test('the new upgrades: Endurance +4 stamina × 3 (30/60/100), Bandolier +1 pouch card × 2 (35/70); Scavenger Gathers cost 2', () => {
  assert.deepEqual([UPGRADES.endurance.effect, UPGRADES.endurance.perLevel, [...UPGRADES.endurance.costs]], ['stamina', 4, [30, 60, 100]]);
  assert.deepEqual([UPGRADES.bandolier.effect, UPGRADES.bandolier.perLevel, [...UPGRADES.bandolier.costs]], ['pouch', 1, [35, 70]]);
  assert.equal(UPGRADES.scavenger.gatherStamina, 2);
  assert.deepEqual(UPGRADE_IDS, ['survivor', 'cartographer', 'pathfinder', 'scavenger', 'endurance', 'bandolier']);
  assert.equal(maxEffects().stamina, 12);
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
    // The yield bonus is effectsOf; the Gather cost is measured away from the ward.
    moveTo(g, quietSpot(g));
    return { yieldBonus: effectsOf(g).gather, gather: staminaCost(g, { type: 'gather', at: g.player.position }) };
  },
  endurance: (g) => ({ stamina: g.expedition.stamina, day: g.expedition.dayStamina }),
  bandolier: (g) => pouchCapacityOf(g),
};
const EXPECT = {
  survivor: (l) => 4 * l,
  cartographer: (l) => l,
  pathfinder: (l) => l,
  scavenger: (l) => ({ yieldBonus: l, gather: l > 0 ? 2 : ACTION_COSTS.gather }),
  endurance: (l) => ({ stamina: BASE_STAMINA + 4 * l, day: BASE_STAMINA + 4 * l }),
  bandolier: (l) => POUCH.capacity + l,
};

test('every upgrade, at every level, is in force from the next set-out (and buying is refused on an expedition)', () => {
  for (const id of UPGRADE_IDS) {
    for (let level = 0; level <= maxLevel(id); level++) {
      const { game } = between();
      learn(game, id, level);
      const ended = clone(game.expedition);
      assert.ok(setOut(game).ok);
      assert.deepEqual(MEASURE[id](game), EXPECT[id](level), `${id} level ${level}`);
      if (id === 'endurance') assert.deepEqual([ended.stamina, ended.dayStamina].every((n) => n <= BASE_STAMINA), true, 'the ended expedition is untouched');
      if (level < maxLevel(id)) assert.equal(checkBuy(game, id).reason, 'onExpedition', 'not mid-expedition');
    }
  }
});

test('Endurance: day 1 starts at the ceiling, and every dawn takes fatigue from it', () => {
  for (let level = 0; level <= 3; level++) {
    const { game, turns } = between();
    learn(game, 'endurance', level);
    setOut(game);
    const max = BASE_STAMINA + 4 * level;
    assert.equal(maxStaminaOf(game), max);
    addItem(game.player.inventory, 'food', 4);
    const r = turns.perform(game, { type: 'camp' });
    assert.ok(r.ok, r.reason);
    const dawn = r.events.find((e) => e.type === 'dawn');
    assert.equal(dawn.stamina, max - NIGHT.fatiguePerNight, `level ${level}`);
    assert.equal(dawn.stamina, dawnStamina(game.expedition.fatigue, false, false, max));
    assert.deepEqual([game.expedition.stamina, game.expedition.dayStamina], [dawn.stamina, dawn.stamina]);
  }
  // Fatigue never takes the day below the floor, whatever the ceiling.
  assert.equal(dawnStamina(999, true, true, BASE_STAMINA + 12), MIN_DAY_STAMINA);
});

test('Scavenger: a real Gather costs 2 stamina and yields its bonus, at any level; in the ward it is still free', () => {
  for (const level of [0, 1, 2]) {
    const { game, turns } = between();
    learn(game, 'scavenger', level);
    setOut(game);
    giveStamina(game, 100);
    assert.equal(gatherStaminaOf(game), level > 0 ? 2 : 3);
    const node = world.resourceNodes.find((n) => hexDistance(n, world.sanctuary) > 4);
    const spot = hexNeighbors(node).find((h) => world.isWalkable(h) && !game.enemies.at(h) && !inSanctuaryWard(world, h));
    moveTo(game, spot);
    const baseYield = nodeState(game, node).def.yield;
    const r = turns.perform(game, { type: 'gather', at: { q: node.q, r: node.r } });
    assert.ok(r.ok, r.reason);
    assert.equal(game.expedition.stamina, 100 - (level > 0 ? 2 : 3), `level ${level}`);
    assert.equal(r.events.find((e) => e.type === 'gathered').amount, baseYield + level);
    moveTo(game, world.sanctuary);
    assert.equal(staminaCost(game, { type: 'gather', at: world.sanctuary }), 0);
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
  assert.equal(X.effectText('endurance', 8), '+8 stamina a day');
  assert.equal(X.effectText('bandolier', 1), '+1 card in the pouch');
  assert.equal(X.effectText('bandolier', 2), '+2 cards in the pouch');
  assert.equal(X.effectText('scavenger', 1), '+1 per gather, Gather costs 2 stamina');
  const { game } = between(30);
  const row = X.upgradeRow({ id: 'endurance', def: UPGRADES.endurance, level: 0, max: 3, cost: 30, now: 0, next: 4, check: checkBuy(game, 'endurance') });
  assert.deepEqual([row.name, row.detail, row.button], ['Endurance', 'Not learned · next: +4 stamina a day', 'Learn · 30']);
  const e = buyUpgrade(game, 'endurance').event;
  assert.equal(X.describeUpgraded(e), 'Endurance level 1: +4 stamina a day, from your next expedition · 0 insight left');
});

// ---------------------------------------------------------------- the report

test('the report counts stamina spent, ambushes and charged cards used; depth earns insight', () => {
  const { game, turns } = between();
  learn(game, 'bandolier', 1);
  setOut(game);
  giveStamina(game);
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
  // A real step spends stamina.
  const before = game.expedition.stamina;
  const step = hexNeighbors(game.player.position).find((h) => world.isWalkable(h) && !game.enemies.at(h) && !inSanctuaryWard(world, h));
  assert.ok(turns.perform(game, { type: 'move', to: step }).ok);
  const spent = before - game.expedition.stamina;
  assert.ok(spent > 0);
  // A night ambush, won before dawn.
  ambushTonight(game);
  const camp = turns.perform(game, { type: 'camp' });
  assert.ok(camp.events.some((e) => e.type === 'ambush' && e.hit));
  assert.equal(game.expedition.tally.ambushes, 1);
  winBattle(turns, game);
  // The next night's roll misses: no ambush, nothing counted.
  const x = game.expedition;
  const chance = ambushChance(CAMP_RISK[campSite(world, game.player.position)], x.threat + NIGHT.threatPerNight);
  let night = x.nights + 1;
  while (ambushRoll(game, night) < chance) night++;
  x.nights = night - 1;
  addItem(game.player.inventory, 'food', 1);
  assert.ok(turns.perform(game, { type: 'camp' }).events.some((e) => e.type === 'ambush' && !e.hit));
  assert.equal(x.tally.ambushes, 1);
  game.expedition.tally.deepest = 2;
  const s = summarize(game);
  assert.equal(s.ambushes, 1);
  assert.equal(s.stamina, spent, 'stamina spent is what the step cost');
  assert.equal(s.insight.depth, 2 * INSIGHT.tier);
  assert.equal(s.insight.total, s.insight.mapping + s.insight.places + s.insight.explored + s.insight.enemies + s.insight.depth);
  // The rows a finished report shows.
  const rows = Object.fromEntries(X.reportRows({ ...s, outcome: 'returned', cause: null, pack: { items: {}, equipped: {} } }).map((r) => [r.key, r.value]));
  assert.equal(rows.stamina, String(s.stamina));
  assert.match(rows.battles, /2 won · 1 night ambush$/);
  assert.equal(rows.used, X.describeChargesUsed(s.cardsUsed));
  assert.ok(s.cardsUsed.whirlwind >= 1, 'the Whirlwind played in the first fight');
  assert.equal(rows.deepest, 'the Deep Frontier');
  assert.match(X.describeInsight(s.insight), new RegExp(`, depth ${2 * INSIGHT.tier}$`));
});

test('report text: battles with ambushes, charges used, and insight with no depth reads as before', () => {
  assert.equal(X.describeBattles(0, 0), 'none');
  assert.equal(X.describeBattles(0, 0, 1), 'none · 1 night ambush');
  assert.equal(X.describeBattles(2, 1, 2), '2 won, 1 fled · 2 night ambushes');
  assert.equal(X.describeChargesUsed({ fireFlask: 1, whirlwind: 3 }), 'Whirlwind ×3, Fire Flask ×1', 'in card order');
  assert.equal(X.describeChargesUsed({}), '');
  assert.equal(X.describeInsight({ mapping: 1, places: 2, explored: 3, enemies: 4, depth: 0, total: 10 }), '+10 insight · mapping 1, places 2, explored 3, enemies 4');
  // Reports from before G14 have no ambushes or charges used, and no rows for them.
  const old = { steps: 1, farthest: 1, turns: 1, nights: 0, mapped: 1, places: 0, explored: 0, gathered: {}, found: {}, defeated: {}, battlesWon: 0, battlesFled: 0, outcome: 'returned', cause: null, pack: { items: {}, equipped: {} } };
  const keys = X.reportRows(old).map((r) => r.key);
  assert.equal(keys.includes('used'), false);
  assert.equal(keys.includes('stamina'), false);
  assert.equal(X.reportRows({ ...old, stride: 9, cards: 2 }).find((r) => r.key === 'battles').value, 'none');
  // Insight never rewards nights.
  assert.equal(insightFor({ mapped: 0, places: 0, explored: 0, defeated: {}, nights: 5 }).total, 0);
});

test('a defeat files the charges used and the ambush, and the report adds them up', () => {
  const { game, turns } = between();
  setOut(game);
  giveStamina(game);
  game.player.pouch = [{ id: 'herbalSurge', charges: 2 }];
  startBattle(game, turns);
  setHand(game, [0]);
  game.player.health = Math.max(1, game.player.health - 3);
  const play = game.battle.options().find((a) => a.type === 'card' && a.index === 0);
  assert.ok(battleAct(turns, game, play).ok);
  loseBattle(turns, game);
  const r = lastReport(game);
  assert.equal(r.outcome, 'defeated');
  assert.deepEqual(r.cardsUsed, { herbalSurge: 1 });
  assert.equal(r.ambushes, 0);
  assert.deepEqual([game.expedition.threat, game.expedition.fatigue, game.expedition.hungry], [0, 0, false], 'an ending settles the expedition');
});

// ---------------------------------------------------------------- saves at every stage

/** A game with Endurance 3 and Bandolier 2 owned, then played through every stage; returns the saves. */
function stages() {
  const out = {};
  const { game, turns } = between();
  learn(game, 'endurance', 3);
  learn(game, 'bandolier', 2);
  out.between = clone(saveGame(game, { savedAt: 'x' }));
  setOut(game);
  game.player.pouch = [
    { id: 'whirlwind', charges: 2 }, { id: 'piercingThrust', charges: 3 }, { id: 'smokeBomb', charges: 1 },
    { id: 'herbalSurge', charges: 2 },
  ];
  assert.equal(game.player.pouch.length, MAX_POUCH_CAPACITY);
  assert.equal(game.expedition.dayStamina, BASE_STAMINA + 12);
  for (let i = 0; i < 3; i++) {
    const next = hexNeighbors(game.player.position).find((h) => world.isWalkable(h) && !game.enemies.at(h) && hexDistance(h, world.sanctuary) > hexDistance(game.player.position, world.sanctuary));
    assert.ok(turns.perform(game, { type: 'move', to: next }).ok);
  }
  out.midDay = clone(saveGame(game, { savedAt: 'x' }));
  addItem(game.player.inventory, 'food', 4);
  moveTo(game, quietSpot(game));
  game.expedition.nights = 0;
  let night = 0;
  while (ambushRoll(game, night + 1) < ambushChance(CAMP_RISK[campSite(world, game.player.position)], game.expedition.threat + 1)) {
    night++;
    game.expedition.nights = night;
  }
  assert.ok(turns.perform(game, { type: 'camp' }).ok);
  assert.equal(game.battle, null);
  out.atCamp = clone(saveGame(game, { savedAt: 'x' }));
  ambushTonight(game);
  assert.ok(turns.perform(game, { type: 'camp', rest: true }).ok);
  assert.ok(game.battle && game.expedition.dawnPending);
  out.midAmbush = clone(saveGame(game, { savedAt: 'x' }));
  winBattle(turns, game);
  startBattle(game, turns);
  out.midBattle = clone(saveGame(game, { savedAt: 'x' }));
  winBattle(turns, game);
  moveTo(game, world.sanctuary);
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  out.returned = clone(saveGame(game, { savedAt: 'x' }));
  setOut(game);
  giveStamina(game);
  startBattle(game, turns);
  loseBattle(turns, game);
  out.defeated = clone(saveGame(game, { savedAt: 'x' }));
  return out;
}
const STAGES = stages();

test('saves from every stage round-trip: mid-day, at camp, mid-ambush, mid-battle, between expeditions, after a defeat', () => {
  assert.deepEqual(Object.keys(STAGES), ['between', 'midDay', 'atCamp', 'midAmbush', 'midBattle', 'returned', 'defeated']);
  for (const [name, data] of Object.entries(STAGES)) {
    assert.equal(data.version, SAVE_VERSION);
    const r = restoreGame(clone(data), opts);
    assert.ok(r.ok, `${name}: ${r.error}`);
    assert.deepEqual(clone(saveGame(r.game, { savedAt: 'x' })), data, `${name} saves again the same`);
  }
  assert.equal(STAGES.midDay.expedition.dayStamina, BASE_STAMINA + 12, 'an Endurance day above BASE_STAMINA is allowed');
  assert.equal(STAGES.midDay.player.pouch.length, POUCH.capacity + 2, 'a pouch above POUCH.capacity is allowed with Bandolier');
  assert.ok(STAGES.midAmbush.expedition.dawnPending);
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
  const { midDay, midBattle, midAmbush, returned, between: home } = STAGES;
  // Stamina ≤ dayStamina ≤ the ceiling, and the day at least the floor.
  refuses(midDay, (d) => { d.expedition.stamina = d.expedition.dayStamina + 1; }, /stamina must be a whole number, at most the day's/);
  refuses(midDay, (d) => { d.expedition.dayStamina = BASE_STAMINA + 13; }, /dayStamina must be between 8 and 40/);
  refuses(midDay, (d) => { d.expedition.dayStamina = MIN_DAY_STAMINA - 1; d.expedition.stamina = 0; }, /dayStamina must be between/);
  refuses(midDay, (d) => { d.progress.upgrades.endurance = 2; }, /dayStamina must be between 8 and 36/);
  refuses(midDay, (d) => { delete d.progress.upgrades.endurance; }, /between 8 and 28/);
  // The pouch fits its capacity, with charges in range.
  refuses(midDay, (d) => { d.player.pouch.push({ id: 'smokeBomb', charges: 1 }); }, /more than 4 cards/);
  refuses(midDay, (d) => { d.progress.upgrades.bandolier = 1; }, /more than 3 cards/);
  refuses(midDay, (d) => { d.player.pouch[0].charges = 4; }, /impossible charges/);
  refuses(midDay, (d) => { d.player.pouch[0].charges = 0; }, /impossible charges/);
  // Between expeditions: no battle, no pending dawn, threat and fatigue 0, no transient enemy.
  refuses(returned, (d) => { d.expedition.fatigue = 4; }, /threat and fatigue must be 0 between expeditions/);
  refuses(returned, (d) => { d.expedition.threat = 1; }, /threat and fatigue must be 0/);
  refuses(returned, (d) => { d.battle = midBattle.battle; }, /battle is under way between expeditions/);
  refuses(returned, (d) => { d.expedition.dawnPending = { rest: false }; }, /dawn is pending between expeditions/);
  refuses(returned, (d) => { d.enemies = midAmbush.enemies; }, /transient enemies are saved between expeditions|enemy/);
  // Walked ground is known ground.
  refuses(home, (d) => { d.memory.walked = btoa(String.fromCharCode(...atob(d.memory.walked).split('').map(() => 255))); }, /not on the map/);
  // The new tally and report parts.
  refuses(midDay, (d) => { d.expedition.tally.ambushes = -1; }, /tally ambushes/);
  refuses(midDay, (d) => { d.expedition.tally.cardsUsed = { slash: 1 }; }, /cardsUsed names unknown slash/);
  refuses(midDay, (d) => { delete d.expedition.tally.cardsUsed; }, /cardsUsed must be an object/);
  refuses(returned, (d) => { d.progress.history[0].insight.depth = 5; }, /insight does not add up/);
  refuses(returned, (d) => { d.progress.history[0].insight.depth = -1; }, /insight is malformed/);
  refuses(returned, (d) => { d.progress.history[1].ambushes = 0.5; }, /ambushes must be a whole number/);
});

test('saves from before version 10 load: the tally gains its new parts, and an ending is settled', () => {
  const old = clone(STAGES.returned);
  old.version = 9;
  for (const r of old.progress.history) { delete r.ambushes; delete r.cardsUsed; delete r.insight.depth; r.insight.total = r.insight.mapping + r.insight.places + r.insight.explored + r.insight.enemies; }
  delete old.expedition.tally.ambushes;
  delete old.expedition.tally.cardsUsed;
  old.expedition.fatigue = 8; // endings before G14 left fatigue as it was
  old.expedition.hungry = true;
  const r = restoreGame(old, opts);
  assert.ok(r.ok, r.error);
  assert.deepEqual([r.game.expedition.fatigue, r.game.expedition.threat, r.game.expedition.hungry], [0, 0, false]);
  assert.deepEqual([r.game.expedition.tally.ambushes, r.game.expedition.tally.cardsUsed], [0, {}]);
  assert.equal('used' in Object.fromEntries(X.reportRows(r.game.progress.history[0]).map((x) => [x.key, 1])), false, 'old reports show no cards-used row');
  assert.ok(restoreGame(clone(saveGame(r.game, { savedAt: 'x' })), opts).ok, 'saved again in the new form');
  // A mid-day version 9 save keeps its fatigue (only an ended expedition is settled).
  const day = clone(STAGES.midDay);
  day.version = 9;
  day.expedition.fatigue = 4;
  delete day.expedition.tally.ambushes;
  delete day.expedition.tally.cardsUsed;
  const d = restoreGame(day, opts);
  assert.ok(d.ok, d.error);
  assert.equal(d.game.expedition.fatigue, 4);
});

test('a version 5 save caps its old stride pool to the day', () => {
  const v5 = clone(STAGES.midDay);
  v5.version = 5;
  delete v5.progress.upgrades.endurance;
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
  assert.deepEqual([r.game.expedition.stamina, r.game.expedition.dayStamina], [BASE_STAMINA, BASE_STAMINA], 'a pool of 69 is capped to the day');
  v5.deck = { pool: [['walk', 6]] };
  assert.equal(restoreGame(v5, opts).game.expedition.stamina, 6);
});

// ---------------------------------------------------------------- fuzz

/** Paths into a save that G14 checks, each with how to corrupt it. */
const TARGETS = [
  ['expedition', 'stamina'], ['expedition', 'dayStamina'], ['expedition', 'fatigue'], ['expedition', 'threat'],
  ['expedition', 'status'], ['expedition', 'dawnPending'], ['expedition', 'tally', 'ambushes'], ['expedition', 'tally', 'cardsUsed'],
  ['progress', 'upgrades', 'endurance'], ['progress', 'upgrades', 'bandolier'], ['progress', 'upgrades', 'scavenger'],
  ['player', 'pouch'], ['player', 'pouch', 0, 'charges'], ['player', 'pouch', 0, 'id'], ['battle'], ['version'],
  ['progress', 'history', 0, 'insight', 'depth'], ['progress', 'history', 0, 'ambushes'], ['progress', 'history', 0, 'cardsUsed'],
];
function valueFor(rng, data) {
  switch (rng.int(0, 11)) {
    case 0: return rng.int(-3, 3);
    case 1: return rng.int(0, 60);
    case 2: return rng.next() * 10;
    case 3: return null;
    case 4: return 'active';
    case 5: return 'ended';
    case 6: return { rest: rng.next() < 0.5 };
    case 7: return { whirlwind: rng.int(0, 3) };
    case 8: return Array.from({ length: rng.int(0, 7) }, () => ({ id: 'smokeBomb', charges: rng.int(0, 2) }));
    case 9: return STAGES.midBattle.battle;
    case 10: return undefined;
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

test('fuzz: corrupting the parts G14 checks never throws, and anything accepted is a possible game', () => {
  const rng = createRng(0x14);
  const saves = Object.values(STAGES);
  let accepted = 0;
  let refused = 0;
  for (let i = 0; i < 600; i++) {
    const data = clone(saves[rng.int(0, saves.length - 1)]);
    for (let n = rng.int(1, 3); n > 0; n--) setPath(data, TARGETS[rng.int(0, TARGETS.length - 1)], valueFor(rng, data));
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
    assert.ok(x.stamina <= x.dayStamina && x.dayStamina <= maxStaminaOf(g) && x.dayStamina >= MIN_DAY_STAMINA, `stamina ${x.stamina}/${x.dayStamina}`);
    assert.ok(g.player.pouch.length <= pouchCapacityOf(g), 'the pouch fits');
    for (const c of g.player.pouch) assert.ok(c.charges >= 1);
    if (x.status === 'ended') {
      assert.equal(g.battle, null);
      assert.equal(x.dawnPending, null);
      assert.deepEqual([x.threat, x.fatigue], [0, 0]);
      assert.equal(g.enemies.list.some((e) => e.transient), false);
    }
    const again = restoreGame(clone(saveGame(g, { savedAt: 'x' })), opts);
    assert.ok(again.ok, `an accepted save saves again: ${again.error}`);
  }
  assert.ok(accepted > 20 && refused > 200, `both kinds seen: ${accepted} accepted, ${refused} refused`);
});
