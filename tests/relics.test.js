/**
 * W04: reward picks (systems/rewards.js, data/rewards.js) and relics
 * (systems/relics.js, data/relics.js): drawing a pick, taking a choice,
 * slots, the four relics' upsides and catches, when a catch shows itself,
 * endings, saves, and their text.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { RELICS, RELIC_IDS, RELIC_SLOTS, validateRelic } from '../src/data/relics.js';
import { REWARD_POOLS, REWARD_POOL_IDS, REWARD_TIERS, validateRewardPools } from '../src/data/rewards.js';
import { drawPick, takeChoice, pickContextOf, pickSizeOf } from '../src/systems/rewards.js';
import {
  gainRelic, relicRule, slottedRelics, relicList, relicsProblem, isRelicKnown, noteRule,
} from '../src/systems/relics.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { createBattle, restoreBattle, NO_RULES } from '../src/systems/battle.js';
import { createWorld } from '../src/world/world.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { countOf } from '../src/systems/inventory.js';
import { asidePlace } from '../src/systems/deck.js';
import { inventoryView } from '../src/systems/items.js';
import { pickView, choiceText } from '../src/ui/eventText.js';
import { relicRows, describeRelicEvent, describeRelic } from '../src/ui/relicText.js';
import { describeEvents } from '../src/ui/clockText.js';
import { asciiGame } from './helpers/asciiMap.js';
import { winBattle, fleeBattle, loseBattle, battleAct } from './helpers/battle.js';
import { hashInts } from '../src/core/rng.js';

const FIELD = [
  'S . . . . . . . . . . . .',
  '. . . . . . . . . . . . .',
  '. . . . . . . . . . . . .',
  '. . . . . . . . . . . . .',
  '. . . . . . . . . . . . .',
];

function setup() {
  const { game, world } = asciiGame(FIELD);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  return { game, world, turns };
}
const hashOf = (salt) => (n) => hashInts(salt, n, 7, 3);
const place = (game, h) => { game.player.position = { q: h.q, r: h.r }; game.memory.observe(h, SIGHT_RADIUS); };
const wolfBeside = (game, h) => { const e = game.enemies.add('wolf', h); e.mode = 'hunting'; return e; };
/** A battle against a hunting wolf beside the player at (6, 2). */
function fight(game, turns) {
  place(game, hex(6, 2));
  wolfBeside(game, hex(7, 2));
  const r = turns.perform(game, { type: 'wait' });
  assert.ok(game.battle, 'a battle starts');
  return r;
}

// ---------------------------------------------------------------- data

test('the relic and reward data are valid, and every pool offers different kinds of thing', () => {
  assert.equal(RELIC_SLOTS, 2);
  assert.deepEqual([...RELIC_IDS], ['hollowCoin', 'weepingStone', 'thornknot', 'emberTooth', 'ironSeed', 'stillHourglass', 'glassMoth',
    'twinFang', 'coalHeart', 'redThread', 'standingStone', 'crowFeather', 'whettedShard', 'cinderGlass', 'hushBell', 'windVane', 'wardensSeal']);
  for (const id of RELIC_IDS) assert.deepEqual(validateRelic(RELICS[id]), [], id);
  assert.deepEqual(validateRewardPools(REWARD_POOLS), []);
  assert.deepEqual([...REWARD_POOL_IDS], ['satchel', 'cache', 'reliquary', 'materials']);
  for (const pool of REWARD_POOL_IDS) for (const tier of REWARD_TIERS) assert.equal(REWARD_POOLS[pool][tier].slots.length, 3, `${pool} ${tier}`);
  assert.ok(REWARD_POOLS.reliquary.inner.slots.filter((s) => s.some(([, e]) => e.relic)).length === 2, 'a reliquary: two relics');
  assert.ok(validateRewardPools({ ...REWARD_POOLS, satchel: { ...REWARD_POOLS.satchel, inner: { ...REWARD_POOLS.satchel.inner, fallback: [[1, { relic: true }]] } } }).some((p) => /fallback/.test(p)));
  assert.ok(validateRewardPools({ ...REWARD_POOLS, cache: { ...REWARD_POOLS.cache, inner: { ...REWARD_POOLS.cache.inner, slots: [[[1, { card: 'fireFlask' }]], ...REWARD_POOLS.cache.inner.slots.slice(1)] } } }).some((p) => /tier 3/.test(p)), 'no card above the tier');
});

