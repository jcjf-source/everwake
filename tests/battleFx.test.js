/**
 * How a battle action looks and sounds (ui/battleFx.js), what a card and the
 * Attack button say they would do to the selected enemy (ui/battleText.js),
 * and the sound synth's contract (audio/sfx.js).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { createBattle, restoreBattle, NO_RULES } from '../src/systems/battle.js';
import { battleFx, effectsAt, marksAt, openingSounds, ribbonsOf, sizeOf, soundsOf, visualsAt, FX, HEAVY } from '../src/ui/battleFx.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { BATTLE_CARDS, BAR } from '../src/data/battleCards.js';
import {
  actionOf, battleAttackButton, battleBasicButtons, battleEnemies, battleGlow, battleGuardButton, battleWeapon, battleSkillButton, battleHandButtons, battleKeepButton, battlePlays, battleThreat,
  describeBattleEvent, describeBattleStatus, describeHint, keepDue, keepToggled, shownOf, sumLine, whyNot,
} from '../src/ui/battleText.js';
import { hintsFor, HINTS } from '../src/ui/hintText.js';
import { createSfx, SOUND_NAMES } from '../src/audio/sfx.js';

const O = hex(3, 3);
function battle(hand, enemies = [{ id: 1, type: 'wolf', home: hex(5, 3) }], player = {}) {
  const cards = {};
  for (const c of hand.filter((x) => typeof x === 'string')) cards[c] = (cards[c] ?? 0) + 1;
  const b = createBattle({ seedNumber: 7, origin: O, enemies, rules: { ...NO_RULES, halfHeal: [] }, player: { health: 24, maxHealth: 24, attack: 4, defense: 1, cards, pack: {}, ...player } });
  const data = b.serialize();
  data.hand = hand.slice();
  data.draw = [];
  data.discard = [];
  const r = restoreBattle(data, 7);
  assert.ok(r.ok, r.error);
  return r.battle;
}
const floats = (fx) => fx.items.filter((x) => x.kind === 'float').map((x) => [x.who, x.text, x.tone, x.at]);
const names = (fx) => soundsOf(fx).map((s) => s.name);

test('a Hushed Skeleton explains doubled noise once per fight, even across turns and a reload', () => {
  const skeleton = { id: 1, type: 'skeleton', home: hex(5, 3), affixes: ['hushed'] };
  const start = () => battle(['spark', 'spark', 'spark', 'spark'], [skeleton]);
  const play = (b, first) => {
    const { events } = b.act({ type: 'card', index: 0, target: 1 });
    const labels = floats(battleFx(events)).map(([, text]) => text);
    assert.deepEqual(labels, first ? ['−4', 'Hushed: twice as loud'] : ['−4']);
    assert.equal(events.map(describeBattleEvent).filter((s) => /hushed/i.test(s)).length, first ? 1 : 0);
    assert.ok(battleEnemies(b)[0].tags.includes('Loud ×2'));
  };
  const b = start();
  assert.equal(battleEnemies(b)[0].label.match(/Hushed/g).length, 1);
  play(b, true);
  play(b, false);
  b.act({ type: 'endTurn' });
  const resumed = restoreBattle(b.serialize(), 7);
  assert.ok(resumed.ok, resumed.error);
  play(resumed.battle, false);
  assert.equal(resumed.battle.noise(), 6 * BATTLE_CARDS.spark.loud);
  play(start(), true);
});

test('a normal loud card still shows its cue and a champion names both affixes', () => {
  const b = battle(['spark']);
  const { events } = b.act({ type: 'card', index: 0, target: 1 });
  assert.ok(floats(battleFx(events)).some(([, text]) => text === 'Loud'));
  const champion = battle(['spark'], [{ id: 1, type: 'skeleton', home: hex(5, 3), affixes: ['hushed', 'warded'] }]);
  assert.match(battleEnemies(champion)[0].label, /Champion Skeleton.*Hushed:.*Warded:/);
});

test('a flurry lands blow by blow, a blow looks its size, and a foe falls after the last of them', () => {
  const strike = (damage) => ({ type: 'battleStrike', id: 1, damage, blocked: 0 });
  const fx = battleFx([strike(3), strike(3), strike(12), { type: 'battleEnemyDown', id: 1 }]);
  const hits = fx.items.filter((x) => x.kind === 'float');
  assert.deepEqual(hits.map((x) => x.at - fx.pause), [0, FX.flurry, 2 * FX.flurry]);
  assert.ok(hits[2].size > hits[0].size && sizeOf(1000) === 1);
  assert.equal(fx.items.filter((x) => x.kind === 'lunge').length, 1, 'one swing');
  assert.ok(fx.items.find((x) => x.kind === 'fall').at > 2 * FX.flurry + fx.pause);
});

test('the edges redden with a blow that reaches you, and the next turn’s marks wait for this one’s blows', () => {
  const fx = battleFx([{ type: 'battleEnemyAttack', id: 1, damage: 12, name: 'bite' }, { type: 'battleTurn' }]);
  const at = fx.items.find((x) => x.kind === 'hurt').at;
  assert.ok(effectsAt(fx, at).hurt > 0.5 && effectsAt(fx, at + FX.hurt).hurt === 0);
  assert.equal(effectsAt(battleFx([{ type: 'battleEnemyAttack', id: 1, damage: 0, name: 'bite' }]), at).hurt, 0, 'blocked: none');
  const yours = ribbonsOf(fx).find((r) => r.side === 'player').at;
  assert.deepEqual([marksAt(fx, at), marksAt(fx, yours), marksAt(fx, yours + FX.flash)], [0, 0, 1]);
  assert.equal(marksAt(battleFx([{ type: 'battleBlock', block: 5 }]), 0), 1, 'your own cards hide nothing');
});

test('your own blow: a flash, a hit pause, then its number; a status follows it', () => {
  const b = battle(['rend']);
  const fx = battleFx(b.act({ type: 'card', index: 0, target: 1 }).events);
  assert.equal(fx.pause, FX.pause, 'a blow that drew blood holds for a moment');
  assert.deepEqual(fx.items.find((x) => x.kind === 'flash'), { at: 0, kind: 'flash', who: 1 });
  assert.deepEqual(floats(fx), [[1, '−3', 'damage', FX.pause], [1, 'Bleed 3', 'status', FX.pause]]);
  assert.deepEqual(names(fx), ['strike', 'status']);
  assert.equal(fx.duration, FX.pause + FX.float);
  // A heavy blow holds longer and sounds heavier.
  const big = battleFx(battle(['finisher']).act({ type: 'card', index: 0, target: 1 }).events);
  assert.ok(big.items.some((x) => x.kind === 'float' && Number(x.text.slice(1)) >= HEAVY));
  assert.deepEqual([big.pause, names(big)[0]], [FX.heavyPause, 'heavy']);
});

test('a card that doesn\'t strike has no hit pause, and each kind of card has its own sound', () => {
  const b = battle(['brace', 'dodge', 'surge', 'steadyBreath', 'slash'], undefined, { health: 20 });
  let fx = battleFx(b.act({ type: 'card', index: 0 }).events);
  assert.deepEqual([fx.pause, floats(fx), names(fx)], [0, [['player', '+5 block', 'block', 0]], ['block']]);
  fx = battleFx(b.act({ type: 'card', index: 0 }).events);
  assert.deepEqual([floats(fx)[0][1], names(fx)], ['Dodge', ['dodge']]);
  fx = battleFx(b.act({ type: 'card', index: 0 }).events);
  assert.deepEqual([floats(fx)[0][1], names(fx)], ['+2 energy', ['energy']]);
  const sounds = new Set(['strike', 'block', 'dodge', 'energy', 'heal', 'status', 'draw']);
  for (const s of sounds) assert.ok(SOUND_NAMES.includes(s), s);
  // Every sound the timeline can name is one the synth can play.
  const all = battleFx([
    { type: 'battleStrike', id: 1, damage: 0, blocked: 3 }, { type: 'battleBleed', player: true, damage: 2 }, { type: 'battleHeal', healed: 2 },
    { type: 'battleDraw', drawn: 1 }, { type: 'battleCardSpent' }, { type: 'battleEnemyAttack', id: 1, damage: 9, blocked: 0 },
    { type: 'battleEnemyAttack', id: 1, damage: 0, blocked: 4 }, { type: 'battleEnemyRoar', id: 1, rage: 2 }, { type: 'battleEnemyDown', id: 1 },
    { type: 'battleArrived' }, { type: 'battleTurn' }, { type: 'battleWon' }, { type: 'battleDefeated' }, { type: 'battleFled' },
  ]);
  for (const n of names(all)) assert.ok(SOUND_NAMES.includes(n), n);
});

test('the enemies\' turn is spread out: each act a beat after the last, on whoever it lands', () => {
  const b = battle([], [{ id: 1, type: 'wolf', home: hex(5, 3) }, { id: 2, type: 'wolf', home: hex(6, 3) }]);
  const r = b.act({ type: 'endTurn' });
  const fx = battleFx(r.events);
  const hits = floats(fx).filter(([who, , tone]) => who === 'player' && tone === 'damage');
  assert.equal(hits.length, 2);
  assert.equal(hits[1][3] - hits[0][3], FX.step, 'a beat apart');
  assert.equal(hits[0][3], FX.step / 2, 'the first a half-beat after you end the turn');
  assert.deepEqual(names(fx), ['hurt', 'hurt', 'turn']);
  assert.equal(fx.pause, 0, 'no hit pause: you struck nothing');
  // What is showing at a moment: floats with how far along they are, and which of several on one figure.
  const mid = visualsAt(fx, hits[1][3] + 10);
  assert.deepEqual(mid.floats.map((f) => [f.who, f.n]), [['player', 0], ['player', 1]]);
  assert.ok(mid.floats[0].p > mid.floats[1].p && mid.floats[1].p > 0);
  assert.equal(mid.flashes.length, 1);
  assert.deepEqual(visualsAt(fx, fx.duration + 1), { floats: [], flashes: [] });
  // A blow soaked up entirely says so, and a dodge says Miss.
  const g = battle(['brace', 'brace', 'dodge']);
  g.act({ type: 'card', index: 0 });
  g.act({ type: 'card', index: 0 });
  assert.equal(floats(battleFx(g.act({ type: 'endTurn' }).events))[0][1], 'Blocked');
  const d = battle(['dodge']);
  d.act({ type: 'card', index: 0 });
  assert.equal(floats(battleFx(d.act({ type: 'endTurn' }).events))[0][1], 'Miss');
});

test('the bar: Guard says the block it gives and what would then get through; used, both buttons say so', () => {
  const b = battle(['slash', 'brace']);
  const coming = b.preview({ type: 'endTurn' }).coming.total;
  const g = battleGuardButton(b);
  assert.deepEqual([g.verb, g.enabled, g.why, g.used, g.block], ['Guard', true, '', false, BAR.guard.block]);
  assert.ok(coming > 0, 'the wolf shows a blow');
  assert.equal(g.label, `Guard: +${BAR.guard.block} block, ${Math.max(0, coming - BAR.guard.block)} would then get through, free, +1 Glow`);
  assert.equal(g.glow, 1, 'and the Glow it gives');
  // Shown, the plate under you says what would still be coming.
  assert.equal(battleThreat(b, shownOf(b, { kind: 'guard' })).after, Math.max(0, coming - BAR.guard.block));
  assert.deepEqual(actionOf(b, { kind: 'guard' }, 1), { type: 'guard' }, 'Guard is aimed at nobody');
  assert.match(describeBattleStatus(b), /Cards 0\/2 · Punch or Guard ready/);
  // Its line in the log is "Guard", never a card's name or "Strike".
  const said = b.act({ type: 'guard' }).events.map(describeBattleEvent);
  assert.equal(said[0], `Guard: ${BAR.guard.block} block (${BAR.guard.block} now)`);
  const after = [battleGuardButton(b), battleAttackButton(b, 1, 'Chop')];
  assert.deepEqual(after.map((x) => [x.enabled, x.used, x.why]), [[false, true, 'used this turn'], [false, true, 'used this turn']]);
  assert.match(describeBattleStatus(b), /Guard used/);
  assert.match(describeHint(b, null), /^Guard used\. Up to 2 cards with your 3 energy\./);
  // And the Attack's is the weapon's verb.
  const c = battle(['slash'], undefined, { weapon: 'hatchet' });
  assert.match(describeBattleEvent(c.act({ type: 'attack', target: 1 }).events[0]), /^Chop: the wolf takes /);
});

test('two cards a turn: the pips count them, a third says why not, a quick card is flagged and never counts', () => {
  const b = battle(['slash', 'slash', 'stab', 'brace'], undefined, { energy: 3 });
  assert.deepEqual([battlePlays(b).played, battlePlays(b).limit, battlePlays(b).label], [0, 2, 'Cards: 0 of 2 played']);
  assert.deepEqual(battleHandButtons(b, 1).map((c) => c.flag), ['', '', 'Quick', '']);
  assert.match(battleHandButtons(b, 1)[2].label, /\(doesn’t count towards your cards this turn\)$/);
  assert.equal(keepDue(b), false);
  b.act({ type: 'card', index: 2, target: 1 }); // Stab: quick
  assert.equal(battlePlays(b).played, 0);
  b.act({ type: 'card', index: 0, target: 1 });
  b.act({ type: 'card', index: 0, target: 1 });
  const p = battlePlays(b);
  assert.deepEqual([p.played, p.label], [2, 'Cards: 2 of 2 played']);
  assert.match(p.note, /^Up to 2 cards a turn: 2 played\. Quick cards, pouch cards and items don’t count\.$/);
  const [brace] = battleHandButtons(b, 1);
  assert.deepEqual([brace.enabled, brace.why], [false, 'the turn’s cards are played']);
  assert.match(brace.label, /\(the turn’s cards are played\)$/);
  assert.match(describeHint(b, null), /2 of 2 cards played\. Then End turn, keeping one card if you like\./);
  // The first card skips a play, but still costs energy.
  const high = createBattle({ seedNumber: 7, origin: hex(4, 3), enemies: [{ id: 1, type: 'wolf', home: hex(5, 3) }], rules: { ...NO_RULES, halfHeal: [], firstQuick: 1 }, player: { health: 24, maxHealth: 24, attack: 4, defense: 1, cards: { slash: 5 }, pack: {} } });
  assert.deepEqual([battlePlays(high).free, battlePlays(high).label], [1, 'Cards: 0 of 2 played, 1 extra play left this fight']);
  assert.match(battlePlays(high).note, /Energy costs stay the same/);
  assert.match(describeBattleStatus(high), /Cards 0\/2, 1 extra play left this fight/);
  assert.match(describeHint(high, null), /Up to 3 cards with your 3 energy/);
  assert.ok(battleHandButtons(high, 1).every((c) => c.flag === 'Uncounted'));
  high.act({ type: 'card', index: 0, target: 1 });
  assert.match(describeHint(high, null), /Up to 2 cards with your 2 energy/);
  assert.doesNotMatch(describeBattleStatus(high), /extra play/);
  assert.equal(battlePlays(high).free, 0);
});

test('keep: once the turn’s cards are played a tap marks a card, End turn names it, and it is the action’s keep', () => {
  const b = battle(['slash', 'slash', 'brace', 'riposte']);
  assert.deepEqual([battleKeepButton(b).enabled, battleKeepButton(b).armed, keepDue(b)], [true, false, false]);
  assert.equal(battleKeepButton(b, { on: true }).armed, true, 'Keep pressed');
  b.act({ type: 'card', index: 0, target: 1 });
  const played = b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(keepDue(b), true, 'two cards played: keeping is on by itself');
  // The one-time hint comes with the second card.
  assert.deepEqual(hintsFor(played.events, b).map((h) => h.key), ['keep']);
  assert.match(HINTS.fight.text, /^Each turn: Attack, Guard or your weapon’s skill, once; up to two cards; then End turn\./);
  // The hand is now Brace and Riposte (Retain): Riposte stays anyway, so it can't be kept.
  assert.deepEqual(keepToggled(b, [], 1), { kept: [], why: 'it stays in hand anyway (Retain)' });
  const { kept } = keepToggled(b, [], 0);
  assert.deepEqual(kept, [0]);
  assert.deepEqual(keepToggled(b, kept, 0), { kept: [], why: '' }, 'tapped again, it is let go');
  const hand = battleHandButtons(b, 1, kept);
  assert.deepEqual(hand.map((c) => [c.title, c.kept, c.flag]), [['Brace', true, 'Kept'], ['Riposte', false, '']]);
  assert.match(hand[0].label, /\(kept for next turn\)/);
  const end = battleBasicButtons(b, null, kept).find((x) => x.kind === 'endTurn');
  assert.equal(end.text, 'End turn · keep Brace · +1 Glow');
  assert.match(end.label, /^End turn, keeping Brace: /);
  assert.match(battleKeepButton(b, { on: true, kept }).label, /^Keep \(keeping Brace\): /);
  const action = actionOf(b, { kind: 'endTurn', keep: kept });
  assert.deepEqual(action, { type: 'endTurn', keep: [0] });
  assert.deepEqual(actionOf(b, { kind: 'endTurn', keep: [] }), { type: 'endTurn' });
  const r = b.act(action);
  assert.ok(r.events.map(describeBattleEvent).includes('You kept Brace'));
  assert.deepEqual(b.handCards().slice(0, 2).map((c) => c.name), ['Brace', 'Riposte'], 'the kept card and the Retain card open the new hand');
  // With nothing but Retain cards in hand there is nothing to keep.
  const only = battle(['riposte']);
  assert.deepEqual([battleKeepButton(only).enabled, battleKeepButton(only).why], [false, 'no card to keep']);
});

test('a card and the Attack button say what they would do to the selected enemy, and how it adds up', () => {
  const b = battle(['slash', 'brace', 'finisher'], [{ id: 1, type: 'wolf', home: hex(5, 3) }, { id: 2, type: 'wolf', home: hex(6, 3), health: 3 }]);
  const armour = ENEMY_TYPES.wolf.defense;
  const slash = 4 + BATTLE_CARDS.slash.attack.bonus - armour;
  // The first enemy standing is the selected one until another is named.
  assert.deepEqual(battleHandButtons(b).map((c) => c.numbers), battleHandButtons(b, 1).map((c) => c.numbers));
  assert.deepEqual(battleHandButtons(b, 1)[0].numbers, { damage: slash });
  assert.deepEqual(battleHandButtons(b, 2)[0].numbers, { damage: 3, lethal: true }, 'never more than it has left; a kill is marked');
  assert.deepEqual(battleHandButtons(b, 1)[1].numbers, { block: BATTLE_CARDS.brace.block });
  // The Attack button: the plain strike, named by the weapon, with its terms under the number.
  const strike = 4 + BAR.attack.bonus - armour;
  const a = battleAttackButton(b, 1, 'Chop');
  assert.deepEqual([a.verb, a.cost, a.enabled, a.why, a.damage, a.lethal], ['Chop', 0, true, '', strike, false]);
  assert.equal(a.sum, `${4 + BAR.attack.bonus} − ${armour} armour`);
  assert.equal(a.label, `Chop: ${strike} damage to Wolf 1 (${a.sum}), free, +1 Glow`);
  assert.deepEqual(actionOf(b, { kind: 'attack' }, 2), { type: 'attack', target: 2 });
  assert.deepEqual(actionOf(b, { kind: 'card', index: 1 }, 2), { type: 'card', index: 1 }, 'a card that needs no enemy is given none');
  // Used this turn it is still shown, and says so; it is free, so no energy is no bar to it.
  const data = b.serialize();
  data.player.energy = 0;
  assert.equal(battleAttackButton(restoreBattle(data, 7).battle, 1, 'Chop').enabled, true);
  data.player.attacked = true;
  const broke = restoreBattle(data, 7).battle;
  const no = battleAttackButton(broke, 1, 'Chop');
  assert.deepEqual([no.enabled, no.why, no.damage], [false, 'used this turn', strike]);
  assert.match(no.label, /\(used this turn\)$/);
  const cards = battleHandButtons(broke, 1);
  assert.deepEqual(cards.map((c) => [c.enabled, c.why]), [[false, 'needs 1 energy'], [false, 'needs 1 energy'], [false, `needs ${BATTLE_CARDS.finisher.cost} energy`]]);
  assert.deepEqual(cards[0].numbers, { damage: slash }, 'a card you can’t pay for still shows its number');
  assert.equal(whyNot('noFlee'), 'your Weeping Stone won’t let you');
  // A status the card would give is on its face; with nobody standing, its own numbers before armour.
  assert.deepEqual(battleHandButtons(battle(['rend']), 1)[0].numbers, { damage: 4 + (BATTLE_CARDS.rend.attack.bonus ?? 0) - armour, status: { bleed: BATTLE_CARDS.rend.bleed } });
  // Each card says what kind it is, for its frame.
  // (A pouch card is never in the hand: it is played from the belt.)
  const c = battle(['slash', 'rend'], undefined, { pouch: [{ id: 'whirlwind', charges: 2 }] });
  assert.deepEqual(battleHandButtons(c, null).map((x) => x.kind), ['gear', 'technique']);
});

test('the sound synth: silent when sound is off or the name is unknown, and it schedules what it is given', () => {
  // A stand-in audio context that records what is started.
  const started = [];
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} });
  const node = () => ({ connect(to) { return to; }, gain: param(), frequency: param(), Q: param(), type: '', buffer: null, start(t) { started.push(t); }, stop() {} });
  const context = {
    currentTime: 2, sampleRate: 8000, state: 'running', destination: {},
    createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node,
    createBuffer: (_c, n) => ({ getChannelData: () => new Float32Array(n) }),
  };
  let on = false;
  const sfx = createSfx({ isOn: () => on, context });
  assert.equal(sfx.play('strike'), false, 'off: nothing');
  assert.equal(started.length, 0);
  on = true;
  assert.equal(sfx.play('nonsense'), false);
  assert.equal(sfx.play('strike', 250), true);
  assert.ok(started.length >= 2 && started.every((t) => Math.abs(t - 2.255) < 1e-6), 'scheduled a quarter of a second on');
  for (const name of SOUND_NAMES) assert.equal(sfx.play(name), true, name);
  const before = started.length;
  sfx.playAll([{ at: 0, name: 'block' }, { at: 100, name: 'hurt' }]);
  assert.ok(started.length > before);
});

/** A line of sumLine worked out: its words dropped, its signs read. */
const worked = (line) => Function(`return ${line.replace(/at least /g, '').replace(/[a-z]+( [a-z]+)?/g, '').replace(/−/g, '-').replace(/×/g, '*')}`)();

