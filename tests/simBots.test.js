/**
 * The simulation bots use healing items (tools/sim/battleBots.mjs, tools/sim/policy.mjs).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restoreBattle } from '../src/systems/battle.js';
import { BOTS, start, fight } from '../tools/sim/battleBots.mjs';
import { createExplorer, STRATEGIES, prepare, sceneChoice, doorAnswer } from '../tools/sim/policy.mjs';
import { doorChoices, copyInscription, watchwordOf } from '../src/systems/script.js';
import { createWorld } from '../src/world/world.js';
import { createGame } from '../src/core/game.js';
import { addItem } from '../src/systems/inventory.js';

const FIGHTER = { health: 24, attack: 4, defense: 1, cards: { slash: 3, lunge: 1, brace: 3, dodge: 1 }, pack: { healingPotion: 1 } };

/** A battle against a wolf (it bites on its first turn) with a fighter at `health` who has nothing to block with. */
function hurt(health, seed = 7919) {
  const b = start({ ...FIGHTER, cards: { slash: 10 } }, 'inner', ['wolf'], seed);
  const data = b.serialize();
  data.player.health = health;
  return restoreBattle(data, seed).battle;
}

/** Play bot `bot`'s first turn. */
function firstTurn(b, bot) {
  const turn = b.turn();
  for (let i = 0; i < 30 && b.turn() === turn && !b.outcome(); i++) assert.ok(b.act(BOTS[bot](b, { strikes: 5, spells: 0 })).ok);
  return b.used();
}

test('the reader and the styles heal when the health matters now, not at a scratch', () => {
  // (With block in hand they would rather block: a heal is spent only when the blow can't be met.)
  for (const bot of ['reader', 'neutral', 'defender']) {
    assert.deepEqual(firstTurn(hurt(23), bot), {}, `${bot}: no item at 23/24`);
    const low = firstTurn(hurt(3), bot);
    assert.ok(Object.values(low).reduce((n, k) => n + k, 0) >= 1, `${bot}: heals at 3/24 (${JSON.stringify(low)})`);
  }
});

test('spam drinks its biggest heal when low', () => {
  const b = hurt(6);
  assert.deepEqual(BOTS.spam(b), { type: 'use', item: 'healingPotion' });
  assert.notEqual(BOTS.spam(hurt(20)).type, 'use');
});

test('a fight reports the items used and what they healed', () => {
  let any = null;
  for (let s = 1; s <= 30 && !any; s++) {
    const r = fight('reader', FIGHTER, 'mid', ['wolf', 'wolf', 'boar'], s * 7919);
    if (Object.keys(r.used).length) any = r;
  }
  assert.ok(any, 'a hard fight uses something');
  assert.ok(any.healed > 0);
  const none = fight('reader', { ...FIGHTER, pack: {} }, 'mid', ['wolf', 'wolf', 'boar'], 7919);
  assert.deepEqual(none.used, {});
  assert.equal(none.healed, 0);
});

test('the expedition bot eats rations and food on the road, never herbs, and keeps the potion for when it is low', () => {
  const game = createGame(createWorld('everwake', 40));
  const p = game.player;
  addItem(p.inventory, 'herbs', 2);
  addItem(p.inventory, 'food', 2);
  p.health = Math.floor(0.55 * p.maxHealth);
  const explorer = createExplorer(STRATEGIES.greedy);
  assert.deepEqual(explorer.next(game), { type: 'use', item: 'rations' });
  delete p.inventory.items.rations;
  assert.deepEqual(explorer.next(game), { type: 'use', item: 'food' });
  delete p.inventory.items.food;
  assert.notDeepEqual(explorer.next(game), { type: 'use', item: 'herbs' }, 'herbs are for crafting');
  assert.notDeepEqual(explorer.next(game), { type: 'use', item: 'healingPotion' }, 'not at 55%');
  p.health = Math.floor(0.3 * p.maxHealth);
  assert.deepEqual(explorer.next(game), { type: 'use', item: 'healingPotion' });
});

