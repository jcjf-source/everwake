/**
 * The first guardian (docs/THE_CENTRE.md §4): the pass at the middle of the
 * world's north-east edge, the stair cut up to it, the Stair-warden that
 * holds it, and what beating it opens.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex, hexDistance, hexNeighbors } from '../src/world/hex.js';
import { createWorld, floodWalkable, passHexOf, PASS_MIN_RADIUS } from '../src/world/world.js';
import { ASPECTS, ASPECT_IDS, ENEMY_TYPES, patternOf, phaseName, phaseOf, stepProblem, validateEnemyType } from '../src/data/enemies.js';
import { GUARDIAN, WORLD } from '../src/data/expeditionTuning.js';
import { POI_TYPES } from '../src/data/pois.js';
import { EVENTS, validateEvent } from '../src/data/events.js';
import { RELICS } from '../src/data/relics.js';
import { SIGHT_RADIUS } from '../src/world/mapMemory.js';
import { createBattle, restoreBattle, NO_RULES } from '../src/systems/battle.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { enemyAttackOf, enemyMaxHealth, eliteOf } from '../src/systems/bands.js';
import { poiState, checkInteract } from '../src/systems/pois.js';
import { sceneEvent } from '../src/systems/sites.js';
import { isPassOpen, relicsNotCarried, carriesRelic } from '../src/systems/relics.js';
import { isGated } from '../src/systems/tools.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { siteModel } from '../src/render/figurePlace.js';
import * as battleText from '../src/ui/battleText.js';
import * as poiText from '../src/ui/poiText.js';
import { describeEvent } from '../src/ui/clockText.js';
import { winBattle, fleeBattle, loseBattle } from './helpers/battle.js';
import { crackedSeals, keepersOf } from '../src/systems/keepers.js';
import { threatScore } from '../src/systems/threat.js';

const O = hex(3, 3);
const W = ENEMY_TYPES.stairWarden;
/** Its ward, and the most health it has in each of its later phases. */
const WARD = W.pattern[0].block;
const TOP = W.phases.map((ph) => Math.ceil(W.health * ph.below) - 1);
const WATCH = W.phases[1].pattern[0];
const you = (over = {}) => ({ health: 200, maxHealth: 200, attack: 4, defense: 1, cards: {}, pack: {}, ...over });
const warden = (over = {}) => ({ id: 1, type: 'stairWarden', home: hex(5, 3), ...over });
const fight = (over = {}) => createBattle({ seedNumber: 4242, origin: O, player: you(over.player), enemies: [warden(over.enemy)], rules: over.rules ?? NO_RULES });
const foe = (b) => b.enemies()[0];
const end = (b) => b.act({ type: 'endTurn' });
/** The battle with the warden's state changed through its save form. */
function patched(b, change) {
  const data = b.serialize();
  change(data.enemies[0], data);
  const r = restoreBattle(data, 4242);
  assert.ok(r.ok, r.error);
  return r.battle;
}

// ---------------------------------------------------------------- the Stair-warden's data

test('the Stair-warden is a valid guardian of three named phases', () => {
  const d = W;
  assert.deepEqual(validateEnemyType(d, SIGHT_RADIUS), []);
  assert.equal(d.guardian, true);
  assert.deepEqual(d.habitat, {}, 'never placed on the map');
  assert.deepEqual([...d.staged], ['The ward', 'The three seals', 'The last watch']);
  assert.deepEqual([0, 1, 2].map((p) => phaseName(d.id, p)), [...d.staged]);
  assert.equal(phaseName('wolf', 0), null);
  assert.deepEqual(d.pattern.map((s) => s.kind), ['guard', 'attack', 'attack']);
  assert.ok(d.pattern[1].behind && d.pattern[1].more > 0, 'the blow after the ward is struck from behind it, and is heavy');
  assert.deepEqual(d.phases[0].pattern.map((s) => s.aspect), ASPECT_IDS, 'the marks of the seals, in their order');
  assert.deepEqual(ASPECT_IDS.map((a) => ASPECTS[a].keeper), ['stoneKeeper', 'thornKeeper', 'ironKeeper']);
  for (const a of ASPECT_IDS) for (const t of [ASPECTS[a].whole, ASPECTS[a].cracked]) for (const n of [t.from, t.heal]) if (n) assert.match(t.about, new RegExp(`\\b${n}\\b`), `${t.name} says its number`);
  assert.equal(WATCH.kind, 'watch');
  assert.deepEqual([d.health, TOP[0] + 1, TOP[0], TOP[1] + 1, TOP[1], 1].map((h) => phaseOf(d, h, d.health)), [0, 0, 1, 1, 2, 2]);
  assert.equal(patternOf(d, TOP[1], d.health), d.phases[1].pattern);
  assert.equal(phaseOf(ENEMY_TYPES.wolf, 1, 22), 0);
  // Broken definitions are caught.
  const bad = (over) => validateEnemyType({ ...d, ...over }, SIGHT_RADIUS).length > 0;
  assert.ok(bad({ phases: [] }) && bad({ phases: [{ below: 1.2, pattern: d.pattern }] }));
  assert.ok(bad({ staged: undefined }), 'only a staged one may have phases of other lengths');
  assert.ok(bad({ staged: ['one', 'two'] }) && bad({ staged: true }));
  assert.ok(bad({ pattern: [{ kind: 'attack', behind: 1 }] }) && bad({ guardian: 'yes' }));
  for (const step of [
    { kind: 'guard', block: 5, staunch: 0 }, { kind: 'attack', aspect: 'moss' }, { kind: 'attack', crack: { more: 1 } }, { kind: 'attack', aspect: 'stone', crack: { block: 3 } }, { kind: 'attack', past: 1 }, { kind: 'attack', stays: 2 },
    { kind: 'watch' }, { kind: 'watch', answers: { strike: { kind: 'attack' }, guard: { kind: 'attack' } } }, { kind: 'watch', answers: { strike: WATCH, guard: { kind: 'attack' }, still: { kind: 'wait' } } },
    { kind: 'watch', answers: { strike: { kind: 'wait' }, guard: { kind: 'wait' }, still: { kind: 'wait' } } },
  ]) assert.ok(stepProblem(step), JSON.stringify(step));
});

test('a guardian keeps its own numbers wherever it stands, is never an elite, and gains attack with each Wake band', () => {
  const world = createWorld('everwake', 40);
  const game = createGame(world);
  const e = { type: 'stairWarden', home: world.pass.foot };
  assert.equal(enemyMaxHealth(world, e), ENEMY_TYPES.stairWarden.health, 'no distance tier');
  assert.equal(eliteOf(world, e), null);
  const quiet = enemyAttackOf(game, e);
  assert.equal(quiet, ENEMY_TYPES.stairWarden.attack);
  game.expedition.wake = 30; // Stirring
  assert.equal(enemyAttackOf(game, e), quiet + GUARDIAN.attackPerBand);
  game.expedition.wake = 120; // Breaking
  assert.equal(enemyAttackOf(game, e), quiet + 4 * GUARDIAN.attackPerBand);
});