test('the line under a number adds up to it: armour, block, thick hide, scatter, brittle, exposed, off balance, the floor', () => {
  const on = (b, source = { kind: 'card', index: 0 }) => shownOf(b, source, 1).foes[1];
  const still = { intent: { kind: 'attack' } };
  const withFoe = (hand, over, player) => {
    const b = battle(hand, undefined, player);
    const data = b.serialize();
    Object.assign(data.enemies[0], over);
    return restoreBattle(data, 7).battle;
  };
  const of = (type, hand, player) => battle(hand, [{ id: 1, type, home: hex(5, 3) }], player);
  const cases = {
    plain: on(withFoe(['slash'], still)),
    block: on(withFoe(['slash'], { ...still, block: 3 })),
    hide: on(of('boar', ['slash'])),
    brittle: on(of('skeleton', ['slash'], { attack: 14 })),
    exposed: on(withFoe(['flurry'], { ...still, exposed: 2 })),
    open: on(withFoe(['slash'], { intent: { ...ENEMY_TYPES.wolf.pattern[2] }, exposed: 1 })),
    floor: on(of('skeleton', ['slash'], { attack: 0 }), { kind: 'attack' }),
    over: on(withFoe(['slash'], { ...still, health: 2 })),
  };
  const crows = of('crows', ['slash', 'slash']);
  assert.ok(crows.act({ type: 'card', index: 0, target: 1 }).ok);
  cases.scatter = on(crows);
  for (const [name, foe] of Object.entries(cases)) {
    const line = sumLine(foe);
    assert.ok(line, `${name}: a line`);
    assert.equal(worked(line), foe.damage, `${name}: "${line}" comes to ${foe.damage}`);
  }
  const armour = ENEMY_TYPES.wolf.defense;
  const SLASH = 4 + BATTLE_CARDS.slash.attack.bonus;
  assert.equal(sumLine(cases.plain), `${SLASH} − ${armour} armour`);
  assert.equal(sumLine(cases.block), `${SLASH} − ${armour} armour − 3 block`);
  assert.match(sumLine(cases.hide), / hide$/);
  assert.match(sumLine(cases.scatter), / scattered/);
  assert.match(sumLine(cases.brittle), / brittle$/);
  assert.match(sumLine(cases.exposed), /^\(\d+ − \d+ armour\) × \d+ \+ \d+ exposed$/);
  assert.match(sumLine(cases.open), / exposed \+ \d+ off balance$/);
  assert.match(sumLine(cases.floor), /^at least 1/);
  assert.match(sumLine(cases.over), / spare$/);
  // Nothing taken off and nothing added: the number says it all. Nothing struck: no line.
  assert.equal(sumLine({ damage: 5, sum: { power: 5, armour: 0, each: 5, hits: 1, blocked: 0 } }), '');
  assert.equal(sumLine({ damage: 0, sum: null }), '');
  // What a Twin Fang's second strike or a burst adds is said after the first strike's terms.
  assert.equal(sumLine({ damage: 9, sum: { power: 6, armour: 1, each: 5, hits: 1, blocked: 0 } }), '6 − 1 armour + 4 more');
});

