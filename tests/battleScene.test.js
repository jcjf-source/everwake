/**
 * G08: battle scenes in the game. An enemy that reaches you starts a battle
 * (systems/battleFlow.js), battle turns go through the turn pipeline, and a
 * win, a flee or a defeat each returns to the world in the right state. Also
 * the save, and the scene's pure controls and text (ui/battleText.js).
 */
import { deckSize } from '../src/systems/deck.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexEquals, hexesInRange, hexKey } from '../src/world/hex.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { createTravel } from '../src/systems/travel.js';
import { planRoute } from '../src/systems/movement.js';
import { addItem, countOf, createInventory } from '../src/systems/inventory.js';
import { rollLoot } from '../src/world/enemyPlacement.js';
import { restoreBattle } from '../src/systems/battle.js';
import {
  createCombatReactions, fromBattleAction, toBattleAction, BATTLE_JOIN_RANGE, fightTermsOf, startBattle,
} from '../src/systems/battleFlow.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { contextOptions } from '../src/ui/contextActions.js';
import * as BT from '../src/ui/battleText.js';
import { describeEvent, describeEvents } from '../src/ui/clockText.js';
import { describeBattles, reportRows } from '../src/ui/expeditionText.js';
import { asciiGame } from './helpers/asciiMap.js';
import { battleAct, fleeBattle, loseBattle, winBattle, skipSpoils } from './helpers/battle.js';
import { openTravelScene, scenePick } from '../src/systems/sites.js';

// An open field with a wood (f) and a pond (~). S (the sanctuary) is at the west end.
const FIELD = [
  '. . . . . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . f f . . . . . . . .',
  'S . . . . . . . . . f . ~ . . . . . . .',
  '. . . . . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . . . . .',
  '. . . . . . . . . . . . . . . . . . . .',
];

function setup(rows = FIELD) {
  const { game, world, marks } = asciiGame(rows);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  return { game, world, marks, turns };
}
function place(game, h) {
  game.player.position = { q: h.q, r: h.r };
  game.memory.observe(h, SIGHT_RADIUS);
}
function foe(game, type, h, mode = 'hunting') {
  const e = game.enemies.add(type, h);
  e.mode = mode;
  return e;
}
const wait = (turns, game) => turns.perform(game, { type: 'wait' });
const types = (r) => r.events.map((e) => e.type);
/** Make the battle hand exactly `cards` (through the battle's save form). */
function setHand(game, cards) {
  const data = game.battle.serialize();
  data.hand = cards.slice();
  const r = restoreBattle(data, game.world.seedNumber >>> 0);
  assert.ok(r.ok, r.error);
  game.battle = r.battle;
}
/** Everything a refused action must leave alone. */
const snapshot = (game) => JSON.stringify({
  turn: game.clock.turn, player: game.player, log: game.log.length, wake: game.expedition.wake,
  enemies: game.enemies.list.map((e) => [e.position, e.health, e.mode]), battle: game.battle?.serialize() ?? null,
});

// ---------------------------------------------------------------- starting

test('an enemy that reaches you starts a battle where you stand, and travel stops', () => {
  const { game, world, turns } = setup();
  place(game, hex(5, 3));
  // A slow skeleton beside the route (it moves on even turns only, so it waits there).
  const skeleton = foe(game, 'skeleton', hex(8, 2));
  const queue = [];
  const seen = [];
  const travel = createTravel({
    step: (to) => turns.perform(game, { type: 'move', to }),
    onEvent: (e) => seen.push(e),
    schedule: (fn) => { queue.push(fn); return queue.length; },
    cancel: () => {},
  });
  travel.start([6, 7, 8, 9].map((q) => hex(q, 3)));
  while (queue.length) queue.shift()();
  const stop = seen.at(-1);
  assert.equal(stop.type, 'interrupted');
  assert.equal(stop.reason, 'battle', 'travel stops for the battle');
  assert.equal(stop.done, 2, 'stopped beside it; the rest of the route is not walked');
  const b = game.battle;
  assert.ok(b, 'a battle is under way');
  assert.deepEqual(b.origin(), game.player.position, 'fought where you stand');
  assert.deepEqual(b.enemies().map((e) => [e.id, e.home]), [[skeleton.id, skeleton.home]]);
  assert.equal(b.player().position, undefined, 'a battle has no positions');
  assert.equal(b.player().health, game.player.health);
  assert.equal(b.hand().length, 4);
  assert.equal(b.player().energy, 3);
  const last = game.log.at(-1);
  assert.equal(last.type, 'battleStarted');
  assert.deepEqual(last.enemies, ['skeleton']);
});

test('terrain under the player grants opening Ward or an extra play, with normal energy costs', () => {
  for (const [terrain, ward, extra] of [
    ['grassland', 0, 0], ['forest', 2, 0], ['denseForest', 4, 0], ['hills', 0, 1], ['mountains', 0, 1],
  ]) {
    const { game, world, turns } = setup();
    const at = hex(6, 3);
    world.set(at, terrain);
    place(game, at);
    const bear = foe(game, 'bear', hex(7, 3));
    wait(turns, game);
    assert.equal(game.battle.player().ward, ward, terrain);
    setHand(game, ['flick', 'slash', 'slash', 'slash']);
    const play = () => battleAct(turns, game, { type: 'card', index: 0, target: bear.id });
    const b = game.battle;
    assert.ok(play().ok, 'Quick');
    assert.equal(b.turnState().free, extra, 'Quick leaves any bonus play available');
    assert.ok(play().ok);
    assert.deepEqual([b.player().energy, b.turnState().played, b.turnState().free], [2, 1 - extra, 0], terrain);
    assert.ok(play().ok);
    const third = play();
    if (extra) assert.ok(third.ok, terrain);
    else assert.equal(third.reason, 'cardLimit', terrain);
    assert.equal(b.player().energy, 1 - extra, terrain);
    assert.ok(battleAct(turns, game, { type: 'endTurn' }).ok);
    assert.equal(b.turnState().free, 0, 'the bonus is once per fight');
  }
});

