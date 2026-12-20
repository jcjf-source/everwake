/**
 * The threat word reads the build (systems/threat.js `buildShape`): spells, Burn, rarer and honed techniques,
 * and the rules of gear and relics. Without a build, and for a plain one, it reads as it always did.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THREATS, buildShape, threatOf, threatScore, threatWord, packScore } from '../src/systems/threat.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { createWorld } from '../src/world/world.js';
import { createGame } from '../src/core/game.js';
import { battleRulesOf } from '../src/systems/battleFlow.js';
import { deckCards } from '../src/systems/deck.js';
import { playerStats } from '../src/systems/combat.js';
import { enemyAttackOf } from '../src/systems/bands.js';

const foe = (type, over = {}) => ({ type, health: ENEMY_TYPES[type].health, maxHealth: ENEMY_TYPES[type].health, attack: ENEMY_TYPES[type].attack, ...over });
const you = (over = {}) => ({ health: 36, attack: 6, defense: 2, techniques: 4, ...over });
const build = (cards, over = {}) => ({ cards, honed: [], rules: {}, focus: 3, ...over });
const STRIKER = { slash: 3, lunge: 1, brace: 3, dodge: 1, rend: 1, findGap: 1, pressOn: 1, riposte: 1 };
const CASTER = { spark: 3, brace: 3, dodge: 1, cinder: 2, hollowLight: 1, siphon: 1 };
/** The playtest of 2026-12-18: the build that read the Barrow King "beyond you" and walked over him. */
const PLAYTEST = build({ hack: 3, bash: 1, brace: 4, dodge: 1, flick: 1, crossCut: 1, killingRhythm: 1, wildfire: 1 }, {
  honed: ['flick', 'crossCut', 'killingRhythm', 'wildfire'],
  rules: { guardPlus: 4, startFocus: 3, startWard: 2, thorns: 1, burnPlus: 1, blockLess: 1, twinStrike: true, drawLess: 1 },
});

test('a deck of common techniques under no rules reads exactly as a count of techniques did', () => {
  const plain = build(STRIKER);
  for (const type of ['wolf', 'boar', 'bear', 'skeleton', 'crows', 'adder', 'husk', 'wight', 'mirelurk', 'cinderling', 'barrowKing', 'stoneKeeper']) {
    for (const affixes of [[], ['warded'], ['vengeful']]) {
      const f = foe(type, { affixes });
      assert.equal(threatScore(you({ build: plain }), f), threatScore(you(), f), `${type} ${affixes}`);
    }
  }
  assert.equal(buildShape(null, 6), null);
  assert.deepEqual(buildShape(plain, 6), { spells: 0, spellPower: 0, burn: 0, worth: 4, block: 0, ward: 0, thorns: 0, twin: 0, actions: 0, draw: 0 });
});

test('what a build is read as: its spells, its Burn, the worth of its techniques and its rules', () => {
  const b = buildShape(PLAYTEST, 6);
  assert.ok(b.spells > 0 && b.spells < 0.3, 'one spell among strikes, and the bar’s Attack is steel');
  assert.equal(b.spellPower, 12, 'Wildfire+ at Focus 6');
  assert.ok(b.burn > 0);
  assert.ok(b.worth > 4, 'two epics and four hones count for more than four commons');
  assert.deepEqual([b.ward, b.thorns, b.twin], [2, 1, 1]);
  assert.ok(b.block > 0 && b.actions < 0, 'a strong Guard, and a card fewer drawn');
  const c = buildShape(build(CASTER), 5);
  assert.ok(c.spells > 0.5 && c.spells <= 2 / 3, 'a deck of spells still strikes with the bar');
});

test('the build that walked over the Barrow King no longer reads him as beyond it', () => {
  const y = you({ health: 36, attack: 6, defense: 3 });
  const king = foe('barrowKing');
  const before = threatScore(y, king);
  const after = threatScore({ ...y, build: PLAYTEST }, king);
  assert.ok(THREATS.indexOf(threatWord(before)) >= THREATS.indexOf('dangerous'), `by the count alone: ${threatWord(before)}`);
  assert.ok(THREATS.indexOf(threatWord(after)) <= THREATS.indexOf('fair'), `with the build: ${threatWord(after)}`);
  // A lord of the deep is still dangerous to it.
  assert.ok(THREATS.indexOf(threatWord(threatScore({ ...y, build: PLAYTEST }, foe('kilnheart')))) >= THREATS.indexOf('dangerous'));
});