// ---------------------------------------------------------------- the ward and the hammer

test('the warden raises its ward, then strikes from behind it: left standing, the hammer lands', () => {
  let b = fight();
  assert.equal(foe(b).intent.name, 'raiseWard');
  let r = end(b);
  assert.ok(r.events.some((e) => e.type === 'battleEnemyDefend' && e.block === WARD));
  assert.equal(foe(b).block, WARD);
  assert.ok(foe(b).intent.behind, 'it shows the blow from behind its ward');
  const d = b.previewIntent(1);
  assert.equal(d.behind, WARD);
  assert.equal(d.total, W.attack + W.pattern[1].more - 1, 'its attack and the hammer, less your armor');
  assert.equal(b.previewTurn().raw, d.total);
  r = end(b);
  const blow = r.events.find((e) => e.type === 'battleEnemyAttack');
  assert.equal(blow.damage, d.total);
  assert.equal(blow.name, 'hammer');
  assert.equal(foe(b).intent.kind, 'attack');
  assert.ok(!foe(b).intent.behind, 'then a plain swing');
  b = patched(b, () => {});
  assert.equal(foe(b).intent.kind, 'attack', 'and it round-trips through a save');
});

test('break the ward and the blow never comes; the preview says so as soon as it is broken', () => {
  // A strong arm goes through the ward within a turn.
  const b = fight({ player: { attack: 12, cards: { slash: 5 } } });
  end(b);
  const before = b.previewIntent(1).total;
  assert.ok(before > 0);
  for (let i = 0; i < 12 && foe(b).block > 0; i++) {
    const a = b.options().find((x) => x.type === 'card' || x.type === 'attack');
    if (!a) break;
    assert.ok(b.act(a).ok);
  }
  assert.equal(foe(b).block, 0, 'the ward is broken');
  assert.deepEqual(b.previewIntent(1), { total: 0, each: 0, hits: 1, behind: 0 });
  assert.equal(b.previewTurn().raw, 0, 'nothing is coming now');
  assert.match(battleText.describeIntent(b, foe(b)), /ward is broken/);
  assert.match(battleText.briefIntent(b, foe(b)), /Ward broken/);
  const health = b.player().health;
  const r = end(b);
  assert.ok(r.events.some((e) => e.type === 'battleEnemyBroken' && e.name === 'hammer'));
  assert.ok(!r.events.some((e) => e.type === 'battleEnemyAttack'));
  assert.equal(b.player().health, health, 'no blow');
  assert.match(describeEvent(r.events.find((e) => e.type === 'battleEnemyBroken')), /ward is broken: the blow never comes/);
});

test('a ward only chipped still stands, and a piercing blow goes past it without breaking it', () => {
  const b = fight({ player: { attack: 8, pouch: [{ id: 'piercingThrust', charges: 3 }] } });
  end(b);
  // The thrust goes past the ward and leaves all of it standing.
  const health = foe(b).health;
  const thrust = b.options().find((a) => a.type === 'pouch');
  assert.ok(b.act(thrust).ok);
  assert.ok(foe(b).health < health);
  assert.equal(foe(b).block, WARD, 'untouched');
  assert.ok(b.act({ type: 'attack', target: 1 }).ok);
  assert.ok(foe(b).block > 0 && foe(b).block < WARD, 'chipped');
  assert.match(battleText.describeIntent(b, foe(b)), /from behind its ward.*break the ward \(\d+ block\)/);
  const r = end(b);
  assert.ok(r.events.some((e) => e.type === 'battleEnemyAttack' && e.name === 'hammer'), 'the hammer still lands');
});

test('raising its ward stops its bleeding', () => {
  const b = patched(fight(), (e) => { e.bleed = 6; });
  assert.match(battleText.describeIntent(b, foe(b)), /bleeding stops/);
  const r = end(b);
  assert.ok(r.events.some((e) => e.type === 'battleBleed' && e.damage === 6));
  const shut = r.events.find((e) => e.type === 'battleEnemyDefend');
  assert.equal(shut.staunched, 5);
  assert.equal(foe(b).bleed, 0);
  assert.match(describeEvent(shut), /wounds close \(5 Bleed gone\)/);
});

// ---------------------------------------------------------------- phases that can't be skipped

/** The warden at `health`, showing step `at` of the phase that puts it in (a watch: not yet answering anything), with `cracked` seals. */
function stage(health, at = 0, { player = {}, cracked = [], rules, enemy = {} } = {}) {
  const b = fight({ player, ...(rules ? { rules: { ...NO_RULES, ...rules } } : {}), enemy: { cracked } });
  return patched(b, (e) => {
    // (`at` counts in the written order of the marks; its own order puts the whole ones first.)
    const step = patternOf(W, health, W.health)[at];
    const turns = patternOf(W, health, W.health, cracked).indexOf(step);
    const { crack, ...shown } = step;
    Object.assign(e, { health, turns, intent: step.kind === 'watch' ? { ...step.answers.still, answer: 'still', answers: step.answers } : { ...shown, ...(cracked.includes(step.aspect) ? { ...crack, cracked: true } : {}) } }, enemy);
  });
}
const cardOf = (b, id) => b.options().find((a) => a.type === 'card' && b.handCards()[a.index].id === id);
const play = (b, id) => { const a = cardOf(b, id); assert.ok(a, `${id} can be played`); const r = b.act(a); assert.ok(r.ok, r.reason); return r; };
const strike = (b) => b.act({ type: 'attack', target: 1 });
const of = (r, type) => r.events.filter((e) => e.type === type);

test('a blow that would carry it past a threshold stops there: it reels, its turn is lost, and the next phase begins from its first step', () => {
  // (From just above each threshold: an unbowed warden loses at most `most` a round, so no blow starts further off.)
  for (const [phase, from] of [[1, TOP[0] + 15], [2, TOP[1] + 15]]) {
    let b = stage(from, 1, { player: { attack: 900 }, enemy: { block: phase === 1 ? WARD : 0 } });
    const seen = b.preview({ type: 'attack', target: 1 });
    const r = strike(b);
    assert.equal(foe(b).health, TOP[phase - 1], 'no further than the threshold');
    assert.equal(of(r, 'battleStrike')[0].damage, from - TOP[phase - 1], 'and the blow says what it did');
    assert.equal(seen.foes[1].damage, from - TOP[phase - 1], 'as its preview had');
    assert.equal(seen.foes[1].lethal, false);
    assert.equal(seen.coming.total, 0, 'the blow it showed is off');
    const told = of(r, 'battleEnemyPhase')[0];
    assert.deepEqual(told, { type: 'battleEnemyPhase', id: 1, enemy: 'stairWarden', phase, name: W.staged[phase], reels: true });
    assert.match(describeEvent(told), /^The stair-warden reels, and /);
    assert.deepEqual([foe(b).intent.name, foe(b).block], ['reeling', 0]);
    assert.match(battleText.describeIntent(b, foe(b)), /reeling: it will do nothing this turn/);
    // Saved and loaded as it reels, its turn passes and its new pattern begins.
    b = patched(b, () => {});
    const after = end(b);
    assert.equal(of(after, 'battleEnemyAttack').length, 0);
    assert.equal(b.player().health, 200);
    const first = W.phases[phase - 1].pattern[0];
    assert.equal(foe(b).intent.name, first.kind === 'watch' ? 'drawBreath' : first.name);
  }
  // The last phase has an end.
  const b = stage(W.unbowed, 0, { player: { attack: 900 } });
  assert.equal(strike(b).outcome, 'won');
});