test('the high ground play waits for a counting card and never waives its energy cost', () => {
  const { game, world } = setup();
  const at = hex(6, 3);
  world.set(at, 'hills');
  place(game, at);
  startBattle(game, [foe(game, 'bear', hex(7, 3))]);
  assert.ok(game.battle.act({ type: 'guard' }).ok);
  assert.ok(game.battle.act({ type: 'endTurn' }).ok);
  setHand(game, ['dodge', 'dodge', 'brace']);
  const b = game.battle;
  assert.equal(b.turnState().free, 1);
  assert.ok(b.act({ type: 'card', index: 0 }).ok);
  assert.deepEqual([b.player().energy, b.turnState().played, b.turnState().free], [1, 0, 0]);
  const before = b.serialize();
  assert.equal(b.act({ type: 'card', index: 0 }).reason, 'noEnergy');
  assert.deepEqual(b.serialize(), before);
  assert.ok(b.act({ type: 'card', index: 1 }).ok);
  assert.deepEqual([b.player().energy, b.turnState().played], [0, 1]);
});

test('site effects change the deal, card previews and actual plays', () => {
  function atSite(kind, lantern = false) {
    const { game, world } = setup();
    place(game, hex(6, 3));
    const at = hex(7, 3);
    const enemy = foe(game, 'bear', at);
    if (kind) {
      world.setPoi(at, kind);
      enemy.site = at;
    }
    if (lantern) game.progress.research.lantern = 1;
    startBattle(game, [enemy]);
    return game;
  }
  const plain = atSite().battle;
  const cave = atSite('cave').battle;
  const ambush = atSite('chest').battle;
  const camp = atSite('camp').battle;
  assert.equal(camp.enemies()[0].intent.name, 'asleep');
  assert.ok(camp.act({ type: 'endTurn' }).ok);
  assert.notEqual(camp.enemies()[0].intent.name, 'asleep');
  assert.equal(atSite('cave', true).battle.hand().length, plain.hand().length);
  assert.equal(ambush.player().energy, plain.player().energy - 1);
  assert.equal(cave.hand().length, plain.hand().length - 1);
  for (const b of [plain, cave, ambush]) assert.ok(b.act({ type: 'endTurn' }).ok);
  assert.equal(ambush.player().energy, plain.player().energy);
  assert.equal(cave.hand().length, plain.hand().length - 1);

  for (const kind of [null, 'ruins', 'shrine']) {
    const game = atSite(kind);
    setHand(game, ['brace', 'sparkShower']);
    const b = game.battle;
    const [brace, sparks] = BT.battleHandButtons(b);
    const guard = BT.battleGuardButton(b);
    assert.equal(guard.block, kind === 'ruins' ? 5 : 4);
    assert.equal(brace.numbers.block, kind === 'ruins' ? 6 : 5);
    assert.ok(b.act({ type: 'guard' }).ok);
    assert.ok(b.act({ type: 'card', index: 0 }).ok);
    assert.equal(b.player().block, guard.block + brace.numbers.block);
    assert.equal(sparks.numbers.damage, kind === 'shrine' ? 8 : 6);
    const before = b.enemies()[0].health;
    assert.ok(b.act({ type: 'card', index: 0 }).ok);
    assert.equal(before - b.enemies()[0].health, sparks.numbers.damage);
    assert.equal(b.noise(), kind === 'shrine' ? 0 : 1);
  }
});

test('Ready for it works alone or with high ground, and only unused plays survive a save', () => {
  for (const [terrain, bonus] of [['grassland', 1], ['hills', 2]]) {
    const { game, world, turns } = setup();
    const at = hex(6, 3);
    world.set(at, terrain);
    place(game, at);
    openTravelScene(game, 'laterHuntersTrail', 42);
    assert.ok(turns.perform(game, { type: 'eventChoose', option: 0 }).ok); // Turn and face it
    assert.deepEqual(fightTermsOf(game), ['readied']);
    assert.equal(game.battle.turnState().free, bonus);
    setHand(game, ['slash', 'slash']);
    const card = { type: 'card', index: 0, target: game.battle.enemies()[0].id };
    assert.ok(battleAct(turns, game, card).ok);
    const saved = restoreBattle(game.battle.serialize(), world.seedNumber);
    assert.ok(saved.ok, saved.error);
    assert.equal(saved.battle.turnState().free, bonus - 1);
    assert.ok(saved.battle.act(card).ok);
    assert.equal(saved.battle.turnState().free, 0);
    assert.equal(saved.battle.turnState().played, 2 - bonus);
    assert.equal(saved.battle.player().energy, 1);
  }
});