test('under your figure: what is coming, and what would still be once what is shown is done', () => {
  // Two wolves, both about to bite, the first nearly down.
  const two = [{ id: 1, type: 'wolf', home: hex(5, 3) }, { id: 2, type: 'wolf', home: hex(6, 3) }];
  const data = battle(['brace', 'slash'], two).serialize();
  for (const e of data.enemies) e.intent = { kind: 'attack' };
  data.enemies[0].health = 3;
  const b = restoreBattle(data, 7).battle;
  const now = battleThreat(b);
  const end = b.preview({ type: 'endTurn' }).coming;
  const coming = end.total;
  assert.ok(end.by[1] > 0);
  assert.deepEqual([now.taken, now.after, now.recoil, now.state, now.text], [coming, null, 0, 'hurt', `${coming} coming`]);
  // Brace shown: block is spent in the order they act.
  const braced = battleThreat(b, shownOf(b, { kind: 'card', index: 0 }, 1));
  assert.equal(braced.after, b.preview({ type: 'card', index: 0 }).coming.total);
  assert.ok(braced.after < coming);
  assert.equal(braced.text, `${coming} coming → ${braced.after}`);
  // Felling the one about to bite takes its blow away too.
  const felled = battleThreat(b, shownOf(b, { kind: 'card', index: 1 }, 1));
  assert.equal(felled.after, coming - end.by[1]);
  assert.equal(felled.text, `${coming} coming → ${felled.after}`);
  assert.equal(battleThreat(b, shownOf(b, { kind: 'endTurn' })).after, null, 'End turn shown changes nothing');
  // Against a parry, what the answer would cost is said.
  const parry = battle(['slash'], [{ id: 1, type: 'skeleton', home: hex(5, 3) }]);
  assert.equal(parry.enemies()[0].intent.kind, 'counter');
  const back = battleThreat(parry, shownOf(parry, { kind: 'card', index: 0 }, 1));
  assert.ok(back.recoil > 0);
  assert.ok(back.text.endsWith(`↩ −${back.recoil}`), back.text);
});