test('whatever carries it there, it stops: Bleed, Burn, splash, thorns, and each strike of a flurry', () => {
  // Bleed and Burn in its own turn: the one that crosses costs it that turn, the other goes on in the new phase.
  let b = stage(TOP[0] + 3, 2, { enemy: { bleed: 30, burn: 10 } });
  let r = end(b);
  assert.equal(of(r, 'battleBleed')[0].damage, 3);
  assert.equal(of(r, 'battleBurn')[0].damage, 10);
  assert.equal(foe(b).health, TOP[0] - 10);
  assert.equal(of(r, 'battleEnemyAttack').length, 0, 'it reels instead of striking');
  assert.equal(foe(b).intent.aspect, 'stone', 'and begins with the first mark');
  // Thorns, on its own blow: the blow has landed, and the next phase begins at once.
  b = stage(TOP[0] + 1, 2, { rules: { thorns: 5 } });
  r = end(b);
  assert.equal(of(r, 'battleEnemyAttack').length, 1);
  assert.equal(of(r, 'battleThorns')[0].damage, 1);
  assert.equal(foe(b).health, TOP[0]);
  assert.equal(foe(b).intent.aspect, 'stone');
  // A Twin Fang's second strike lands in the new phase, and is held there by what it can lose in a round (Unbowed).
  b = stage(TOP[0] + 1, 2, { player: { attack: 900, cards: { slash: 4 } }, rules: { twinStrike: true } });
  r = play(b, 'slash');
  assert.deepEqual(of(r, 'battleEnemyPhase').map((e) => e.phase), [1]);
  assert.equal(foe(b).health, TOP[0] - (W.unbowed - 1));
  // The spare seal broken, it comes a fifth short and still shows all three.
  b = fight({ player: { attack: 900, health: 2000, maxHealth: 2000 }, enemy: { health: W.health - Math.round(W.health * 0.2) } });
  assert.equal(phaseOf(W, foe(b).health, W.health), 0);
  const phases = [];
  for (let i = 0; i < 40 && !b.outcome(); i++) { phases.push(...of(strike(b), 'battleEnemyPhase').map((e) => e.phase)); if (!b.outcome()) end(b); }
  assert.deepEqual(phases, [1, 2]);
  assert.equal(b.outcome(), 'won');
});

test('Unbowed: it loses at most so much a round, from every source, and no block is kept against it', () => {
  const most = W.unbowed;
  assert.ok(Number.isSafeInteger(most) && most > 0);
  const b = fight({ player: { attack: 900, cards: { slash: 4 } }, rules: { ...NO_RULES, keepBlock: true } });
  assert.equal(battleText.enemyTags(foe(b)).find((t) => t.startsWith('Unbowed')), `Unbowed ${most}`);
  assert.match(battleText.tagNote(`Unbowed ${most}`), /most health it can still lose this round/);
  const r = strike(b);
  assert.equal(foe(b).health, W.health - most, 'the rest is lost');
  assert.deepEqual([of(r, 'battleStrike')[0].damage, of(r, 'battleStrike')[0].unbowed], [most, true]);
  assert.equal(battleText.enemyTags(foe(b)).find((t) => t.startsWith('Unbowed')), 'Unbowed 0');
  assert.equal(play(b, 'slash').events.find((e) => e.type === 'battleStrike').damage, 0, 'nothing more this round');
  // A new round: it can lose as much again. And the block raised in the last is gone, Standing Stone or not.
  b.act({ type: 'guard' });
  end(b);
  assert.equal(b.player().block, 0);
  strike(b);
  assert.equal(foe(b).health, W.health - 2 * most);
});

test('reaching Unbowed exactly grants Rage once and explains subsequent zero damage', () => {
  const b = createBattle({ seedNumber: 4242, origin: O, player: you({ attack: 13, cards: { slash: 4 } }), enemies: [{ id: 1, type: 'thornKeeper', home: hex(5, 3) }] });
  const K = ENEMY_TYPES.thornKeeper;
  strike(b); // 12, leaving exactly 13 for Slash.
  const exact = play(b, 'slash');
  assert.equal(foe(b).hurt, K.unbowed);
  assert.deepEqual(of(exact, 'battleEnemyRoar').map((e) => e.rage), [K.unbowedRage]);
  const loaded = restoreBattle(b.serialize(), 4242).battle;
  const preview = loaded.preview(cardOf(loaded, 'slash')).foes[1];
  assert.equal(preview.damage, 0);
  assert.equal(battleText.sumLine(preview), '14 − 1 armour − 13 Unbowed');
  assert.match(battleText.battleHandButtons(loaded)[cardOf(loaded, 'slash').index].label, /Unbowed prevents 13 damage/);
  assert.equal(of(play(loaded, 'slash'), 'battleEnemyRoar').length, 0);
  assert.equal(foe(loaded).rage, K.unbowedRage);
});

test('the Attack breakdown includes only the damage prevented by Unbowed after armour', () => {
  const b = createBattle({ seedNumber: 4242, origin: O, player: you({ attack: 14, cards: { slash: 4 } }), enemies: [{ id: 1, type: 'thornKeeper', home: hex(5, 3) }] });
  play(b, 'slash');
  const attack = battleText.battleAttackButton(b);
  assert.equal(attack.damage, 11);
  assert.equal(attack.sum, '14 − 1 armour − 2 Unbowed');
});

test('a keeper held to its cap digs in, once a round, and hits harder for the rest of the fight', () => {
  for (const type of ['stoneKeeper', 'thornKeeper', 'ironKeeper']) {
    const K = ENEMY_TYPES[type];
    assert.ok(K.unbowed > 0 && K.unbowedRage > 0, type);
    const b = createBattle({ seedNumber: 4242, origin: O, player: you({ attack: 900, cards: { slash: 4 } }), enemies: [{ id: 1, type, home: hex(5, 3) }] });
    const rage = foe(b).rage;
    const r = strike(b);
    assert.equal(foe(b).health, K.health - K.unbowed, `${type}: held to its cap`);
    assert.deepEqual(of(r, 'battleEnemyRoar').map((e) => [e.trait, e.rage, e.total]), [['unbowed', K.unbowedRage, rage + K.unbowedRage]], type);
    assert.match(battleText.describeBattleEvent(of(r, 'battleEnemyRoar')[0]), /digs in: \+\d+ attack/);
    // Nothing more this round, and no more Rage for it.
    assert.equal(of(play(b, 'slash'), 'battleEnemyRoar').length, 0, `${type}: once a round`);
    assert.equal(foe(b).rage, rage + K.unbowedRage);
  }
  // A blow that leaves it short of its cap: no Rage.
  const b = createBattle({ seedNumber: 4242, origin: O, player: you({ attack: 5 }), enemies: [{ id: 1, type: 'thornKeeper', home: hex(5, 3) }] });
  assert.equal(of(strike(b), 'battleEnemyRoar').length, 0);
  // The Stair-warden is unbowed but never digs in.
  assert.equal(W.unbowedRage, undefined);
});