// ---------------------------------------------------------------- picks

test('a pick offers three different choices, the same for the same hash, and never a relic carried', () => {
  const { game } = setup();
  for (const pool of REWARD_POOL_IDS) {
    for (const tier of REWARD_TIERS) {
      for (let salt = 0; salt < 30; salt++) {
        const a = drawPick(game, pool, tier, hashOf(salt));
        assert.deepEqual(drawPick(game, pool, tier, hashOf(salt)), a, 'seeded');
        assert.equal(a.length, 3, `${pool} ${tier}`);
        assert.equal(new Set(a.map((c) => JSON.stringify(c))).size, 3, 'no repeats');
      }
    }
  }
  const relics = drawPick(game, 'reliquary', 'inner', hashOf(1)).filter((c) => c.relic).map((c) => c.relic);
  assert.equal(relics.length, 2);
  // Carry every relic but one: a reliquary offers that one, and fills the rest from its fallback.
  for (const id of RELIC_IDS.slice(1)) gainRelic(game, id);
  for (let salt = 0; salt < 20; salt++) {
    const pick = drawPick(game, 'reliquary', 'mid', hashOf(salt));
    assert.deepEqual(pick.filter((c) => c.relic), [{ relic: 'hollowCoin' }]);
    assert.ok(pick.length >= 2);
  }
  gainRelic(game, 'hollowCoin');
  for (let salt = 0; salt < 20; salt++) assert.ok(drawPick(game, 'reliquary', 'inner', hashOf(salt)).every((c) => !c.relic));
});

test('Hollow Coin: every pick offers a fourth choice; unslotted it does nothing', () => {
  const { game } = setup();
  gainRelic(game, 'hollowCoin');
  assert.equal(pickSizeOf(game, 'satchel', 'inner'), 4);
  for (let salt = 0; salt < 20; salt++) assert.equal(drawPick(game, 'satchel', 'inner', hashOf(salt)).length, 4);
  game.player.relics[0].slotted = false;
  assert.equal(drawPick(game, 'satchel', 'inner', hashOf(3)).length, 3);
});

test('taking a choice: items into the pack, a card into the pouch (or left), a relic carried and slotted', () => {
  const { game } = setup();
  const potions = countOf(game.player.inventory, 'healingPotion');
  assert.deepEqual(takeChoice(game, { items: { healingPotion: 2 } }).found, { healingPotion: 2 });
  assert.equal(countOf(game.player.inventory, 'healingPotion'), potions + 2);
  const card = takeChoice(game, { card: 'smokeBomb' });
  assert.equal(card.events[0].type, 'cardFound');
  assert.deepEqual(game.player.pouch, [{ id: 'smokeBomb', charges: 1 }]);
  const r = takeChoice(game, { relic: 'thornknot' });
  assert.deepEqual(r.applied, { kind: 'relic', relic: 'thornknot', slotted: true });
  assert.throws(() => takeChoice(game, { gold: 1 }), /not a reward choice/);
});

// ---------------------------------------------------------------- slots

