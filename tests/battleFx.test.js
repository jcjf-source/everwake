/**
 * How a battle action looks and sounds (ui/battleFx.js), the previews under
 * the enemies while a card is aimed (ui/battleText.js targetPreviews), and
 * the sound synth's contract (audio/sfx.js).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { createBattle, restoreBattle, NO_RULES } from '../src/systems/battle.js';
import { battleFx, soundsOf, visualsAt, FX, HEAVY } from '../src/ui/battleFx.js';
import { battleHandButtons, startChoice, targetPreviews } from '../src/ui/battleText.js';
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
  const b = battle(['brace', 'sidestep', 'surge', 'steadyBreath', 'slash'], undefined, { health: 20 });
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
  const g = battle(['brace', 'brace', 'sidestep']);
  g.act({ type: 'card', index: 0 });
  g.act({ type: 'card', index: 0 });
  assert.equal(floats(battleFx(g.act({ type: 'endTurn' }).events))[0][1], 'Blocked');
  const d = battle(['sidestep']);
  d.act({ type: 'card', index: 0 });
  assert.equal(floats(battleFx(d.act({ type: 'endTurn' }).events))[0][1], 'Miss');
});

test('while a card is aimed, each enemy it could strike shows what it would take', () => {
  const b = battle(['slash', 'brace', 'finisher'], [{ id: 1, type: 'wolf', home: hex(5, 3) }, { id: 2, type: 'wolf', home: hex(6, 3), health: 3 }]);
  assert.deepEqual(targetPreviews(b, null), []);
  const aimed = startChoice(b, { kind: 'card', index: 0 }).pending;
  assert.deepEqual(targetPreviews(b, aimed), [{ id: 1, text: '−4', kills: false }, { id: 2, text: '−3', kills: true }], 'never more than it has left; a kill is marked');
  assert.deepEqual(targetPreviews(b, startChoice(b, { kind: 'strike' }).pending).map((p) => p.text), ['−2', '−2']);
  // Each card says what kind it is, for its frame.
  const c = battle(['slash', 'rend', 0], undefined, { pouch: [{ id: 'whirlwind', charges: 2 }] });
  assert.deepEqual(battleHandButtons(c, null).map((x) => x.kind), ['gear', 'technique', 'charged']);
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

test('a spent turn: nothing but End turn or Flee is left, so the panel ends it by itself', async () => {
  const { turnIsSpent } = await import('../src/ui/battleText.js');
  const fake = (options, outcome = null) => ({ options: () => options, outcome: () => outcome });
  assert.equal(turnIsSpent(fake([{ type: 'endTurn' }, { type: 'flee' }])), true);
  assert.equal(turnIsSpent(fake([{ type: 'endTurn' }])), true, 'no flight (a Weeping Stone) changes nothing');
  assert.equal(turnIsSpent(fake([{ type: 'card', index: 0 }, { type: 'endTurn' }])), false, 'a free card left to play');
  assert.equal(turnIsSpent(fake([{ type: 'use', item: 'healingPotion' }, { type: 'endTurn' }])), false);
  assert.equal(turnIsSpent(fake([], 'won')), false, 'over');
});
