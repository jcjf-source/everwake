/** What stands and burns on Lantern Isle at each stage, when its ship sails in, and when the sea view behind it rests:
 * render/isle/stage.js `dress`, lights.js, ui/isleHome.js, ui/fleet.js and render/voyageView.js. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startAtHarbour } from '../tools/previewReach.js?orders';
import { createTurnSystem } from '../src/core/game.js';
import { REGIONS } from '../src/data/archipelago.js';
import { gunzipGlb } from '../src/render/glbLoader.js';
import { readCairn } from '../src/render/cairn/model.js';
import { lighting } from '../src/render/cairn/light.js';
import { buildings, states } from '../src/render/isle/plan.js';
import { isleVisit } from '../src/render/isle/visit.js';
import { dress } from '../src/render/isle/stage.js';
import { makeLights } from '../src/render/isle/lights.js';
import { voyageView } from '../src/render/voyageView.js';
import { fleetPanel } from '../src/ui/fleet.js';

const model = (await gunzipGlb(readFileSync(new URL('../assets/harbour/isle.glb.gz', import.meta.url)))).buffer;
const names = readCairn(model).map((m) => m.name);
const harbour = (level) => ({ harbour: Object.fromEntries(buildings.map((id) => [id, level])) });
const SUNK = [[{}, false], [{ season: 0, finished: false }, false], [{ finished: true }, true], [{ season: 1 }, true]];

/** The model's meshes as the stage has them, dressed for `ship`. */
function dressed(ship) {
  const { material } = lighting(), meshes = new Map(names.map((name) => [name, { name, visible: null, material: material() }]));
  dress(meshes, isleVisit(ship));
  return meshes;
}

test('each building is drawn in one form alone, and nothing burns in a ruin', () => {
  for (const [level, state] of states.entries()) {
    const meshes = dressed(harbour(level)), drawn = names.filter((n) => meshes.get(n).visible);
    for (const id of buildings) assert.deepEqual(drawn.filter((n) => states.includes(n.split(':')[0]) && n.endsWith(':' + id)), [`${state}:${id}`]);
    assert.ok(!drawn.includes('look:nell') && !drawn.includes('lamp:beacon'));
  }
  const ruins = dressed({});
  for (const id of buildings) assert.equal(ruins.get('ruin:' + id).material.uniforms.lightUp.value, 0, id);
});

test('the keepers’ lanterns stand dark, glass and glow, until the Leviathan has fallen', () => {
  const lights = makeLights(lighting().uniforms), haze = lights.group.children.find((o) => o.geometry?.attributes.spot);
  const glow = (ship) => { lights.show(isleVisit(ship)); lights.draw(3); return haze.geometry.instanceCount; };
  const dark = glow({});
  for (const level of [0, 1]) for (const [ship, lit] of SUNK) {
    const lanterns = dressed({ ...harbour(level), ...ship }).get('lanterns');
    assert.equal(lanterns.visible, true, 'there from the start');
    assert.equal(lanterns.material.uniforms.lightUp.value, Number(lit), JSON.stringify(ship));
    // (With the lighthouse dark no beam catches the glass, so every lantern's glow is one more spot.)
    if (!level) assert.equal(glow(ship) > dark, lit, JSON.stringify(ship));
  }
  lights.dispose();
});

/** A thing of the page that takes whatever is done to it. What is set on it stays; the rest is more of the same. */
function loose(own = {}) {
  const kept = new Map(Object.entries(own));
  const it = new Proxy(function () {}, {
    get: (_, key) => kept.has(key) ? kept.get(key) : key === Symbol.toPrimitive ? () => 0 : key === Symbol.iterator ? function* () {} : key === 'then' ? undefined : it,
    set: (_, key, value) => { kept.set(key, value); return true; },
    has: () => true, apply: () => it, construct: () => it,
  });
  return it;
}

globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.document = loose({ activeElement: null });
globalThis.getComputedStyle = () => loose();
globalThis.devicePixelRatio = 1;
globalThis.Path2D = class { constructor() { return loose(); } };
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};

const start = startAtHarbour('everwake'), turns = createTurnSystem();
assert.ok(turns.perform(start, { type: 'fleet', id: 'commission' }).ok);
start.ship.chains = 1;
start.ship.taken.push(...REGIONS[0]);

const settled = () => new Promise((r) => setTimeout(r, 5));
/** The ship's dialog opened at Lantern Isle, with a stand-in for its picture. `rests` is what the view behind was told. */
function dock(game) {
  const visits = [], rests = [];
  let picture;
  const makeIsle = (told) => {
    picture = told;
    return { update: (visit) => visits.push(visit), show() {}, hide() {}, focus() {}, dispose() {} };
  };
  const view = { rest: (on) => rests.push(on), inspect() {}, scout() {}, invalidate() {} };
  const dialog = loose({ dataset: {}, open: true }), sound = loose();
  const panel = fleetPanel(dialog, { game, view, makeIsle, isle: { worn: {} }, quality: {}, ambience: sound, sfx: sound, plot() {} }, () => panel.render());
  panel.reset();
  panel.render();
  return { visits, rests, panel, ready: () => { picture.ready(); return settled(); }, lost: () => { picture.lost(); return settled(); } };
}

test('the ship sails in once for each voyage, however often the dock is opened', async () => {
  const arrivals = async () => {
    const { visits, panel, ready } = dock(start);
    await ready();
    panel.render();
    panel.close();
    return visits.filter((v) => v.arriving).length;
  };
  await arrivals();
  assert.equal(await arrivals(), 0, 'opened again');
  start.ship.trip++;
  assert.equal(await arrivals(), 1, 'home from a voyage');
  assert.equal(await arrivals(), 0, 'and opened again');
});

test('the sea view is told to rest while the island is drawn, and to wake when it goes', async () => {
  const { rests, ready, lost } = dock(start);
  assert.equal(rests.at(-1), false, 'the island is still on its way');
  await ready();
  assert.equal(rests.at(-1), true);
  await lost();
  assert.equal(rests.at(-1), false);
});

test('a sea view at rest asks for no frame, and draws again once woken', (t) => {
  const asked = new Map();
  let id = 0;
  t.mock.method(globalThis, 'requestAnimationFrame', (draw) => { asked.set(++id, draw); return id; });
  t.mock.method(globalThis, 'cancelAnimationFrame', (it) => { asked.delete(it); });
  const water = loose({ getContext: () => null }), view = voyageView(water, loose(), start.ship, start.world);
  view.rest(false);
  view.rest(true);
  assert.equal(asked.size, 0);
  view.invalidate();
  assert.equal(asked.size, 0);
  view.rest(false);
  assert.equal(asked.size, 1);
  view.rest(true);
  assert.equal(asked.size, 0);
});
