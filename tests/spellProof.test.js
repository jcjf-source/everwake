/**
 * What stands against a deck of spells: a shrouded elite and a shrouded
 * turn (spells do half), the wisp that drinks light, and the fireborn that
 * can't be made to burn. Each is slow, never shut: steel is untouched, and
 * a spell still lands.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { WORLD } from '../src/data/expeditionTuning.js';
import { ENEMY_TYPES, SHROUDED, TRAITS, traitNow, validateEnemyType, stepProblem } from '../src/data/enemies.js';
import { AFFIXES, AFFIX_IDS } from '../src/data/elites.js';
import { BATTLE_CARDS } from '../src/data/battleCards.js';
import { eliteOf } from '../src/systems/bands.js';
import { tierIndexOf } from '../src/world/tiers.js';
import { createBattle, restoreBattle } from '../src/systems/battle.js';
import * as battleText from '../src/ui/battleText.js';

const you = (over = {}) => ({ health: 40, maxHealth: 40, attack: 4, defense: 1, focus: 3, cards: { slash: 6, spark: 4 }, pack: {}, ...over });
const fight = (enemy, player = {}) => createBattle({ seedNumber: 4242, origin: hex(3, 3), player: you(player), enemies: [{ id: 1, home: hex(5, 3), affixes: [], ...enemy }] });
const foe = (b) => b.enemies()[0];
function withHand(b, cards, change = () => {}) {
  const data = b.serialize();
  data.hand = cards.slice();
  change(data);
  const r = restoreBattle(data, 4242);
  assert.ok(r.ok, r.error);
  return r.battle;
}
const strikeOf = (r) => r.events.find((e) => e.type === 'battleStrike');
/** The battle with its one enemy showing step `at` of its pattern, block and all. */
const showing = (b, at, hand) => withHand(b, hand, (d) => {
  const step = ENEMY_TYPES[d.enemies[0].type].pattern[at];
  d.enemies[0].intent = { ...step };
  d.enemies[0].block = 0;
});

test('a shrouded elite: a spell does half as much, steel is not dulled, and Burn still takes', () => {
  const spark = BATTLE_CARDS.spark.attack.bonus + 3; // its power and Focus 3
  const plain = withHand(fight({ type: 'wolf' }), ['spark']);
  assert.equal(strikeOf(plain.act({ type: 'card', index: 0, target: 1 })).damage, spark);
  const b = withHand(fight({ type: 'wolf', affixes: ['shrouded'] }), ['spark', 'slash', 'cinder'], (d) => { d.player.energy = 9; d.rules.cardsMore = 3; });
  const s = strikeOf(b.act({ type: 'card', index: 0, target: 1 }));
  assert.equal(s.damage, spark - Math.floor(spark / 2), 'half, rounded up');
  assert.deepEqual([s.dulled, s.sum.shrouded], [Math.floor(spark / 2), true]);
  assert.match(battleText.sumLine({ sum: s.sum }), /shrouded/);
  const steel = withHand(fight({ type: 'wolf' }), ['slash']);
  assert.equal(strikeOf(b.act({ type: 'card', index: 0, target: 1 })).damage, strikeOf(steel.act({ type: 'card', index: 0, target: 1 })).damage, 'a strike lands whole');
  b.act({ type: 'card', index: 0, target: 1 }); // Cinder
  assert.equal(foe(b).burn, BATTLE_CARDS.cinder.burn, 'and it burns like anything else');
  // The preview says what the blow will do.
  const again = withHand(fight({ type: 'wolf', affixes: ['shrouded'] }), ['spark']);
  assert.equal(again.preview({ type: 'card', index: 0, target: 1 }).foes[1].damage, spark - Math.floor(spark / 2));
});

test('the affix is named, tagged and explained like the others', () => {
  assert.ok(AFFIX_IDS.includes('shrouded'));
  assert.match(AFFIXES.shrouded.about, /half/);
  assert.equal(battleText.tagAffix('Spells ½'), 'shrouded');
  assert.match(battleText.tagNote('Spells ½'), /Shrouded: Spells do half as much against it\. Use steel/);
  assert.equal(battleText.eliteName('boar', ['shrouded']), 'Shrouded Boar');
});

test('the world gives the shroud beyond the Inner Wilds only, in place of an affix, and leaves the rest as they were', () => {
  const world = createWorld('everwake', WORLD.radius);
  const s = world.sanctuary;
  let ranked = 0; let shrouded = 0; let inner = 0; let champions = 0;
  for (let q = -WORLD.radius; q <= WORLD.radius; q += 2) for (let r = -WORLD.radius; r <= WORLD.radius; r += 2) {
    const home = hex(s.q + q, s.r + r);
    const elite = eliteOf(world, { type: 'wolf', home });
    if (!elite) continue;
    ranked += 1;
    if (elite.length === 2) { champions += 1; assert.notEqual(elite[0], 'shrouded', 'a champion keeps its first affix'); assert.notEqual(elite[0], elite[1]); }
    if (!elite.includes('shrouded')) continue;
    shrouded += 1;
    if (tierIndexOf(world, home) < AFFIXES.shrouded.from) inner += 1;
  }
  assert.ok(ranked > 200 && champions > 10, `${ranked} ranked, ${champions} champions`);
  assert.equal(inner, 0, 'none in the Inner Wilds');
  const share = shrouded / ranked;
  assert.ok(share > 0.05 && share < 0.2, `${Math.round(100 * share)}% of the ranked are shrouded`);
});

