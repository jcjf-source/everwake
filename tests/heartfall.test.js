import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asciiGame } from './helpers/asciiMap.js';
import { hex, hexDistance } from '../src/world/hex.js';
import { WORLD, WAKESTORM, WAKE, BAND_EFFECTS } from '../src/data/expeditionTuning.js';
import { HEARTFALL, HEARTS, HEART_POWER, ANOMALY_IDS } from '../src/data/anomalies.js';
import { EVENTS } from '../src/data/events.js';
import { createWorld } from '../src/world/world.js';
import { createTurnSystem, createGame } from '../src/core/game.js';
import { createCombatReactions, battleFitProblem } from '../src/systems/battleFlow.js';
import { LEG_UNITS } from '../src/systems/travelEvents.js';
import { anomalyAt, isWaking, wakesWithin, wakingOf, anomalyAvoidCost } from '../src/systems/anomalies.js';
import { heartStateOf, carriedHeart, heartfallAfterBattle, heartProblem } from '../src/systems/heartfall.js';
import { heartsOf, heartPower, setHeart, checkSetHeart, keepHeart, heartsProblem, heartView } from '../src/systems/hearts.js';
import { sceneEvent } from '../src/systems/sites.js';
import { optionsOf, eventContextOf } from '../src/systems/events.js';
import { poiState, sightWithin } from '../src/systems/pois.js';
import { shelterAt } from '../src/systems/wakestorm.js';
import { stepWake, stepContext, chargeOf } from '../src/systems/wake.js';
import { detectRangeOf, enemyAttackOf } from '../src/systems/bands.js';
import { beginExpedition, lastReport } from '../src/systems/expedition.js';
import { remainsOf, recoverRemains } from '../src/systems/leads.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { describeEvents } from '../src/ui/clockText.js';

const ROW = '. . . . . . . . . . . . . . . . . . . . . . . .';
const MAP = ['S . . . . . . . . . . . . . . . . . . . . . . .', ...Array(13).fill(ROW)];
const HEART = hex(12, 6);

/** A game with one field of `kind` whose heart is at HEART, the player beside it at `wake`. */
function setup({ kind = 'stillwater', wake = 60 } = {}) {
  const { game, world } = asciiGame(MAP);
  for (const e of game.enemies.list) game.enemies.kill(e);
  world.setAnomaly(kind, [HEART, hex(13, 6), hex(11, 6), hex(12, 7)]);
  world.setPoi(HEART, 'anomaly', 1, 'Quiet ground');
  game.player.position = hex(11, 6);
  game.memory.observe(game.player.position, 4);
  game.expedition.wake = wake;
  game.clock.turn = 5;
  return { game, world, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}

/** Open the heart's scene, lift, and take nothing from the pick that follows. */
function lift(game, turns) {
  const open = turns.perform(game, { type: 'interact', at: HEART });
  assert.equal(open.ok, true, open.reason);
  const r = turns.perform(game, { type: 'eventChoose', option: 0 });
  assert.equal(r.ok, true, r.reason);
  if (game.scene) assert.equal(turns.perform(game, { type: 'eventPick', choice: null }).ok, true);
  assert.equal(game.scene, null);
  return r;
}

/** Walk the player straight along +q, `n` steps. Returns every event. */
function walk(game, turns, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const p = game.player.position;
    const r = turns.perform(game, { type: 'move', to: hex(p.q + 1, p.r) });
    assert.equal(r.ok, true, r.reason);
    out.push(...r.events);
    game.scene = null; // (a travel event on the way is not this test's business)
  }
  return out;
}

test('every kind of field has a Heart, a power for each rank, and a lift in its scene', () => {
  for (const kind of ANOMALY_IDS) {
    assert.ok(HEARTS[kind].name && HEARTS[kind].power && HEARTS[kind].power2 && HEARTS[kind].caught, kind);
    assert.equal(HEART_POWER[kind].length, 3);
    assert.ok(HEARTFALL.harm[kind] > 0 && HEARTFALL.harm[kind] < 1);
    const d = EVENTS.list.find((e) => e.anomaly === kind);
    const o = d.options[0];
    assert.deepEqual(o.requires, { minWake: HEARTFALL.openWake, noHeart: true }, `${d.id}: the lift is its first option`);
    assert.ok(o.risk, 'and says what it costs');
    assert.ok(o.outcomes.every((out) => 'lift' in out.effects[0]));
  }
});

