/**
 * Elite enemies and champions (data/elites.js): which enemies the world
 * makes which, their health, what each affix does in a fight, the better
 * technique for beating one, and how they are named.
 */
import { test } from 'node:test';
import { GUARD } from '../src/data/guards.js';
import { MAX_TIER_HEALTH } from '../src/world/tiers.js';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexNeighbors } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { WORLD } from '../src/data/expeditionTuning.js';
import { ENEMY_TYPES, ownNumbers } from '../src/data/enemies.js';
import { PACK } from '../src/data/encounters.js';
import { AFFIXES, AFFIX_IDS, ELITE, CHAMPION, ELITE_FROM, KEPT_APART, RANKS, affixDef, affixesProblem, rankOf, rankedHealth, rewardOf, together } from '../src/data/elites.js';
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
const wolf = (...affixes) => ({ id: 1, type: 'wolf', home: hex(5, 3), affixes });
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
/** Stand the player beside placed enemy `e`, in sight of it. */
function standBeside(game, e) {
  const spot = hexNeighbors(e.position).find((h) => world.isWalkable(h) && !game.enemies.at(h) && !world.poiAt(h));
  game.player.position = { q: spot.q, r: spot.r };
  game.memory.observe(spot, SIGHT_RADIUS);
  game.memory.markWalked(spot);
  return spot;
}
const roomBeside = (game, e, n = 1) => hexNeighbors(e.position).filter((h) => world.isWalkable(h) && !game.enemies.at(h) && !world.poiAt(h)).length >= n;

test('affixes and ranks are valid: champions are rarer, stronger and better rewarded, and both commoner further out', () => {
  assert.deepEqual(AFFIX_IDS, ['enraged', 'warded', 'vengeful', 'wakeful', 'hushed', 'rallying', 'shrouded']);
  for (const id of AFFIX_IDS) assert.ok(AFFIXES[id].name && AFFIXES[id].about, id);
  assert.equal(affixDef('nope'), null);
  assert.equal(affixDef('toString'), null);
  assert.deepEqual([ELITE.affixes, CHAMPION.affixes], [1, 2]);
  assert.deepEqual([RANKS.elite, RANKS.champion], [ELITE, CHAMPION]);
  assert.ok(CHAMPION.health > ELITE.health && ELITE.health > 1);
  assert.ok(RARITIES.indexOf(CHAMPION.reward) > RARITIES.indexOf(ELITE.reward) && RARITIES.indexOf(ELITE.reward) > 0);
  for (const r of [ELITE, CHAMPION]) assert.ok(r.chance.every((c, i) => c >= 0 && c < 0.5 && (i === 0 || c > r.chance[i - 1])), r.id);
  assert.ok(CHAMPION.chance.every((c, i) => c < ELITE.chance[i]) && CHAMPION.chance[0] === 0, 'champions are rarer, and none in the Inner Wilds');
  assert.deepEqual([rankOf(null), rankOf([]), rankOf(['enraged']), rankOf(['enraged', 'warded'])], [null, null, ELITE, CHAMPION]);
  assert.deepEqual([rankedHealth(20, null), rankedHealth(20, ['hushed']), rankedHealth(20, ['hushed', 'warded'])], [20, Math.round(20 * ELITE.health), Math.round(20 * CHAMPION.health)]);
  assert.deepEqual([rewardOf([]), rewardOf(['hushed']), rewardOf(['hushed', 'warded'])], [null, 'rare', 'epic']);
  assert.equal(affixesProblem([]), null);
  assert.equal(affixesProblem(['enraged', 'warded']), null);
  for (const bad of [null, 'enraged', ['mighty'], ['enraged', 'enraged'], ['enraged', 'warded', 'hushed']]) assert.ok(affixesProblem(bad), JSON.stringify(bad));
});