test('relics: two slots; a third is carried; slotting is free, logged, and refused when full', () => {
  const { game, turns } = setup();
  assert.equal(gainRelic(game, 'hollowCoin').slotted, true);
  assert.equal(gainRelic(game, 'thornknot').slotted, true);
  assert.equal(gainRelic(game, 'emberTooth').slotted, false, 'both slots taken');
  assert.throws(() => gainRelic(game, 'emberTooth'), /already carried/);
  assert.deepEqual(slottedRelics(game), ['hollowCoin', 'thornknot']);
  const turn = game.clock.turn;
  assert.equal(turns.perform(game, { type: 'slotRelic', index: 2, relic: 'emberTooth', slotted: true }).reason, 'slotsFull');
  assert.equal(turns.perform(game, { type: 'slotRelic', index: 2, relic: 'thornknot', slotted: true }).reason, 'noRelic', 'a stale button');
  assert.equal(turns.perform(game, { type: 'slotRelic', index: 0, relic: 'hollowCoin', slotted: true }).reason, 'already');
  const off = turns.perform(game, { type: 'slotRelic', index: 0, relic: 'hollowCoin', slotted: false });
  assert.equal(off.ok, true);
  assert.deepEqual(off.events, [{ type: 'relicSlotted', relic: 'hollowCoin', slotted: false, index: 0 }]);
  assert.equal(turns.perform(game, { type: 'slotRelic', index: 2, relic: 'emberTooth', slotted: true }).ok, true);
  assert.equal(game.clock.turn, turn, 'no time passes');
  assert.deepEqual(slottedRelics(game), ['thornknot', 'emberTooth']);
  assert.equal(relicRule(game, 'pickExtra'), 0, 'an unslotted relic does nothing');
  assert.equal(relicRule(game, 'thorns'), 1);
  assert.deepEqual(relicRule(game, 'halfHeal'), ['healingPotion']);
  assert.equal(describeEvents(off.events), 'You unslot the Hollow Coin');
});

// ---------------------------------------------------------------- the four relics

test('Hollow Coin: the first battle of an expedition brings one more enemy, and shows the catch', () => {
  const { game, turns } = setup();
  gainRelic(game, 'hollowCoin');
  assert.equal(isRelicKnown(game, 'hollowCoin'), false);
  const r = fight(game, turns);
  const types = r.events.map((e) => e.type);
  const spawned = r.events.find((e) => e.type === 'enemySpawned' && e.relic === 'hollowCoin');
  assert.ok(spawned, types.join());
  assert.equal(spawned.enemy, 'wolf');
  assert.ok(types.indexOf('enemySpawned') < types.indexOf('battleStarted'));
  assert.equal(game.battle.enemies().length, 2);
  assert.ok(r.events.some((e) => e.type === 'relicRevealed' && e.relic === 'hollowCoin'));
  assert.equal(isRelicKnown(game, 'hollowCoin'), true);
  winBattle(turns, game);
  // The second battle: no extra enemy.
  const again = fight(game, turns);
  assert.equal(game.battle.enemies().length, 1);
  assert.ok(!again.events.some((e) => e.type === 'relicRevealed'));
});

test('Weeping Stone: no fleeing (by Flee or a card), and +2 health after a fight', () => {
  const { game, turns } = setup();
  gainRelic(game, 'weepingStone');
  const r = fight(game, turns);
  assert.ok(r.events.some((e) => e.type === 'relicRevealed' && e.relic === 'weepingStone'), 'its catch applies at once');
  assert.deepEqual(game.battle.rules(), { ...NO_RULES, halfHeal: [], noFlee: true });
  assert.equal(battleAct(turns, game, { type: 'flee' }).reason, 'noFlee');
  assert.ok(!game.battle.options().some((a) => a.type === 'flee'));
  // A Smoke Bomb can't be played either (the battle module checks the side-belt card).
  const b = createBattle({
    seedNumber: 1, origin: hex(6, 2),
    player: { health: 10, maxHealth: 10, attack: 3, defense: 0, cards: {}, pouch: [{ id: 'smokeBomb', charges: 1 }] },
    enemies: [{ id: 1, type: 'wolf', home: hex(7, 2) }], rules: { ...NO_RULES, halfHeal: [], noFlee: true },
  });
  assert.equal(b.check({ type: 'pouch', index: 0 }).reason, 'noFlee');
  const end = winBattle(turns, game, { sturdy: false });
  const health = end.events.find((e) => e.type === 'relicHealth');
  assert.equal(health?.rule, 'healAfterBattle');
  assert.ok(health.amount >= 0 && health.amount <= 2);
});