test('a sleeping Heart cannot be lifted, and looking at it spends nothing', () => {
  const { game, turns } = setup({ wake: 10 });
  assert.equal(heartStateOf(game), 'sleeping');
  const first = turns.perform(game, { type: 'interact', at: HEART });
  assert.equal(first.ok, true, first.reason);
  const event = sceneEvent(game);
  assert.match(event.text, /sleeps/);
  assert.equal(event.options[0].label, 'Lift the Unrippled');
  const options = optionsOf(event, eventContextOf(game));
  assert.equal(options[0].available, false);
  assert.deepEqual(options[0].missing.map((m) => m.kind), ['minWake']);
  assert.equal(turns.perform(game, { type: 'eventChoose', option: 0 }).reason, 'unmet');
  // Step back: nothing given, nothing settled, and the heart is still there to come back to.
  const wake = game.expedition.wake;
  const away = turns.perform(game, { type: 'eventChoose', option: 3 });
  assert.equal(away.ok, true, away.reason);
  assert.equal(game.scene, null);
  assert.equal(game.expedition.wake, wake);
  assert.equal(poiState(game, HEART).left, 1);
  const again = turns.perform(game, { type: 'interact', at: HEART });
  assert.equal(again.ok, true, again.reason);
  assert.ok(again.events.find((e) => e.type === 'interacted').again, 'coming back is not exploring it again');
  assert.equal(game.expedition.tally.explored, 1);
});

test('lifting a lit Heart spends the site, raises the Wake, rouses the beasts and starts the field waking', () => {
  const { game, turns } = setup({ wake: 60 });
  const wolf = game.enemies.add('wolf', hex(16, 6));
  const far = game.enemies.add('wolf', hex(22, 12));
  assert.equal(heartStateOf(game), 'lit');
  assert.ok(anomalyAt(game, hex(13, 6)), 'the field has its rule until then');
  const before = game.expedition.wake;
  const r = lift(game, turns);
  const lifted = r.events.find((e) => e.type === 'heartLifted');
  assert.deepEqual({ kind: lifted.kind, name: lifted.name, rank: lifted.rank }, { kind: 'stillwater', name: 'Unrippled', rank: 1 });
  assert.ok(lifted.hunters >= 1);
  assert.equal(game.expedition.wake, before + WAKE.site + HEARTFALL.liftWake, 'opening its scene, and the lift');
  assert.equal(wolf.mode, 'hunting');
  assert.notEqual(far.mode, 'hunting');
  assert.equal(poiState(game, HEART).left, 0);
  assert.deepEqual(carriedHeart(game), { kind: 'stillwater', field: 0, rank: 1, rings: -HEARTFALL.lead, clear: false });
  assert.equal(anomalyAt(game, hex(13, 6)), null, 'the field has no rule of its own any more');
  assert.equal(isWaking(game, HEART), false, 'not even the heart has woken yet');
  assert.ok(game.progress.studied.includes('stillwater'));
  assert.match(describeEvents(r.events), /You lift the Unrippled/, 'the readout names the Heart');
  // A second Heart cannot be lifted while one is carried.
  assert.deepEqual(optionsOf(EVENTS.byId.anomalyDriftEye, eventContextOf(game))[0].missing.map((m) => m.kind), ['noHeart']);
});

