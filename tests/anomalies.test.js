import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD } from '../src/data/expeditionTuning.js';
import { asciiGame } from './helpers/asciiMap.js';
import { hex, hexDistance, hexEquals, hexNeighbor } from '../src/world/hex.js';
import { createWorld } from '../src/world/world.js';
import { tierOf } from '../src/world/tiers.js';
import { ANOMALY, ANOMALIES, ANOMALY_IDS } from '../src/data/anomalies.js';
import { EVENTS } from '../src/data/events.js';
import { createTurnSystem, createGame } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import {
  anomalyAt, knownAnomalyAt, isStudied, checkProbe, anomalyAvoidCost, anomalyKnowledgeProblem,
} from '../src/systems/anomalies.js';
import { planningCost } from '../src/systems/wake.js';
import { gainRelic } from '../src/systems/relics.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { describeEvents } from '../src/ui/clockText.js';
import { journalText } from '../src/ui/poiText.js';
import { contextOptions } from '../src/ui/contextActions.js';

const ROW = '. . . . . . . . . . . . . . . . . .';
const MAP = ['S . . . . . . . . . . . . . . . . .', ...Array(9).fill(ROW)];

function setup({ wake = 0, at = hex(6, 4) } = {}) {
  const { game, world } = asciiGame(MAP);
  for (const e of game.enemies.list) game.enemies.kill(e);
  game.player.position = at;
  game.memory.observe(at, 4);
  game.expedition.wake = wake;
  game.clock.turn = 5;
  return { game, world, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}

test('fields are placed in every tier, 3–7 hexes, more deeper in, on dry ground clear of everything else', () => {
  for (const seed of ['everwake', 'alder', 'brine', 'sim-9']) {
    const w = createWorld(seed, WORLD.radius);
    assert.deepEqual(w.anomalies, createWorld(seed, WORLD.radius).anomalies, 'deterministic');
    for (const tier of ['inner', 'mid', 'deep']) {
      const n = w.anomalies.filter((f) => tierOf(w, f.heart) === tier).length;
      assert.ok(n >= 1 && n <= ANOMALY.perTier[tier], `${seed} ${tier}: ${n}`);
    }
    for (const f of w.anomalies) {
      const [lo, hi] = ANOMALY.size[tierOf(w, f.heart)];
      assert.ok(f.hexes.length >= lo && f.hexes.length <= hi, `${seed}: ${f.hexes.length} hexes`);
      assert.ok(ANOMALY_IDS.includes(f.kind));
      assert.equal(w.poiAt(f.heart)?.type, 'anomaly', 'its heart is a place');
      for (const h of f.hexes) {
        assert.ok(w.isWalkable(h) && !/Water/.test(w.tileAt(h).terrain), 'dry ground');
        assert.equal(w.resourceAt(h), null);
        assert.equal(w.anomalyFieldAt(h), f);
        const p = w.poiAt(h);
        assert.ok(!p || hexEquals(p, f.heart), 'no other place in a field');
        assert.ok(!w.enemySpawns.some((e) => hexEquals(e, h)), 'no enemy lives in one');
      }
      for (const o of w.anomalies) if (o !== f) assert.ok(hexDistance(o.heart, f.heart) >= ANOMALY.spacing);
    }
  }
});

test('Drift pushes you along its current and stops the walk; the first time studies it', () => {
  const { game, world, turns } = setup();
  const f = world.setAnomaly('drift', [hex(8, 4), hex(7, 4)], 0);
  const r = turns.perform(game, { type: 'move', to: hex(7, 4) });
  assert.equal(r.ok, true, r.reason);
  const drift = r.events.find((e) => e.type === 'anomalyDrift');
  assert.ok(drift && drift.hexes >= 1 && drift.hexes <= 2);
  assert.ok(hexEquals(game.player.position, drift.to));
  assert.equal(drift.to.r, 4, 'along its current (east)');
  assert.ok(r.events.some((e) => e.type === 'anomalyStudied' && e.kind === 'drift'));
  assert.ok(isStudied(game, 'drift'));
  assert.equal(knownAnomalyAt(game, hex(8, 4)), f, 'its hexes are known now');
  assert.match(describeEvents(r.events), /carries you .* along · You understand the drift now/);
  assert.equal(game.journal.entries.at(-1).type, 'anomalyStudied');
  assert.match(journalText(game.journal.entries.at(-1)), /^Studied the Drift: /);
});

test('Stillwater: every step inside wakes the land, and no enemy will enter it', () => {
  const { game, world, turns } = setup();
  world.setAnomaly('stillwater', [hex(7, 4), hex(8, 4), hex(9, 4)]);
  const before = game.expedition.wake;
  turns.perform(game, { type: 'move', to: hex(7, 4) });
  assert.ok(game.expedition.wake - before >= ANOMALY.stillwaterWake);
  const w = game.enemies.add('wolf', hex(10, 4));
  w.mode = 'hunting';
  game.player.position = hex(8, 4);
  for (let i = 0; i < 4; i++) turns.perform(game, { type: 'wait' });
  assert.ok(!anomalyAt(game, w.position) || anomalyAt(game, w.position).kind !== 'stillwater', 'the wolf stays out');
  assert.equal(game.battle, null);
});

test('Hollow Light maps the land around and draws every enemy near', () => {
  const { game, world, turns } = setup();
  world.setAnomaly('hollowLight', [hex(7, 4)]);
  const w = game.enemies.add('wolf', hex(14, 4));
  assert.equal(w.mode, 'idle');
  const r = turns.perform(game, { type: 'move', to: hex(7, 4) });
  const light = r.events.find((e) => e.type === 'anomalyLight');
  assert.ok(light.drawn >= 1);
  assert.equal(w.mode, 'hunting');
  assert.ok(game.memory.isKnown(hex(13, 4)), 'mapped 6 out');
});

test('Mirefog hides you from enemies, and every 2 steps in it cost 1 health', () => {
  const { game, world, turns } = setup();
  world.setAnomaly('mirefog', [hex(7, 4), hex(8, 4), hex(9, 4), hex(10, 4)]);
  const w = game.enemies.add('wolf', hex(7, 6));
  w.mode = 'hunting';
  const hp = game.player.health;
  turns.perform(game, { type: 'move', to: hex(7, 4) });
  assert.notEqual(w.mode, 'hunting', 'it loses you');
  turns.perform(game, { type: 'move', to: hex(8, 4) });
  assert.equal(game.player.health, hp - 1);
  turns.perform(game, { type: 'move', to: hex(9, 4) });
  turns.perform(game, { type: 'move', to: hex(10, 4) });
  assert.equal(game.player.health, hp - 2);
});

test('from Surging, every field reaches one ring further', () => {
  const { game, world } = setup({ wake: 0 });
  world.setAnomaly('drift', [hex(8, 4)]);
  assert.equal(anomalyAt(game, hex(9, 4)), null);
  game.expedition.wake = 80;
  assert.equal(anomalyAt(game, hex(9, 4))?.kind, 'drift');
  assert.equal(anomalyAt(game, hex(10, 4)), null);
});

test('throwing a stone shows whether a hex is field ground, for 1 stone and no Wake; routes go round known ground', () => {
  const { game, world, turns } = setup();
  world.setAnomaly('mirefog', [hex(8, 4), hex(8, 5)]);
  assert.deepEqual(checkProbe(game, hex(8, 4)), { ok: false, reason: 'noStone' });
  game.player.inventory.items.stone = 3;
  assert.deepEqual(checkProbe(game, hex(12, 4)), { ok: false, reason: 'tooFar' });
  // Shelved: the context row no longer offers it, but the action still works.
  assert.equal(contextOptions(game, { selected: hex(8, 4) }).find((o) => o.kind === 'probe'), undefined);
  assert.equal(anomalyAvoidCost(game, hex(8, 4)), 0, 'not known yet');
  const wake = game.expedition.wake;
  const r = turns.perform(game, { type: 'probe', at: hex(8, 4) });
  assert.equal(r.ok, true, r.reason);
  assert.equal(game.player.inventory.items.stone, 2);
  assert.equal(game.expedition.wake, wake, 'no Wake');
  assert.deepEqual(r.events[0], { type: 'probed', at: hex(8, 4), field: true, kind: null });
  assert.match(describeEvents(r.events), /anomaly ground/);
  assert.ok(knownAnomalyAt(game, hex(8, 4)));
  assert.equal(knownAnomalyAt(game, hex(8, 5)), null, 'only the hex the stone hit');
  assert.ok(planningCost(game)(hex(8, 4)) > planningCost(game)(hex(7, 3)) + ANOMALY.avoidCost - 1);
  const miss = turns.perform(game, { type: 'probe', at: hex(5, 4) });
  assert.equal(miss.events[0].field, false);
  assert.match(describeEvents(miss.events), /Nothing strange/);
});

test('each kind has a heart event of its own, with a study option', () => {
  for (const kind of ANOMALY_IDS) {
    const list = EVENTS.list.filter((d) => d.anomaly === kind);
    assert.ok(list.length >= 1, kind);
    for (const d of list) assert.ok(d.options.some((o) => o.outcomes.every((out) => out.effects.some((e) => e.study === kind))), `${d.id}: studies ${kind}`);
  }
  const { game, world, turns } = setup();
  world.setAnomaly('stillwater', [hex(7, 4), hex(8, 4)]);
  world.setPoi(hex(7, 4), 'anomaly', 1, 'Quiet ground');
  game.player.position = hex(6, 4);
  const r = turns.perform(game, { type: 'interact', at: hex(7, 4) });
  assert.equal(r.ok, true, r.reason);
  assert.equal(game.scene.id, 'anomalyStillwaterPool');
  const studied = turns.perform(game, { type: 'eventChoose', option: 1 });
  assert.ok(studied.events.some((e) => e.type === 'anomalyStudied' && e.kind === 'stillwater'));
  assert.ok(isStudied(game, 'stillwater'));
});

test('the Glass Moth shows every field, and each leg of travel adds 1 Wake', () => {
  const { game, world, turns } = setup();
  world.setAnomaly('hollowLight', [hex(12, 7)]);
  assert.equal(knownAnomalyAt(game, hex(12, 7)), null);
  gainRelic(game, 'glassMoth');
  assert.ok(knownAnomalyAt(game, hex(12, 7)));
  const before = game.expedition.wake;
  let revealed = false;
  let pos = game.player.position;
  for (let i = 0; i < 8; i++) {
    pos = hexNeighbor(pos, 0);
    const r = turns.perform(game, { type: 'move', to: pos });
    if (r.events.some((e) => e.type === 'relicRevealed' && e.relic === 'glassMoth')) revealed = true;
    game.scene = null;
  }
  assert.ok(revealed, 'the catch shows on the first leg');
  assert.ok(game.expedition.wake > before);
});

test('saves keep what has been studied and probed, and refuse nonsense', () => {
  const w = createWorld('everwake', WORLD.radius);
  const game = createGame(w);
  const f = w.anomalies[0];
  game.progress.studied = ['drift'];
  game.zoneProgress.probed = [{ q: f.hexes[0].q, r: f.hexes[0].r }];
  const data = JSON.parse(JSON.stringify(serializeGame(game)));
  const back = restoreGame(data, { radius: WORLD.radius });
  assert.equal(back.ok, true, back.error);
  assert.deepEqual(back.game.progress.studied, ['drift']);
  assert.deepEqual(back.game.zoneProgress.probed, game.zoneProgress.probed);
  assert.equal(anomalyKnowledgeProblem({ studied: ['nope'] }, {}, w), 'studied anomalies must be distinct kinds');
  const bad = JSON.parse(JSON.stringify(data));
  bad.zones.firstLand.progress.probed = [{ q: 999, r: 0 }];
  assert.match(restoreGame(bad, { radius: WORLD.radius }).error, /probed/);
  assert.ok(Object.keys(ANOMALIES).every((k) => ANOMALIES[k].rule && ANOMALIES[k].about));
});

test('a lethal Wake step leaves the pack where the player fell, before Drift or Mirefog', () => {
  for (const kind of ['drift', 'mirefog']) {
    const { game, world, turns } = setup({ wake: 100 });
    const to = hex(7, 4);
    world.setAnomaly(kind, [hex(8, 4), to], 0);
    game.player.health = 1;
    game.expedition.hurtCarry = 3;
    game.expedition.mireCarry = ANOMALY.mireSteps - 1;
    const r = turns.perform(game, { type: 'move', to });
    assert.equal(r.interrupt.reason, 'defeat');
    assert.equal(game.progress.history.at(-1).cause, 'wake');
    assert.deepEqual(game.zoneProgress.remains[0].at, to);
    assert.ok(!r.events.some((e) => e.type.startsWith('anomaly')));
  }
});

test('a fatal Mirefog tick precedes the storm, while a surviving player can fall to it', () => {
  for (const health of [1, 2]) {
    const { game, world, turns } = setup();
    const to = hex(7, 4);
    world.setAnomaly('mirefog', [to]);
    game.player.health = health;
    game.expedition.mireCarry = ANOMALY.mireSteps - 1;
    game.expedition.wakestorm = { left: 1, struck: false };
    const r = turns.perform(game, { type: 'move', to });
    assert.equal(r.events.some((e) => e.type === 'wakestormStruck'), health === 2);
    assert.equal(game.progress.history.at(-1).cause, health === 1 ? 'mirefog' : 'wakestorm');
  }
});

test('probe keeps the enemy hex index in sync when luring', () => {
  const { game } = setup();
  const turns = createTurnSystem({ reactions: [] });
  game.player.inventory.items.stone = 1;
  const from = hex(9, 4);
  const wolf = game.enemies.add('wolf', from);
  const r = turns.perform(game, { type: 'probe', at: hex(8, 4) });
  assert.ok(r.ok, r.reason);
  const lured = r.events.find((e) => e.type === 'enemyLured');
  assert.ok(lured, 'wolf was lured');
  assert.equal(game.enemies.at(from), null, 'old hex is cleared in byHex');
  assert.equal(game.enemies.at(wolf.position), wolf, 'new hex is indexed in byHex');
});

test('Hollow Light does not set site guards hunting', () => {
  const { game, world, turns } = setup();
  world.setAnomaly('hollowLight', [hex(7, 4)]);
  const guard = game.enemies.add('wolf', hex(9, 4), undefined, { site: hex(9, 4) });
  const r = turns.perform(game, { type: 'move', to: hex(7, 4) });
  assert.ok(r.ok, r.reason);
  assert.equal(guard.mode, 'idle', 'site guard stays idle');
});
