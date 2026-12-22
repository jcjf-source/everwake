import { test } from 'node:test';
import { singleWorldSave } from './helpers/saves.js';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { WORLD } from '../src/data/expeditionTuning.js';
import { BEARING } from '../src/data/research.js';
import { createGame } from '../src/core/game.js';
import { hexDistance, hexEquals } from '../src/world/hex.js';
import { finishExpedition } from '../src/systems/expedition.js';
import { checkBearing, takeBearing, openBearings, nearestField, createBearingReaction } from '../src/systems/fieldBearings.js';
import { reachable } from '../src/systems/leads.js';
import { researchView } from '../src/systems/research.js';
import { addItems } from '../src/systems/inventory.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { projectRow, bearingLines, describeBearing } from '../src/ui/researchText.js';
import { describeEvent } from '../src/ui/clockText.js';
import { atlasPlaces } from '../src/ui/atlas.js';

const world = createWorld('everwake', WORLD.radius);
const opts = { radius: WORLD.radius, makeWorld: () => world };

/** Home between expeditions with `insight`. */
function atHome(insight = 50) {
  const game = createGame(world);
  finishExpedition(game, { type: 'returned' });
  game.progress.insight = insight;
  return game;
}
const save = (game) => JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));

test('a bearing costs insight and circles the nearest field that can be walked to, without giving away its heart', () => {
  for (const kind of ['drift', 'stillwater', 'hollowLight']) {
    const game = atHome();
    const f = nearestField(game, kind);
    assert.ok(reachable(world).has(`${f.heart.q},${f.heart.r}`));
    for (const o of world.anomalies) {
      if (o.kind === kind && reachable(world).has(`${o.heart.q},${o.heart.r}`)) assert.ok(hexDistance(o.heart, world.sanctuary) >= hexDistance(f.heart, world.sanctuary));
    }
    const r = takeBearing(game, kind);
    assert.ok(r.ok);
    assert.equal(game.progress.insight, 50 - BEARING.cost);
    const [b] = openBearings(game);
    assert.ok(hexDistance(b.centre, f.heart) < BEARING.radius, 'the field is inside the circle');
    assert.deepEqual([b.kind, b.found, b.heart], [kind, false, null]);
    assert.deepEqual(r.event.at, b.centre);
  }
});

test('a bearing is refused on an expedition, when one is held, when nothing is left, or without the insight, changing nothing', () => {
  const out = createGame(world);
  out.progress.insight = 50;
  assert.equal(checkBearing(out, 'drift').reason, 'onExpedition');
  const game = atHome(BEARING.cost - 1);
  const refuse = (reason, kind = 'drift') => {
    const before = JSON.stringify([game.progress, game.zoneProgress]);
    assert.equal(takeBearing(game, kind).reason, reason);
    assert.equal(JSON.stringify([game.progress, game.zoneProgress]), before);
  };
  refuse('badTarget', 'nope');
  refuse('tooCostly');
  game.progress.insight = 50;
  takeBearing(game, 'drift');
  refuse('held');
  // Its field spent, the next nearest can be asked for; with all of them spent there is none.
  const first = nearestField(game, 'drift');
  game.changes.recordPoiUse(first.heart);
  assert.deepEqual(openBearings(game), []);
  assert.ok(takeBearing(game, 'drift').ok);
  assert.notEqual(openBearings(game)[0].field, first.id);
  assert.equal(game.zoneProgress.bearings.length, 1, 'the old one is replaced');
  for (const f of world.anomalies) if (f.kind === 'drift' && !game.changes.poiUsesTaken(f.heart)) game.changes.recordPoiUse(f.heart);
  refuse('none');
});

test('coming into sight of the field finds it once, stops the walk and points the atlas at its heart', () => {
  const game = atHome();
  takeBearing(game, 'drift');
  const { heart } = nearestField(game, 'drift');
  const entry = () => atlasPlaces(game).find((p) => p.id === 'lead/bearing-drift');
  assert.equal(entry().type, 'Search area');
  assert.deepEqual(entry().at, openBearings(game)[0].centre);
  game.expedition.status = 'active';
  const react = createBearingReaction();
  assert.equal(react(game), undefined);
  game.memory.reveal(heart, 0);
  const r = react(game);
  assert.equal(r.interrupt.reason, 'lead');
  assert.match(describeEvent(r.events[0]), /Your bearing was good: Drift ground, \d+ hexes/);
  assert.equal(react(game), undefined, 'told once');
  assert.deepEqual(entry().at, heart);
  assert.equal(atlasPlaces(game).filter((p) => hexEquals(p.at, heart)).length, 1);
});