test('walking straight out keeps you two hexes ahead; past the last ring you are clear', () => {
  const { game, turns } = setup({ wake: 60 });
  for (const e of game.enemies.list) game.enemies.kill(e);
  game.player.position = hex(13, 6);
  lift(game, turns);
  game.expedition.hound = { id: 999, slain: true }; // (the Hound is another test's business)
  const hp = game.player.health;
  const events = [];
  for (let i = 1; i <= HEARTFALL.maxRings + 2; i++) {
    events.push(...walk(game, turns, 1));
    const w = wakingOf(game);
    assert.equal(w.rings, Math.min(HEARTFALL.maxRings, i - HEARTFALL.lead));
    assert.equal(isWaking(game, game.player.position), false);
  }
  assert.equal(game.player.health, hp, 'never caught');
  assert.equal(events.filter((e) => e.type === 'heartfallSpread').length, HEARTFALL.maxRings + 1);
  assert.equal(events.filter((e) => e.type === 'heartfallClear').length, 1);
  assert.equal(events.some((e) => e.type === 'heartfallCaught'), false);
  // The ground behind is waking, and routes keep off it and off the ring it takes next.
  assert.equal(isWaking(game, hex(HEART.q + HEARTFALL.maxRings, HEART.r)), true);
  assert.equal(anomalyAvoidCost(game, hex(HEART.q + 2, HEART.r)), HEARTFALL.avoidCost);
  assert.equal(anomalyAvoidCost(game, hex(HEART.q + HEARTFALL.maxRings + 1, HEART.r)), 0);
});

test('standing still, you are caught: it hurts every turn, by kind, and it can kill', () => {
  const harmOf = (game, kind) => Math.ceil(game.player.maxHealth * HEARTFALL.harm[kind]);
  // Stillwater: the land hears it.
  {
    const { game, turns } = setup({ kind: 'stillwater', wake: 60 });
    lift(game, turns);
    game.expedition.hound = { id: 999, slain: true };
    const hp = game.player.health;
    for (let i = 0; i < HEARTFALL.lead; i++) assert.equal(turns.perform(game, { type: 'wait' }).events.some((e) => e.type === 'heartfallCaught'), false, 'the lead: the heart’s own hex has only just woken');
    const wake = game.expedition.wake;
    const r = turns.perform(game, { type: 'wait' });
    const caught = r.events.find((e) => e.type === 'heartfallCaught');
    assert.equal(caught.damage, harmOf(game, 'stillwater'));
    assert.equal(game.player.health, hp - caught.damage);
    assert.equal(game.expedition.wake, wake + HEARTFALL.stillWake);
    assert.equal(r.interrupt?.reason, 'heartfall');
  }
  // Drift: thrown back towards the heart.
  {
    const { game, turns } = setup({ kind: 'drift', wake: 60 });
    lift(game, turns);
    game.expedition.hound = { id: 999, slain: true };
    game.player.position = hex(15, 6);
    game.expedition.heart.rings = 3;
    const r = turns.perform(game, { type: 'wait' });
    const caught = r.events.find((e) => e.type === 'heartfallCaught');
    assert.equal(caught.thrown.hexes, HEARTFALL.throwHexes);
    assert.equal(hexDistance(game.player.position, HEART), 3 - HEARTFALL.throwHexes);
  }
  // Hollow Light: every beast for a long way comes.
  {
    const { game, turns } = setup({ kind: 'hollowLight', wake: 60 });
    lift(game, turns);
    game.expedition.hound = { id: 999, slain: true };
    const wolf = game.enemies.add('wolf', hex(20, 8));
    wolf.mode = 'idle';
    game.expedition.heart.rings = 2;
    const r = turns.perform(game, { type: 'wait' });
    assert.ok(r.events.find((e) => e.type === 'heartfallCaught').drawn >= 1);
    assert.equal(wolf.mode, 'hunting');
  }
  // Mirefog: the heaviest, and the last of your health is a defeat told as the Heartfall's.
  {
    const { game, turns } = setup({ kind: 'mirefog', wake: 60 });
    lift(game, turns);
    game.expedition.hound = { id: 999, slain: true };
    game.expedition.heart.rings = 2;
    const first = turns.perform(game, { type: 'wait' }).events.find((e) => e.type === 'heartfallCaught');
    assert.equal(first.damage, harmOf(game, 'mirefog'));
    game.player.health = 1;
    const r = turns.perform(game, { type: 'wait' });
    const fell = r.events.find((e) => e.type === 'defeated');
    assert.equal(fell.heartfall, true);
    assert.equal(lastReport(game).cause, 'heartfall');
    assert.deepEqual(lastReport(game).heart, { kind: 'mirefog', rank: 1, left: true, lost: false });
  }
});

