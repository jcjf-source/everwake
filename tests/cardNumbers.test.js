/** Plain card numbers (ui/cardNumbers.js; systems/battle.js `plain`): what a card is worth with your gear, whatever stands in front of it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, restoreBattle } from '../src/systems/battle.js';
import { BAR, BATTLE_CARDS } from '../src/data/battleCards.js';
import { battleAttackButton, battleGuardButton, battleHandButtons, battleSkillButton } from '../src/ui/battleText.js';
import { createCardNumbers } from '../src/ui/cardNumbers.js';

const ATTACK = 4;
const FOCUS = 1;
/** A fight with `hand`; `foe` and `you` are laid over the saved enemy and player. */
function fight({ hand = ['slash', 'brace', 'spark', 'flurry', 'rend'], rules = {}, foe = {}, you = {} } = {}) {
  const b = createBattle({
    seedNumber: 7, origin: { q: 3, r: 3 }, rules,
    player: { health: 40, maxHealth: 40, attack: ATTACK, defense: 1, focus: FOCUS, weapon: 'shortSword', cards: { slash: 4, brace: 4 }, pack: {} },
    enemies: [{ id: 1, type: 'wolf', home: { q: 5, r: 3 }, affixes: [] }],
  });
  const data = b.serialize();
  data.hand = hand;
  Object.assign(data.enemies[0], { intent: { kind: 'attack' } }, foe);
  Object.assign(data.player, you);
  const r = restoreBattle(data, 7);
  assert.ok(r.ok, r.error);
  return r.battle;
}
const faces = (b, plain) => battleHandButtons(b, 1, [], { plain }).map((c) => c.numbers);
const bar = (b, plain) => [battleAttackButton(b, 1, 'Cut', plain).damage, battleGuardButton(b, plain).block, battleSkillButton(b, 1, plain).damage];

test('plain numbers hold still: block, weakness, Might and Focus gained change nothing', () => {
  const calm = fight();
  const busy = fight({ foe: { block: 50, exposed: 2 }, you: { might: 5, focus: 9, block: 6 } });
  assert.equal(faces(busy, null)[0].damage, 0, 'live, the block takes all of it');
  assert.deepEqual(faces(busy, FOCUS), faces(calm, FOCUS));
  assert.deepEqual(bar(busy, FOCUS), bar(calm, FOCUS));
  const [slash, brace, spark, flurry, rend] = faces(busy, FOCUS);
  assert.deepEqual(slash, { damage: ATTACK + BATTLE_CARDS.slash.attack.bonus, hits: 1 });
  assert.deepEqual(brace, { block: BATTLE_CARDS.brace.block });
  assert.deepEqual(spark, { damage: BATTLE_CARDS.spark.attack.bonus + FOCUS, hits: 1, spell: true });
  assert.equal(flurry.hits, BATTLE_CARDS.flurry.attack.hits);
  assert.equal(rend.status.bleed, BATTLE_CARDS.rend.bleed);
  assert.equal(bar(busy, FOCUS)[1], BAR.guard.block);
});

test('gear still counts: its block, Focus, Bleed and Guard', () => {
  const b = fight({ rules: { blockPlus: 2, guardPlus: 3, startFocus: 2, bleedPlus: 1 } });
  const [, brace, spark, , rend] = faces(b, FOCUS);
  assert.equal(brace.block, BATTLE_CARDS.brace.block + 2);
  assert.equal(spark.damage, BATTLE_CARDS.spark.attack.bonus + FOCUS + 2);
  assert.equal(rend.status.bleed, BATTLE_CARDS.rend.bleed + 1);
  assert.equal(battleGuardButton(b, FOCUS).block, BAR.guard.block + 5);
});

test('labels say the plain number too, and nothing is called lethal', () => {
  const b = fight({ foe: { health: 1 } });
  assert.equal(faces(b, null)[0].lethal, true);
  const [slash] = battleHandButtons(b, 1, [], { plain: FOCUS });
  assert.equal(slash.numbers.lethal, undefined);
  assert.match(slash.label, new RegExp(`${ATTACK + BATTLE_CARDS.slash.attack.bonus} damage, before armour and block`));
  const attack = battleAttackButton(b, 1, 'Cut', FOCUS);
  assert.deepEqual([attack.lethal, attack.sum], [false, '']);
  assert.match(attack.label, /before armour and block/);
});

test('the choice is live by default and is remembered', () => {
  const kept = new Map();
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  const numbers = createCardNumbers(storage);
  assert.equal(numbers.live, true);
  numbers.set(false);
  assert.equal(createCardNumbers(storage).live, false);
  numbers.set(true);
  assert.equal(createCardNumbers(storage).live, true);
  const none = createCardNumbers(null);
  none.set(false);
  assert.equal(none.live, false);
});