test('under your figure: a turn that would kill is told in full, and lethal wins whatever kills', () => {
  // Two wolves about to bite, and less health than their blows: the blows are not stopped at your health.
  const two = [{ id: 1, type: 'wolf', home: hex(5, 3) }, { id: 2, type: 'wolf', home: hex(6, 3) }];
  const data = battle(['brace', 'slash'], two).serialize();
  for (const e of data.enemies) e.intent = { kind: 'attack' };
  data.player.health = 2;
  const b = restoreBattle(data, 7).battle;
  const full = b.previewTurn().taken;
  assert.ok(full > 2 && b.preview({ type: 'endTurn' }).coming.total <= 2);
  const now = battleThreat(b);
  assert.deepEqual([now.taken, now.state, now.text], [full, 'lethal', `${full} coming · it would kill you`]);
  // Brace shown: its block comes off the whole of it.
  const brace = shownOf(b, { kind: 'card', index: 0 }, 1);
  const braced = battleThreat(b, brace);
  assert.equal(braced.after, full - brace.you.gained.block);
  assert.ok(braced.text.startsWith(`${full} coming → ${braced.after}`), braced.text);
  // The answer to a strike would be your last: lethal, with nothing else coming.
  const parry = battle(['slash'], [{ id: 1, type: 'skeleton', home: hex(5, 3) }]).serialize();
  parry.player.health = 1;
  const p = restoreBattle(parry, 7).battle;
  assert.equal(battleThreat(p).state, '');
  const back = battleThreat(p, shownOf(p, { kind: 'card', index: 0 }, 1));
  assert.deepEqual([back.state, back.lethal, back.text], ['lethal', true, `↩ −${back.recoil} · it would kill you`]);
  // A bleed that would end you as the turn does.
  parry.player.bleed = 1;
  const bled = battleThreat(restoreBattle(parry, 7).battle);
  assert.deepEqual([bled.state, bled.text], ['lethal', 'ending the turn would kill you']);
});

