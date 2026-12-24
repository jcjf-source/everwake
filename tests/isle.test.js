import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../src/vendor/three.module.min.js';
import { gunzipGlb } from '../src/render/glbLoader.js';
import { readCairn } from '../src/render/cairn/model.js';
import { buildings, states, sites, offset, tilt } from '../src/render/isle/plan.js';
import { isleVisit, wornGear, standing, destination, framing, fit, landfall, backdrop, painting, celebration } from '../src/render/isle/visit.js';
import { TURN, TIP } from '../src/render/isle/controller.js';
import { pointCamera } from '../src/render/isle/stage.js';
import { makeMooring } from '../src/render/isle/mooring.js';
import { makeLights } from '../src/render/isle/lights.js';
import { makeTide } from '../src/render/isle/tide.js';
import { lighting } from '../src/render/cairn/light.js';
import { makePierShip } from '../src/render/isle/ships.js';
import { qualityProfile } from '../src/core/quality.js';

const model = (await gunzipGlb(readFileSync(new URL('../assets/harbour/isle.glb.gz', import.meta.url)))).buffer;
const names = readCairn(model).map((m) => m.name);
const at = (level, more) => ({ harbour: Object.fromEntries(buildings.map((id) => [id, level])), ...more });
const mended = (id, level, lamp) => ({ harbour: { [id]: level, ...(lamp && { lamp: true }) } });
/** What the dialog leaves for the picture: a phone upright (two of them), one on its side, and a wide screen. */
const BOXES = [[390, 270], [320, 205], [422, 350], [845, 748], [1300, 850]].map(([w, h]) => ({ w, h, top: 0, right: 0, bottom: 0, left: 0 }));
const seen = (visit) => new Set(names.filter((n) => standing(n, visit)));

test('a save without repairs is an island of ruins, with one of each building and nobody else ashore', () => {
  for (const ship of [undefined, null, {}, { harbour: {} }]) {
    const v = isleVisit(ship);
    assert.deepEqual(v.levels, { refuge: 0, forge: 0, beacon: 0, chart: 0, yard: 0 });
    assert.equal(v.lamp || v.lanterns, false);
    assert.equal(v.hull.id, 0);
    for (const id of buildings) assert.ok(seen(v).has('ruin:' + id), id);
  }
  for (const [level, state] of states.entries()) {
    const shown = seen(isleVisit(at(level)));
    for (const id of buildings) assert.deepEqual([...shown].filter((n) => n.endsWith(':' + id)), [`${state}:${id}`]);
  }
  assert.equal(standing('look:nell', isleVisit(at(2))), false);
});

test('the great lamp stands on the whole lighthouse, and the keepers’ lanterns wait for the Leviathan', () => {
  const lamp = isleVisit({ harbour: { ...at(2).harbour, lamp: true } });
  assert.ok(seen(lamp).has('lamp:beacon') && seen(lamp).has('whole:beacon'));
  assert.ok(!seen(isleVisit(at(2))).has('lamp:beacon'));
  assert.equal(lamp.lanterns, false);
  assert.ok(seen(lamp).has('lanterns'), 'dark, but there');
  assert.equal(isleVisit({ finished: true }).lanterns, true);
  assert.equal(isleVisit({ season: 1 }).lanterns, true);
  assert.equal(isleVisit({ season: 0, finished: false }).lanterns, false);
});

test('a visit changes nothing it was made from, and knows her fittings from everything else', () => {
  const ship = Object.freeze({ hullId: 3, ranks: Object.freeze({ guns: 2 }), refits: Object.freeze({ 3: 1 }), banner: 2, silver: 40, ...at(1) });
  const v = isleVisit(ship);
  assert.equal(v.hull.id, 3);
  assert.equal(isleVisit({ ...ship, silver: 900, harbour: {} }).hull.key, v.hull.key, 'silver is not seen on her');
  assert.notEqual(isleVisit({ ...ship, ranks: { guns: 3 } }).hull.key, v.hull.key);
  assert.notEqual(isleVisit({ ...ship, hullId: 1 }).hull.key, v.hull.key);
  assert.equal(isleVisit(ship, { open: 'nowhere', look: 'toString' }).open, null);
  assert.equal(isleVisit(ship, { look: 'toString' }).look, null);
});

test('what the captain wears lies by the fire', () => {
  const worn = [{ slot: 'weapon', def: { id: 'ashStaff' } }, { slot: 'armor', def: { id: 'x', base: 'ringMail' } }, { slot: 'offhand', def: { id: 'buckler' } }];
  const { gear, mail } = wornGear(worn);
  assert.deepEqual(gear, ['staff', 'armor', 'shield']);
  assert.equal(mail, true);
  assert.deepEqual([...seen(isleVisit({}, { gear }))].filter((n) => n.startsWith('gear:')).sort(), ['gear:armor', 'gear:shield', 'gear:staff']);
  assert.deepEqual(wornGear(), { gear: [], mail: false });
});

