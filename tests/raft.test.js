/** The Raft under the wanderer (render/figurePlace.js raftUnder, render/carvedRaft.js). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hexWorld, mapFigures, raftUnder } from '../src/render/figurePlace.js';
import { RAFT_BOB, RAFT_DECK } from '../src/render/carvedRaft.js';
import { BASE_HEX_SIZE } from '../src/render/camera.js';
import { createTiltView, terrainHeight } from '../src/render/tiltView.js';

const LAND = { q: 0, r: 0 }; const WADE = { q: 1, r: 0 }; const DEEP = { q: 2, r: 0 }; const DEEP2 = { q: 3, r: 0 };
const KINDS = { '0,0': 'grassland', '1,0': 'shallowWater', '2,0': 'deepWater', '3,0': 'deepWater' };
const tileAt = (h) => ({ terrain: KINDS[`${h.q},${h.r}`] ?? 'grassland' });
const view = createTiltView({ x: 0, y: 0, angle: 0, zoom: 1.33 }, 390, 844, (h) => terrainHeight(tileAt(h).terrain));
const frame = (over) => ({ view, cells: [], fog: null, sanctuary: null, playerMotion: null, playerCameFrom: null, poiAt: () => null, enemies: [], tileAt, raft: true, ...over });
const step = (from, to, k) => frame({ player: to, playerMotion: { from, to, t: k, k, hop: 0.2 } });
const figures = (f) => { const all = mapFigures(f).figures; return { me: all.find((x) => x.key === 'player'), raft: all.find((x) => x.key === 'raft') }; };
/** A carriage in full stride (render/gait.js). */
const striding = () => ({ lift: 0.1, lean: 0.2, sx: 1.1, sy: 0.9, turn: 0.5, swing: { fwd: 0, side: 0 }, trail: { back: 0, side: 0 }, rest: 0, stride: { phase: 1, amount: 1, run: 1 } });

test('standing on water, the wanderer stands on the raft, and they rise and settle together', () => {
  const { me, raft } = figures(frame({ player: DEEP }));
  const c = hexWorld(DEEP);
  assert.deepEqual([raft.x, raft.z, raft.y], [c.x, c.z, 0]);
  assert.ok(Math.abs(me.y - RAFT_DECK) < 1e-9 && me.x === raft.x && me.z === raft.z && me.turn === raft.turn);
  assert.equal(me.bob, RAFT_BOB);
  assert.equal(me.rest, 1);
});

test('from water to water it carries them: no step, lift or lean', () => {
  for (const k of [0, 0.3, 0.5, 0.9]) {
    const { me, raft } = figures({ ...step(DEEP, DEEP2, k), playerPose: striding });
    assert.ok(Math.abs(me.y - RAFT_DECK) < 1e-9 && Math.abs(me.x - raft.x) < 1e-9, `aboard at ${k}`);
    assert.equal(me.walk, null);
    assert.deepEqual([me.lean, me.sx, me.sy, me.rest, me.turn, raft.turn], [0, 1, 1, 1, 0.5, 0.5]);
  }
});

test('they walk to it from the bank and off it at the far one, with no jump on the way', () => {
  for (const [from, to] of [[LAND, WADE], [WADE, LAND]]) {
    const on = to === WADE;
    const bank = view.heightAt(LAND) / BASE_HEX_SIZE;
    const early = figures({ ...step(from, to, on ? 0.1 : 0.9), playerPose: () => ({ ...striding(), lift: 0 }) });
    assert.ok(Math.abs(early.me.y - bank) < 1e-9 && early.me.walk.amount === 1 && !early.me.bob, 'on foot on land');
    let last = null;
    for (let i = 0; i <= 100; i++) {
      const k = i / 100;
      const r = raftUnder(step(from, to, k));
      const { me } = figures({ ...step(from, to, k), playerPose: () => ({ ...striding(), lift: 0 }) });
      // (Never dragged up the bank: its middle keeps to the water's side of the step.)
      assert.ok(Math.hypot(r.x - hexWorld(LAND).x, r.z - hexWorld(LAND).z) > 1.2, `clear of the bank at ${k}`);
      if (last) assert.ok(Math.abs(me.y - last.y) < 0.04 && Math.hypot(me.x - last.x, me.z - last.z) < 0.03, `no jump at ${k}`);
      last = me;
    }
    const aboard = raftUnder(step(from, to, on ? 1 : 0));
    assert.equal(aboard.ride, 1);
  }
});

test('the shallows are waded without the raft; dry land, the insides of places and the Reach never show it', () => {
  assert.equal(raftUnder(frame({ player: WADE, raft: false })), null);
  assert.ok(raftUnder(frame({ player: WADE })));
  assert.ok(raftUnder(frame({ player: DEEP, raft: false })), 'deep water is crossed on nothing else');
  assert.equal(raftUnder(frame({ player: LAND })), null);
  assert.equal(raftUnder(frame({ player: DEEP, inside: {} })), null);
  assert.equal(raftUnder(frame({ player: DEEP, harbour: true })), null);
  assert.equal(figures(frame({ player: LAND })).raft, undefined);
});