test('Cornered prevents escape and tells the player why on both Flee and Smoke Bomb', () => {
  const { game } = setup();
  place(game, hex(6, 3));
  game.scene = { id: 'ruinsHeartStrongroom', stage: 'battle', after: { option: 0, outcome: 0, from: 1 } };
  game.player.pouch = [{ id: 'smokeBomb', charges: 1 }];
  startBattle(game, [foe(game, 'skeleton', hex(7, 3))]);
  const terms = fightTermsOf(game);
  assert.deepEqual(terms, ['cornered']);
  const flee = BT.battleBasicButtons(game.battle, null, [], terms).find(b => b.kind === 'flee');
  const [smoke] = BT.battlePouchButtons(game.battle, null, terms);
  for (const control of [flee, smoke]) {
    assert.equal(control.enabled, false);
    assert.match(control.why, /cornered/);
  }
  assert.match(BT.describeHint(game.battle, null, terms), /cornered/);
});

test('hunting enemies within 2 hexes join; farther or unaware ones do not', () => {
  const { game, turns } = setup();
  place(game, hex(6, 3));
  game.player.health = 3; // hurt, so the unaware wolf is not wary of you (systems/enemies.js shiesFrom)
  const near = foe(game, 'wolf', hex(7, 3)); // beside you: starts it
  const join = foe(game, 'skeleton', hex(6, 5)); // 2 away, hunting: joins
  const far = foe(game, 'boar', hex(16, 3)); // hunting but far
  const calm = foe(game, 'wolf', hex(4, 5), 'idle'); // within 2, unaware... notices you this turn and joins
  const r = wait(turns, game);
  assert.ok(types(r).includes('battleStarted'));
  const ids = game.battle.enemies().map((e) => e.id);
  assert.ok(ids.includes(near.id) && ids.includes(join.id));
  assert.ok(!ids.includes(far.id), 'beyond BATTLE_JOIN_RANGE');
  assert.ok(hexDistance(far.position, game.player.position) > BATTLE_JOIN_RANGE);
  assert.ok(ids.includes(calm.id), 'it noticed you this turn: hunting and near, so it joins');
  assert.deepEqual(r.events.find((e) => e.type === 'battleStarted').ids, ids);
});

test('a boar charges into a battle', () => {
  const { game, turns } = setup();
  place(game, hex(6, 3));
  const boar = foe(game, 'boar', hex(9, 3));
  const r = wait(turns, game);
  assert.deepEqual(types(r).slice(-2), ['enemyEngaged', 'battleStarted']);
  assert.equal(r.events.at(-2).charge, true);
  assert.equal(hexDistance(boar.position, game.player.position), 1, 'it dashed beside you first');
  assert.equal(describeEvents(r.events), 'The boar charges you · Battle with the boar');
});

test('routing around enemies never starts a battle', () => {
  const { game, world, turns } = setup();
  place(game, hex(2, 0));
  const wolf = foe(game, 'wolf', hex(9, 0), 'idle');
  const far = ENEMY_TYPES.wolf.detectRange + 1;
  // A route along the bottom edge, never within the wolf's notice.
  const route = planRoute(world, game.player.position, hex(16, 6), { avoid: (h) => hexDistance(h, wolf.position) <= far });
  assert.equal(route.status, 'ok');
  for (const to of route.path) {
    const r = turns.perform(game, { type: 'move', to });
    assert.ok(r.ok, r.reason);
    assert.ok(!types(r).includes('battleStarted') && !types(r).includes('enemyEngaged'));
  }
  assert.equal(game.battle, null);
  assert.equal(wolf.mode, 'idle');
  assert.equal(game.expedition.tally.battlesWon + game.expedition.tally.battlesFled, 0);
});

// ---------------------------------------------------------------- during a battle

test('during a battle only battle actions are accepted; refusals cost nothing', () => {
  const { game, world, turns } = setup();
  world.setNode(hex(6, 2), 'deadfall', 3);
  place(game, hex(6, 3));
  foe(game, 'wolf', hex(7, 3));
  addItem(game.player.inventory, 'herbs', 1);
  wait(turns, game);
  assert.ok(game.battle);
  game.player.health -= 5;
  const data = game.battle.serialize();
  data.player.health = game.player.health;
  game.battle = restoreBattle(data, world.seedNumber >>> 0).battle;
  const world_ = [
    { type: 'move', to: hex(5, 3) }, { type: 'wait' }, { type: 'gather', at: hex(6, 2) }, { type: 'use', item: 'herbs' },
    { type: 'equip', item: 'huntingKnife' }, { type: 'return' },
  ];
  for (const action of world_) {
    const before = snapshot(game);
    const r = turns.perform(game, action);
    assert.deepEqual([r.ok, r.reason], [false, 'inBattle'], action.type);
    assert.equal(snapshot(game), before);
  }
  const bad = [
    [{ type: 'battlePlay', card: 7 }, 'noCard'],
    [{ type: 'battlePlay' }, 'noCard'],
    [{ type: 'battleBasic', kind: 'dance' }, 'badAction'],
    [{ type: 'battleBasic', kind: 'attack', target: 999 }, 'noTarget'],
    [{ type: 'battleBasic', kind: 'strike', target: 1 }, 'badAction'],
    [{ type: 'battleBasic', kind: 'guard', target: 1 }, 'badAction'],
    [{ type: 'battleBasic', kind: 'skill' }, 'noTarget'],
    [{ type: 'battleBasic', kind: 'skill', target: 999 }, 'noTarget'],
    [{ type: 'battleBasic', kind: 'endTurn', keep: [9] }, 'noCard'],
    [{ type: 'battlePlay', card: 0, keep: [0] }, 'badAction'],
    [{ type: 'battleBasic', kind: 'step', to: hex(7, 3) }, 'badAction'],
    [{ type: 'battleBasic', kind: 'use', item: 'stone' }, 'notUsable'],
    [{ type: 'battleBasic', kind: 'use', item: 'food' }, 'noItem'],
  ];
  for (const [action, reason] of bad) {
    const before = snapshot(game);
    const r = turns.perform(game, action);
    assert.deepEqual([r.ok, r.reason], [false, reason], JSON.stringify(action));
    assert.equal(snapshot(game), before);
  }
  assert.deepEqual(contextOptions(game), [], 'no context buttons in a battle');
});