test('a spent turn: nothing but End turn or Flee is left (End turn is then lit; the turn is ended by hand)', async () => {
  const { turnIsSpent } = await import('../src/ui/battleText.js');
  const fake = (options, outcome = null) => ({ options: () => options, outcome: () => outcome });
  assert.equal(turnIsSpent(fake([{ type: 'endTurn' }, { type: 'flee' }])), true);
  assert.equal(turnIsSpent(fake([{ type: 'endTurn' }])), true, 'no flight (a Weeping Stone) changes nothing');
  assert.equal(turnIsSpent(fake([{ type: 'card', index: 0 }, { type: 'endTurn' }])), false, 'a free card left to play');
  assert.equal(turnIsSpent(fake([{ type: 'use', item: 'healingPotion' }, { type: 'endTurn' }])), false);
  assert.equal(turnIsSpent(fake([], 'won')), false, 'over');
});

test('the skill button: the weapon’s card from the bar, its number on the selected enemy, and the Glow it costs', () => {
  const two = [{ id: 1, type: 'wolf', home: hex(5, 3) }, { id: 2, type: 'wolf', home: hex(5, 4) }];
  const b = battle(['slash', 'brace'], two, { weapon: 'huntingKnife' });
  const s = battleSkillButton(b, 2);
  const hit = shownOf(b, { kind: 'attack' }, 2).foes[2].damage;
  assert.deepEqual([s.name, s.cost, s.enabled, s.why, s.used, s.short, s.damage], ['Double Cut', 2, true, '', false, false, hit * 2]);
  assert.equal(s.label, `Double Cut, your weapon’s skill, 2 Glow: Strike twice. ${hit * 2} damage to Wolf 2.`);
  assert.deepEqual(actionOf(b, { kind: 'skill' }, 2), { type: 'skill', target: 2 }, 'aimed at the selected enemy');
  assert.match(describeHint(b, null), /^Cut or Guard, once, free, or Double Cut for 2 Glow\./);
  // Shown, the pips it would spend are marked; done, the bar is used and all three say so.
  assert.deepEqual(battleGlow(b, shownOf(b, { kind: 'skill' }, 2)).pips, ['going', 'going', '', '', '']);
  assert.ok(b.act({ type: 'skill', target: 2 }).ok);
  assert.deepEqual([battleSkillButton(b, 2), battleGuardButton(b), battleAttackButton(b, 2, 'Cut')].map((x) => [x.enabled, x.used, x.why]), Array(3).fill([false, true, 'used this turn']));
  assert.match(describeBattleStatus(b), /Double Cut used · Glow 0\/5/);
  // Bare-handed there is no skill: no button, and no action for its source.
  const bare = battle(['slash']);
  assert.equal(battleSkillButton(bare), null);
  assert.equal(actionOf(bare, { kind: 'skill' }, 1), null);
  assert.equal(shownOf(bare, { kind: 'skill' }, 1), null);
  // A skill aimed at nobody (Set the Spear) says its block.
  const spear = battleSkillButton(battle(['thrust'], undefined, { weapon: 'spear' }));
  assert.deepEqual([spear.name, spear.damage, spear.block], ['Set the Spear', null, BATTLE_CARDS.setSpear.block]);
  assert.deepEqual(actionOf(battle(['thrust'], undefined, { weapon: 'spear' }), { kind: 'skill' }, 1), { type: 'skill' });
});

