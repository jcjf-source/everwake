/**
 * The pouch matters (2026-12-18): the belt lights the card that answers what a turn shows, a dangerous fight
 * says what the pouch holds, insight buys its better cards, and the stone says what insight holds.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { keepersOf } from '../src/systems/keepers.js';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { createBattle, restoreBattle } from '../src/systems/battle.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { battlePouchButtons, pouchAnswer } from '../src/ui/battleText.js';
import { pouchSaid, describeEnemy, THREAT_TEXT } from '../src/ui/enemyText.js';
import { REQUISITIONS, buyRequisition, checkRequisition } from '../src/systems/sanctuaryPrep.js';
import { insightBought, stationStatus } from '../src/ui/sanctuaryText.js';
import { nextStep } from '../src/ui/sagaText.js';
import { prepare } from '../tools/sim/policy.mjs';
import { masteredTechniques, provenTechniques, knownTechniques, masteryCost, honedMastery } from '../src/systems/deck.js';
import { canHone } from '../src/data/battleCards.js';

const POUCH = ['wardStone', 'sleepDust', 'piercingThrust', 'bandage', 'smokeBomb', 'keenOil'];
function fight(type, { health = 40, pouch = POUCH, change = () => {}, affixes = [] } = {}) {
  const b = createBattle({
    seedNumber: 99, origin: hex(3, 3),
    player: { health, maxHealth: 40, attack: 5, defense: 0, focus: 3, cards: { slash: 6, brace: 4 }, pack: {}, pouch: pouch.map((id) => ({ id, charges: 1 })) },
    enemies: [{ id: 1, type, home: hex(5, 3), affixes }],
  });
  const data = b.serialize();
  change(data);
  const r = restoreBattle(data, 99);
  assert.ok(r.ok, r.error);
  return r.battle;
}
const showing = (type, step, over = {}) => fight(type, { ...over, change: (d) => { d.enemies[0].intent = { ...step }; d.enemies[0].block = 0; over.change?.(d); } });

test('the pouch answers a heavy blow with a Ward Stone, and with Sleep Dust where the enemy can sleep', () => {
  const blow = { kind: 'attack', name: 'maul', more: 6 };
  const b = showing('bear', blow);
  assert.ok(b.previewTurn().taken >= 12);
  assert.match(pouchAnswer(b, 'wardStone'), /^it soaks 6 of the \d+ coming$/);
  assert.match(pouchAnswer(b, 'sleepDust'), /^the bear would sleep through its blow$/);
  assert.equal(pouchAnswer(b, 'keenOil'), '', 'no answer in particular');
  assert.equal(pouchAnswer(b, 'bandage'), '');
  // The belt's cards carry it: lit, and said in the label and in the lifted card's text.
  const belt = battlePouchButtons(b);
  const ward = belt.find((c) => c.card === 'wardStone');
  assert.match(ward.answer, /soaks 6/);
  assert.match(ward.label, /Now: it soaks 6 of the \d+ coming\./);
  assert.match(ward.about, /Now: it soaks 6/);
  assert.equal(belt.find((c) => c.card === 'keenOil').answer, '');
  // A lord can't be put to sleep, nor a wakeful elite: Sleep Dust is not offered as the answer.
  assert.equal(pouchAnswer(showing('barrowKing', ENEMY_TYPES.barrowKing.pattern[1]), 'sleepDust'), '');
  assert.equal(pouchAnswer(showing('bear', blow, { affixes: ['wakeful'] }), 'sleepDust'), '');
  // A light blow asks for nothing.
  const light = showing('wolf', { kind: 'attack' });
  assert.ok(light.previewTurn().taken < 12);
  assert.equal(pouchAnswer(light, 'wardStone'), '');
});

test('a Piercing Thrust answers block and armour; a Bandage a blow that feeds on blood; a heal when badly hurt; a Smoke Bomb a killing turn', () => {
  const guarded = fight('wolf', { change: (d) => { d.enemies[0].block = 9; } });
  assert.match(pouchAnswer(guarded, 'piercingThrust'), /^it goes through the wolf’s block$/);
  assert.match(pouchAnswer(fight('ironKeeper'), 'piercingThrust'), /armour$/);
  assert.equal(pouchAnswer(fight('wolf', { change: (d) => { d.enemies[0].block = 0; d.enemies[0].intent = { kind: 'attack' }; } }), 'piercingThrust'), '');
  const lunge = ENEMY_TYPES.greymane.pattern.find((s) => s.on === 'bleed');
  const bleeding = showing('greymane', lunge, { change: (d) => { d.player.bleed = 3; } });
  assert.match(pouchAnswer(bleeding, 'bandage'), /^stop your bleeding/);
  assert.equal(pouchAnswer(showing('greymane', lunge), 'bandage'), '', 'not bleeding');
  const hurt = fight('wolf', { health: 10, change: (d) => { d.enemies[0].intent = { kind: 'wait', name: 'circle', open: 2 }; } });
  assert.equal(pouchAnswer(hurt, 'bandage'), 'you are badly hurt');
  const dying = showing('bear', { kind: 'attack', name: 'maul', more: 6 }, { health: 6 });
  assert.ok(dying.previewTurn().lethal);
  assert.match(pouchAnswer(dying, 'smokeBomb'), /would kill you/);
  assert.equal(pouchAnswer(showing('bear', { kind: 'attack' }), 'smokeBomb'), '');
});

test('a dangerous fight says what the pouch holds; an easier one says nothing of it', () => {
  assert.equal(pouchSaid('dangerous', 3), '3 charges in your pouch');
  assert.equal(pouchSaid('beyond', 1), '1 charge in your pouch');
  assert.equal(pouchSaid('beyond', 0), 'your pouch is empty');
  for (const w of ['beneath', 'fair']) assert.equal(pouchSaid(w, 3), '');
  assert.equal(pouchSaid('dangerous', null), '');
  const wolf = { type: 'wolf', health: 8, maxHealth: 8 };
  assert.ok(describeEnemy(wolf, 'hunting', 'dangerous', 2).endsWith(`${THREAT_TEXT.dangerous} · 2 charges in your pouch`));
  assert.ok(describeEnemy(wolf, 'hunting', 'fair', 2).endsWith(THREAT_TEXT.fair));
});

test('insight buys a Ward Stone, a Keen Oil and a Sleep Dust for the pouch', () => {
  const game = createGame(createWorld('everwake', 30));
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  turns.perform(game, { type: 'wait' });
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  assert.deepEqual(REQUISITIONS.filter((r) => ['wardStone', 'keenOil', 'sleepDust'].includes(r.id)).map((r) => [r.id, r.cost, r.card]), [['wardStone', 25, 'wardStone'], ['keenOil', 30, 'keenOil'], ['sleepDust', 30, 'sleepDust']]);
  game.player.pouch = [];
  game.progress.insight = 24;
  assert.equal(checkRequisition(game, 'wardStone').reason, 'tooCostly');
  game.progress.insight = 60;
  const r = buyRequisition(game, 'wardStone');
  assert.deepEqual(r.event, { type: 'requisitioned', id: 'wardStone', cost: 25, card: 'wardStone', charges: 2 });
  assert.ok(buyRequisition(game, 'sleepDust').ok);
  assert.deepEqual([game.progress.insight, game.player.pouch.map((c) => c.id)], [5, ['wardStone', 'sleepDust']]);
  game.progress.insight = 60;
  assert.equal(checkRequisition(game, 'keenOil').reason, 'pouchFull');
});

test('the stone says what insight holds, counts what can be mastered or honed, and the guide points there first', () => {
  assert.equal(insightBought({ upgrades: [], mastery: { mastered: [] } }), '');
  const v = { insight: 40, upgrades: [{ id: 'survivor', def: { name: 'Survivor' }, level: 2 }, { id: 'scavenger', def: { name: 'Scavenger' }, level: 0 }], mastery: { mastered: [{ id: 'rend', honed: true }, { id: 'findGap', honed: false }] } };
  assert.equal(insightBought(v), 'Your insight holds: Survivor 2 · 2 techniques mastered, 1 honed for good.');
  assert.equal(stationStatus('stone', v, { learn: 1, hone: 2 }), '1 to learn · 2 to master or hone');
  assert.equal(stationStatus('stone', v, {}), '40 insight');
  assert.ok(!/hone/.test(stationStatus('armoury', { pouch: [], capacity: 2 }, { hone: 2, temper: 1 })));
  assert.deepEqual(nextStep({ hone: 1, learn: 2 }, { shown: ['stone', 'armoury'] }).station, 'stone');
  assert.match(nextStep({ hone: 1 }, { shown: ['stone', 'armoury'] }).text, /mastered or honed/);
});

test('the sim’s bot masters what it proved and hones it, while insight lasts', () => {
  const game = createGame(createWorld('everwake', 40));
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const [a, b] = knownTechniques(game).filter((id) => canHone(id));
  turns.perform(game, { type: 'wait' });
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  game.enemies.kill(keepersOf(game)[0]);
  game.progress.proven = [a, b];
  game.progress.insight = masteryCost(a) + masteryCost(b) + 35;
  const did = prepare(game);
  assert.deepEqual([...did.mastered].sort(), [a, b].sort());
  assert.equal(did.honed.length, 1);
  assert.deepEqual([masteredTechniques(game).length, provenTechniques(game), honedMastery(game).length, game.progress.insight], [2, [], 1, 0]);
});