test('a shrouded turn: the mirelurk sunk takes half of a spell, and all of it on its other turns', () => {
  const sink = ENEMY_TYPES.mirelurk.pattern.findIndex((s) => s.shroud);
  assert.ok(sink >= 0 && ENEMY_TYPES.oldSallow.pattern.some((s) => s.shroud));
  assert.equal(traitNow('mirelurk', ENEMY_TYPES.mirelurk.pattern[sink]), SHROUDED);
  assert.equal(traitNow('mirelurk', ENEMY_TYPES.mirelurk.pattern[0]), null);
  const spark = BATTLE_CARDS.spark.attack.bonus + 3;
  const sunk = showing(fight({ type: 'mirelurk' }), sink, ['spark']);
  assert.equal(strikeOf(sunk.act({ type: 'card', index: 0, target: 1 })).damage, spark - Math.floor(spark / 2));
  const up = showing(fight({ type: 'mirelurk' }), 0, ['spark']);
  assert.equal(strikeOf(up.act({ type: 'card', index: 0, target: 1 })).damage, spark);
  // The plate names it that turn, and the chip explains itself.
  assert.match(battleText.tagNote('Shrouded'), /this turn spells do half/);
  // Data: only a step that waits, guards or wards may shroud, and only an enemy with no trait of its own.
  assert.equal(stepProblem({ kind: 'guard', block: 5, shroud: true }), null);
  assert.ok(stepProblem({ kind: 'attack', shroud: true }));
  assert.ok(stepProblem({ kind: 'guard', block: 5, shroud: 1 }));
  assert.ok(validateEnemyType({ ...ENEMY_TYPES.wolf, trait: ENEMY_TYPES.boar.trait, pattern: [{ kind: 'attack' }, { kind: 'guard', block: 4, shroud: true }] }).some((p) => /shroud/.test(p)));
  assert.ok(validateEnemyType({ ...ENEMY_TYPES.wolf, trait: { ...SHROUDED } }).some((p) => /shrouded/.test(p)));
});

test('the wisp drinks light: each spell that strikes it gives it attack for good, a strike gives it nothing', () => {
  const t = ENEMY_TYPES.wisp.trait;
  assert.deepEqual([t.id, TRAITS.drinksLight, t.rage], ['drinksLight', 'rage', 2]);
  const b = withHand(fight({ type: 'wisp' }), ['slash', 'spark', 'spark'], (d) => { d.player.energy = 9; d.rules.cardsMore = 3; d.enemies[0].block = 0; });
  let r = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(foe(b).rage, 0, 'steel feeds it nothing');
  assert.equal(r.events.some((e) => e.type === 'battleEnemyRoar'), false);
  r = b.act({ type: 'card', index: 0, target: 1 });
  const roar = r.events.find((e) => e.type === 'battleEnemyRoar');
  assert.deepEqual(roar, { type: 'battleEnemyRoar', id: 1, enemy: 'wisp', trait: 'drinksLight', card: 'spark', rage: t.rage, total: t.rage });
  assert.match(battleText.describeBattleEvent(roar), /drinks the light of Spark: \+2 attack/);
  b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(foe(b).rage, 2 * t.rage, 'and again');
  // What fells it feeds nothing.
  const last = withHand(fight({ type: 'wisp' }), ['spark'], (d) => { d.enemies[0].health = 1; d.enemies[0].block = 0; });
  r = last.act({ type: 'card', index: 0, target: 1 });
  assert.equal(r.events.some((e) => e.type === 'battleEnemyRoar'), false);
});

test('the fireborn can’t be made to burn, and say so; a spell’s own harm still lands', () => {
  for (const id of ['cinderling', 'kilnheart']) {
    assert.equal(ENEMY_TYPES[id].fireborn, true);
    assert.match(ENEMY_TYPES[id].trait.about, /can’t be made to burn/);
    const b = withHand(fight({ type: id }), ['cinder'], (d) => { d.enemies[0].block = 0; });
    const before = foe(b).health;
    const r = b.act({ type: 'card', index: 0, target: 1 });
    assert.equal(foe(b).burn, 0, `${id} does not burn`);
    assert.ok(foe(b).health < before, 'the spell itself lands');
    assert.deepEqual(r.events.find((e) => e.type === 'battleResisted'), { type: 'battleResisted', card: 'cinder', id: 1, enemy: id, status: 'burn' });
  }
  assert.match(battleText.describeBattleEvent({ type: 'battleResisted', enemy: 'cinderling', status: 'burn' }), /will not burn/);
  assert.ok(validateEnemyType({ ...ENEMY_TYPES.wolf, fireborn: true }).some((p) => /fireborn/.test(p)));
  assert.ok(validateEnemyType({ ...ENEMY_TYPES.wolf, trait: { id: 'fireborn', name: 'Fireborn', about: 'x' } }).some((p) => /fireborn/.test(p)));
  // A wolf burns.
  const wolf = withHand(fight({ type: 'wolf' }), ['cinder']);
  wolf.act({ type: 'card', index: 0, target: 1 });
  assert.equal(foe(wolf).burn, BATTLE_CARDS.cinder.burn);
});