test('the world decides which enemies are elites and champions: seeded, never near home, never a transient or the Hound', () => {
  const game = createGame(world);
  const placed = game.enemies.list;
  const ranked = placed.filter((e) => e.elite);
  const champions = ranked.filter((e) => e.elite.length === 2);
  assert.ok(ranked.length >= 5 && ranked.length < placed.length / 2, `${ranked.length} of ${placed.length}`);
  assert.ok(champions.length >= 1 && champions.length <= 20 && champions.length < ranked.length / 2, `a handful of champions: ${champions.length}`);
  for (const id of AFFIX_IDS) assert.ok(ranked.some((e) => e.elite.includes(id)), `something ${id}`);
  for (const e of placed) {
    assert.deepEqual(e.elite ?? null, eliteOf(world, e), 'the roster says what the world says');
    // (A keeper of the stair's seals, or a country's lord, is never an elite and keeps its own numbers: tests/keepers.test.js.)
    if (ownNumbers(e.type)) { assert.equal(e.elite ?? null, null); continue; }
    // (A site's guard has GUARD.health times its kind's health, before its rank's share.)
    // (One of a pack has PACK.health times it, and is never an elite.)
    if (e.pack !== undefined) assert.equal(e.elite ?? null, null);
    const base = Math.round((ENEMY_TYPES[e.type].health + tierDefOf(world, e.home).health) * (e.site ? GUARD.health : e.pack !== undefined ? PACK.health : 1));
    assert.equal(e.maxHealth, rankedHealth(base, e.elite));
    assert.equal(e.maxHealth, enemyMaxHealth(world, e));
    if (e.elite) {
      assert.equal(affixesProblem(e.elite), null);
      assert.ok(e.elite.length >= 1 && hexDistance(e.home, world.sanctuary) >= ELITE_FROM);
      if (e.elite.length === 2) assert.ok(tierIndexOf(world, e.home) > 0, 'no champion in the Inner Wilds');
      if (e.elite.length === 2) assert.ok(together(...e.elite, tierIndexOf(world, e.home)), 'never a pair kept apart this near home');
    }
  }
  // The same in a second game of the same world, and it survives a save.
  assert.deepEqual(createGame(world).enemies.list.map((e) => e.elite ?? null), placed.map((e) => e.elite ?? null));
  const r = restoreGame(JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' }))), opts);
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.game.enemies.list.map((e) => [e.elite ?? null, e.maxHealth]), placed.map((e) => [e.elite ?? null, e.maxHealth]));
  // A transient enemy at an elite's home is a plain one; so is the Hound anywhere.
  const home = ranked[0].home;
  assert.equal(eliteOf(world, { type: ranked[0].type, home, transient: true }), null);
  assert.equal(eliteOf(world, { type: 'hound', home }), null);
  // About the share the tiers ask for, beyond the Inner Wilds (which hold too few enemies to count).
  const far = placed.filter((e) => tierIndexOf(world, e.home) > 0);
  const share = far.filter((e) => e.elite).length / far.length;
  assert.ok(share > ELITE.chance[1] / 2 && share < (ELITE.chance[2] + CHAMPION.chance[2]) * 1.5, `${share.toFixed(2)} of those further out`);
});

test('an enraged elite hits harder every turn', () => {
  const b = fight(wolf('enraged'));
  const first = b.previewIntent(1).total;
  const r = b.act({ type: 'endTurn' });
  assert.ok(r.events.some((e) => e.type === 'battleEnemyRoar' && e.affix === 'enraged' && e.rage === AFFIXES.enraged.rage));
  assert.equal(foe(b).rage, AFFIXES.enraged.rage);
  // (A wolf's second blow is its lunge, harder by its own `more`.)
  assert.equal(b.previewIntent(1).total, first + AFFIXES.enraged.rage + ENEMY_TYPES.wolf.pattern[1].more, 'and what it shows next says so');
  b.act({ type: 'endTurn' });
  assert.equal(foe(b).rage, 2 * AFFIXES.enraged.rage);
  // A plain wolf never does.
  const plain = fight(wolf());
  plain.act({ type: 'endTurn' });
  assert.equal(foe(plain).rage, 0);
});