test('a fight costs you a ring, and the Hound is loosed whatever the Wake', () => {
  const { game, turns } = setup({ wake: 60 });
  lift(game, turns);
  assert.equal(game.expedition.hound, null);
  const r = turns.perform(game, { type: 'move', to: hex(10, 6) });
  const came = r.events.find((e) => e.type === 'houndCame');
  assert.ok(came && came.heart, 'the Hound comes for the Heart');
  assert.ok(game.expedition.wake < 100);
  const rings = game.expedition.heart.rings;
  const spread = heartfallAfterBattle(game);
  assert.equal(game.expedition.heart.rings, rings + HEARTFALL.battleRings);
  assert.equal(spread.every((e) => e.battle), true);
});

test('a blazing Heart is rank II, and a heart that holds its Heart shelters you from the storm', () => {
  const { game, turns } = setup({ wake: 60 });
  assert.equal(shelterAt(game, HEART), 'anomaly');
  game.expedition.wakestorm = { left: 5, struck: false };
  assert.equal(heartStateOf(game), 'blazing');
  const open = turns.perform(game, { type: 'interact', at: HEART });
  assert.equal(open.ok, true, open.reason);
  assert.match(sceneEvent(game).options[0].label, /blazing/);
  const r = turns.perform(game, { type: 'eventChoose', option: 0 });
  assert.equal(r.events.find((e) => e.type === 'heartLifted').rank, 2);
  assert.equal(shelterAt(game, HEART), null, 'lifted, it shelters nothing');
  // Breaking blazes too; a storm that has struck does not.
  const b = setup({ wake: HEARTFALL.blazeWake });
  assert.equal(heartStateOf(b.game), 'blazing');
  b.game.expedition.wake = 60;
  b.game.expedition.wakestorm = { left: 0, struck: true };
  assert.equal(heartStateOf(b.game), 'lit');
});

test('carried home, a Heart is kept for good and set in the empty socket; a second no better pays insight', () => {
  const { game, turns } = setup({ wake: 60 });
  lift(game, turns);
  game.player.position = hex(1, 0);
  const home = turns.perform(game, { type: 'return' });
  assert.equal(home.ok, true, home.reason);
  assert.deepEqual(heartsOf(game), { owned: { stillwater: 1 }, set: 'stillwater' });
  const report = lastReport(game);
  assert.deepEqual(report.heart, { kind: 'stillwater', rank: 1, gained: true, set: true, insight: 0 });
  assert.ok(report.kept.some((k) => k.kind === 'heart' && k.id === 'stillwater'));
  assert.equal(game.expedition.heart, null);
  // The same again: owned already, so insight instead.
  const k = keepHeart(game, 'stillwater', 1);
  assert.equal(k.gained, false);
  // A blazing one of the same kind makes it rank II.
  assert.deepEqual(keepHeart(game, 'stillwater', 2), { gained: true, rank: 2, set: false });
  assert.equal(heartsOf(game).owned.stillwater, 2);
});

test('a Heart that falls with you lies with your remains, and comes back with them', () => {
  const { game, turns } = setup({ kind: 'drift', wake: 60 });
  lift(game, turns);
  game.expedition.hound = { id: 999, slain: true };
  game.expedition.heart.rings = 2;
  game.player.health = 1;
  const at = { ...game.player.position };
  turns.perform(game, { type: 'wait' });
  assert.equal(game.expedition.status, 'ended');
  assert.deepEqual(remainsOf(game)[0].heart, { kind: 'drift', rank: 1 });
  assert.deepEqual(heartsOf(game).owned, {}, 'not yours yet');
  beginExpedition(game);
  assert.equal(carriedHeart(game), null);
  assert.equal(wakingOf(game), null, 'the field has gone quiet');
  game.player.position = at;
  const back = recoverRemains(game, at);
  assert.equal(back[0].heart, 'drift');
  assert.deepEqual(remainsOf(game), []);
  assert.deepEqual(carriedHeart(game), { kind: 'drift', field: null, rank: 1, rings: null, clear: true });
  assert.equal(heartProblem(game.expedition.heart, game.world, 'active'), null);
  game.player.position = hex(1, 0);
  assert.equal(turns.perform(game, { type: 'wait' }).ok, true);
  assert.equal(turns.perform(game, { type: 'return' }).ok, true);
  assert.deepEqual(heartsOf(game), { owned: { drift: 1 }, set: 'drift' });
});