test('Thornknot: an enemy that strikes you takes 1; potions heal half, and that shows the catch', () => {
  const { game, turns } = setup();
  gainRelic(game, 'thornknot');
  // In the world: a potion (12) heals 6.
  game.player.health = 10;
  game.player.inventory.items.healingPotion = 2;
  const used = turns.perform(game, { type: 'use', item: 'healingPotion' });
  assert.equal(used.events[0].healed, 6);
  assert.equal(used.events[0].halved, true);
  assert.ok(used.events.some((e) => e.type === 'relicRevealed' && e.relic === 'thornknot'));
  assert.match(describeEvents(used.events), /\+6 health \(halved\)/);
  // Food is not halved.
  game.player.inventory.items.food = 1;
  assert.equal(turns.perform(game, { type: 'use', item: 'food' }).events[0].healed, 3);
  // In a battle: thorns on every blow taken.
  fight(game, turns);
  game.player.health = 20;
  let thorns = null;
  for (let i = 0; i < 12 && game.battle && !thorns; i++) {
    const r = battleAct(turns, game, { type: 'endTurn' });
    thorns = r.events.find((e) => e.type === 'battleThorns');
  }
  assert.ok(thorns, 'the wolf struck and was pricked');
  assert.equal(thorns.damage, 1);
});

test('Ember Tooth: a found card has one more use; lose 1 health after a fight (never below 1)', () => {
  const { game, turns } = setup();
  gainRelic(game, 'emberTooth');
  const card = takeChoice(game, { card: 'whirlwind' });
  assert.equal(card.events[0].charges, 3);
  assert.deepEqual(game.player.pouch, [{ id: 'whirlwind', charges: 3 }]);
  assert.equal(pickContextOf(game).charges('fireFlask'), 2);
  fight(game, turns);
  const end = winBattle(turns, game, { sturdy: false });
  const hurt = end.events.find((e) => e.type === 'relicHealth');
  assert.equal(hurt.rule, 'hurtAfterBattle');
  assert.equal(hurt.amount, -1);
  assert.ok(end.events.some((e) => e.type === 'relicRevealed' && e.relic === 'emberTooth'));
  // A fight fled hurts too; at 1 health it would do nothing (min 1).
  fight(game, turns);
  game.player.maxHealth = 999;
  game.player.health = 999;
  const fled = fleeBattle(turns, game);
  assert.ok(fled.events.some((e) => e.type === 'relicHealth' && e.amount === -1));
});

test('a catch is known for the whole world, and noteRule ignores relics whose catch it is not', () => {
  const { game } = setup();
  gainRelic(game, 'thornknot');
  assert.deepEqual(noteRule(game, 'thorns'), [], 'thorns is the upside');
  assert.deepEqual(noteRule(game, 'halfHeal'), [{ type: 'relicRevealed', relic: 'thornknot' }]);
  assert.deepEqual(noteRule(game, 'halfHeal'), [], 'once');
  assert.deepEqual(game.progress.knownRelics, ['thornknot']);
});

// ---------------------------------------------------------------- endings and saves

test('a return keeps relics as slotted; a defeat loses them, but not what is known', () => {
  const { game, turns } = setup();
  gainRelic(game, 'thornknot');
  gainRelic(game, 'emberTooth');
  noteRule(game, 'halfHeal');
  turns.perform(game, { type: 'move', to: hex(1, 0) });
  turns.perform(game, { type: 'move', to: hex(0, 0) });
  assert.equal(turns.perform(game, { type: 'return' }).ok, true);
  turns.perform(game, { type: 'wait' });
  // Between expeditions nothing can be slotted.
  assert.equal(turns.perform(game, { type: 'slotRelic', index: 0, relic: 'thornknot', slotted: false }).reason, 'noExpedition');
  setOut(game);
  assert.deepEqual(relicList(game), [{ id: 'thornknot', slotted: true }, { id: 'emberTooth', slotted: true }]);
  // A defeat.
  fight(game, turns);
  loseBattle(turns, game);
  assert.equal(game.expedition.status, 'ended');
  assert.deepEqual(game.player.relics, []);
  assert.deepEqual(game.progress.knownRelics, ['thornknot']);
});