test('a warded elite starts behind block and takes it up again after its turn', () => {
  const ward = AFFIXES.warded.block;
  const b = withHand(fight(wolf('warded')), ['slash']);
  assert.equal(foe(b).block, ward);
  const hit = b.previewOn({ type: 'card', index: 0 }, 1);
  assert.equal(hit.blocked, Math.min(ward, damageOf(5, ENEMY_TYPES.wolf.defense)), 'the first blow lands on it');
  b.act({ type: 'card', index: 0, target: 1 });
  const r = b.act({ type: 'endTurn' });
  assert.ok(r.events.some((e) => e.type === 'battleEnemyDefend' && e.affix === 'warded' && e.block === ward));
  assert.equal(foe(b).block, ward, 'broken, and whole again');
});

test('a vengeful elite answers every blow, whatever it shows; not a spell, a reach, or in its sleep', () => {
  const answer = damageOf(Math.ceil(ENEMY_TYPES.wolf.attack * AFFIXES.vengeful.share), 1);
  const b = withHand(fight(wolf('vengeful'), { cards: { slash: 4, cinder: 1, thrust: 1, firstVerse: 1 } }), ['slash', 'cinder', 'thrust', 'firstVerse', 'slash'], (d) => { d.player.energy = 9; d.rules.firstQuick = 9; });
  assert.equal(foe(b).intent.kind, 'attack', 'it shows an attack, not a counter');
  assert.deepEqual(b.previewCounter(1), { each: answer, taken: answer });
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

test('a wakeful elite can’t be put to sleep or Staggered; the rest still takes hold', () => {
  const b = withHand(fight(wolf('wakeful'), { cards: { slash: 4, firstVerse: 1, hamstring: 1, rend: 1 } }), ['firstVerse', 'hamstring', 'rend'], (d) => { d.player.energy = 9; d.rules.firstQuick = 9; });
  let r = b.act({ type: 'card', index: 0, target: 1 });
  assert.ok(r.events.some((e) => e.type === 'battleResisted' && e.status === 'lulled'));
  assert.deepEqual([foe(b).lulled, foe(b).intent.kind], [0, 'attack']);
  r = b.act({ type: 'card', index: 0, target: 1 }); // Hamstring: a strike, and Stagger
  assert.ok(r.events.some((e) => e.type === 'battleResisted' && e.status === 'staggered') && r.events.some((e) => e.type === 'battleStrike'));
  assert.equal(foe(b).staggered, 0);
  b.act({ type: 'card', index: 0, target: 1 }); // Rend
  assert.ok(foe(b).bleed > 0, 'it bleeds like anything else');
  assert.match(battleText.describeBattleEvent({ type: 'battleResisted', enemy: 'wolf', status: 'staggered' }), /can’t be staggered/);
  assert.match(battleText.describeBattleEvent({ type: 'battleResisted', enemy: 'wolf', status: 'lulled' }), /will not sleep/);
});

test('a hushed elite makes loud cards twice as loud while it stands', () => {
  const loud = BATTLE_CARDS.cinder.loud;
  const hushed = withHand(fight(wolf('hushed'), { cards: { slash: 4, cinder: 2 } }), ['cinder', 'cinder'], (d) => { d.player.energy = 9; d.rules.firstQuick = 9; });
  const r = hushed.act({ type: 'card', index: 0, target: 1 });
  assert.deepEqual(r.events.find((e) => e.type === 'battleNoise'), { type: 'battleNoise', card: 'cinder', noise: loud * AFFIXES.hushed.noise, total: loud * AFFIXES.hushed.noise, hushed: 1 });
  assert.equal(hushed.noise(), loud * AFFIXES.hushed.noise);
  const plain = withHand(fight(wolf(), { cards: { slash: 4, cinder: 2 } }), ['cinder']);
  plain.act({ type: 'card', index: 0, target: 1 });
  assert.equal(plain.noise(), loud);
});

test('affixes are idle in sleep, are saved with the battle, and impossible ones are refused', () => {
  const b = withHand(fight(wolf('enraged', 'warded'), { cards: { slash: 4, firstVerse: 1 } }), ['firstVerse']);
  assert.equal(foe(b).block, AFFIXES.warded.block);
  b.act({ type: 'card', index: 0, target: 1 });
  b.act({ type: 'endTurn' });
  assert.deepEqual([foe(b).rage, foe(b).block], [0, 0], 'it slept through its turn');
  const r = b.act({ type: 'endTurn' });
  assert.deepEqual([foe(b).rage, foe(b).block], [AFFIXES.enraged.rage, AFFIXES.warded.block], 'awake, both of a champion’s affixes act');
  assert.deepEqual(r.events.filter((e) => e.affix).map((e) => e.affix), ['enraged', 'warded']);
  const data = b.serialize();
  assert.deepEqual(data.enemies[0].affixes, ['enraged', 'warded']);
  assert.deepEqual(restoreBattle(data, 4242).battle.enemies()[0].affixes, ['enraged', 'warded']);
  assert.match(restoreBattle({ ...data, enemies: [{ ...data.enemies[0], affixes: ['mighty'] }] }, 4242).error, /unknown affix/);
  assert.throws(() => fight(wolf('mighty')), /unknown affix/);
  assert.throws(() => fight(wolf('enraged', 'enraged')), /one twice/);
  assert.deepEqual(fight(wolf()).serialize().enemies[0].affixes, []);
  // A champion may have a champion's health; an elite may not.
  const most = rankedHealth(Math.round((ENEMY_TYPES.wolf.health + MAX_TIER_HEALTH) * GUARD.health), ['enraged', 'warded']);
  assert.ok(restoreBattle({ ...data, enemies: [{ ...data.enemies[0], maxHealth: most, health: 1 }] }, 4242).ok);
  assert.match(restoreBattle({ ...data, enemies: [{ ...data.enemies[0], affixes: ['enraged'], maxHealth: most, health: 1 }] }, 4242).error, /maximum health/);
});

test('the better technique: rare or better for an elite, epic or better for a champion, new to you if the ground can teach one', () => {
  const game = createGame(world);
  const hash = (i) => Math.imul(i + 7, 0x9e3779b1) >>> 0;
  for (const tier of [0, 1, 2]) {
    const picks = drawDeckPick(game, 'technique', hash, 0, tier, { minRarity: ELITE.reward }).map((c) => c.technique);
    assert.equal(picks.length, 3);
    assert.equal(new Set(picks).size, 3);
    assert.ok(rank(picks[2]) >= RARITIES.indexOf(ELITE.reward), `tier ${tier}: ${picks[2]} is ${BATTLE_CARDS[picks[2]].rarity}`);
    assert.ok(!knownTechniques(game).includes(picks[2]), 'and new to you');
  }
  for (const tier of [1, 2]) {
    const prize = drawDeckPick(game, 'technique', hash, 0, tier, { minRarity: CHAMPION.reward }).at(-1).technique;
    assert.ok(rank(prize) >= RARITIES.indexOf(CHAMPION.reward) && !knownTechniques(game).includes(prize), `tier ${tier}: ${prize}`);
  }
  // With everything known, it is still a rare one.
  game.progress.techniques = [...TECHNIQUE_IDS];
  const all = drawDeckPick(game, 'technique', hash, 0, 0, { minRarity: ELITE.reward }).map((c) => c.technique);
  assert.ok(rank(all[2]) >= RARITIES.indexOf(ELITE.reward) && new Set(all).size === 3);
});

test('an elite in the world: it fights with its affix, is named for it, and its fall offers the better technique', () => {
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const elite = game.enemies.list.find((e) => e.elite?.length === 1 && !e.elite.includes('rallying') && roomBeside(game, e));
  assert.ok(elite, 'an elite with room beside it');
  const spot = standBeside(game, elite);
  const affix = affixDef(elite.elite[0]);
  // On the map.
  assert.equal(enemyText.rankId(elite.elite), 'elite');
  assert.match(enemyText.describeEnemy(elite, 'idle'), new RegExp(`^${affix.name} ${ENEMY_TYPES[elite.type].name} \\(elite\\) · health ${elite.maxHealth}/${elite.maxHealth}`));
  assert.match(enemyText.describeEnemyHex('Here', elite, 'idle'), /earns a rare technique or better/);
  assert.match(enemyText.describeEnemyEvent({ type: 'enemyDetected', enemy: elite.type, elite: elite.elite, from: spot, at: elite.position }), /an elite, has noticed you/);
  // In the fight.
  elite.mode = 'hunting';
  startBattle(game, [elite]);
  const b = game.battle.enemies().find((e) => e.id === elite.id);
  assert.deepEqual([b.affixes, b.maxHealth], [elite.elite, elite.maxHealth]);
  const view = battleText.battleEnemies(game.battle).find((e) => e.id === elite.id);
  assert.equal(view.name, `${affix.name} ${ENEMY_TYPES[elite.type].name}`);
  assert.deepEqual([view.affixes, view.rank], [elite.elite, 'elite']);
  // Its badge says what the affix does ("Hits back 3"), and stands for it (tagAffix); its label names it.
  assert.ok(battleText.tagAffix(view.tags[0]) === elite.elite[0] && view.label.includes(affix.name));
  // The save fits only with the affixes the world gives it.
  const saved = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));
  assert.equal(restoreGame(saved, opts).ok, true);
  saved.battle.enemies.find((e) => e.id === elite.id).affixes = [];
  assert.match(restoreGame(saved, opts).error, /wrong strength|maximum health/);
  // Won: the pick's last technique is rare or better.
  const r = winBattle(turns, game, { spoils: 'leave' });
  assert.ok(r.events.some((e) => e.type === 'spoilsOffered' && e.elite === true && e.reward === ELITE.reward));
  const pick = scenePick(game);
  assert.equal(pick.pool, 'technique');
  assert.ok(rank(pick.choices.at(-1).technique) >= RARITIES.indexOf(ELITE.reward));
});