test('every place can be tapped in every state, and rock and water cannot', () => {
  for (const level of [0, 1, 2]) {
    const v = isleVisit(at(level), { gear: ['blade'] });
    for (const id of buildings) for (const [i, state] of states.entries()) {
      assert.deepEqual(destination(`${state}:${id}`, v), i === level ? { station: id } : null);
    }
    assert.deepEqual(destination('boat', v), { station: 'boat' });
    for (const n of ['hearth', 'wanderer', 'look:cloak', 'gear:blade']) assert.deepEqual(destination(n, v), { station: 'fire' });
    for (const n of ['', undefined, 'island', 'lanterns', 'lamp:beacon', 'gear:staff']) assert.equal(destination(n, v), null);
  }
  assert.deepEqual(destination('lamp:beacon', isleVisit({ harbour: { beacon: 2, lamp: true } })), { station: 'beacon' });
});

const camera = new THREE.PerspectiveCamera();
const project = (view, box, p) => {
  pointCamera(camera, view, box);
  const v = new THREE.Vector3(...p).project(camera);
  return [(v.x + 1) / 2 * box.w, (1 - v.y) / 2 * box.h];
};
const inside = (box, [x, y], margin = 0) => x > box.left + margin && x < box.w - box.right - margin && y > box.top + margin && y < box.h - box.bottom - margin;

test('the whole island fits every picture the dialog has for it, the great lamp’s crown included', () => {
  for (const box of BOXES) for (const lamp of [false, true]) {
    const view = fit(framing(isleVisit({ harbour: { beacon: 2, lamp } })), box);
    const edges = { west: [-7.3, .4, 1], east: [8, .7, 3.2], top: [.18, lamp ? 8.22 : 7.7, -2.95], bow: [3.6, .4, 5.7], keel: [1.35, 0, 6.6] };
    for (const [name, p] of Object.entries(edges)) assert.ok(inside(box, project(view, box, p)), `${name} at ${box.w}x${box.h}, lamp ${lamp}: ${project(view, box, p)}`);
  }
});

test('each place is in the middle of its own view and large enough to see', () => {
  for (const box of BOXES) for (const [id, site] of Object.entries(sites)) {
    const view = fit(framing(isleVisit(at(2), { look: id })), box);
    const [x, y] = project(view, box, offset(site, ...site.look));
    assert.ok(Math.abs(x - box.w / 2) < 1 && Math.abs(y - box.h / 2) < 1, id);
    const [left] = project(view, box, offset(site, -1, ...site.look.slice(1))), [right] = project(view, box, offset(site, 1, ...site.look.slice(1)));
    const home = fit(framing(isleVisit(at(2))), box);
    const [l] = project(home, box, offset(site, -1, ...site.look.slice(1))), [r] = project(home, box, offset(site, 1, ...site.look.slice(1)));
    assert.ok(right - left > 1.6 * (r - l), `${id} grows at ${box.w}x${box.h}`);
  }
});

test('panels that lie over the canvas push the view into what they leave free', () => {
  const box = { w: 1280, h: 748, top: 20, right: 430, bottom: 80, left: 0 };
  const view = fit(framing(isleVisit(at(2))), box), [x, y] = project(view, box, view.centre);
  assert.ok(Math.abs(x - 425) < 1 && Math.abs(y - 344) < 1, `${x}, ${y}`);
  assert.ok(inside(box, project(view, box, [8, .7, 3.2])) && inside(box, project(view, box, [-7.3, .4, 1])));
});

test('the painting covers the canvas however the island is turned, with its sun and the sea’s edge in it', () => {
  for (const box of BOXES) for (const look of [null, ...Object.keys(sites)]) {
    const f = framing(isleVisit({}, { look }));
    for (const yaw of [-TURN, 0, TURN]) for (const tip of [TIP[0], 0, TIP[1]]) {
      const b = backdrop({ yaw: f.yaw + yaw, pitch: f.pitch + tip }, box), where = `${look} ${yaw} ${tip} ${box.w}`;
      assert.ok(b.left <= .001 && b.top <= .001 && b.left + b.width >= box.w - .001 && b.top + b.height >= box.h - .001, where);
      assert.ok(Math.abs(b.width / b.height - painting.ratio) < 1e-9);
      assert.ok(b.sun > 0 && b.sun < .5 && b.line > .15 && b.line < .55, where);
    }
  }
  const level = backdrop({ yaw: 0, pitch: tilt }, BOXES[0]);
  assert.ok(backdrop({ yaw: 0, pitch: tilt - .2 }, BOXES[0]).line > level.line, 'looking up, the sea’s edge sinks');
});