test('not enough Glow: the skill says what it needs, its number still shown, and a tap is told why', () => {
  const b = battle(['hack'], undefined, { weapon: 'hatchet' });
  const s = battleSkillButton(b, 1);
  assert.deepEqual([s.name, s.cost, s.enabled, s.short, s.why], ['Fell', 3, false, true, 'needs 3 Glow']);
  assert.ok(s.damage > 0, 'what it would deal is still shown');
  assert.equal(whyNot('noGlow'), 'not enough Glow');
  assert.equal(whyNot('noSkill'), 'no weapon in hand');
  assert.match(describeHint(b, null), /\(Fell needs 3 Glow\)/);
  // Shown, a skill that can't be paid for marks no pip.
  assert.deepEqual(battleGlow(b, shownOf(b, { kind: 'skill' }, 1)).pips, ['lit', 'lit', '', '', '']);
  // One Attack later there is enough.
  b.act({ type: 'attack', target: 1 });
  b.act({ type: 'endTurn' });
  assert.equal(battleSkillButton(b, 1).enabled, b.turnState().glow >= 3);
});

test('a counter in the preview already took the only Glow at risk this round', () => {
  const b = battle(['slash'], [
    { id: 1, type: 'skeleton', home: hex(5, 3) },
    { id: 2, type: 'wolf', home: hex(6, 3) },
  ]);
  const shown = shownOf(b, { kind: 'card', index: 0 }, 1);
  assert.ok(shown.you.recoil > 0 && shown.coming.total > 0);
  assert.equal(battleGlow(b, shown).after, 1);
  assert.equal(battleGlow(b, shown).risk, -1);
  assert.equal(battleGlow(b).risk, 1, 'preview leaves the live lantern alone');
});