test('spells go past armour and a stance; a shroud dulls them, and a wisp drinks them', () => {
  const striker = you({ build: build(STRIKER) });
  const caster = you({ attack: 6, build: build(CASTER) });
  // Empty mail (armour 4) turns blades, not spells.
  assert.ok(threatScore(caster, foe('ironKeeper')) < threatScore(striker, foe('ironKeeper')));
  // A shrouded elite reads harder to the caster than a plain one, and no harder to the striker.
  // (A long fight, so that a turn more or less shows.)
  const bear = foe('bear', { health: 300, maxHealth: 300 });
  const shrouded = foe('bear', { health: 300, maxHealth: 300, affixes: ['shrouded'] });
  assert.ok(threatScore(caster, shrouded) > threatScore(caster, bear));
  assert.equal(threatScore(striker, shrouded), threatScore(striker, bear));
  // A standing stone halves them too: it reads no easier to the caster. (Not harder: the Stone-keeper is unbowed, and
  // both builds reach its cap on the turns it gathers itself, which is where the difference was.)
  assert.ok(threatScore(caster, foe('stoneKeeper')) >= threatScore(striker, foe('stoneKeeper')));
  // The wisp feeds on them: a blast worse for the caster than the same wisp with no such habit would be.
  const wisp = foe('wisp', { health: 200, maxHealth: 200 });
  const noSpells = you({ attack: 6, build: build({ ...CASTER, spark: 0, cinder: 0, hollowLight: 0, siphon: 0, slash: 7 }) });
  assert.ok(threatScore(caster, wisp) > threatScore(noSpells, wisp));
});

test('Burn counts, and not on the fireborn', () => {
  const burner = build({ slash: 3, brace: 3, dodge: 1, kindle: 3 });
  const none = build({ slash: 3, brace: 3, dodge: 1, steadyBreath: 3 });
  assert.ok(buildShape(burner, 6).burn > 0);
  const y = you({ techniques: 3 });
  // Against a bear the Burn deck reads easier than one with as many techniques and no Burn; against a cinderling, no easier.
  const long = { health: 300, maxHealth: 300 };
  assert.ok(threatScore({ ...y, build: burner }, foe('bear', long)) < threatScore({ ...y, build: none }, foe('bear', long)));
  assert.equal(threatScore({ ...y, build: burner }, foe('cinderling', long)), threatScore({ ...y, build: none }, foe('cinderling', long)));
});

test('in the game the word is read with the wanderer’s own deck and rules', () => {
  const world = createWorld('everwake', 40);
  const game = createGame(world);
  const enemy = game.enemies.list.find((e) => !e.pack);
  assert.ok(enemy);
  const { attack, defense, focus } = playerStats(game.player);
  const y = { health: game.player.health, attack, defense, techniques: game.player.deck.techniques.length, build: { cards: deckCards(game), honed: game.player.deck.honed, rules: battleRulesOf(game), focus } };
  const f = { type: enemy.type, health: enemy.health, maxHealth: enemy.maxHealth, attack: enemyAttackOf(game, enemy), affixes: enemy.elite ?? [] };
  assert.equal(threatOf(game, enemy), threatWord(packScore(y, [f])));
  assert.ok(THREATS.includes(threatOf(game, enemy)));
});

test('the Stair-warden’s last watch is met by blocking first and striking last, so more block makes it cheaper', () => {
  // In its last phase (under 30% health) it answers the last thing you do: a strike with the hammer, which block
  // meets; a guard by turning it on you, past block. Read the plain way, block helps against the hammer.
  const warden = foe('stairWarden', { health: 90, maxHealth: 320, attack: 27 });
  const y = { health: 45, attack: 8, defense: 4, techniques: 20 };
  const thin = threatScore({ ...y, build: build(STRIKER) }, warden);
  const thick = threatScore({ ...y, build: build(STRIKER, { rules: { guardPlus: 8, blockPlus: 4 } }) }, warden);
  assert.ok(Number.isFinite(thin));
  assert.ok(thick < thin, `more block: ${thick} against ${thin}`);
});

test('a card more drawn and the block that Guard and the Skill add are read', () => {
  const bear = foe('bear', { health: 120, maxHealth: 120 });
  const y = { health: 36, attack: 7, defense: 2, techniques: 6 };
  const plain = threatScore({ ...y, build: build(STRIKER) }, bear);
  assert.equal(buildShape(build(STRIKER, { rules: { draw: 2 } }), 7).draw, 2);
  assert.ok(threatScore({ ...y, build: build(STRIKER, { rules: { draw: 2 } }) }, bear) < plain, 'more cards drawn: block in hand more surely');
  for (const rule of ['guardSpend', 'guardCharge', 'guardFirst', 'skillBrace', 'guardWard', 'skillWard']) {
    assert.ok(buildShape(build(STRIKER, { rules: { [rule]: 2 } }), 7).block > 0, rule);
    assert.ok(threatScore({ ...y, build: build(STRIKER, { rules: { [rule]: 2 } }) }, bear) < plain, rule);
  }
  // Ward lasts from turn to turn: worth more than as much block from Guard.
  assert.ok(buildShape(build(STRIKER, { rules: { guardWard: 2 } }), 7).block > buildShape(build(STRIKER, { rules: { guardPlus: 2 } }), 7).block);
});