test('the ship comes in under a camera that has not settled yet', () => {
  const view = fit(framing(isleVisit({})), BOXES[0]), from = landfall(view);
  for (const key of ['zoom', 'yaw', 'pitch']) assert.notEqual(from[key], view[key]);
  assert.deepEqual(view, fit(framing(isleVisit({})), BOXES[0]), 'and the place it settles on is untouched');
  assert.equal(isleVisit({}, { arriving: true }).arriving, true);
});

test('only a repair or the lamp gained with its place open is celebrated', () => {
  const v = (ship, open) => isleVisit(ship, { open });
  const yard1 = v(mended('yard', 1), 'yard');
  assert.equal(celebration(null, yard1), null, 'the first look at a save');
  const up = celebration(v({}, 'yard'), yard1);
  assert.deepEqual([up.station, up.kind, up.level, up.at], ['yard', 'level', 1, sites.yard.at]);
  assert.equal(celebration(yard1, v(mended('yard', 2), 'yard')).level, 2);
  assert.equal(celebration(yard1, v(mended('yard', 1), 'yard')), null, 'an order that was refused');
  assert.equal(celebration(yard1, v({}, 'yard')), null, 'an older save');
  assert.equal(celebration(v({}, 'forge'), yard1), null, 'opened just now');
  assert.equal(celebration(v({}, 'forge'), v(mended('yard', 1), 'forge')), null, 'another building');
  assert.equal(celebration(v({}, null), v(mended('yard', 1), null)), null);
  const lit = v(mended('beacon', 2, true), 'beacon'), lamp = celebration(v(mended('beacon', 2), 'beacon'), lit);
  assert.equal(lamp.kind, 'lamp');
  assert.ok(lamp.at[1] > 6 && lamp.at[1] < 7, 'at the lens');
  assert.equal(celebration(lit, lit), null);
  assert.equal(celebration(v(mended('refuge', 1), 'refuge'), v(mended('refuge', 1, true), 'refuge')), null);
});

test('the light follows the repairs: dark, then a lamp, then fires and a beam, then a stronger one', () => {
  const { uniforms: u } = lighting(), lights = makeLights(u);
  const own = [1, 2, 3, 4, 5, 7]; // (the lights of the five buildings; 0 is the hearth and 6 the quay's lamp)
  const burn = (ship) => { lights.show(isleVisit(ship)); lights.draw(3); return [...u.warmth.value]; };
  const ruin = burn({}), first = burn(at(1)), whole = burn(at(2)), lamp = burn({ harbour: { ...at(2).harbour, lamp: true } });
  assert.ok(own.every((i) => ruin[i] === 0) && ruin[0] > 1 && ruin[6] > 0);
  assert.ok(own.every((i) => first[i] < .5 * whole[i]) && own.some((i) => first[i] > 0));
  assert.ok(lamp[2] > whole[2] && lamp[1] === whole[1]);
  for (const v of u.warmth.value) assert.ok(Number.isFinite(v));
  lights.dispose();
});

test('every hull lies at the quay with both lines fast, and the foam where she meets the water', () => {
  const { uniforms, material } = lighting(), posts = [[-.7, .76, 4.5], [3.1, .76, 4.5]];
  const mooring = makeMooring(posts), sea = makeTide(uniforms.time, qualityProfile('low'));
  let long = 0;
  for (let id = 0; id <= 6; id++) {
    const ship = makePierShip(id, uniforms, isleVisit({ hullId: id }).hull.ship, { material });
    ship.object.position.set(...sites.boat.at);
    ship.object.rotation.set(0, sites.boat.yaw, 0, 'YXZ');
    ship.object.updateMatrixWorld();
    mooring.tie(ship);
    mooring.move(ship.object);
    for (const [i, { geometry }] of mooring.group.children.entries()) {
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox;
      assert.ok(min.x < posts[i][0] + .05 && max.x > posts[i][0] - .05 && max.y > .85, `hull ${id}, line ${i}`);
      assert.ok(max.x - min.x < 3 && max.z < 7.5);
    }
    sea.float(ship);
    const { hull } = sea.water.material.uniforms;
    assert.ok(hull.value.z >= long * .95 && hull.value.w > .2 && hull.value.w < hull.value.z, `hull ${id}`);
    long = hull.value.z;
    ship.dispose();
  }
  mooring.move(new THREE.Object3D(), 0);
  assert.equal(mooring.group.visible, false, 'no lines while she is still coming in');
});

test('a finger just off a building opens the nearest one', async () => {
  const { nearest } = await import('../src/render/isle/controller.js');
  // The workshop is ten pixels up, the shipyard one to the right.
  const at = (dx, dy) => dx >= 1 ? 'yard' : dy <= -10 ? 'forge' : null;
  assert.equal(nearest(at, 11), 'yard');
  assert.equal(nearest(at), null, 'a mouse has to be on it');
  assert.equal(nearest((dx, dy) => dx === 0 && dy === 0 ? 'chart' : 'yard', 11), 'chart');
  assert.equal(nearest(() => null, 11), null);
});