test('the Glow pips: what you hold, what a shown action would give, and the rule; End turn says the Glow spare energy gives', () => {
  const b = battle(['slash', 'brace'], undefined, { weapon: 'huntingKnife' });
  const g = battleGlow(b);
  // The wolf's blow would get through when the turn ends, so the top ember is at risk (cracked on the weapon card).
  assert.deepEqual([g.glow, g.max, g.after, g.risk, g.label], [2, 5, 2, 1, 'Glow 2 of 5, 1 at risk if you are hurt']);
  assert.deepEqual(g.pips, ['lit', 'lit', '', '', '']);
  // End turn shown: its preview has taken the ember already, so none is marked at risk.
  assert.equal(battleGlow(b, shownOf(b, { kind: 'endTurn' }, 1), { ending: true }).risk, -1);
  assert.match(g.note, /^Glow 2 of 5, your lantern’s light\. Attack or Guard gives 1; so does ending a turn with energy left\. The first blow each round that hurts you takes 1\. Your skill, Double Cut, costs 2\.$/);
  assert.match(battleGlow(battle(['slash'])).note, /bare-handed you have none\.$/);
  const shown = battleGlow(b, shownOf(b, { kind: 'attack' }, 1));
  assert.deepEqual([shown.pips, shown.risk, shown.label], [['lit', 'lit', 'coming', '', ''], 2, 'Glow 2 of 5, 3 after this, 1 at risk if you are hurt']);
  assert.equal(battleAttackButton(b, 1, 'Cut').glow, 1);
  // End turn: energy is left, so "+1 Glow", with the card kept before it.
  const end = (kept) => battleBasicButtons(b, null, kept).find((x) => x.kind === 'endTurn');
  assert.deepEqual([end([]).text, end([]).glow], ['End turn · +1 Glow', 1]);
  assert.equal(end([1]).text, 'End turn · keep Brace · +1 Glow');
  assert.match(end([]).label, /Your energy left gives 1 Glow\./);
  // A full lantern gains nothing, and nothing says it would.
  const data = b.serialize();
  data.player.glow = 5;
  const full = restoreBattle(data, 7).battle;
  assert.equal(battleBasicButtons(full, null).find((x) => x.kind === 'endTurn').text, 'End turn');
  assert.equal(battleAttackButton(full, 1, 'Cut').glow, 0);
  assert.doesNotMatch(battleGuardButton(full).label, /Glow/);
  // The log, and the one-time hint on the first Glow gained.
  const events = b.act({ type: 'guard' }).events;
  assert.ok(events.map(describeBattleEvent).includes('Glow +1 (3 of 5)'));
  assert.deepEqual(hintsFor(events, b).map((h) => h.key), ['glow']);
  assert.equal(describeBattleEvent({ type: 'battleGlow', change: -1, total: 2, why: 'hit' }), 'The blow dims your lantern: Glow −1 (2 of 5)');
  assert.equal(describeBattleEvent({ type: 'battleGlow', change: -2, total: 0, why: 'skill', card: 'doubleCut' }), 'Double Cut: 2 Glow spent (0 left)');
  assert.deepEqual(hintsFor([{ type: 'battleGlow', change: -1, total: 1, why: 'hit' }], null), [], 'a loss is no occasion for it');
});

test('the weapon card: its name, which move was done this turn, and a short reason on a card that can\'t be played', () => {
  assert.deepEqual(battleWeapon('huntingKnife'), { id: 'huntingKnife', name: 'Hunting knife', skill: 'doubleCut', label: 'Hunting knife: Attack, Guard or its skill, one of them a turn' });
  assert.deepEqual([battleWeapon(null).id, battleWeapon(null).name, battleWeapon(null).skill], [null, 'Bare hands', null]);
  const b = battle(['slash', 'slash', 'brace', 'finisher'], undefined, { weapon: 'huntingKnife' });
  // Nothing done yet: nothing is taken.
  assert.deepEqual([battleAttackButton(b, 1, 'Cut'), battleGuardButton(b), battleSkillButton(b, 1)].map((x) => [x.used, x.taken]), Array(3).fill([false, false]));
  assert.ok(b.act({ type: 'guard' }).ok);
  // Guard done: all three are used, and only Guard is the one taken (it wears the seal; the others rest).
  assert.deepEqual([battleAttackButton(b, 1, 'Cut'), battleGuardButton(b), battleSkillButton(b, 1)].map((x) => [x.used, x.taken]), [[true, false], [true, true], [true, false]]);
  // Cards: every playable card has no reason; two played, the rest say the turn's cards are played, in a few words.
  assert.ok(battleHandButtons(b, 1).every((c) => c.reason === null && c.brief === ''));
  b.act({ type: 'card', index: 0, target: 1 });
  b.act({ type: 'card', index: 0, target: 1 });
  const left = battleHandButtons(b, 1);
  assert.deepEqual(left.map((c) => [c.card, c.reason, c.brief]), [['brace', 'cardLimit', '2 of 2 played'], ['finisher', 'cardLimit', '2 of 2 played']]);
  // Short of energy says what it needs.
  const poor = battle(['bulwark', 'finisher'], undefined, { weapon: 'huntingKnife' });
  assert.ok(poor.act({ type: 'card', index: 0 }).ok, 'Bulwark leaves 1 energy');
  const [fin] = battleHandButtons(poor, 1);
  assert.deepEqual([fin.reason, fin.brief], ['noEnergy', `needs ${fin.cost}`]);
});

