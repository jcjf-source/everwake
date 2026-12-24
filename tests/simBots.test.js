/**
 * The simulation bots use healing items (tools/sim/battleBots.mjs, tools/sim/policy.mjs).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restoreBattle } from '../src/systems/battle.js';
import { BOTS, start, fight } from '../tools/sim/battleBots.mjs';
import { createExplorer, STRATEGIES, prepare, sceneChoice, doorAnswer, returnCarry, setAsideChoice, spareChoice } from '../tools/sim/policy.mjs';
import { addCard } from '../src/systems/pouch.js';
import { BATTLE_CARDS, cardTags } from '../src/data/battleCards.js';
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

test('between expeditions the sim packs for a keeper or the stair it means to fight, before the upgrades spend the insight', () => {
  const goalFor = () => ({ kind: 'keep' });
  const game = createGame(createWorld('everwake', 40));
  game.expedition.status = 'returned';
  game.progress.insight = 85;
  const prep = prepare(game, { goalFor });
  assert.deepEqual(prep.packed, ['keenOil', 'sleepDust'], 'one of each while the pouch (2) has room');
  assert.deepEqual(game.player.pouch.map((c) => c.id), ['keenOil', 'sleepDust']);
  assert.deepEqual(prep.bought, ['survivor'], 'the upgrades get what is left');
  const plain = createGame(createWorld('everwake', 40));
  plain.expedition.status = 'returned';
  plain.progress.insight = 85;
  assert.deepEqual(prepare(plain, { goalFor: () => null }).packed, [], 'nothing packed without a fight picked');
});

test('between expeditions the sim requisitions supplies for a project short only of materials', () => {
  const game = createGame(createWorld('everwake', 40));
  game.expedition.status = 'returned';
  game.progress.upgrades = { survivor: 3, cartographer: 2, pathfinder: 2, scavenger: 2, bandolier: 2, wayfarer: 2 };
  game.progress.insight = 30;
  game.progress.lore = ['l1']; // the rope needs a fragment read, and 6 wood
  const prep = prepare(game);
  assert.deepEqual(prep.supplies, ['materials', 'materials'], 'two lots of 3 wood');
  assert.ok(prep.researched.includes('rope:1'), prep.researched.join(','));
});

test('between expeditions the sim salvages spare gear, tempers worn gear, slots best relics, and sockets a Heart', () => {
  const game = createGame(createWorld('everwake', 40));
  game.expedition.status = 'returned';
  game.progress.insight = 200;
  game.progress.upgrades = { survivor: 3, cartographer: 2, pathfinder: 2, scavenger: 2, bandolier: 2, wayfarer: 2 }; // nothing to buy before tempering
  const spare = 'shortSword';
  addItem(game.player.inventory, spare, 2); // one to carry in the knife's place, one to salvage
  // Enough for the Workshop levels it can do (they come first) and a temper after them.
  addItem(game.player.inventory, 'wood', 12);
  addItem(game.player.inventory, 'stone', 12);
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
  game.progress.glyphs = [...watchwordOf(game, game.zoneProgress.inscriptions[0].ring)];
  assert.deepEqual(sceneChoice(game), { type: 'eventChoose', option: 2 }, 'hones a card when healthy and marks read');
});

test('bestCardPick breaks rarity ties by active discipline synergy', () => {
  const game = createGame(createWorld('everwake', 40));
  const commons = Object.keys(BATTLE_CARDS).filter((id) => BATTLE_CARDS[id].kind === 'technique' && BATTLE_CARDS[id].rarity === 'common');
  const bleedCard = commons.find((id) => cardTags(id).includes('bleed'));
  const nonBleedCard = commons.find((id) => !cardTags(id).includes('bleed'));
  assert.ok(bleedCard && nonBleedCard, 'need a bleed and non-bleed common technique');
  // Master a bleed technique so the bleed discipline has points > 0.
  const otherBleed = Object.keys(BATTLE_CARDS).find((id) => id !== bleedCard && BATTLE_CARDS[id].kind === 'technique' && cardTags(id).includes('bleed'));
  game.progress.mastered = [otherBleed];
  game.scene = {
    id: 'spoils',
    stage: 'pick',
    pick: { pool: 'technique', choices: [{ technique: nonBleedCard }, { technique: bleedCard }] },
  };
  assert.deepEqual(sceneChoice(game, { picks: 'rarest' }), { type: 'eventPick', choice: 1 });
});

test('returnCarry picks up to two rarest unmastered techniques after a safe return', () => {
  const game = createGame(createWorld('everwake', 40));
  const byRarity = (r) => Object.keys(BATTLE_CARDS).find((id) => BATTLE_CARDS[id].kind === 'technique' && BATTLE_CARDS[id].rarity === r);
  const common = byRarity('common');
  const uncommon = byRarity('uncommon');
  const rare = byRarity('rare');
  game.player.deck.techniques = [common, uncommon, rare];
  game.expedition.status = 'returned';
  game.progress.history.push({ number: 1, outcome: 'returned' });
  assert.deepEqual(returnCarry(game), [rare, uncommon]);
});

test('setAsideChoice thins starter gear at sanctuary and stops on the open road', () => {
  const game = createGame(createWorld('everwake', 40));
  assert.deepEqual(setAsideChoice(game), { type: 'setAside', card: 'slash', aside: true });
  game.player.deck.aside = ['slash', 'brace', 'slash'];
  assert.equal(setAsideChoice(game), null, 'stops at ASIDE_MAX');
});

test('prepare sets two starting copies for top rare/honed non-exhaust mastered techniques', () => {
  const game = createGame(createWorld('everwake', 40));
  const rare = Object.keys(BATTLE_CARDS).find((id) => BATTLE_CARDS[id].kind === 'technique' && BATTLE_CARDS[id].rarity === 'rare' && !BATTLE_CARDS[id].exhaust);
  const common = Object.keys(BATTLE_CARDS).find((id) => BATTLE_CARDS[id].kind === 'technique' && BATTLE_CARDS[id].rarity === 'common' && !BATTLE_CARDS[id].exhaust);
  assert.ok(rare && common);
  game.expedition.status = 'returned';
  game.progress.mastered = [common, rare];
  prepare(game);
  assert.equal(game.progress.masteryCopies?.[rare], 2, 'rare non-exhaust mastered technique gets 2 copies');
  assert.equal(game.progress.masteryCopies?.[common] ?? 1, 1, 'unhoned common stays at 1 copy');
});

test('spareChoice swaps a stronger waiting card into a full pouch and declines a weaker one', () => {
  const game = createGame(createWorld('everwake', 40));
  addCard(game, 'smokeBomb', 1);
  addCard(game, 'herbalSurge', 2);
  game.player.spare = [{ id: 'keenOil', charges: 2 }];
  assert.deepEqual(spareChoice(game), { type: 'swapCard', index: 0, card: 'keenOil', out: 'smokeBomb' });
  game.player.pouch = [{ id: 'keenOil', charges: 2 }, { id: 'sleepDust', charges: 2 }];
  game.player.spare = [{ id: 'smokeBomb', charges: 1 }];
  assert.deepEqual(spareChoice(game), { type: 'swapCard', index: null, card: 'smokeBomb' });
});

test('gearWorth values active wonder verses when their song is known', () => {
  const withoutSong = createGame(createWorld('everwake', 40));
  withoutSong.expedition.status = 'returned';
  withoutSong.player.inventory.equipped.charm = 'hindHairCord';
  addItem(withoutSong.player.inventory, 'turnedPealToken', 1);
  prepare(withoutSong);
  assert.equal(withoutSong.player.inventory.equipped.charm, 'hindHairCord', 'without the song, hindHairCord scores higher');

  const withSong = createGame(createWorld('everwake', 40));
  withSong.expedition.status = 'returned';
  withSong.player.inventory.equipped.charm = 'hindHairCord';
  addItem(withSong.player.inventory, 'turnedPealToken', 1);
  withSong.zoneProgress.wonders = withSong.world.wonders.filter((w) => w.country === 'barrowdowns').slice(0, 2).map((w) => w.id);
  prepare(withSong);
  assert.equal(withSong.player.inventory.equipped.charm, 'turnedPealToken', 'with Barrowdowns II, active verse pushes turnedPealToken ahead');
});

test('the build bots start with their build: more copies on-build, none off-build once two on-build are mastered', () => {
  const copies = (plan) => {
    const game = createGame(createWorld('everwake', 40));
    game.expedition.status = 'ended';
    game.progress.mastered = ['rend', 'openVein', 'cinder'];
    prepare(game, { plan });
    return Object.fromEntries(['rend', 'openVein', 'cinder'].map((id) => [id, game.progress.masteryCopies?.[id] ?? 1]));
  };
  assert.equal(STRATEGIES.bleeder.build, 'bleed');
  assert.equal(STRATEGIES.caster.build, 'spell');
  // Bleed: Open Vein (uncommon) is the rarest on-build one; Cinder is left out.
  assert.deepEqual(copies(STRATEGIES.bleeder), { rend: 2, openVein: 3, cinder: 0 });
  // Spell: only Cinder is on-build, so the others stay in at one copy.
  assert.deepEqual(copies(STRATEGIES.caster), { rend: 1, openVein: 1, cinder: 3 });
  // No build: one copy each (none of these is a doubling pick).
  assert.deepEqual(copies(null), { rend: 1, openVein: 1, cinder: 1 });
});

test('the drainer puts Siphon, Hollow Out and Focus first, and wears the Ash staff', () => {
  const plan = STRATEGIES.drainer;
  const game = createGame(createWorld('everwake', 40));
  game.expedition.status = 'ended';
  // Siphon exhausts (2 copies); Still Mind gives Focus but exhausts (2); Cinder is a plain spell; Rend is off-build.
  game.progress.mastered = ['siphon', 'stillMind', 'cinder', 'rend'];
  prepare(game, { plan });
  const c = (id) => game.progress.masteryCopies?.[id] ?? 1;
  assert.deepEqual([c('siphon'), c('stillMind'), c('cinder'), c('rend')], [2, 2, 3, 0]);
  game.progress.mastered = [];
  // The Ash staff over a stronger plain weapon.
  addItem(game.player.inventory, 'ashStaff', 1);
  addItem(game.player.inventory, 'hatchet', 1);
  prepare(game, { plan });
  assert.equal(game.player.inventory.equipped.weapon, 'ashStaff');
});