test('The Unmaking ignores Unbowed without triggering Rage or spending the round cap, while keeping phase floors', () => {
  // Against an Iron-keeper (unbowed 22), The Unmaking+ (24) deals full damage even after Unbowed is spent, and does not trigger unbowedRage.
  const K = ENEMY_TYPES.ironKeeper;
  const fresh = createBattle({ seedNumber: 4242, origin: O, player: you({ cards: { unmaking: 4 }, honed: ['unmaking'] }), enemies: [{ id: 1, type: 'ironKeeper', home: hex(5, 3) }] });
  const r = play(fresh, 'unmaking');
  assert.equal(of(r, 'battleStrike')[0].damage, 24);
  assert.equal(of(r, 'battleStrike')[0].unbowed, undefined);
  assert.equal(foe(fresh).health, K.health - 24);
  assert.equal(foe(fresh).hurt, 0, 'Unmaking does not spend the round Unbowed cap');
  assert.equal(of(r, 'battleEnemyRoar').length, 0, 'Unmaking does not trigger unbowedRage');

  // Even after the Stair-warden has already lost its full Unbowed cap this round, The Unmaking still lands (up to the phase floor).
  const b = createBattle({ seedNumber: 4242, origin: O, player: you({ attack: 900, cards: { unmaking: 4 } }), enemies: [{ id: 1, type: 'stairWarden', home: hex(5, 3), health: TOP[1] }] });
  strike(b);
  assert.equal(foe(b).hurt, W.unbowed);
  const afterCap = play(b, 'unmaking');
  assert.equal(of(afterCap, 'battleStrike')[0].damage, 18);
  assert.equal(foe(b).health, TOP[1] - W.unbowed - 18);
});

test('a country’s lord keeps its two phases as they were: nothing stops at a threshold, and what it shows is carried out', () => {
  const type = 'greymane';
  const b = createBattle({ seedNumber: 4242, origin: O, player: you({ attack: 80 }), enemies: [{ id: 1, type, home: hex(5, 3) }] });
  const shown = foe(b).intent;
  const r = strike(b);
  assert.deepEqual(of(r, 'battleEnemyPhase')[0], { type: 'battleEnemyPhase', id: 1, enemy: type, phase: 1 });
  assert.ok(foe(b).health < ENEMY_TYPES[type].health / 2 - 1);
  assert.deepEqual(foe(b).intent, shown);
});

// ---------------------------------------------------------------- the three seals

test('stone: whole, it refuses Bleed and Burn and halves a spell; cracked, only its weakness is left', () => {
  const deck = { player: { attack: 5, cards: { rend: 1, cinder: 1, overhead: 1, slash: 1 } } };
  const whole = stage(TOP[0], 0, deck);
  const cracked = stage(TOP[0], 0, { ...deck, cracked: ['stone'] });
  const spell = (b) => b.previewOn(cardOf(b, 'cinder'), 1);
  assert.ok(spell(whole).dulled > 0 && !spell(cracked).dulled);
  const heavy = { player: { attack: ASPECTS.stone.whole.from + W.defense } };
  for (const c of [[], ['stone']]) assert.ok(stage(TOP[0], 0, { ...heavy, cracked: c }).previewOn({ type: 'attack' }, 1).shattered, 'one heavy strike breaks it');
  assert.ok(!stage(TOP[0], 0, { player: { attack: heavy.player.attack - 1 } }).previewOn({ type: 'attack' }, 1).shattered);
  assert.equal(of(play(whole, 'cinder'), 'battleResisted')[0].status, 'burn');
  assert.ok(foe(whole).burn === 0);
  assert.equal(of(play(cracked, 'cinder'), 'battleStatus')[0].status, 'burn');
  assert.ok(whole.previewIntent(1).total > cracked.previewIntent(1).total, 'and its slam is lighter');
  assert.match(battleText.describeIntent(whole, foe(whole)), /^wears the mark of stone: one strike of 12 .* · will slam .* · next turn, the mark of thorn, whole$/);
  assert.match(battleText.describeIntent(cracked, foe(cracked)), /^wears the mark of stone, cracked: one hit of 12/);
  assert.equal(battleText.enemyTags(foe(cracked))[0], 'Cracked stone');
  assert.match(battleText.tagNote('Cracked stone'), /you broke this seal/);
});

test('thorn: it grows back unless it bleeds, less if its seal is cracked, and never over the phase it fell out of', () => {
  const { whole, cracked } = ASPECTS.thorn;
  const grown = (opts) => of(end(stage(TOP[0] - 40, 1, opts)), 'battleRegrow')[0]?.heal ?? 0;
  assert.equal(grown({}), whole.heal);
  assert.equal(grown({ cracked: ['thorn'] }), cracked.heal);
  assert.ok(cracked.heal < whole.heal);
  assert.equal(grown({ enemy: { bleed: 1 } }), 0);
  const b = stage(TOP[0] - 2, 1);
  end(b);
  assert.equal(foe(b).health, TOP[0]);
  assert.equal(foe(b).intent.aspect, 'iron');
  assert.match(battleText.describeIntent(stage(TOP[0], 1), foe(stage(TOP[0], 1))), new RegExp(`grows back ${whole.heal} as the turn ends unless it is bleeding`));
});

test('iron: strikes are answered and spells are not, more lightly if its seal is cracked', () => {
  const opts = { player: { cards: { cinder: 4 } } };
  const b = stage(TOP[0], 2, opts);
  const each = b.previewCounter(1).each;
  assert.ok(each > stage(TOP[0], 2, { cracked: ['iron'] }).previewCounter(1).each);
  assert.equal(of(play(b, 'cinder'), 'battleEnemyAttack').length, 0);
  assert.equal(of(strike(b), 'battleEnemyAttack')[0].damage, each);
  // The strike that carries it into the last phase is not answered: it reels.
  const last = stage(TOP[1] + 2, 2, { player: { attack: 50 } });
  assert.equal(of(strike(last), 'battleEnemyAttack').length, 0);
});

test('the marks come whole ones first, then the cracked, and it says so before each and through a save', () => {
  const orders = [[[], 'stone thorn iron'], [['stone', 'iron'], 'thorn stone iron'], [['stone', 'thorn'], 'iron stone thorn'], [['thorn', 'iron'], 'stone thorn iron'], [['stone'], 'thorn iron stone'], [[...ASPECT_IDS], 'stone thorn iron']];
  for (const [cracked, order] of orders) {
    const want = order.split(' ');
    const how = (a) => `${a}, ${cracked.includes(a) ? 'cracked' : 'whole'}`;
    let b = stage(TOP[0] + 5, 2, { player: { attack: 900, health: 900, maxHealth: 900 }, cracked });
    strike(b);
    assert.ok(battleText.describeIntent(b, foe(b)).endsWith(`then the marks, a turn each: ${want.map(how).join('; ')}`), 'all three are named as it reels');
    const plate = battleText.battleEnemies(b)[0];
    for (const said of [plate.brief, plate.briefShort]) assert.equal(said, `Reeling\nNext: ${cracked.includes(want[0]) ? 'cracked ' : ''}${want[0]}`);
    for (let n = 0; n < 6; n++) {
      b = patched(b, () => {});
      end(b);
      const it = foe(b).intent;
      assert.deepEqual([it.aspect, !!it.cracked], [want[n % 3], cracked.includes(want[n % 3])]);
      assert.ok(battleText.describeIntent(b, foe(b)).endsWith(`next turn, the mark of ${how(want[(n + 1) % 3])}`));
    }
  }
});

