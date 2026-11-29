/**
 * Elite enemies (data/elites.js): which enemies the world makes elite,
 * their health, what each affix does in a fight, the better technique for
 * beating one, and how they are named.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexNeighbors } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { WORLD } from '../src/data/expeditionTuning.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { AFFIXES, AFFIX_IDS, ELITE, affixDef, eliteHealth } from '../src/data/elites.js';
import { BATTLE_CARDS, RARITIES, TECHNIQUE_IDS } from '../src/data/battleCards.js';
import { tierDefOf, tierIndexOf } from '../src/world/tiers.js';
import { eliteOf, enemyMaxHealth } from '../src/systems/bands.js';
import { createBattle, restoreBattle } from '../src/systems/battle.js';
import { damageOf } from '../src/systems/combat.js';
import { drawDeckPick, knownTechniques } from '../src/systems/deck.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { createCombatReactions, startBattle } from '../src/systems/battleFlow.js';
import { scenePick } from '../src/systems/sites.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import * as battleText from '../src/ui/battleText.js';
import * as enemyText from '../src/ui/enemyText.js';
import { winBattle } from './helpers/battle.js';

const SEED = 'everwake';
const world = createWorld(SEED, WORLD.radius);
const opts = { radius: WORLD.radius, makeWorld: (s, r) => (s === SEED && r === WORLD.radius ? world : createWorld(s, r)) };
const rank = (id) => RARITIES.indexOf(BATTLE_CARDS[id].rarity);

const you = (over = {}) => ({ health: 40, maxHealth: 40, attack: 4, defense: 1, cards: { slash: 10 }, pack: {}, ...over });
const wolf = (over = {}) => ({ id: 1, type: 'wolf', home: hex(5, 3), ...over });
const fight = (enemy, player = {}) => createBattle({ seedNumber: 4242, origin: hex(3, 3), player: you(player), enemies: [enemy] });
const foe = (b) => b.enemies()[0];
/** The battle with its hand set to `cards`. */
function withHand(b, cards, change = () => {}) {
  const data = b.serialize();
  data.hand = cards.slice();
  change(data);
  const r = restoreBattle(data, 4242);
  assert.ok(r.ok, r.error);
  return r.battle;
}

test('affixes are valid, and elites are commoner the further out', () => {
  assert.deepEqual(AFFIX_IDS, ['enraged', 'warded', 'vengeful']);
  for (const id of AFFIX_IDS) assert.ok(AFFIXES[id].name && AFFIXES[id].about, id);
  assert.equal(affixDef('nope'), null);
  assert.equal(affixDef('toString'), null);
  assert.ok(ELITE.chance.every((c, i) => c > 0 && c < 0.5 && (i === 0 || c > ELITE.chance[i - 1])));
  assert.ok(RARITIES.includes(ELITE.reward) && ELITE.health > 1);
});

test('the world decides which enemies are elite: seeded, never near home, never a transient or the Hound', () => {
  const game = createGame(world);
  const placed = game.enemies.list;
  const elites = placed.filter((e) => e.elite);
  assert.ok(elites.length >= 5, `this world has elites: ${elites.length} of ${placed.length}`);
  assert.ok(elites.length < placed.length / 3, 'most enemies are plain');
  for (const id of AFFIX_IDS) assert.ok(elites.some((e) => e.elite === id), `an ${id} elite`);
  for (const e of placed) {
    assert.equal(e.elite ?? null, eliteOf(world, e), 'the roster says what the world says');
    const base = ENEMY_TYPES[e.type].health + tierDefOf(world, e.home).health;
    assert.equal(e.maxHealth, e.elite ? eliteHealth(base) : base);
    assert.equal(e.maxHealth, enemyMaxHealth(world, e));
    if (e.elite) assert.ok(hexDistance(e.home, world.sanctuary) >= ELITE.from);
  }
  // The same in a second game of the same world, and it survives a save.
  assert.deepEqual(createGame(world).enemies.list.map((e) => e.elite ?? null), placed.map((e) => e.elite ?? null));
  const r = restoreGame(JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' }))), opts);
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.game.enemies.list.map((e) => [e.elite ?? null, e.maxHealth]), placed.map((e) => [e.elite ?? null, e.maxHealth]));
  // A transient enemy at an elite's home is a plain one; so is the Hound anywhere.
  const home = elites[0].home;
  assert.equal(eliteOf(world, { type: elites[0].type, home, transient: true }), null);
  assert.equal(eliteOf(world, { type: 'hound', home }), null);
  // About the share the tiers ask for, beyond the Inner Wilds (which hold too few enemies to count).
  const far = placed.filter((e) => tierIndexOf(world, e.home) > 0);
  const share = far.filter((e) => e.elite).length / far.length;
  assert.ok(share > ELITE.chance[1] / 2 && share < ELITE.chance[2] * 1.5, `${share.toFixed(2)} of those further out`);
});