test('the Workbench says where a missing sample is found, and offers the bearing until it is held or not needed', () => {
  const game = atHome();
  const raft = () => projectRow(researchView(game).projects.find((p) => p.id === 'raft'));
  assert.equal(raft().hint, 'Drift sample: found where the air runs like a river');
  assert.equal(raft().bearing.disabled, false);
  assert.equal(raft().bearing.price, BEARING.cost);
  game.progress.insight = 0;
  assert.equal(raft().bearing.disabled, true, 'shown, but not to be had yet');
  game.progress.insight = 50;
  const r = takeBearing(game, 'drift');
  assert.match(describeBearing(r, world.sanctuary), /^A search circle is on your map, \d+ hexes .* of here \(10 insight\)$/);
  assert.equal(raft().bearing, null);
  const on = atlasPlaces(game).find((p) => p.id === 'lead/bearing-drift');
  assert.ok(raft().hint.includes(`${on.distance} hexes ${on.direction} of here`), 'the Workbench and the atlas give the same way');
  assert.match(raft().hint, /^Drift sample: look inside the circle on your map, \d+ hexes/);
  assert.match(bearingLines(openBearings(game), world.sanctuary)[0].text, /The search circle is \d+ hexes/);
  addItems(game.player.inventory, { driftSample: 1 });
  assert.equal(raft().hint, '');
  const rope = projectRow(researchView(game).projects.find((p) => p.id === 'rope'));
  assert.deepEqual([rope.hint, rope.bearing], ['', null], 'a project with no sample says nothing');
});

test('a world with no field of a kind says so, and sells no bearing', () => {
  const game = atHome();
  assert.equal(nearestField(game, 'mirefog'), null, 'this world has no Mirefog');
  assert.equal(checkBearing(game, 'mirefog').reason, 'none');
  const mask = projectRow(researchView(game).projects.find((p) => p.id === 'mask'));
  assert.match(mask.hint, /^Mirefog sample: no place for it is within your reach/);
  assert.equal(mask.bearing, null);
});

test('a nearest field already seen and understood is told for nothing', () => {
  const game = atHome();
  const { heart } = nearestField(game, 'drift');
  game.memory.reveal(heart, 0);
  assert.ok(checkBearing(game, 'drift').ok, 'seen, but not known to be a Drift');
  game.progress.studied = ['drift'];
  assert.deepEqual(checkBearing(game, 'drift'), { ok: false, reason: 'known', at: { ...heart } });
  const raft = projectRow(researchView(game).projects.find((p) => p.id === 'raft'));
  assert.match(raft.hint, /you know of a place, \d+ hexes/);
  assert.equal(raft.bearing, null);
});

test('bearings are saved, saves without any still load, and malformed ones are refused', () => {
  const game = atHome();
  assert.ok(restoreGame(save(game), opts).ok, 'a save from before bearings');
  takeBearing(game, 'drift');
  const back = restoreGame(save(game), opts);
  assert.ok(back.ok, back.error);
  assert.deepEqual(openBearings(back.game), openBearings(game));
  const bad = (f) => { const d = save(game); f(d.zones.firstLand.progress); return restoreGame(d, opts); };
  assert.match(bad((p) => { p.bearings[0].kind = 'mirefog'; }).error, /not on a field of its kind/);
  assert.match(bad((p) => { p.bearings[0].centre = { ...world.sanctuary, q: world.sanctuary.q + 1 }; }).error, /circle is malformed/);
  assert.match(bad((p) => { p.bearings.push({ ...p.bearings[0] }); }).error, /two bearings/);
  assert.match(bad((p) => { p.bearings[0].found = 1; }).error, /state is malformed/);
  // Carried over from an older version, one whose field is gone is let go, not refused.
  const imported = restoreGame(singleWorldSave(save(game)), opts);
  assert.ok(imported.ok, imported.error);
  assert.deepEqual(openBearings(imported.game), openBearings(game));
  const old = singleWorldSave(save(game), 51);
  old.progress.bearings.push({ kind: 'mirefog', field: 999, centre: { q: 0, r: 0 }, found: false });
  const carried = restoreGame(old, opts);
  assert.ok(carried.ok, carried.error);
  assert.equal(carried.game.zoneProgress.bearings.length, 1);
});