test('the socket: one Heart at a time, changed only at home, and only its power holds', () => {
  const { game } = setup({ wake: 0 });
  game.progress.hearts = { owned: { drift: 1, mirefog: 2, stillwater: 2, hollowLight: 1 }, set: null };
  assert.equal(checkSetHeart(game, 'drift').reason, 'onExpedition');
  game.expedition.status = 'ended';
  assert.equal(checkSetHeart(game, 'nope').reason, 'unknownHeart');
  game.progress.hearts.owned = { drift: 1, mirefog: 2, stillwater: 2 };
  assert.equal(checkSetHeart(game, 'hollowLight').reason, 'notOwned');
  game.progress.hearts.owned.hollowLight = 1;
  assert.equal(heartView(game).filter((v) => v.rank > 0).length, 4);
  game.expedition.status = 'active';
  const wolf = game.enemies.add('wolf', hex(16, 6));

  // Mire-breath: beasts notice you from less far.
  const base = detectRangeOf(game, wolf);
  game.progress.hearts.set = 'mirefog';
  assert.equal(detectRangeOf(game, wolf), Math.max(1, base - HEART_POWER.mirefog[2]));
  assert.equal(heartPower(game, 'drift'), 0, 'a Heart owned but not set does nothing');

  // Wind-knot: walked ground wakes the land 40% less (rank I).
  const to = hex(12, 5);
  game.memory.markWalked?.(to);
  const walked = { ...stepContext(game), isWalked: () => true };
  const plain = stepWake(walked, to);
  game.progress.hearts.set = 'drift';
  assert.equal(stepContext(game).knot, 40);
  assert.equal(stepWake({ ...stepContext(game), isWalked: () => true }, to), Math.round(plain * 0.6));
  assert.equal(stepWake({ ...stepContext(game), isWalked: () => false }, to), stepWake({ ...walked, isWalked: () => false }, to), 'new ground costs what it did');

  // Unrippled (rank II): the Wakestorm passes over you.
  const search = () => chargeOf(game, { type: 'searchLead', at: hex(18, 10) }).whole;
  game.player.position = hex(18, 10);
  assert.equal(search(), WAKE.site);
  game.progress.hearts.set = 'stillwater';
  assert.equal(search(), WAKE.site - 1, 'opening a site adds 1 less');
  game.progress.research.stillFlask = 1;
  assert.equal(search(), 1, 'never below 1, with the Still flask too');
  delete game.progress.research.stillFlask;
  game.expedition.wakestorm = { left: 1, struck: false };
  const hp = game.player.health;
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const r = turns.perform(game, { type: 'wait' });
  const struck = r.events.find((e) => e.type === 'wakestormStruck');
  assert.equal(struck.damage, 0);
  assert.equal(struck.calm, 100);
  assert.equal(game.player.health, hp);
  assert.ok(Math.ceil(WAKESTORM.harm * game.player.maxHealth) > 0, 'it would have hurt');

  // Noon-seed: sites within its reach are sighted, whatever lies between.
  game.progress.hearts.set = 'hollowLight';
  game.world.setPoi(hex(23, 2), 'ruins', 1, 'Far ruins');
  assert.equal(game.memory.isKnown(hex(23, 2)), false);
  assert.equal(sightWithin(game, 2).length, 0);
  const seen = sightWithin(game, heartPower(game, 'hollowLight'));
  assert.ok(seen.some((e) => e.type === 'discovered' && e.sighted && e.name === 'Far ruins'));
  assert.equal(game.memory.isSighted(hex(23, 2)), true);

  // Setting and emptying the socket.
  game.expedition.status = 'ended';
  assert.equal(setHeart(game, 'mirefog').event.rank, 2);
  assert.equal(heartsOf(game).set, 'mirefog');
  assert.equal(setHeart(game, null).ok, true);
  assert.equal(heartsOf(game).set, null);
});