test('a champion in the world: far more health, two affixes on its plate, and an epic technique or better', () => {
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const champion = game.enemies.list.find((e) => e.elite?.length === 2 && !e.elite.includes('rallying') && roomBeside(game, e));
  assert.ok(champion, 'a champion with room beside it');
  standBeside(game, champion);
  const name = ENEMY_TYPES[champion.type].name;
  const [a, b2] = champion.elite.map((id) => affixDef(id).name);
  assert.equal(champion.maxHealth, Math.round(CHAMPION.health * Math.round((ENEMY_TYPES[champion.type].health + tierDefOf(world, champion.home).health) * (champion.site ? GUARD.health : 1))));
  assert.equal(enemyText.rankId(champion.elite), 'champion');
  assert.ok(enemyText.describeEnemy(champion, 'idle').startsWith(`Champion ${name} (${a}, ${b2}) · health`));
  const hexText = enemyText.describeEnemyHex('Here', champion, 'idle');
  assert.ok(hexText.includes(`${a}: `) && hexText.includes(`${b2}: `) && /earns an epic technique or better/.test(hexText));
  assert.match(enemyText.describeEnemyEvent({ type: 'enemyDetected', enemy: champion.type, elite: champion.elite, from: champion.home, at: champion.position }), /^A champion /);
  champion.mode = 'hunting';
  startBattle(game, [champion]);
  const view = battleText.battleEnemies(game.battle).find((e) => e.id === champion.id);
  assert.equal(view.name, `Champion ${name}`);
  assert.equal(view.rank, 'champion');
  assert.deepEqual(view.tags.slice(0, 2).map(battleText.tagAffix), champion.elite);
  const r = winBattle(turns, game, { spoils: 'leave' });
  assert.ok(r.events.some((e) => e.type === 'spoilsOffered' && e.reward === CHAMPION.reward));
  assert.ok(rank(scenePick(game).choices.at(-1).technique) >= RARITIES.indexOf(CHAMPION.reward));
});