test('which marks are cracked is read from the keepers that have fallen', () => {
  const { game, turns, at } = atThePass('everwake', { sealed: true });
  const keepers = keepersOf(game);
  for (const k of keepers) assert.ok(!crackedSeals(game).some((a) => ASPECTS[a].keeper === k.type), 'whole while its keeper stands');
  for (const k of keepers) game.enemies.kill(k);
  assert.deepEqual(crackedSeals(game), ASPECT_IDS);
  climb(turns, game, at);
  choose(turns, game, 0);
  assert.deepEqual(game.battle.enemies()[0].cracked, ASPECT_IDS);
  const back = roundTrip(game);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.battle.enemies()[0].cracked, ASPECT_IDS);
});

// ---------------------------------------------------------------- the last watch

test('the last watch answers the last thing you do, and what it shows changes as you do it', () => {
  const b = stage(TOP[1], 0, { player: { cards: { slash: 2, brace: 2 } } });
  const a = b.previewAnswers(1);
  assert.equal(a.now, 'still');
  assert.deepEqual([a.strike.total, a.guard.total, a.still.total], [W.attack + WATCH.answers.strike.more - 1, W.attack - WATCH.answers.guard.less - 1, 0]);
  assert.equal(a.still.next.total, W.attack + WATCH.answers.still.rage + W.phases[1].pattern[1].more - 1);
  assert.equal(b.previewTurn().raw, 0, 'nothing is coming yet');
  // Every answer is on the plate before anything is played, with the one it would give now marked.
  assert.deepEqual(battleText.briefIntent(b, foe(b)).split('\n'), [`Strike last: ${a.strike.total} − block`, `Guard last: ${a.guard.total} + block`, `▸ Neither: ${a.still.next.total} next turn`]);
  // Tapped, it says the same in full, a line to each, and how to meet it.
  assert.deepEqual(battleText.describeIntent(b, foe(b)).split('\n'), [
    'answers your last move each turn',
    `Strike last: ${a.strike.total} damage − your block`,
    `Guard last: ${a.guard.total} + your block, past block and Ward`,
    `▸ Neither: no damage now, then ${a.still.next.total} next turn`,
    'Guard first and strike last, and your block counts.',
  ]);
  // Strike: the hammer.
  let r = strike(b);
  assert.deepEqual(of(r, 'battleEnemyAnswers')[0], { type: 'battleEnemyAnswers', id: 1, enemy: 'stairWarden', answer: 'strike', name: 'hammer' });
  assert.match(describeEvent(of(r, 'battleEnemyAnswers')[0]), /turns to your blow/);
  assert.equal(b.previewIntent(1).total, a.strike.total);
  assert.equal(battleText.battleEnemies(b)[0].damage, String(a.strike.total));
  // Then guard: it turns the block you hold on you, past it.
  r = play(b, 'brace');
  assert.equal(of(r, 'battleEnemyAnswers')[0].answer, 'guard');
  const block = b.player().block;
  assert.ok(block > 0);
  assert.deepEqual(b.previewTurn(), { raw: a.guard.total + block, taken: a.guard.total + block, lethal: false });
  assert.match(battleText.briefIntent(b, foe(b)), new RegExp(`▸ Guard last: ${a.guard.total + block} past block`));
  assert.match(battleText.describeIntent(b, foe(b)), new RegExp(`\\n▸ Guard last: ${a.guard.total + block} damage, past block and Ward\\n`));
  assert.doesNotMatch(battleText.describeIntent(b, foe(b)), /Neither/, 'too late for that');
  // A second guard changes nothing but the number; a strike turns it back, and the block counts.
  const shown = b.preview(cardOf(b, 'slash'));
  assert.equal(of(play(b, 'slash'), 'battleEnemyAnswers')[0].answer, 'strike');
  assert.equal(b.previewTurn().taken, a.strike.total - block);
  assert.equal(shown.coming.total, a.strike.total - block, 'as the card’s preview had it');
  // Saved and loaded in the middle of the turn, it has not forgotten.
  const back = patched(b, () => {});
  assert.equal(back.previewAnswers(1).now, 'strike');
  r = end(back);
  assert.equal(of(r, 'battleEnemyAttack')[0].damage, a.strike.total - block);
  assert.deepEqual([foe(back).intent.answer, foe(back).turns], ['still', 0], 'and it watches again');
});

test('the guard it turns on you goes past Ward as well as block, and leaves both standing; a dodge still meets it', () => {
  const b = stage(TOP[1], 0, { player: { cards: { stoneSign: 4 } } });
  play(b, 'stoneSign');
  const { ward } = b.player();
  assert.ok(ward > 0);
  const a = b.previewAnswers(1);
  assert.equal(a.now, 'guard');
  assert.equal(b.previewTurn().taken, a.guard.total, 'shown whole');
  const hit = of(end(b), 'battleEnemyAttack')[0];
  assert.deepEqual([hit.damage, hit.blocked, hit.past, hit.pastWard], [a.guard.total, 0, true, true], 'and dealt whole');
  assert.match(describeEvent(hit), /past your block and Ward/);
  assert.equal(b.player().ward, ward);
  // Ward still meets the hammer.
  const c = stage(TOP[1], 0, { player: { cards: { stoneSign: 4 } } });
  play(c, 'stoneSign');
  strike(c);
  assert.equal(c.previewTurn().taken, c.previewAnswers(1).strike.total - c.player().ward);
  const d = stage(TOP[1], 0, { player: { cards: { dodge: 4 } } });
  play(d, 'dodge');
  assert.equal(d.previewAnswers(1).now, 'guard');
  assert.equal(d.previewTurn().taken, 0);
  assert.ok(of(end(d), 'battleEnemyMissed')[0]);
});

test('a spell, a status or a splash is a strike; block, Ward and a dodge are a guard; drinking or drawing is neither', () => {
  const says = (card) => { const b = stage(TOP[1], 0, { player: { cards: { [card]: 4 } } }); play(b, card); return b.previewAnswers(1).now; };
  assert.deepEqual(['cinder', 'lunge', 'brace', 'stoneSign', 'dodge', 'setTheEdge'].map(says), ['strike', 'strike', 'guard', 'guard', 'guard', 'still']);
  const b = stage(TOP[1], 0, { player: { health: 100, pack: { healingPotion: 1 } } });
  assert.ok(b.act({ type: 'use', item: 'healingPotion' }).ok);
  assert.equal(b.previewAnswers(1).now, 'still');
});

