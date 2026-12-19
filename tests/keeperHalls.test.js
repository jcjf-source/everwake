/** The entrance, the room, the camera and targeting use the same live models and projection. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASPECTS, ASPECT_IDS } from '../src/data/enemies.js';
import { hexToPixel } from '../src/world/hex.js';
import { FOG } from '../src/world/mapMemory.js';
import { LINEUP_PLAYER, lineupHex, lineupTiles, lineupTiltView, stairView } from '../src/render/battleArt.js';
import { BASE_HEX_SIZE as B } from '../src/render/camera.js';
import { buildModel } from '../src/render/figureModels.js';
import { ENEMY_MODEL_TOP, mapFigures } from '../src/render/figurePlace.js';
import { chamberBackdrop, giantView, onGiant } from '../src/render/giantBattle.js';
import { glClipMatrix, glToScreen } from '../src/render/glCamera.js';
import { crossingFrame, gateFrame, hallFrame } from '../src/render/keeperHall.js';
import { createTiltView, project, unproject } from '../src/render/tiltView.js';
import { isOpening } from '../src/ui/bossStage.js';

const guardians = [...ASPECT_IDS.map(id => [id, ASPECTS[id].keeper]), ['stair', 'stairWarden']];
const devices = [[1280, 800, 76, 425], [390, 844, 85, 401], [844, 390, 48, 214], [320, 568, 45, 150]];
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} should be near ${b}`);
const origin = { q: 0, r: 0 };
const foe = lineupHex(0);

test('no guardian is standing on the map or before a gate, and the hall behind it holds a giant', () => {
  for (const [id, type] of guardians) {
    const stair = id === 'stair';
    const site = {
      at: origin, poi: { ...origin, type: stair ? 'pass' : 'ruins' }, left: 1,
      ...(stair ? { def: { guardian: type }, foot: { q: -1, r: 1 }, cracked: ['thorn', 'iron'], seals: { won: 2, needed: 2 } } : { hall: id, keeper: type }),
    };
    const view = createTiltView({ x: 0, y: 0, zoom: 2 }, 800, 600);
    const map = mapFigures({ view, cells: [origin], player: site.foot ?? origin, poiAt: () => site });
    const gate = gateFrame(site, { has: () => true, tileAt: h => ({ ...h, terrain: 'rocky' }) }, 800, 600, {});
    for (const frame of [map, gate]) {
      assert.ok(frame.figures.some(f => f.key.startsWith('gate:' + id)));
      assert.ok(!frame.figures.some(f => f.key === type));
    }
    const crossing = crossingFrame(gate, 0.8);
    assert.equal(crossing.figures[0], gate.figures[0], 'the arch stays put');
    assert.ok(crossing.view.zoom > gate.view.zoom);
    assert.ok(crossing.figures.some((f, i) => f.slide !== undefined && f !== gate.figures[i]));
    const room = hallFrame(id, type, site.cracked ?? [], 800, 600);
    const giant = room.figures.find(f => f.key === type);
    const hero = room.figures.find(f => f.key === 'player');
    assert.ok(giant.scale * ENEMY_MODEL_TOP[type] > hero.scale * 1.12 * (stair ? 6 : 5));
    for (const leaf of gate.figures.filter(f => f.slide !== undefined)) {
      const model = buildModel(leaf.key);
      assert.ok(model.attributes.position.count > 0);
      model.dispose();
    }
    const visible = map.figures.find(f => f.key.startsWith('gate:'));
    const door = visible.key;
    const fog = { stateAt: () => FOG.UNKNOWN };
    const distant = mapFigures({ view, cells: [origin], fog, sighted: [site] }).figures.find(f => f.key === door);
    for (const prop of ['x', 'z', 'turn', 'scale']) near(distant[prop], visible[prop]);
    for (const key of [room.figures[0].key, door, door.replace(/sealed|ajar/, 'open')]) {
      const model = buildModel(key);
      model.computeBoundingBox();
      assert.ok(model.boundingBox.max.y > 2.5, key);
      assert.ok(model.attributes.position.count > 0 && model.attributes.position.count < 90000, key);
      model.dispose();
    }
  }
});

function viewFor(type, [w, h, top, foot], pose, drop = 1, company = []) {
  const base = lineupTiltView(lineupTiles(1), w, h, 88, 'rocky', h - foot, top, 1);
  const view = type === 'stairWarden' ? stairView(base, { terrain: 'rocky' }, w, h, top, foot) : base;
  return giantView(view, LINEUP_PLAYER, foe, { type, pose }, top, foot, drop, company);
}
const point = (v, at, rise) => {
  const p = hexToPixel(at, B);
  return project(v, p.x, p.y, v.heightAt(at) + rise * B);
};

test('the drop reaches boot height, keeps the giant under the HUD and leaves room for a lifted weapon', () => {
  for (const [id, type] of guardians) for (const device of devices) {
    const [w, h, top, foot] = device;
    const start = viewFor(type, device, 'idle', 0);
    const view = viewFor(type, device, 'idle');
    assert.ok(start.squash > view.squash && start.zoom < view.zoom);
    near(view.toScreen(LINEUP_PLAYER).y, foot);
    const head = point(view, foe, ENEMY_MODEL_TOP[type] * view.giant.scale);
    const boots = view.toScreen(foe);
    const player = point(view, LINEUP_PLAYER, 1.12 * view.giant.hero);
    assert.ok(head.y >= top - 2 && head.x > 0 && head.x < w, `${type} ${w}x${h} head at ${head.y}`);
    if (h > 600) assert.ok((boots.y - head.y) / (foot - player.y) >= (id === 'stair' ? 6 : 5));
    assert.ok(onGiant(view, boots, head.x, head.y + 4));
    assert.ok(!onGiant(view, boots, player.x, player.y));
    if (id === 'stone' || id === 'iron') {
      const raised = viewFor(type, device, 'heavy');
      assert.ok(raised.zoom < view.zoom);
      near(raised.giant.scale, view.giant.scale);
      near(raised.giant.hero, view.giant.hero);
    }
    if (id !== 'stair') {
      const backdrop = v => chamberBackdrop(v, 0).figures;
      assert.deepEqual(backdrop(view), backdrop(start), 'the architecture stays put during the camera move');
    }
  }
});

test('world projection and WebGL agree from above the room through the final low shot', () => {
  for (const [, type] of guardians) for (const device of devices) for (const t of [0, 0.25, 0.6, 1]) {
    const v = viewFor(type, device, 'guard', t);
    const matrix = glClipMatrix(v);
    for (const at of [LINEUP_PLAYER, foe]) {
      const p = hexToPixel(at, 1);
      for (const rise of [0, 0.25, 1.3]) {
        const visible = point(v, at, rise);
        const gl = glToScreen(matrix, v, p.x, v.heightAt(at) / B + rise, p.y);
        near(visible.x, gl.x);
        near(visible.y, gl.y);
        assert.ok(Math.abs(gl.depth) < 1);
        if (rise === 0) {
          const floor = unproject(v, visible.x, visible.y, v.heightAt(at));
          near(floor.x, p.x * B);
          near(floor.y, p.y * B);
        }
      }
    }
  }
});

test('the weakened Warden still rises, companions fit beside the keeper and ordinary fights retain their camera', () => {
  const wounded = { type: 'stairWarden', health: 176, maxHealth: 220, cracked: ASPECT_IDS };
  assert.ok(isOpening(1, wounded) && !isOpening(2, wounded));
  assert.ok(!isOpening(1, { ...wounded, health: 152 }));
  for (const device of devices) {
    const company = [lineupHex(1), lineupHex(2)];
    const v = viewFor('ironKeeper', device, 'guard', 1, company);
    const xs = [LINEUP_PLAYER, foe, ...company].map(at => v.toScreen(at).x);
    assert.ok(xs[0] > 25 && xs.at(-1) < v.width - 25 && xs.every((x, i) => !i || x > xs[i - 1] + 30));
  }
  const ordinary = lineupTiltView(lineupTiles(1), 800, 600);
  assert.equal(giantView(ordinary, LINEUP_PLAYER, foe, { type: 'wolf' }, 65, 355), ordinary);
});