test('a rallying elite brings its kind to the fight, once', () => {
  const game = createGame(world);
  const leader = game.enemies.list.find((e) => e.elite?.includes('rallying') && roomBeside(game, e, 4));
  assert.ok(leader, 'a rallying enemy with room about it');
  standBeside(game, leader);
  const { pack } = AFFIXES.rallying;
  assert.ok(game.enemies.list.every((e) => !e.elite?.includes('rallying') || ENEMY_TYPES[e.type].health < AFFIXES.rallying.lone), 'only creatures that run in company rally');
  leader.mode = 'hunting';
  const events = startBattle(game, [leader]);
  const came = events.filter((e) => e.type === 'enemySpawned' && e.rally === leader.id);
  assert.equal(came.length, pack);
  assert.ok(came.every((e) => e.enemy === leader.type && e.transient));
  const foes = game.battle.enemies();
  assert.equal(foes.length, 1 + pack);
  assert.ok(foes.filter((e) => e.id !== leader.id).every((e) => e.type === leader.type && e.affixes.length === 0), 'plain ones of its kind');
  assert.ok(foes.filter((e) => e.id !== leader.id).every((e) => e.health === Math.ceil(e.maxHealth * AFFIXES.rallying.health)), 'already hurt');
  assert.match(enemyText.describeEnemyEvent(came[0]), /comes at its call/);
  // Fled and met again with its company still about it: no more come.
  game.battle = null;
  const again = startBattle(game, [leader]);
  assert.equal(again.filter((e) => e.type === 'enemySpawned').length, 0);
  assert.equal(game.battle.enemies().length, 1 + pack);
});

