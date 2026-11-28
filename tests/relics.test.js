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
import { createBattle, restoreBattle } from '../src/systems/battle.js';
import { createWorld } from '../src/world/world.js';
import { restoreGame } from '../src/systems/persistence.js';
import { countOf } from '../src/systems/inventory.js';
import { pickView, choiceText } from '../src/ui/eventText.js';
import { relicRows, describeRelicEvent, describeRelic } from '../src/ui/relicText.js';
import { describeEvents } from '../src/ui/clockText.js';
import { asciiGame } from './helpers/asciiMap.js';
import { saveGame } from './helpers/stamina.js';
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
  assert.deepEqual([...RELIC_IDS], ['hollowCoin', 'weepingStone', 'thornknot', 'emberTooth']);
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
  assert.deepEqual(relicRule(game, 'halfHeal'), ['herbs', 'healingPotion']);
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

test('Weeping Stone: no fleeing (by the edge or a card), and +2 health after a fight', () => {
  const { game, turns } = setup();
  gainRelic(game, 'weepingStone');
  const r = fight(game, turns);
  assert.ok(r.events.some((e) => e.type === 'relicRevealed' && e.relic === 'weepingStone'), 'its catch applies at once');
  assert.deepEqual(game.battle.rules(), { noFlee: true, thorns: 0, halfHeal: [] });
  assert.equal(battleAct(turns, game, { type: 'flee' }).reason, 'noFlee');
  assert.ok(!game.battle.options().some((a) => a.type === 'flee'));
  // A Smoke Bomb can't be played either (the battle module checks the card).
  const b = createBattle({
    seedNumber: 1, arena: game.world, origin: hex(6, 2),
    player: { position: hex(6, 2), health: 10, maxHealth: 10, attack: 3, defense: 0, cards: {}, pouch: [{ id: 'smokeBomb', charges: 1 }] },
    enemies: [{ id: 1, type: 'wolf', position: hex(7, 2) }], rules: { noFlee: true, thorns: 0, halfHeal: [] },
  });
  assert.equal(b.check({ type: 'card', index: 0 }).reason, 'noFlee');
  const end = winBattle(turns, game, { sturdy: false });
  const health = end.events.find((e) => e.type === 'relicHealth');
  assert.equal(health?.rule, 'healAfterBattle');
  assert.ok(health.amount >= 0 && health.amount <= 2);
});

test('Thornknot: an enemy that strikes you takes 1; herbs and potions heal half, and that shows the catch', () => {
  const { game, turns } = setup();
  gainRelic(game, 'thornknot');
  // In the world: herbs (5) heal 3.
  game.player.health = 10;
  game.player.inventory.items.herbs = 2;
  const used = turns.perform(game, { type: 'use', item: 'herbs' });
  assert.equal(used.events[0].healed, 3);
  assert.equal(used.events[0].halved, true);
  assert.ok(used.events.some((e) => e.type === 'relicRevealed' && e.relic === 'thornknot'));
  assert.match(describeEvents(used.events), /\+3 health \(halved\)/);
  // Food is not halved.
  game.player.inventory.items.food = 1;
  assert.equal(turns.perform(game, { type: 'use', item: 'food' }).events[0].healed, 3);
  // In a battle: thorns on every blow taken.
  fight(game, turns);
  game.player.health = 20;
  let thorns = null;
  for (let i = 0; i < 12 && game.battle && !thorns; i++) {
    const r = battleAct(turns, game, game.battle.options().find((a) => a.type === 'step') ?? game.battle.options()[0]);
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

test('saves: relics and known relics round-trip; impossible ones are refused; format 11 loads with none', () => {
  const game = createGame(world);
  gainRelic(game, 'hollowCoin');
  gainRelic(game, 'weepingStone');
  gainRelic(game, 'thornknot');
  noteRule(game, 'noFlee');
  const base = JSON.stringify(saveGame(game, { savedAt: 'x' }));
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
  rejects((d) => { d.player.relics.push({ id: 'hollowCoin', slotted: false }); }, /twice/);
  rejects((d) => { d.player.relics[0].id = 'glassMoth'; }, /unknown relic/);
  rejects((d) => { delete d.player.relics; }, /relics must be a list/);
  rejects((d) => { d.progress.knownRelics = ['nope']; }, /unknown relic/);
  const old = JSON.parse(base);
  old.version = 11;
  delete old.player.relics;
  delete old.progress.knownRelics;
  const r = restoreGame(old, opts);
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.game.player.relics, []);
  assert.deepEqual(r.game.progress.knownRelics, []);
  assert.equal(relicsProblem([{ id: 'thornknot', slotted: 'yes' }]) !== null, true);
});

test('a battle under relic rules is saved with them, and must match the relics slotted', async () => {
  const { game, turns } = setup();
  gainRelic(game, 'weepingStone');
  fight(game, turns);
  const data = game.battle.serialize();
  assert.deepEqual(data.rules, { noFlee: true, thorns: 0, halfHeal: [] });
  const back = restoreBattle(data, game.world.seedNumber >>> 0);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.battle.rules(), data.rules);
  const { battleFitProblem } = await import('../src/systems/battleFlow.js');
  assert.equal(battleFitProblem(back.battle, game), null);
  game.player.relics[0].slotted = false;
  assert.match(battleFitProblem(back.battle, game), /rules/);
});

// ---------------------------------------------------------------- text

test('text: a pick’s choices, a relic’s unknown catch, and relic events', () => {
  const { game } = setup();
  const ctx = pickContextOf(game);
  const v = pickView({ pool: 'satchel', choices: [{ items: { healingPotion: 1 } }, { card: 'smokeBomb' }, { relic: 'thornknot' }] }, ctx);
  assert.equal(v.title, 'Choose one');
  assert.deepEqual(v.choices.map((c) => c.text), ['1 healing potion', 'Smoke Bomb · 1 use', 'Relic: Thornknot']);
  assert.match(v.choices[0].detail, /\+12 health/);
  assert.match(v.choices[2].detail, /Catch: \?\?\?$/);
  assert.equal(v.skip.text, 'Take nothing');
  assert.equal(choiceText({ relic: 'thornknot' }, { ...ctx, known: () => true }).detail, `${RELICS.thornknot.upside} Catch: ${RELICS.thornknot.catch}`);
  assert.equal(choiceText({ items: { stone: 3 } }, ctx).detail, null, 'materials say nothing more');
  game.player.pouch = [{ id: 'smokeBomb', charges: 1 }, { id: 'whirlwind', charges: 2 }];
  assert.match(choiceText({ card: 'fireFlask' }, pickContextOf(game)).detail, /pouch is full/);
  assert.equal(describeRelic('emberTooth', false), 'Charged cards you find have 1 more use. Catch: ???');
  assert.equal(describeRelicEvent({ type: 'relicFound', relic: 'hollowCoin', slotted: true }), 'You find the Hollow Coin · slotted');
  assert.match(describeRelicEvent({ type: 'relicRevealed', relic: 'weepingStone' }), /shows its catch: You can’t flee/);
  const rows = relicRows([{ index: 0, id: 'hollowCoin', slotted: true, known: false, check: { ok: true } }, { index: 1, id: 'thornknot', slotted: false, known: true, check: { ok: false, reason: 'slotsFull' } }]);
  assert.equal(rows[0].name, 'Hollow Coin · slotted');
  assert.equal(rows[0].button.text, 'Unslot');
  assert.deepEqual(rows[1].button.action, { type: 'slotRelic', index: 1, relic: 'thornknot', slotted: true });
  assert.equal(rows[1].note, 'both slots are taken');
});