const R = 40;
const world = createWorld('everwake', R);
const opts = { radius: R, makeWorld: () => world };

test('saves: relics and known relics round-trip; impossible ones are refused', () => {
  const game = createGame(world);
  gainRelic(game, 'hollowCoin');
  gainRelic(game, 'weepingStone');
  gainRelic(game, 'thornknot');
  noteRule(game, 'noFlee');
  const base = JSON.stringify(serializeGame(game, { savedAt: 'x' }));
  const back = restoreGame(JSON.parse(base), opts);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.player.relics, game.player.relics);
  assert.deepEqual(back.game.progress.knownRelics, ['weepingStone']);
  const rejects = (mutate, re) => {
    const d = JSON.parse(base);
    mutate(d);
    const r = restoreGame(d, opts);
    assert.equal(r.ok, false, String(re));
    assert.match(r.error, re);
  };
  rejects((d) => { d.player.relics[2].slotted = true; }, /more than 2/);
  assert.equal(relicsProblem([{ id: 'thornknot', slotted: 'yes' }]) !== null, true);
});

test('a battle under relic rules is saved with them, and must match the relics slotted', async () => {
  const { game, turns } = setup();
  gainRelic(game, 'weepingStone');
  fight(game, turns);
  const data = game.battle.serialize();
  assert.deepEqual(data.rules, { ...NO_RULES, halfHeal: [], noFlee: true });
  const back = restoreBattle(data, game.world.seedNumber >>> 0);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.battle.rules(), data.rules);
  const { battleFitProblem } = await import('../src/systems/battleFlow.js');
  assert.equal(battleFitProblem(back.battle, game), null);
  game.player.relics[0].slotted = false;
  assert.match(battleFitProblem(back.battle, game), /rules/);
});

// ---------------------------------------------------------------- text


test('the Pack lists slotted relics first, together, each row keeping the index its button acts on', () => {
  const ok = { ok: true };
  const ids = Object.keys(RELICS).slice(0, 3);
  const rows = relicRows([
    { index: 0, id: ids[0], slotted: true, known: true, check: ok },
    { index: 1, id: ids[1], slotted: false, known: true, check: ok },
    { index: 2, id: ids[2], slotted: true, known: true, check: ok },
  ]);
  assert.deepEqual(rows.map((r) => [r.index, r.slotted]), [[0, true], [2, true], [1, false]]);
  assert.deepEqual(rows.map((r) => r.button.action.index), [0, 2, 1]);
});

test('relics are changed at home, a camp or an attuned waystone, not on the open road', () => {
  const { game, turns } = setup();
  gainRelic(game, 'thornknot');
  const swap = (slotted) => turns.perform(game, { type: 'slotRelic', index: 0, relic: 'thornknot', slotted });
  assert.equal(swap(false).ok, true, 'on sanctuary ground');
  const row = () => inventoryView(game).relics[0].check;
  assert.equal(row().ok, true);
  place(game, hex(6, 2));
  assert.equal(asidePlace(game), null);
  assert.equal(swap(true).reason, 'notHere');
  assert.equal(row().reason, 'notHere', 'the Pack says so before it is tried');
});

test('a relic that starts an expedition at some Wake brings the Wake up to it when slotted later', () => {
  const { game, turns } = setup();
  gainRelic(game, 'ironSeed');
  const swap = (slotted) => turns.perform(game, { type: 'slotRelic', index: 0, relic: 'ironSeed', slotted });
  assert.equal(swap(false).ok, true);
  const before = game.player.maxHealth;
  assert.equal(game.expedition.wake, 0);
  const on = swap(true);
  assert.equal(on.ok, true);
  assert.equal(game.player.maxHealth, before + 6);
  assert.equal(game.expedition.wake, 15);
  assert.ok(on.events.some((e) => e.type === 'wake' && e.source === 'relic'));
  assert.ok(on.events.some((e) => e.type === 'relicRevealed' && e.relic === 'ironSeed'));
  swap(false);
  game.expedition.wake = 40;
  swap(true);
  assert.equal(game.expedition.wake, 40, 'no more than its own Wake is asked');
});
