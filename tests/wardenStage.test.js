/**
 * The fight at the cliff stair, as it is shown (render/wardenStage.js, ui/bossStage.js, ui/battleFx.js): which phase
 * and which seal, how its moments run, its bar, and the weight of its blows. The rules' newer fields (`aspect`,
 * `cracked`, `answer`, `staged`) are made up here: the view must do without any of them.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dressWarden, changeAt, endAt, GATE, holdOf, introAt, LOOKS, MOMENTS, OPEN_LOOK, riseAt, SEALS, sealsOf, stageOf, STEPS, toStage, toWorld, WARDEN_AT, wardenIn, wardenNow } from '../src/render/wardenStage.js';
import { bossBar, isOpening } from '../src/ui/bossStage.js';
import { battleFx, effectsAt, soundsOf } from '../src/ui/battleFx.js';
import { battleFigures } from '../src/render/figurePlace.js';
import { lineupHex, lineupTiles, lineupTiltView, stairView } from '../src/render/battleArt.js';
import { heldWeights, STANCES, stanceWeights, buildModel } from '../src/render/figureModels.js';
import { hexToPixel } from '../src/world/hex.js';
import { BASE_HEX_SIZE } from '../src/render/camera.js';
import { project } from '../src/render/tiltView.js';

const DEF = { staged: ['The ward', 'The three seals', 'The last watch'], phases: [{ below: 2 / 3 }, { below: 1 / 3 }] };
const foe = (health, over = {}) => ({ id: 1, type: 'stairWarden', health, maxHealth: 90, block: 0, intent: null, ...over });
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

test('the phase, the seal it wears and which are cracked are read from the fight', () => {
  assert.deepEqual([90, 60, 59, 30, 29, 1].map((h) => wardenNow(foe(h), DEF).phase), [0, 0, 1, 1, 2, 2]);
  const thorn = wardenNow(foe(50, { intent: { kind: 'attack', name: 'lash', aspect: 'thorn' }, cracked: ['stone'] }), DEF);
  assert.deepEqual([thorn.aspect, thorn.worn, thorn.cracked], ['thorn', false, ['stone']]);
  const seals = Object.fromEntries(sealsOf(thorn).map((s) => [s.id, s]));
  assert.ok(seals.thorn.lit === 1 && seals.stone.lit < 0.2 && seals.iron.lit < 0.2, 'the one it wears is lit, the others dim');
  assert.ok(seals.stone.cracked && !seals.iron.cracked);
  const broken = wardenNow(foe(50, { intent: { kind: 'attack', aspect: 'iron', cracked: true } }), DEF);
  assert.ok(broken.worn && broken.cracked.includes('iron'), 'the step itself may say so');
  assert.ok(sealsOf(broken).find((s) => s.id === 'iron').lit < 1, 'a cracked one never burns as bright');
  assert.ok(sealsOf(wardenNow(foe(10), DEF)).every((s) => s.lit === 0), 'none are left at the end');
});

test('without the newer fields it still stands in a phase', () => {
  const old = { phases: [{ below: 0.5 }] };
  const now = wardenNow(foe(90, { intent: { kind: 'guard', name: 'raiseWard', block: 18 } }), old);
  assert.deepEqual([now.phase, now.aspect, now.cracked, now.names], [0, null, [], ['The ward', 'The three seals']]);
  assert.equal(wardenNow(foe(40), old).phase, 1);
  assert.equal(wardenNow(foe(40), {}).phase, 0);
  assert.equal(bossBar(wardenNow(foe(40), {}), foe(40)).phase, 'The ward');
  assert.equal(wardenIn([{ type: 'wolf' }]), null);
});

test('a fight opened again is in its phase at once: nothing is played unless a moment is under way', () => {
  const s = stageOf(wardenNow(foe(20, { intent: { kind: 'attack', name: 'hammer', answer: 'strike' } }), DEF));
  assert.equal(s.look, null, 'the phase’s own look');
  assert.ok(s.phase === 2 && s.shed && s.flare === 0 && s.hold.bared === 1);
  assert.ok(isOpening(1, foe(90)) && !isOpening(1, foe(80)) && !isOpening(4, foe(90)), 'and it enters only where the fight is new');
});

test('each moment begins where the last state left off and ends in the next', () => {
  const two = wardenNow(foe(20), DEF);
  const start = stageOf(two, { kind: 'change', from: 1, t: 0 });
  assert.ok(near(start.look.split, LOOKS[1].split) && !start.shed, 'the old phase');
  const end = stageOf(two, { kind: 'change', from: 1, t: MOMENTS.change });
  assert.ok(near(end.look.split, LOOKS[2].split) && end.shed && near(end.hold.bared, 1), 'the new one');
  assert.ok(changeAt(700).reel > 0.95 && changeAt(700).flare > 0.2, 'between them it reels');

  assert.ok(introAt(0).hold.kneel === 1 && introAt(0).seals.every((k) => k === 0), 'it enters kneeling, the seals dark');
  assert.ok(introAt(MOMENTS.intro).hold === null && introAt(MOMENTS.intro).seals.every((k) => k === 1));

  const fell = stageOf(two, { kind: 'end', t: MOMENTS.end });
  assert.ok(fell.ended && near(fell.hold.kneel, 1) && near(fell.look.split, 0) && near(fell.look.gate, OPEN_LOOK.gate), 'it kneels, dark, and the stair is open');
  assert.ok(fell.seals.every((s) => s.lit === 0));
  const quiet = endAt(3200);
  assert.ok(quiet.split < 0.01 && quiet.open === 0, 'there is a quiet, its light out and the gate not yet open');
  // Shown still (nothing may move): the moment as it ends.
  assert.deepEqual(stageOf(two, { kind: 'end', t: Infinity }).hold, { stagger: 0, kneel1: 0, kneel: 1 });
  // No pose is ever more than whole.
  for (let t = 0; t <= MOMENTS.end; t += 50) for (const m of [introAt(t), changeAt(t), endAt(t)]) if (m.hold) assert.ok(Object.values(m.hold).reduce((a, b) => a + b, 0) <= 1.35, `at ${t}`);
});

test('the poses it holds are in the model, and give way to one another', () => {
  const names = buildModel('stairWarden').userData.morphs;
  for (const pose of ['stagger', 'bared', 'kneel1', 'kneel']) assert.ok(names.includes(pose), pose);
  const spec = STANCES.stairWarden;
  assert.deepEqual(heldWeights(stanceWeights(spec, 0), { bared: 1 }, spec.sway), { bared: 1 }, 'bared between blows');
  assert.deepEqual(heldWeights(stanceWeights(spec, 1), { bared: 1 }, spec.sway), { windup: 1 }, 'and not in one');
  const reel = heldWeights({ windup: 1 }, { stagger: 0.75 }, spec.sway);
  assert.ok(near(reel.windup, 0.25) && near(reel.stagger, 0.75));
  assert.deepEqual(holdOf({ phase: 0, reeling: false }), null);
});

test('the stage sets the warden’s figure: its stance, its hold, and no sinking away', () => {
  const at = { q: 1.75, r: 0.05 };
  const figs = (pose) => battleFigures(() => 0, { q: 0, r: 0 }, [{ id: 1, type: 'stairWarden', at, pose }]);
  const watching = stageOf(wardenNow(foe(20, { intent: { kind: 'attack', name: 'breakGuard', answer: 'guard' } }), DEF));
  const f = dressWarden(figs('attack'), watching).find((x) => x.key === 'stairWarden');
  assert.ok(f.stance > 0 && f.stance < 1, 'the hammer levelled at a guard, not raised');
  assert.ok(f.light, 'its light falls on the stone');
  const blow = dressWarden(figs('attack'), watching, [{ who: 1, p: 0.4, pace: 2 }]).find((x) => x.key === 'stairWarden');
  assert.equal(blow.pace, 2);
  assert.deepEqual(dressWarden([{ key: 'player' }], watching), [{ key: 'player' }]);
});

test('its bar is notched where the phases end, and shows what an action would take', () => {
  const now = wardenNow(foe(70), DEF);
  const v = bossBar(now, foe(70), { damage: 15, after: 60, lethal: false });
  assert.deepEqual(v.ticks, [66.67, 33.33]);
  assert.ok(near(v.losing, 100 / 6) && v.reads === '→ 60' && v.phase === 'The ward');
  assert.match(v.label, /Phase 1 of 3: The ward/);
  assert.equal(bossBar(now, foe(70)).reads, '70/90');
});

test('its blows have their own weight: the hurt waits for the hammer; another enemy’s hammer is as it was', () => {
  const blow = (name, enemy = 'stairWarden') => battleFx([{ type: 'battleEnemyAttack', id: 1, enemy, name, damage: 12, blocked: 0 }]);
  const when = (fx, kind) => fx.items.find((x) => x.kind === kind).at;
  const gap = (fx) => when(fx, 'flash') - when(fx, 'lunge');
  assert.ok(gap(blow('longBlow')) > gap(blow('hammer')) && gap(blow('hammer')) > gap(blow('lash')) && gap(blow('lash')) > 0);
  assert.equal(gap(blow('hammer', 'bear')), 0);
  const shake = (fx) => Math.max(...fx.items.filter((x) => x.kind === 'shake').map((x) => x.strength));
  assert.ok(shake(blow('hammer')) > shake(blow('sweep')) && shake(blow('sweep')) > shake(blow('lash')));
  assert.ok(effectsAt(blow('hammer'), when(blow('hammer'), 'lunge') + 300).lunges[0].pace > 1, 'the lunge lasts till it lands');
  assert.equal(soundsOf(blow('lash')).filter((s) => s.name === 'lash').length, 1);
});

test('a phase and its fall are marked in the timeline; it does not sink, and the win waits for the quiet', () => {
  const turn = battleFx([{ type: 'battleStrike', id: 1, damage: 9, blocked: 0 }, { type: 'battleEnemyPhase', id: 1, enemy: 'stairWarden', phase: 1 }]);
  assert.ok(turn.items.find((x) => x.kind === 'phase').at > 0 && !turn.items.some((x) => x.text?.startsWith('Hurt')));
  const other = battleFx([{ type: 'battleEnemyPhase', id: 1, enemy: 'oldWinter', phase: 1 }]);
  assert.ok(other.items.some((x) => x.text?.startsWith('Hurt')), 'another enemy’s change is as it was');
  const fell = battleFx([{ type: 'battleEnemyDown', id: 1, enemy: 'stairWarden' }, { type: 'battleWon' }]);
  assert.ok(fell.items.some((x) => x.kind === 'end') && !fell.items.some((x) => x.kind === 'fall'));
  assert.ok(soundsOf(fell).find((s) => s.name === 'win').at > 4000);
});

test('it reels, turns to what you did and draws breath, each with a word; a blow past your block says so', () => {
  const words = (e) => battleFx([{ id: 1, enemy: 'stairWarden', ...e }]).items.filter((x) => x.kind === 'float').map((x) => x.text);
  assert.deepEqual(words({ type: 'battleEnemyPhase', phase: 1, name: 'The three seals', reels: true }), ['Reels']);
  assert.deepEqual(words({ type: 'battleEnemyAnswers', answer: 'strike' }), ['Turns to your blow']);
  assert.deepEqual(words({ type: 'battleEnemyAnswers', answer: 'guard' }), ['Turns to your guard']);
  assert.deepEqual(words({ type: 'battleEnemyAnswers', answer: 'still' }), []);
  assert.deepEqual(words({ type: 'battleEnemyWait', name: 'drawBreath', rage: 8, total: 8 }), ['+8 attack']);
  assert.ok(words({ type: 'battleEnemyAttack', name: 'breakGuard', damage: 12, past: true }).includes('Past your block'));
});

test('the place: the steps rise to the warden, and the picture fits it between the bar and the hand on every screen', () => {
  for (const [X, Z] of [[0, 0], [2.2, -2.1], [-3, 1]]) { const w = toWorld(X, Z); const b = toStage(w.x, w.z); assert.ok(near(b.X, X) && near(b.Z, Z)); }
  assert.equal(riseAt(0.07), 0);
  assert.ok(near(riseAt(WARDEN_AT.Z), STEPS.rise * 3) && riseAt(GATE.Z) === riseAt(WARDEN_AT.Z));
  const p = hexToPixel(lineupHex(0), 1);
  const at = toStage(p.x, p.y);
  assert.ok(near(at.X, WARDEN_AT.X, 0.05) && near(at.Z, WARDEN_AT.Z, 0.05), 'where the line puts it');
  for (const [w, h, top, foot] of [[1280, 800, 70, 510], [390, 844, 80, 520], [844, 390, 44, 225]]) {
    const ground = { terrain: 'rocky' };
    const v = stairView(lineupTiltView(lineupTiles(1), w, h, 88, 'rocky', h - foot, top, 1), ground, w, h, top, foot);
    const spot = (hx, up) => { const q = hexToPixel(hx, BASE_HEX_SIZE); return project(v, q.x, q.y, v.heightAt(hx) + up * BASE_HEX_SIZE); };
    const head = spot(lineupHex(0), 1.84 * 1.5);
    const feet = spot({ q: 0, r: 0.15 }, 0);
    assert.ok(head.y >= top - 4, `${w}x${h}: its head is under the bar (${head.y})`);
    assert.ok(feet.y <= foot + 4, `${w}x${h}: your feet are over the hand (${feet.y})`);
    assert.ok(head.x > 0 && head.x < w && feet.x > 0 && feet.x < w);
  }
  assert.equal(SEALS.length, 3);
});