test('the weapon’s skill is played through the pipeline: the knife’s Double Cut, for 2 Glow', () => {
  const { game, turns } = setup();
  place(game, hex(6, 3));
  const wolf = foe(game, 'wolf', hex(7, 3));
  wait(turns, game);
  assert.deepEqual([game.battle.player().weapon, game.battle.turnState().skill.card, game.battle.player().glow], ['huntingKnife', 'doubleCut', 2]);
  const r = turns.perform(game, { type: 'battleBasic', kind: 'skill', target: wolf.id });
  assert.ok(r.ok, r.reason);
  assert.deepEqual(r.events.find((e) => e.type === 'battleGlow'), { type: 'battleGlow', change: -2, total: 0, why: 'skill', card: 'doubleCut' });
  const blow = r.events.find((e) => e.type === 'battleStrike');
  assert.deepEqual([blow.card, blow.bar, blow.hits], ['doubleCut', 'skill', 2]);
  assert.deepEqual([game.battle.player().glow, game.battle.turnState().bar], [0, 'skill']);
  const again = turns.perform(game, { type: 'battleBasic', kind: 'attack', target: wolf.id });
  assert.deepEqual([again.ok, again.reason], [false, 'barUsed']);
});

test('battle actions without a battle are refused', () => {
  const { game, turns } = setup();
  for (const action of [{ type: 'battlePlay', card: 0 }, { type: 'battleBasic', kind: 'flee' }]) {
    assert.deepEqual([turns.perform(game, action).ok, turns.perform(game, action).reason], [false, 'noBattle']);
  }
});

test('battle turns are one turn each, raise no Wake until the end, and the world map holds still', () => {
  const { game, turns } = setup();
  place(game, hex(6, 3));
  const wolf = foe(game, 'wolf', hex(7, 3));
  const other = foe(game, 'boar', hex(15, 3)); // hunting, far: it would close in on the map
  wait(turns, game);
  const wake = game.expedition.wake;
  const otherAt = { ...other.position };
  const tally = game.expedition.tally.steps;
  for (let i = 0; i < 3 && game.battle; i++) {
    const turn = game.clock.turn;
    const a = game.battle.options().find((o) => o.type === 'card' && o.target === undefined) ?? game.battle.options().find((o) => o.type === 'attack') ?? { type: 'endTurn' };
    const r = battleAct(turns, game, a);
    assert.ok(r.ok, r.reason);
    assert.deepEqual([r.cost, game.clock.turn], [1, turn + 1], 'one turn');
    if (game.battle) assert.equal(game.expedition.wake, wake, 'no Wake while the battle runs');
    assert.ok(!types(r).some((t) => t.startsWith('enemy')), 'no world reaction ran');
  }
  assert.deepEqual(other.position, otherAt, 'world enemies do not move during a battle');
  assert.ok(hexEquals(game.player.position, hex(6, 3)), 'you stay on the world hex where it started');
  assert.equal(game.expedition.tally.steps, tally, 'battle steps are not world steps');
  if (game.battle) assert.equal(wolf.health, ENEMY_TYPES.wolf.health, 'world health changes only when it ends');
});

test('a consumable used in battle comes out of the pack; your health is the battle\'s', () => {
  const { game, turns } = setup();
  place(game, hex(6, 3));
  foe(game, 'wolf', hex(7, 3));
  game.player.health = 10;
  addItem(game.player.inventory, 'healingPotion', 1);
  addItem(game.player.inventory, 'food', 2);
  wait(turns, game);
  const before = countOf(game.player.inventory, 'healingPotion');
  assert.equal(game.battle.player().pack.food, undefined, 'food stays in the pack, out of the fight');
  assert.equal(turns.perform(game, { type: 'battleBasic', kind: 'use', item: 'food' }).ok, false);
  const r = turns.perform(game, { type: 'battleBasic', kind: 'use', item: 'healingPotion' });
  assert.ok(r.ok, r.reason);
  assert.equal(countOf(game.player.inventory, 'healingPotion'), before - 1);
  assert.equal(countOf(game.player.inventory, 'food'), 2);
  assert.equal(game.player.health, game.battle.player().health);
  assert.equal(game.battle.player().pack.healingPotion ?? 0, before - 1);
});

// ---------------------------------------------------------------- ending