test('an enraged elite hits harder every turn', () => {
  const b = fight(wolf({ affix: 'enraged' }));
  const first = b.previewIntent(1).total;
  const r = b.act({ type: 'endTurn' });
  assert.ok(r.events.some((e) => e.type === 'battleEnemyRoar' && e.affix === 'enraged' && e.rage === AFFIXES.enraged.rage));
  assert.equal(foe(b).rage, AFFIXES.enraged.rage);
  assert.equal(b.previewIntent(1).total, first + AFFIXES.enraged.rage, 'and what it shows next says so');
  b.act({ type: 'endTurn' });
  assert.equal(foe(b).rage, 2 * AFFIXES.enraged.rage);
  // A plain wolf never does.
  const plain = fight(wolf());
  plain.act({ type: 'endTurn' });
  assert.equal(foe(plain).rage, 0);
});

test('a warded elite starts behind block and takes it up again after its turn', () => {
  const ward = AFFIXES.warded.block;
  const b = withHand(fight(wolf({ affix: 'warded' })), ['slash']);
  assert.equal(foe(b).block, ward);
  const hit = b.previewOn({ type: 'card', index: 0 }, 1);
  assert.equal(hit.blocked, Math.min(ward, damageOf(5, ENEMY_TYPES.wolf.defense)), 'the first blow lands on it');
  b.act({ type: 'card', index: 0, target: 1 });
  const r = b.act({ type: 'endTurn' });
  assert.ok(r.events.some((e) => e.type === 'battleEnemyDefend' && e.affix === 'warded' && e.block === ward));
  assert.equal(foe(b).block, ward, 'broken, and whole again');
});

test('a vengeful elite answers every blow, whatever it shows; not a spell, a reach, or in its sleep', () => {
  const answer = damageOf(ENEMY_TYPES.wolf.attack - AFFIXES.vengeful.less, 1);
  const b = withHand(fight(wolf({ affix: 'vengeful' }), { cards: { slash: 4, cinder: 1, thrust: 1, firstVerse: 1 } }), ['slash', 'cinder', 'thrust', 'firstVerse', 'slash'], (d) => { d.player.energy = 9; });
  assert.equal(foe(b).intent.kind, 'attack', 'it shows an attack, not a counter');
  assert.deepEqual(b.previewCounter(1), { each: answer });
  let r = b.act({ type: 'card', index: 0, target: 1 });
  const back = r.events.find((e) => e.type === 'battleEnemyAttack' && e.counter);
  assert.ok(back && back.name === 'vengeance' && back.damage === answer);
  assert.equal(b.player().health, 40 - answer);
  r = b.act({ type: 'card', index: 0, target: 1 }); // Cinder: a spell
  assert.ok(!r.events.some((e) => e.counter), 'a spell is not answered');
  r = b.act({ type: 'card', index: 0, target: 1 }); // Thrust: reach
  assert.ok(!r.events.some((e) => e.counter), 'nor a blow with reach');
  assert.equal(b.player().health, 40 - answer);
  r = b.act({ type: 'card', index: 0, target: 1 }); // The First Verse
  assert.equal(b.previewCounter(1), null, 'asleep, it answers nothing');
  r = b.act({ type: 'card', index: 0, target: 1 });
  assert.ok(!r.events.some((e) => e.counter));
  // A plain wolf showing an attack answers nothing.
  assert.equal(fight(wolf()).previewCounter(1), null);
});

test('an affix is idle while its enemy sleeps, is saved with the battle, and an unknown one is refused', () => {
  const b = withHand(fight(wolf({ affix: 'enraged' }), { cards: { slash: 4, firstVerse: 1 } }), ['firstVerse']);
  b.act({ type: 'card', index: 0, target: 1 });
  b.act({ type: 'endTurn' });
  assert.equal(foe(b).rage, 0, 'it slept through its turn');
  const data = b.serialize();
  assert.equal(data.enemies[0].affix, 'enraged');
  assert.equal(restoreBattle(data, 4242).battle.enemies()[0].affix, 'enraged');
  assert.match(restoreBattle({ ...data, enemies: [{ ...data.enemies[0], affix: 'mighty' }] }, 4242).error, /unknown affix/);
  assert.throws(() => fight(wolf({ affix: 'mighty' })), /unknown affix/);
  assert.equal(fight(wolf()).serialize().enemies[0].affix, null);
});