test('between expeditions the sim researches what it can, before crafting spends the same materials', () => {
  const game = createGame(createWorld('everwake', 40));
  game.expedition.status = 'returned';
  game.progress.lore = ['l1']; // the rope needs a fragment read
  addItem(game.player.inventory, 'wood', 12); // the rope's 6, and the Ward charm's 6 with 4 stone
  addItem(game.player.inventory, 'stone', 4);
  const prep = prepare(game);
  assert.ok(prep.researched.includes('rope:1'), prep.researched.join(','));
  assert.ok(prep.researched.includes('wardCharm:1'), prep.researched.join(','));
  assert.equal(game.progress.research.rope, 1);
});

test('between expeditions the sim salvages spare gear, tempers worn gear, slots best relics, and sockets a Heart', () => {
  const game = createGame(createWorld('everwake', 40));
  game.expedition.status = 'returned';
  game.progress.insight = 200;
  const spare = game.player.inventory.equipped.weapon;
  addItem(game.player.inventory, spare, 1); // spare weapon to salvage
  addItem(game.player.inventory, 'wood', 6);
  addItem(game.player.inventory, 'stone', 6);
  game.player.relics = [
    { id: 'glassMoth', slotted: true },
    { id: 'emberTooth', slotted: true },
    { id: 'coalHeart', slotted: false },
    { id: 'crowFeather', slotted: false },
  ];
  game.progress.hearts = { owned: { stillwater: 1, drift: 2 }, set: 'stillwater' };
  const prep = prepare(game);
  assert.ok(prep.salvaged.includes(spare), 'salvages spare gear');
  assert.ok(prep.tempered.length >= 1, 'tempers equipped gear');
  const slottedIds = game.player.relics.filter((r) => r.slotted).map((r) => r.id).sort();
  assert.deepEqual(slottedIds, ['coalHeart', 'crowFeather'], 'swaps in higher-ranked relics');
  assert.equal(game.progress.hearts.set, 'drift', 'sockets highest-ranked Heart');
});

test('in a cut pick, the sim cuts starter gear cards instead of declining', () => {
  const game = createGame(createWorld('everwake', 40));
  game.scene = {
    id: 'spoils',
    stage: 'pick',
    pick: { pool: 'cut', choices: [{ cut: 'lunge' }, { cut: 'slash' }] },
  };
  assert.deepEqual(sceneChoice(game, { picks: 'rarest' }), { type: 'eventPick', choice: 1 });
});

test('warden door deduction uses only copied inscriptions and known glyphs', () => {
  const game = createGame(createWorld('everwake', 40));
  const doorAt = game.world.pois.find((p) => p.type === 'cave' || p.type === 'ruins') ?? game.world.sanctuary;
  const { ring, answer } = doorChoices(game, doorAt);
  assert.equal(doorAnswer(game, doorAt), null, 'cannot solve without copied inscription');
  copyInscription(game, doorAt);
  assert.equal(doorAnswer(game, doorAt), null, 'cannot solve with zero known glyphs');
  game.progress.glyphs = [...watchwordOf(game, ring)];
  assert.equal(doorAnswer(game, doorAt), answer, 'solves uniquely once watchword glyphs are known');
});

test('campfire scene cooks when hurt with food, studies marks when unread, else hones', () => {
  const game = createGame(createWorld('everwake', 40));
  game.scene = { id: 'campfire', stage: 'choose' };
  addItem(game.player.inventory, 'food', 1);
  game.player.health = Math.floor(0.5 * game.player.maxHealth);
  assert.deepEqual(sceneChoice(game), { type: 'eventChoose', option: 1 }, 'cooks warm meal when hurt with food');
  game.player.health = game.player.maxHealth;
  copyInscription(game, game.world.sanctuary);
  assert.deepEqual(sceneChoice(game), { type: 'eventChoose', option: 3 }, 'studies unread inscription glyphs');
  game.progress.glyphs = [...watchwordOf(game, game.progress.inscriptions[0].ring)];
  assert.deepEqual(sceneChoice(game), { type: 'eventChoose', option: 2 }, 'hones a card when healthy and marks read');
});