test('left alone it draws breath, then brings the long blow, which nothing turns aside but block: doing nothing is lost', () => {
  const b = stage(TOP[1]);
  const { next } = b.previewAnswers(1).still;
  let r = end(b);
  assert.equal(of(r, 'battleEnemyWait')[0].name, 'drawBreath');
  assert.equal(foe(b).intent.name, 'longBlow');
  assert.equal(b.previewAnswers(1), null);
  assert.equal(b.previewIntent(1).total, next.total, 'as it was told');
  strike(b);
  assert.equal(foe(b).intent.name, 'longBlow', 'it answers nothing this turn');
  r = end(b);
  assert.equal(of(r, 'battleEnemyAttack')[0].damage, next.total);
  assert.equal(foe(b).intent.answer, 'still');
  // Nothing done, or only Guard, from the first turn: a hard wanderer falls all the same.
  for (const idle of [() => [], () => [{ type: 'guard' }]]) for (const at of [W.health, TOP[0], TOP[1]]) {
    const c = stage(at, 0, { player: { health: 40, maxHealth: 40, defense: 3 } });
    for (let i = 0; i < 40 && !c.outcome(); i++) { for (const x of idle()) c.act(x); end(c); }
    assert.equal(c.outcome(), 'defeated', `from ${at}`);
  }
});

test('played any way at all, every save of the fight loads and goes on just the same, and shown is dealt', () => {
  const cards = { slash: 2, brace: 2, rend: 1, cinder: 1, stoneSign: 1, riposte: 1, dodge: 1, longReach: 1, siphon: 1 };
  const met = new Set();
  for (let seed = 1; seed <= 24; seed++) {
    let b = createBattle({ seedNumber: seed, origin: O, player: you({ attack: 11, focus: 6, health: 900, maxHealth: 900, cards, pack: { healingPotion: 2 } }), enemies: [warden({ cracked: ASPECT_IDS.filter((_, i) => (seed >> i) & 1) })] });
    for (let n = 0; n < 900 && !b.outcome(); n++) {
      const opts = b.options().filter((a) => a.type !== 'flee');
      const a = opts[(seed * 31 + n * 17) % opts.length];
      const before = foe(b);
      met.add(before.intent.aspect ?? before.intent.answer ?? before.intent.name ?? before.intent.kind);
      const p = b.preview(a);
      const saved = restoreBattle(JSON.parse(JSON.stringify(b.serialize())), seed);
      assert.ok(saved.ok, saved.error);
      const r = b.act(a);
      const again = saved.battle.act(a);
      assert.deepEqual(again.events, r.events);
      assert.equal(p.foes[1].after, foe(b).health);
      assert.equal(p.you.health, b.player().health);
      const was = phaseOf(W, before.health, W.health);
      assert.ok(b.outcome() === 'won' ? was === 2 : phaseOf(W, foe(b).health, W.health) - was <= (r.events.filter((e) => e.type === 'battleEnemyPhase').length), 'no phase skipped');
      for (const e of r.events) assert.notEqual(describeEvent(e), undefined);
      if (!b.outcome()) { const [e] = battleText.battleEnemies(b); assert.ok(e.intentText && !/undefined|NaN/.test(`${e.label}${e.brief}${e.briefShort}`)); }
      b = saved.battle;
    }
  }
  for (const k of ['raiseWard', 'stone', 'thorn', 'iron', 'reeling', 'strike', 'guard', 'still', 'longBlow']) assert.ok(met.has(k), `${k} was met`);
});

test('the threat reading knows the warden’s phases: harder with its seals whole, finite for a strong wanderer', () => {
  const strong = { health: 60, attack: 12, defense: 4, techniques: 10 };
  const score = (cracked) => threatScore(strong, { type: 'stairWarden', health: W.health, maxHealth: W.health, attack: W.attack, cracked });
  assert.ok(Number.isFinite(score(ASPECT_IDS)) && score(ASPECT_IDS) <= score([]));
  assert.equal(threatScore({ health: 24, attack: 6, defense: 1 }, { type: 'stairWarden', health: W.health, maxHealth: W.health, attack: W.attack }) > 0.9, true);
});

test('a guardian can’t be put to sleep', () => {
  const b = fight({ player: { cards: { firstVerse: 5 } } });
  const play = b.options().find((a) => a.type === 'card');
  const r = b.act(play);
  assert.ok(r.events.some((e) => e.type === 'battleResisted' && e.status === 'lulled'));
  assert.equal(foe(b).lulled, 0);
});

// ---------------------------------------------------------------- the pass in the world

test('the pass stands at the middle of the north-east edge, in the rim wall, with a stair cut up to it', () => {
  assert.deepEqual(passHexOf(85), hex(84, -42));
  for (const seed of ['everwake', 'alder', 'brine', 'sim-9', 'shore-42']) {
    const w = createWorld(seed, WORLD.radius);
    const { at, foot, stair } = w.pass;
    assert.deepEqual(at, passHexOf(WORLD.radius), seed);
    // The middle of the north-east edge: on the edge q = R − 1, as far from one corner as from the other.
    assert.equal(at.q, WORLD.radius - 1);
    assert.equal(hexDistance(at, hex(0, 0)), WORLD.radius - 1);
    assert.ok(Math.abs(hexDistance(at, hex(WORLD.radius - 1, -(WORLD.radius - 1))) - hexDistance(at, hex(WORLD.radius - 1, 0))) <= 1, `${seed}: mid-edge`);
    assert.equal(w.tileAt(at).terrain, 'mountains');
    assert.ok(w.isRim(at) && !w.isWalkable(at), `${seed}: the pass is in the wall`);
    const poi = w.poiAt(at);
    assert.deepEqual({ type: poi.type, name: poi.name, uses: poi.uses }, { type: 'pass', name: 'The cliff stair', uses: 1 });
    assert.equal(w.pois.filter((p) => p.type === 'pass').length, 1);
    // The stair: rocky ground from beside the pass to ground the sanctuary can walk to, each step beside the last.
    assert.deepEqual(foot, stair[0]);
    assert.equal(hexDistance(foot, at), 1);
    for (let i = 0; i < stair.length; i++) {
      assert.equal(w.tileAt(stair[i]).terrain, 'rocky', `${seed}: stair ${i}`);
      if (i) assert.equal(hexDistance(stair[i], stair[i - 1]), 1);
      assert.equal(w.resourceAt(stair[i]), null);
      assert.equal(w.poiAt(stair[i]), null);
    }
    const home = new Set(floodWalkable(w.sanctuary, w.isWalkable).map((h) => `${h.q},${h.r}`));
    assert.ok(home.has(`${foot.q},${foot.r}`), `${seed}: the foot of the stair can be walked to`);
    assert.ok(!isGated(w, at), `${seed}: no tool is needed`);
    // The rim's sea never laps the stair.
    for (const h of stair.slice(0, WORLD.rimMin)) for (const n of hexNeighbors(h)) assert.notEqual(w.tileAt(n)?.terrain, 'deepWater');
    // Quiet ground: nothing lives near the pass, no other site stands by it, and a waystone waits within reach.
    for (const s of w.enemySpawns) assert.ok(hexDistance(s, at) >= GUARDIAN.clearing, `${seed}: an enemy lives ${hexDistance(s, at)} from the pass`);
    assert.ok(!w.enemySpawns.some((s) => ENEMY_TYPES[s.type].guardian), 'the guardian is its scene’s, not the map’s');
    for (const p of w.pois) if (p !== poi) assert.ok(hexDistance(p, at) >= GUARDIAN.waystoneFrom, `${seed}: ${p.type} ${hexDistance(p, at)} from the pass`);
    const stone = w.pois.filter((p) => p.type === 'waystone' && hexDistance(p, at) <= GUARDIAN.waystoneWithin);
    assert.ok(stone.length >= 1, `${seed}: a waystone by the pass`);
    assert.ok(stone.every((p) => home.has(`${p.q},${p.r}`)), `${seed}: and it can be walked to`);
  }
  assert.equal(createWorld('everwake', PASS_MIN_RADIUS - 8).pass, null, 'a map too small has none');
});