test('beating an elite: the technique offered last is rare or better, and one not known if the ground can teach one', () => {
  const game = createGame(world);
  const hash = (i) => Math.imul(i + 7, 0x9e3779b1) >>> 0;
  for (const tier of [0, 1, 2]) {
    const picks = drawDeckPick(game, 'technique', hash, 0, tier, { minRarity: ELITE.reward }).map((c) => c.technique);
    assert.equal(picks.length, 3);
    assert.equal(new Set(picks).size, 3);
    assert.ok(rank(picks[2]) >= RARITIES.indexOf(ELITE.reward), `tier ${tier}: ${picks[2]} is ${BATTLE_CARDS[picks[2]].rarity}`);
    assert.ok(!knownTechniques(game).includes(picks[2]), 'and new to you');
  }
  // With everything known, it is still a rare one.
  game.progress.techniques = [...TECHNIQUE_IDS];
  const all = drawDeckPick(game, 'technique', hash, 0, 0, { minRarity: ELITE.reward }).map((c) => c.technique);
  assert.ok(rank(all[2]) >= RARITIES.indexOf(ELITE.reward) && new Set(all).size === 3);
});

test('an elite in the world: it fights with its affix, is named for it, and its fall offers the better technique', () => {
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const elite = game.enemies.list.find((e) => e.elite
    && hexNeighbors(e.position).some((h) => world.isWalkable(h) && !game.enemies.at(h) && !world.poiAt(h)));
  assert.ok(elite, 'an elite with room beside it');
  const spot = hexNeighbors(elite.position).find((h) => world.isWalkable(h) && !game.enemies.at(h) && !world.poiAt(h));
  game.player.position = { q: spot.q, r: spot.r };
  game.memory.observe(spot, SIGHT_RADIUS);
  game.memory.markWalked(spot);
  const affix = affixDef(elite.elite);
  // On the map.
  assert.match(enemyText.describeEnemy(elite, 'idle'), new RegExp(`^${affix.name} ${ENEMY_TYPES[elite.type].name} \\(elite\\) · health ${elite.maxHealth}/${elite.maxHealth}`));
  assert.match(enemyText.describeEnemyHex('Here', elite, 'idle'), /rarer technique/);
  assert.match(enemyText.describeEnemyEvent({ type: 'enemyDetected', enemy: elite.type, elite: elite.elite, from: spot, at: elite.position }), /an elite, has noticed you/);
  // In the fight.
  elite.mode = 'hunting';
  startBattle(game, [elite]);
  const b = game.battle.enemies().find((e) => e.id === elite.id);
  assert.deepEqual([b.affix, b.maxHealth], [elite.elite, elite.maxHealth]);
  const view = battleText.battleEnemies(game.battle).find((e) => e.id === elite.id);
  assert.equal(view.name, `${affix.name} ${ENEMY_TYPES[elite.type].name}`);
  assert.equal(view.affix, elite.elite);
  assert.ok(view.tags[0].startsWith(affix.name) && view.label.includes(affix.name));
  // The save fits only with the affix the world gives it.
  const saved = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));
  assert.equal(restoreGame(saved, opts).ok, true);
  saved.battle.enemies.find((e) => e.id === elite.id).affix = null;
  assert.match(restoreGame(saved, opts).error, /wrong strength|maximum health/);
  // Won: the pick's last technique is rare or better.
  const r = winBattle(turns, game, { spoils: 'leave' });
  assert.ok(r.events.some((e) => e.type === 'spoilsOffered' && e.elite === true));
  const pick = scenePick(game);
  assert.equal(pick.pool, 'technique');
  assert.ok(rank(pick.choices.at(-1).technique) >= RARITIES.indexOf(ELITE.reward));
});

test('names: an elite goes by its affix and is not numbered with the plain ones', () => {
  const names = battleText.enemyNames([
    { id: 1, type: 'wolf', affix: null }, { id: 2, type: 'wolf', affix: 'enraged' }, { id: 3, type: 'wolf', affix: null }, { id: 4, type: 'boar' },
  ]);
  assert.deepEqual([...names.values()], ['Wolf 1', 'Wolf 2', 'Enraged Wolf', 'Boar']);
  assert.equal(battleText.eliteName('bear', 'warded'), 'Warded Bear');
  assert.equal(battleText.eliteName('bear', null), 'Bear');
});