test('a win: the fallen are removed with their loot, you are back where it started, and the tally counts it', () => {
  const { game, world, turns } = setup();
  place(game, hex(6, 3));
  const a = foe(game, 'wolf', hex(7, 3));
  const b = foe(game, 'wolf', hex(5, 3));
  wait(turns, game);
  const had = { ...game.player.inventory.items };
  const r = winBattle(turns, game, { spoils: 'leave' });
  assert.equal(game.battle, null);
  const end = r.events.find((e) => e.type === 'battleEnded');
  assert.equal(end.outcome, 'won');
  const loot = {};
  for (const e of [a, b]) {
    assert.equal(e.health, 0, 'fallen');
    assert.equal(game.enemies.at(e.position), null, 'its hex is free');
    for (const [id, n] of Object.entries(rollLoot(world.seedNumber, e))) loot[id] = (loot[id] ?? 0) + n;
  }
  assert.deepEqual(end.loot, loot);
  for (const [id, n] of Object.entries(loot)) assert.equal(countOf(game.player.inventory, id), (had[id] ?? 0) + n);
  assert.ok(hexEquals(game.player.position, hex(6, 3)));
  const t = game.expedition.tally;
  assert.deepEqual([t.battlesWon, t.battlesFled, t.defeated.wolf], [1, 0, 2]);
  assert.ok(describeEvents(r.events).endsWith(`Battle won · you take ${'food' in loot ? `${loot.food} food` : ''} · The land stirs (the fight)`), describeEvents(r.events));
  assert.equal(game.expedition.wake, 2, 'W06: a battle won raises the Wake by 2');
  // The spoils: a technique to take, or none; nothing else can be done until it is answered.
  assert.equal(r.events.at(-1).type, 'spoilsOffered');
  const pick = scenePick(game);
  assert.deepEqual([pick.pool, pick.choices.length, pick.choices.every((c) => typeof c.technique === 'string')], ['technique', 3, true]);
  assert.equal(turns.perform(game, { type: 'wait' }).reason, 'inScene');
  const took = turns.perform(game, { type: 'eventPick', choice: 0 });
  assert.ok(took.ok, took.reason);
  assert.deepEqual(game.player.deck.techniques, [pick.choices[0].technique], 'it joins the run deck');
  // The trade: a gear card of your choice can make way for it, or none.
  assert.equal(took.events.at(-1).type, 'tradeOffered');
  const trade = scenePick(game);
  assert.deepEqual(trade, { pool: 'cut', choices: [{ cut: 'slash' }, { cut: 'lunge' }, { cut: 'brace' }, { cut: 'dodge' }], trade: true });
  const size = deckSize(game);
  const cut = turns.perform(game, { type: 'eventPick', choice: 0 });
  assert.ok(cut.ok, cut.reason);
  assert.deepEqual(game.player.deck.cut, { slash: 1 });
  assert.equal(deckSize(game), size - 1, 'the deck is the size it was before the fight');
  assert.equal(game.scene, null);
  assert.equal(skipSpoils(turns, game), null, 'nothing more to answer');
  assert.equal(game.player.health, r.events.filter((e) => e.type === 'battleEnemyAttack').at(-1)?.health ?? game.player.health, 'your health is what the battle left');
});

test('a flee: the enemies act first; survivors keep their wounds and turn home; the next step starts no battle', () => {
  const { game, turns } = setup();
  place(game, hex(6, 3));
  const wolf = foe(game, 'wolf', hex(7, 3));
  wait(turns, game);
  // Wound it first.
  setHand(game, ['slash', 'slash', 'slash']);
  battleAct(turns, game, game.battle.options().find((o) => o.type === 'card'));
  const hurt = game.battle.enemies()[0].health;
  assert.ok(hurt < ENEMY_TYPES.wolf.health);
  const r = fleeBattle(turns, game);
  assert.ok(types(r).includes('battleEnemyAttack'), 'the wolf gets its blow in as you go');
  assert.equal(game.battle, null);
  assert.equal(r.events.find((e) => e.type === 'battleEnded').outcome, 'fled');
  assert.ok(hexEquals(game.player.position, hex(6, 3)), 'back where it started');
  assert.equal(wolf.mode, 'returning');
  assert.ok(wolf.health <= hurt && wolf.health > 0, 'it keeps its wounds');
  assert.deepEqual([game.expedition.tally.battlesWon, game.expedition.tally.battlesFled], [0, 1]);
  // Walk away: it heads home and does not turn on you.
  // (It lives right here, so it is home at once: it stays wary, not idle, while you are near.)
  assert.ok(hexEquals(wolf.position, wolf.home));
  for (const q of [5, 4, 3]) {
    const s = turns.perform(game, { type: 'move', to: hex(q, 3) });
    assert.ok(s.ok, s.reason);
    assert.ok(!types(s).includes('battleStarted') && !types(s).includes('enemyDetected'));
  }
  assert.equal(game.battle, null);
  assert.equal(wolf.mode, 'returning', 'still within its notice: not settled');
  for (const q of [2, 1]) turns.perform(game, { type: 'move', to: hex(q, 3) });
  assert.equal(wolf.mode, 'idle', 'once you are beyond its notice it settles');
});

test('a defeat in battle: the expedition ends, the pack is lost, you wake at the sanctuary', () => {
  const { game, turns, marks } = setup();
  place(game, hex(6, 3));
  addItem(game.player.inventory, 'wood', 3);
  const wolf = foe(game, 'wolf', hex(7, 3));
  wait(turns, game);
  const r = loseBattle(turns, game);
  assert.equal(game.battle, null);
  assert.deepEqual(types(r).slice(-2), ['battleEnded', 'defeated']);
  assert.deepEqual(r.events.at(-1), { type: 'defeated', at: hex(6, 3), id: wolf.id, enemy: 'wolf' });
  assert.equal(r.ended?.outcome, 'defeated');
  assert.equal(r.ended.cause, 'wolf');
  assert.ok(hexEquals(game.player.position, marks.S));
  assert.equal(game.player.health, game.player.maxHealth);
  assert.deepEqual(game.player.inventory, createInventory(), 'the pack is lost');
  assert.equal(wolf.mode, 'returning');
  assert.equal(wait(turns, game).reason, 'noExpedition');
  assert.equal(describeEvent(r.events.at(-1)), 'You fall to the wolf · you wake at the sanctuary, wounds tended, your pack lost');
});