test('names: an elite goes by its affix, a champion by its rank, and neither is numbered with the plain ones', () => {
  const names = battleText.enemyNames([
    { id: 1, type: 'wolf', affixes: [] }, { id: 2, type: 'wolf', affixes: ['enraged'] }, { id: 3, type: 'wolf' }, { id: 4, type: 'boar', affixes: ['hushed', 'warded'] },
  ]);
  assert.deepEqual([...names.entries()].sort((x, y) => x[0] - y[0]).map((x) => x[1]), ['Wolf 1', 'Enraged Wolf', 'Wolf 2', 'Champion Boar']);
  assert.equal(battleText.eliteName('bear', ['warded']), 'Warded Bear');
  assert.equal(battleText.eliteName('bear', ['warded', 'hushed']), 'Champion Bear');
  assert.equal(battleText.eliteName('bear', null), 'Bear');
  assert.equal(enemyText.rankedName('bear', ['warded', 'hushed']), 'Champion Bear (Warded, Hushed)');
  assert.equal(enemyText.describeRank(null), '');
});

test('a champion never carries a pair kept apart nearer home than it may: enraged and vengeful only in the Deep Frontier', () => {
  assert.deepEqual(KEPT_APART.map((k) => [...k.affixes, k.from]), [['enraged', 'vengeful', 2]]);
  assert.equal(together('enraged', 'vengeful', 1), false);
  assert.equal(together('vengeful', 'enraged', 0), false);
  assert.equal(together('enraged', 'vengeful', 2), true);
  assert.equal(together('enraged', 'warded', 1), true);
  // Over many homes in the Mid Wilds, no champion comes out with both, and every other pair still can.
  const mid = [];
  for (let q = -WORLD.radius; q <= WORLD.radius; q++) {
    for (let r = -WORLD.radius; r <= WORLD.radius; r++) {
      const home = { q, r };
      if (!world.has(home) || tierIndexOf(world, home) !== 1) continue;
      const elite = eliteOf(world, { type: 'bear', home });
      if (elite?.length === 2) mid.push(elite.slice().sort().join('+'));
    }
  }
  assert.ok(mid.length > 50, `${mid.length} mid champions`);
  assert.ok(!mid.includes('enraged+vengeful'));
  assert.ok(mid.includes('enraged+warded') && mid.includes('vengeful+wakeful'));
});