test('elemental and spell cards play their own combat sounds, while martial strikes and bleed keep theirs', () => {
  // Fire spell (cinder) -> fire + burn status
  const cinder = battleFx(battle(['cinder']).act({ type: 'card', index: 0, target: 1 }).events);
  assert.deepEqual(names(cinder), ['fire', 'burn']);

  // Heavy fire AoE (wildfire) -> fire + burn
  const wildfire = battleFx(battle(['wildfire']).act({ type: 'card', index: 0 }).events);
  assert.ok(names(wildfire).includes('fire'));
  assert.ok(names(wildfire).includes('burn'));

  // Fire Flask splash on second foe -> fire (heavy) + burn sizzle
  const flask = battleFx([
    { type: 'battleStrike', card: 'fireFlask', id: 1, damage: 9, blocked: 0 },
    { type: 'battleSplash', card: 'fireFlask', id: 2, damage: 3 },
  ]);
  assert.deepEqual(soundsOf(flask).map((s) => [s.name, s.variant ?? 0]), [['fire', 1], ['burn', 0]]);

  // Arcane spell (spark normal, hollowLight heavy variant 1)
  const spark = battleFx(battle(['spark']).act({ type: 'card', index: 0, target: 1 }).events);
  assert.deepEqual(soundsOf(spark), [{ at: 0, name: 'arcane' }]);
  const hollow = battleFx(battle(['hollowLight']).act({ type: 'card', index: 0, target: 1 }).events);
  assert.deepEqual(soundsOf(hollow), [{ at: 0, name: 'arcane', variant: 1 }]);

  // Lightning (thunderstone) plays a single crack even across multiple enemies
  const thunder = battleFx([
    { type: 'battleStrike', card: 'thunderstone', id: 1, damage: 6, blocked: 0, sum: { spell: true } },
    { type: 'battleStrike', card: 'thunderstone', id: 2, damage: 6, blocked: 0, sum: { spell: true } },
    { type: 'battleStatus', id: 1, status: 'staggered', total: 1 },
  ]);
  assert.equal(names(thunder).filter((n) => n === 'lightning').length, 1);

  // Sleep (firstVerse / lulled)
  const sleep = battleFx(battle(['firstVerse']).act({ type: 'card', index: 0, target: 1 }).events);
  assert.ok(names(sleep).includes('sleep'));

  // Burn tick and burn burst vs bleed tick and bleed burst
  assert.deepEqual(names(battleFx([{ type: 'battleBurn', id: 1, damage: 3 }])), ['burn']);
  assert.deepEqual(soundsOf(battleFx([{ type: 'battleBurst', id: 1, status: 'burn', damage: 8 }])), [{ at: 0, name: 'fire', variant: 1 }]);
  assert.deepEqual(names(battleFx([{ type: 'battleBleed', id: 1, damage: 3 }])), ['bleed']);
  assert.deepEqual(names(battleFx([{ type: 'battleBurst', id: 1, status: 'bleed', damage: 8 }])), ['heavy']);

  // All new sounds exist in SOUND_NAMES
  for (const s of ['fire', 'arcane', 'lightning', 'sleep', 'burn', 'lordRise', 'lordFall', 'keeperRise', 'stoneKeeperRise', 'thornKeeperRise', 'ironKeeperRise', 'keeperFall']) {
    assert.ok(SOUND_NAMES.includes(s), s);
  }
});

test('country lords and seal keepers have bespoke entrance and fall cues', () => {
  const fresh = (type) => battle(['slash'], [{ id: 1, type, home: hex(5, 3) }]);
  assert.deepEqual(openingSounds(fresh('greymane')), [{ at: 120, name: 'lordRise' }]);
  assert.deepEqual(openingSounds(fresh('stoneKeeper')), [{ at: 120, name: 'stoneKeeperRise' }]);
  assert.deepEqual(openingSounds(fresh('thornKeeper')), [{ at: 120, name: 'thornKeeperRise' }]);
  assert.deepEqual(openingSounds(fresh('ironKeeper')), [{ at: 120, name: 'ironKeeperRise' }]);
  assert.deepEqual(openingSounds(fresh('wolf')), []);
  assert.deepEqual(openingSounds(fresh('stairWarden')), []);

  // Resumed/damaged fight does not replay the entrance cue
  const damaged = fresh('greymane').serialize();
  damaged.enemies[0].health -= 1;
  assert.deepEqual(openingSounds(restoreBattle(damaged, 7).battle), []);
  const later = fresh('stoneKeeper').serialize();
  later.turn = 2;
  assert.deepEqual(openingSounds(restoreBattle(later, 7).battle), []);

  // Fall cues by enemy class
  assert.deepEqual(names(battleFx([{ type: 'battleEnemyDown', id: 1, enemy: 'greymane' }])), ['lordFall']);
  assert.deepEqual(names(battleFx([{ type: 'battleEnemyDown', id: 1, enemy: 'kilnheart' }])), ['lordFall']);
  assert.deepEqual(names(battleFx([{ type: 'battleEnemyDown', id: 1, enemy: 'stoneKeeper' }])), ['keeperFall']);
  assert.deepEqual(names(battleFx([{ type: 'battleEnemyDown', id: 1, enemy: 'ironKeeper' }])), ['keeperFall']);
  assert.deepEqual(names(battleFx([{ type: 'battleEnemyDown', id: 1, enemy: 'thornKeeper' }])), ['keeperFall']);
  assert.deepEqual(names(battleFx([{ type: 'battleEnemyDown', id: 1, enemy: 'wolf' }])), ['down']);
});