test('the pass type and its events are valid: its scene is never drawn, and only it opens a pass', () => {
  const def = POI_TYPES.pass;
  assert.equal(def.effect, 'pass');
  assert.ok(ENEMY_TYPES[def.guardian].guardian);
  const held = EVENTS.byId[def.event];
  assert.ok(held.manual && held.sites.length === 1 && held.sites[0] === 'pass');
  const climb = held.options[0].outcomes[0].effects;
  assert.deepEqual(climb.map((e) => Object.keys(e)[0]), ['battle', 'pass', 'relic', 'teach', 'chain']);
  assert.deepEqual(climb[0].battle.enemies, ['stairWarden']);
  assert.ok(RELICS[climb[2].relic].guardian);
  assert.ok(EVENTS.byId[climb[4].chain].followUp);
  assert.ok(held.options.filter((o) => o.outcomes.every((out) => out.effects.length === 0)).length >= 2, 'looking and leaving cost nothing');
  // A pass effect anywhere else, or with no fight before it, is refused.
  const bad = (change) => { const d = JSON.parse(JSON.stringify(held)); change(d); return validateEvent(d); };
  assert.ok(bad((d) => { d.sites = ['ruins']; }).some((p) => /only a pass event opens a pass/.test(p)));
  assert.ok(bad((d) => { d.options[0].outcomes[0].effects.shift(); }).some((p) => /a pass opens after a battle/.test(p)));
  assert.ok(bad((d) => { d.options[0].outcomes[0].effects[1] = { pass: 1 }; }).length);
  assert.ok(bad((d) => { d.options[1].outcomes[0].effects = [{ home: true }]; }).some(p => /open stair/.test(p)));
});

// ---------------------------------------------------------------- the scene

/**
 * A game with the player at the foot of the stair, the pass in sight. The stair's seals are broken (each of this
 * small world's keepers has fallen: systems/keepers.js), so the stair can be gone down; `sealed` leaves them whole.
 * (The seals themselves are tests/keepers.test.js.)
 */