// ---------------------------------------------------------------- saving

const R = 40;
const realWorld = createWorld('everwake', R);
const opts = { radius: R, makeWorld: () => realWorld };
const roundTrip = (game) => {
  const r = restoreGame(JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' }))), opts);
  assert.ok(r.ok, r.error);
  return r.game;
};
/** A real-world game with a battle under way beside the nearest wolf. */
function battleGame() {
  const game = createGame(realWorld);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const wolf = game.enemies.list.find((e) => e.type === 'wolf' && !e.site);
  const spot = [...hexesInRange(wolf.position, 1)].find((h) => !hexEquals(h, wolf.position) && realWorld.isWalkable(h) && hexDistance(h, realWorld.sanctuary) >= 3);
  game.player.position = spot;
  game.memory.observe(spot, SIGHT_RADIUS);
  wolf.mode = 'hunting';
  addItem(game.player.inventory, 'herbs', 1);
  turns.perform(game, { type: 'wait' });
  assert.ok(game.battle);
  return { game, turns, wolf };
}

test('challenging from sanctuary ground keeps health consistent, including a logged legacy heal', () => {
  const game = createGame(realWorld);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const ring = (h, n) => hexDistance(h, realWorld.sanctuary) === n && realWorld.isWalkable(h);
  const at = [...hexesInRange(realWorld.sanctuary, 1)].find((h) => ring(h, 1) && [...hexesInRange(h, 1)].some((x) => ring(x, 2)));
  const target = [...hexesInRange(at, 1)].find((h) => ring(h, 2));
  assert.ok(turns.perform(game, { type: 'move', to: at }).ok);
  game.player.health = 10;
  game.enemies.moveTo(game.enemies.list.find((e) => e.type === 'wolf' && !e.site), target);
  const result = turns.perform(game, { type: 'attack', at: target });
  assert.ok(result.ok, result.reason);
  assert.equal(game.player.health, 10);
  assert.equal(roundTrip(game).battle.player().health, 10);
  const old = serializeGame(game);
  old.player.health = 12;
  assert.equal(restoreGame(old, opts).ok, false, 'unexplained health changes are still refused');
  old.log.push({ type: 'recovered', amount: 2, health: 12, maxHealth: game.player.maxHealth });
  const restored = restoreGame(old, opts);
  assert.ok(restored.ok, restored.error);
  assert.equal(restored.game.player.health, 10);
  assert.equal(roundTrip(restored.game).player.health, 10);
});

test('a reload mid-battle resumes the same battle, and plays on identically', () => {
  const { game, turns } = battleGame();
  battleAct(turns, game, game.battle.options()[0]);
  const copy = roundTrip(game);
  assert.ok(copy.battle);
  assert.deepEqual(copy.battle.serialize(), game.battle.serialize());
  const turns2 = createTurnSystem({ reactions: createCombatReactions() });
  for (let i = 0; i < 6 && game.battle; i++) {
    const a = game.battle.options()[i % game.battle.options().length];
    const r1 = battleAct(turns, game, a);
    const r2 = battleAct(turns2, copy, a);
    assert.deepEqual(r2.events, r1.events);
  }
  assert.equal(JSON.stringify(serializeGame(copy, { savedAt: 'x' })), JSON.stringify(serializeGame(game, { savedAt: 'x' })));
  // No battle: saved as null.
  assert.equal(serializeGame(createGame(realWorld)).battle, null);
});

// ---------------------------------------------------------------- controls and text

test('the pipeline battle actions map to the battle\'s and back', () => {
  const cases = [
    [{ type: 'card', index: 1, target: 3 }, { type: 'battlePlay', card: 1, target: 3 }],
    [{ type: 'attack', target: 2 }, { type: 'battleBasic', kind: 'attack', target: 2 }],
    [{ type: 'guard' }, { type: 'battleBasic', kind: 'guard' }],
    [{ type: 'skill', target: 2 }, { type: 'battleBasic', kind: 'skill', target: 2 }],
    [{ type: 'skill' }, { type: 'battleBasic', kind: 'skill' }],
    [{ type: 'endTurn' }, { type: 'battleBasic', kind: 'endTurn' }],
    [{ type: 'endTurn', keep: [1] }, { type: 'battleBasic', kind: 'endTurn', keep: [1] }],
    [{ type: 'use', item: 'herbs' }, { type: 'battleBasic', kind: 'use', item: 'herbs' }],
    [{ type: 'flee' }, { type: 'battleBasic', kind: 'flee' }],
  ];
  for (const [b, p] of cases) {
    assert.deepEqual(fromBattleAction(b), p);
    assert.deepEqual(toBattleAction(p), b);
  }
  assert.equal(toBattleAction({ type: 'battleBasic', kind: 'nap' }), null);
  assert.equal(toBattleAction({ type: 'battleBasic', kind: 'strike', target: 2 }), null, 'the basic Strike is gone');
  assert.equal(toBattleAction({ type: 'battleBasic', kind: 'step', to: hex(0, 1) }), null, 'there is no stepping');
  assert.equal(toBattleAction({ type: 'move' }), null);
});

test('acting in the scene: every aimed action lands on the selected enemy; only an item is ever chosen', () => {
  const { game, turns } = setup();
  place(game, hex(6, 3));
  const w1 = foe(game, 'wolf', hex(7, 3));
  const w2 = foe(game, 'wolf', hex(6, 4));
  wait(turns, game);
  game.player.health = 20;
  // Bring health into the battle as the game would have it (the pack: the kit's potion; rations stay out).
  const data = game.battle.serialize();
  data.player.health = 20;
  data.hand = ['lunge', 'brace', 'slash', 'holdFast'];
  data.player.energy = 1;
  game.battle = restoreBattle(data, game.world.seedNumber >>> 0).battle;
  const b = game.battle;

  // Brace: nothing to choose.
  assert.deepEqual(BT.startChoice(b, { kind: 'card', index: 1 }), { action: { type: 'card', index: 1 } });
  // Slash, with two wolves: nothing is asked. It lands on the selected one (the first standing, until another is).
  assert.equal(BT.firstFoe(b), w1.id);
  assert.deepEqual(BT.startChoice(b, { kind: 'card', index: 2 }), { action: { type: 'card', index: 2, target: w1.id } });
  assert.deepEqual(BT.startChoice(b, { kind: 'card', index: 2 }, w2.id), { action: { type: 'card', index: 2, target: w2.id } });
  assert.deepEqual(BT.actionOf(b, { kind: 'card', index: 2 }, w2.id), { type: 'card', index: 2, target: w2.id });
  assert.deepEqual(BT.actionOf(b, { kind: 'attack' }, w2.id), { type: 'attack', target: w2.id });
  assert.equal(BT.actionOf(b, { kind: 'card', index: 9 }, w2.id), null, 'no such card');
  // Its face says what it would do to that one, as the preview has it.
  const dmg = (id) => b.preview({ type: 'card', index: 2, target: id }).foes[id].damage;
  assert.deepEqual([w1.id, w2.id].map((id) => BT.battleHandButtons(b, id)[2].numbers), [{ damage: dmg(w1.id) }, { damage: dmg(w2.id) }]);
  assert.deepEqual(BT.choiceButtons(b, { source: { kind: 'card', index: 2 } }), [], 'no buttons to pick an enemy with');
  // Use item: the potion is the one thing to use, so it goes at once.
  assert.deepEqual(Object.keys(b.player().pack), ['healingPotion']);
  assert.deepEqual(BT.startChoice(b, { kind: 'use' }), { action: { type: 'use', item: 'healingPotion' } });
  // End turn and Flee: nothing to choose.
  assert.deepEqual(BT.startChoice(b, { kind: 'endTurn' }), { action: { type: 'endTurn' } });
  assert.deepEqual(BT.startChoice(b, { kind: 'flee' }), { action: { type: 'flee' } });
  // The plain strike is the Attack button's, not one of the basic actions.
  assert.deepEqual(BT.battleBasicButtons(b, null).map((x) => [x.kind, x.enabled]), [['use', true], ['endTurn', true], ['flee', true]]);
  assert.equal(BT.battleAttackButton(b, w2.id, 'Cut').enabled, true);
  // The hand as buttons, each with its cost; one that costs too much is greyed and says what it needs.
  const hand = BT.battleHandButtons(b, w1.id);
  assert.deepEqual(hand.map((x) => [x.name, x.cost, x.enabled, x.why]), [['Lunge', 1, true, ''], ['Brace', 1, true, ''], ['Slash', 1, true, ''], ['Hold Fast', 2, false, 'needs 2 energy']]);
  assert.equal(hand[3].label, 'Hold Fast, uncommon, 2 energy: 10 block. (needs 2 energy)');
  assert.deepEqual(hand[3].numbers, { block: 10 }, 'and still shows what it would give');
  assert.equal(BT.describeHint(b, null), 'Cut or Guard, once, free, or Double Cut for 2 Glow. Up to 2 cards with your 1 energy. Then End turn, keeping one card if you like. The enemies then do what they show.');
  assert.equal(BT.describeHint(b, { source: { kind: 'use' } }), 'That cannot be done now', 'one potion: nothing to choose');
  assert.equal(BT.describeBattleRefused('noEnergy'), 'Not enough energy: end your turn');
  // Choosing changes nothing.
  assert.ok(b.hand().length === 4 && b.turn() === 1 && b.player().energy === 1);
});

test('the scene\'s enemies, intents, statuses and status line', () => {
  const { game, turns } = setup();
  place(game, hex(6, 3));
  foe(game, 'wolf', hex(7, 3));
  foe(game, 'skeleton', hex(6, 5));
  wait(turns, game);
  let b = game.battle;
  let list = BT.battleEnemies(b);
  assert.deepEqual(list.map((e) => e.name), ['Wolf', 'Skeleton']);
  const wolf = list[0];
  const bite = ENEMY_TYPES.wolf.attack - b.player().defense;
  // Its armour is always on its plate: it is in every number a strike shows.
  const armour = `Armour ${ENEMY_TYPES.wolf.defense}`;
  assert.deepEqual([wolf.intent, wolf.damage, wolf.tags], ['attack', String(bite), [armour]]);
  assert.match(BT.tagNote(armour), /^Armour: each hit of a strike deals that much less/);
  assert.equal(BT.tagGlyph(armour), 'armour');
  assert.equal(wolf.label, `Wolf · ${ENEMY_TYPES.wolf.health}/${ENEMY_TYPES.wolf.health} · ${armour} · will attack: ${bite} damage`);
  assert.deepEqual([list[1].intent, list[1].damage], ['attack', String(ENEMY_TYPES.skeleton.attack - b.player().defense)], 'the second in line starts a step along: a skeleton attacks');
  assert.match(BT.describeBattleStatus(b), /^Turn 1 · Energy 3\/3 · Cards 0\/2 · \w+ or Guard ready · Glow 2\/5 · Health 28\/28 · Focus 3 · Deck \d+ · Discard 0$/); // 24, and 4 for a Hardy wanderer (data/wanderer.js); every fight starts with Focus 3
  // Statuses show as tags on the enemy and in your status line.
  const data = b.serialize();
  Object.assign(data.enemies[0], { bleed: 3, exposed: 1, block: 4 });
  Object.assign(data.player, { block: 5, bleed: 2 });
  b = restoreBattle(data, game.world.seedNumber >>> 0).battle;
  list = BT.battleEnemies(b);
  assert.deepEqual(list[0].tags, [armour, 'Block 4', 'Bleed 3', 'Exposed 1']);
  assert.match(list[0].label, /^Wolf · \d+\/\d+ · Armour \d+ · Block 4 · Bleed 3 · Exposed 1 · will attack/);
  assert.match(BT.describeBattleStatus(b), /Health 28\/28 · Block 5 · Bleed 2 · Focus 3 · Deck/);
  // Every kind of intent says what it will do.
  const said = (intent) => BT.describeIntent(b, { id: 1, type: 'wolf', intent });
  assert.equal(said({ kind: 'guard', block: 6 }), 'will guard (6 block)');
  assert.equal(said({ kind: 'wait', name: 'windUp' }), 'is gathering itself: it charges next turn');
  assert.equal(said({ kind: 'wait', name: 'channel' }), 'is drawing in light');
  assert.equal(said({ kind: 'ward', block: 5 }), 'will ward every enemy (5 block each)');
  assert.equal(said({ kind: 'roar', rage: 2 }), 'will roar (+2 attack for the rest of the fight)');
  assert.equal(said({ kind: 'wait', name: 'circle', open: 2 }), 'is circling · off balance: each strike on it deals 2 more');
  assert.equal(said({ kind: 'wait', name: 'channel', block: 8 }), 'is drawing in light · will take up 8 block');
  assert.match(said({ kind: 'counter', name: 'parry', less: 3 }), /^stands ready to parry: each strike on it is answered, /);
  // The plate says it in a few words, and each intent has a pose.
  const brief = (type, intent, turns = 0) => BT.briefIntent(b, { id: 1, type, intent, turns });
  assert.match(brief('wolf', { kind: 'attack' }), /^Attacks · \d+$/);
  assert.equal(brief('wolf', { kind: 'wait', name: 'circle', open: 2 }), 'Circling · takes +2');
  assert.equal(brief('wisp', { kind: 'wait', name: 'channel' }, 0), 'Drawing in light · strikes in 2');
  assert.equal(brief('wisp', { kind: 'wait', name: 'channel' }, 1), 'Drawing in light · strikes in 1');
  assert.equal(brief('husk', { kind: 'ward', block: 5 }), 'Warding all · +5 block');
  // On a plate as narrow as a phone's, two words (a Bleed rider is kept).
  const short = (type, intent) => BT.briefIntent(b, { id: 1, type, intent, turns: 0 }, true);
  assert.match(short('wolf', { kind: 'attack', name: 'bite' }), /^Bites \d+$/);
  assert.match(short('wolf', { kind: 'attack', name: 'bite', bleed: 2 }), /^Bites \d+ \+Bleed 2$/);
  assert.deepEqual([short('wolf', { kind: 'wait', name: 'circle', open: 2 }), short('wisp', { kind: 'wait', name: 'channel' }), short('boar', { kind: 'guard', block: 6 }), short('bear', { kind: 'roar', rage: 2 })],
    ['Open +2', 'Drawing light', 'Guards +6', 'Roars +2']);
  assert.match(short('skeleton', { kind: 'counter', name: 'parry' }), /^Answers \S+$/);
  assert.ok(list.every((e) => e.briefShort && e.briefShort.split(' ').length <= 2), 'every enemy in the scene has its two words');
  assert.deepEqual(['attack', 'counter', 'guard', 'roar'].map((kind) => BT.poseOf({ kind })), ['attack', 'counter', 'guard', 'roar']);
  assert.deepEqual([BT.poseOf({ kind: 'attack' }, true), BT.poseOf({ kind: 'wait', name: 'circle', open: 2 }), BT.poseOf({ kind: 'wait', name: 'channel' }), BT.poseOf({ kind: 'wait', open: 1 }), BT.poseOf(null)],
    ['heavy', 'circle', 'channel', 'open', 'idle']);
  // What is coming at you, for your own plate.
  const threat = BT.battleThreat(b);
  assert.equal(threat.state, threat.raw === 0 ? '' : threat.taken === 0 ? 'safe' : threat.lethal ? 'lethal' : 'hurt');
  assert.equal(describeEvent({ type: 'battleEnemyAttack', id: 1, enemy: 'crows', name: 'mob', hits: 3, damage: 4, blocked: 2, health: 20, maxHealth: 24 }),
    'The crow flock mobs you: 4 damage (3 hits, 2 blocked) · health 20/24');
  assert.equal(describeEvent({ type: 'battleStatus', card: 'rend', id: 1, enemy: 'wolf', status: 'bleed', amount: 3, total: 3 }), 'The wolf: Bleed 3');
});