test('saves keep the Hearts, the Heart carried and its waking ground, and refuse nonsense', () => {
  const w = createWorld('everwake', WORLD.radius);
  const game = createGame(w);
  const f = w.anomalies[0];
  game.progress.hearts = { owned: { drift: 2 }, set: 'drift' };
  game.expedition.heart = { kind: f.kind, field: f.id, rank: 1, rings: 3, clear: false };
  const data = JSON.parse(JSON.stringify(serializeGame(game)));
  const back = restoreGame(data, { radius: WORLD.radius });
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(back.game.progress.hearts, game.progress.hearts);
  assert.deepEqual(back.game.expedition.heart, game.expedition.heart);
  assert.equal(wakesWithin(back.game, f.heart, 0), true);
  const bad = (change) => { const d = JSON.parse(JSON.stringify(data)); change(d); return restoreGame(d, { radius: WORLD.radius }); };
  assert.match(bad((d) => { d.expedition.heart.rings = 99; }).error, /waking ground/);
  assert.match(bad((d) => { d.expedition.heart.kind = f.kind === 'drift' ? 'mirefog' : 'drift'; }).error, /not of its field/);
  assert.match(bad((d) => { d.progress.hearts.set = 'mirefog'; }).error, /socket/);
  assert.match(bad((d) => { d.progress.hearts.owned.drift = 3; }).error, /Heart/);
  assert.equal(heartsProblem({ owned: {}, set: null }), null);
  assert.equal(heartProblem({ kind: 'drift', rank: 1, field: null, rings: null, clear: true }, w, 'ended'), 'a Heart is carried between expeditions');
});

test('a Heart carried is named in the status panel, with what it is and what to do behind it', async () => {
  const { carriedHeartCard, heartLine } = await import('../src/ui/anomalyText.js');
  assert.equal(carriedHeartCard(null, null, 0), null);
  const heart = { kind: 'stillwater', field: null, rank: 1, rings: null, clear: true };
  const card = carriedHeartCard(heart, null, 0);
  assert.deepEqual([card.kind, card.name, card.label, card.todo], ['stillwater', 'Unrippled', 'Carrying the Unrippled', 'Bring it home to keep it']);
  assert.deepEqual(card.lines.map((l) => l.kind), ['what', 'do', 'gain', 'danger', 'fall']);
  assert.match(card.lines.find((l) => l.kind === 'do').text, /sanctuary ground.*for good/);
  assert.match(card.lines.find((l) => l.kind === 'gain').text, /Wakestorm does you half its harm/);
  assert.match(card.lines.find((l) => l.kind === 'danger').text, /the Hound hunts you/);
  assert.match(carriedHeartCard(heart, null, 0, { houndSlain: true }).lines.find((l) => l.kind === 'danger').text, /is dead/);
  // The field still waking: how far behind it is, or that you stand in it.
  const chased = carriedHeartCard({ ...heart, rank: 2 }, { rings: 1 }, 3);
  assert.equal(chased.name, 'Unrippled II');
  assert.match(chased.lines.filter((l) => l.kind === 'danger')[0].text, /2 hexes back/);
  assert.match(carriedHeartCard(heart, { rings: 3 }, 3).lines.filter((l) => l.kind === 'danger')[0].text, /in the waking ground/);
  assert.match(heartLine(heart, null, 0).text, /the Hound hunts you · bring it home to keep it$/);
});

test('a battle that begins on the step whose leg wakes the land to the next band is fought, and saved, at that band', () => {
  const { game, turns } = setup({ wake: 60 });
  lift(game, turns);
  game.expedition.hound = { id: 999, slain: true };
  game.player.position = hex(15, 11);
  const wolf = game.enemies.add('wolf', hex(17, 11));
  wolf.mode = 'hunting';
  game.expedition.wake = 74; // one short of Surging
  const calm = enemyAttackOf(game, wolf);
  const step = BAND_EFFECTS.damage.surging - BAND_EFFECTS.damage.restless;
  game.expedition.travelCarry = LEG_UNITS - 1; // and the step ends a leg
  const r = turns.perform(game, { type: 'move', to: hex(16, 11) });
  const types = r.events.map((e) => e.type);
  assert.ok(types.includes('battleStarted') && types.indexOf('wakeBand') > types.indexOf('battleStarted'), types.join());
  assert.equal(enemyAttackOf(game, wolf), calm + step);
  assert.equal(game.battle.enemies()[0].attack, calm + step);
  assert.equal(battleFitProblem(game.battle, game), null);
});