function atThePass(seed = 'everwake', { sealed = false } = {}) {
  const world = createWorld(seed, 40);
  const game = createGame(world);
  if (!sealed) for (const k of keepersOf(game)) game.enemies.kill(k);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  game.player.position = { ...world.pass.foot };
  game.memory.observe(game.player.position, 4);
  return { world, game, turns, at: world.pass.at };
}
const roundTrip = (game) => restoreGame(JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' }))), { radius: 40 });
const climb = (turns, game, at) => turns.perform(game, { type: 'interact', at });
const choose = (turns, game, option) => turns.perform(game, { type: 'eventChoose', option });

test('the pass is known from the first day: pinned on the map with its hint, and written in the journal', () => {
  const world = createWorld('everwake', 40);
  const game = createGame(world);
  const at = world.pass.at;
  assert.ok(game.memory.isSighted(at) && !game.memory.isKnown(at));
  const told = game.log.find((e) => e.type === 'discovered' && e.poi === 'pass');
  assert.ok(told.known && told.sighted);
  assert.match(describeEvent(told), /^The old road ends at The cliff stair \(pass\) · \d+ hexes north-east · Three seals over a door cut into the cliff\.$/);
  assert.match(poiText.journalText(game.journal.entries.find((e) => e.poi === 'pass')), /^Known from the first day: The cliff stair \(pass\)/);
  const s = poiState(game, at);
  assert.equal(s.held, true);
  assert.equal(poiText.describePoi(s), 'The cliff stair (pass) · held · Three seals over a door cut into the cliff.');
  assert.deepEqual(siteModel(s), { key: 'gate:stair:sealed:thorn:iron', lit: 1, dim: false, centred: true, face: world.pass.foot });
  // It can't be used from afar, and the save keeps the pin.
  assert.equal(checkInteract(game, at).reason, 'unexplored');
  const back = roundTrip(game);
  assert.ok(back.ok, back.error);
  assert.ok(back.game.memory.isSighted(at));
});

test('looking at the warden and going back down spend nothing: the scene can be opened again', () => {
  const { game, turns, at } = atThePass();
  const r = climb(turns, game, at);
  assert.ok(r.ok, r.reason);
  const opened = r.events.find((e) => e.type === 'interacted');
  assert.equal(opened.held, true);
  assert.equal(describeEvent(opened), 'The cliff stair (pass): The cliff stair');
  assert.equal(sceneEvent(game).id, 'stairWarden');
  // A save taken with the scene up loads, though the site is not spent.
  const saved = roundTrip(game);
  assert.ok(saved.ok, saved.error);
  const watched = choose(turns, game, 1);
  // It hints at all three of the warden's phases: the ward, the marks of the seals, and the watch that answers you.
  assert.match(watched.events[0].text, /the hammer stays where it is[^]*stone, thorn and iron[^]*Whatever you did last, it was that it answered/);
  assert.equal(game.scene, null);
  assert.equal(game.changes.poiUsesTaken(at), 0);
  const { explored } = game.expedition.tally;
  const back = climb(turns, game, at);
  assert.ok(back.ok, 'again');
  assert.ok(!opened.again && back.events.find((e) => e.type === 'interacted').again, 'but a second look is not exploring it again');
  assert.equal(game.expedition.tally.explored, explored);
  assert.ok(choose(turns, game, 2).ok);
  assert.equal(game.scene, null);
  assert.equal(poiState(game, at).held, true);
  assert.ok(!isPassOpen(game));
});

test('fleeing the warden leaves the pass held and the warden whole: it is not left on the map', () => {
  const { game, turns, at } = atThePass();
  climb(turns, game, at);
  const started = choose(turns, game, 0);
  assert.ok(started.events.some((e) => e.type === 'battleStarted'));
  const inFight = game.enemies.list.find((e) => e.type === 'stairWarden');
  assert.equal(inFight.maxHealth, ENEMY_TYPES.stairWarden.health);
  assert.ok(!inFight.elite);
  const startHealth = game.battle.enemies()[0].health;
  // Wound it, then flee.
  assert.ok(turns.perform(game, { type: 'battleBasic', kind: 'attack', target: inFight.id }).ok);
  const fled = fleeBattle(turns, game);
  assert.ok(fled.events.some((e) => e.type === 'eventAbandoned'));
  assert.equal(game.scene, null);
  assert.ok(!game.enemies.list.some((e) => e.type === 'stairWarden'), 'gone from the map');
  assert.equal(poiState(game, at).held, true);
  assert.ok(!carriesRelic(game, 'wardensSeal'));
  // Next time it is whole again.
  climb(turns, game, at);
  choose(turns, game, 0);
  assert.equal(game.battle.enemies()[0].health, startHealth);
  const back = roundTrip(game);
  assert.ok(back.ok, back.error);
});

test('falling to the warden ends the expedition; the pass is still held', () => {
  const { game, turns, at } = atThePass();
  climb(turns, game, at);
  choose(turns, game, 0);
  const lost = loseBattle(turns, game);
  assert.ok(lost.events.some((e) => e.type === 'defeated'));
  assert.notEqual(game.expedition.status, 'active');
  assert.ok(!game.enemies.list.some((e) => e.type === 'stairWarden'));
  assert.equal(poiState(game, at).held, true);
});

test('beating the warden opens the pass for good: its relic, a technique, the open stair, and the journal', () => {
  const { game, turns, at } = atThePass();
  assert.ok(!relicsNotCarried(game).includes('wardensSeal'), 'no pick offers its relic while the pass is held');
  climb(turns, game, at);
  choose(turns, game, 0);
  const won = winBattle(turns, game, { spoils: 'leave' });
  assert.ok(won.events.some((e) => e.type === 'battleWon'));
  // The spoils first: a technique of the guardian's rarity or better, then the rest of the scene.
  const offered = won.events.find((e) => e.type === 'spoilsOffered');
  assert.equal(offered.reward, GUARDIAN.reward);
  assert.equal(game.changes.poiUsesTaken(at), 0, 'not open until the pick is answered');
  const mid = roundTrip(game);
  assert.ok(mid.ok, mid.error);
  const picked = turns.perform(game, { type: 'eventPick', choice: null });
  assert.ok(picked.ok, picked.reason);
  const opened = picked.events.find((e) => e.type === 'passOpened');
  assert.deepEqual(opened, { type: 'passOpened', at, poi: 'pass', name: 'The cliff stair', guardian: 'stairWarden' });
  // …and the quest to defeat the Stair-warden is done.
  assert.ok(picked.events.some((e) => e.type === 'questDone' && e.quest === 'warden') && game.progress.quests.includes('warden'));
  assert.match(describeEvent(opened), /is open: its warden has fallen/);
  assert.ok(picked.events.some((e) => e.type === 'relicFound' && e.relic === 'wardensSeal'));
  assert.ok(carriesRelic(game, 'wardensSeal'));
  assert.ok(isPassOpen(game));
  // The rewards come before the choice of descending or going home.
  assert.equal(sceneEvent(game).id, 'stairOpen');
  assert.deepEqual(sceneEvent(game).options.slice(0, 2).map(o => o.label), ['Descend the staircase', 'Return to the sanctuary']);
  const there = roundTrip(game);
  assert.ok(there.ok, there.error);
  const home = choose(turns, there.game, 1);
  assert.equal(home.ended.outcome, 'returned');
  assert.deepEqual(there.game.player.position, there.game.world.sanctuary);
  assert.ok(roundTrip(there.game).ok);
  assert.ok(choose(turns, game, 0).ok);
  assert.equal(sceneEvent(game).id, 'stairDescent');
  const before = game.clock.turn;
  for (let i = 1; i <= 4; i++) {
    assert.ok(turns.perform(game, { type: 'stairStep' }).ok);
    const saved = roundTrip(game);
    assert.ok(saved.ok, saved.error);
    assert.equal(saved.game.scene.landing, i);
  }
  assert.equal(game.clock.turn, before);
  assert.equal(turns.perform(game, { type: 'stairStep' }).ok, false);
  assert.ok(choose(turns, game, 0).ok);
  assert.equal(game.scene, null);
  // Open for good.
  const s = poiState(game, at);
  assert.equal(s.held, false);
  assert.equal(poiText.describePoi(s), 'The cliff stair (pass) · open · The steps wind down to the Drowned Reach.');
  assert.deepEqual(siteModel(s), { key: 'gate:stair:open:stone:thorn:iron', lit: 0, dim: false, centred: true, face: game.world.pass.foot });
  assert.ok(checkInteract(game, at).ok);
  assert.match(poiText.journalText(game.journal.entries.find((e) => e.type === 'passOpened')), /^Opened The cliff stair \(pass\): its warden has fallen$/);
  const after = roundTrip(game);
  assert.ok(after.ok, after.error);
  assert.ok(isPassOpen(after.game));
  assert.ok(climb(turns, after.game, at).ok);
  assert.equal(sceneEvent(after.game).id, 'stairDescent');
  assert.equal(choose(turns, after.game, 1).ended.outcome, 'returned');
});

test('a carried pass unlock with no recorded scene admits the wanderer and saves the walk', () => {
  const { game, turns, at } = atThePass();
  assert.equal(turns.perform(game, { type: 'stairStep' }).ok, false);
  game.changes.resetPoi(at);
  game.changes.recordPoiUse(at, 1);
  const explored = game.expedition.tally.explored;
  assert.ok(climb(turns, game, at).ok);
  assert.equal(game.expedition.tally.explored, explored);
  assert.equal(sceneEvent(game).id, 'stairDescent');
  const saved = roundTrip(game);
  assert.ok(saved.ok, saved.error);
  game.scene.landing = 9;
  assert.equal(roundTrip(game).ok, false);
});

test('the Warden’s Seal starts each fight with Ward 8, and picks can offer it once the pass is open', () => {
  assert.deepEqual(RELICS.wardensSeal.rules, { startWard: 8, startWake: 10 });
  const b = fight({ rules: { ...NO_RULES, halfHeal: [], startWard: 8 } });
  assert.equal(b.player().ward, 8);
  assert.equal(fight().player().ward, 0);
  const { game, turns, at } = atThePass();
  climb(turns, game, at);
  choose(turns, game, 0);
  winBattle(turns, game);
  assert.ok(isPassOpen(game));
  // Lost with the pack on a defeat, it can be found again.
  game.player.relics = [];
  assert.ok(relicsNotCarried(game).includes('wardensSeal'));
});

test('a tapped enemy says what it will do and how it fights; a keeper leaves its long story out', () => {
  const row = (type) => ({ type, name: ENEMY_TYPES[type].name, intentText: 'will strike · your block meets it' });
  assert.equal(battleText.inspectEnemy(row('wolf')), `Wolf will strike\nYour block meets it\n${ENEMY_TYPES.wolf.behaviour}`);
  assert.equal(battleText.inspectEnemy(row('ironKeeper')), 'Iron-keeper will strike\nYour block meets it');
});
