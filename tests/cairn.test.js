import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { asciiGame } from './helpers/asciiMap.js';
import { UPGRADE_IDS, maxLevel } from '../src/data/upgrades.js';
import { PROJECTS, TOOL_IDS } from '../src/data/research.js';
import { SAGA_IDS } from '../src/systems/saga.js';
import { addItems } from '../src/systems/inventory.js';
import { recordTurn } from '../src/systems/expedition.js';
import { buildingsOf, doResearch } from '../src/systems/research.js';
import { toolsOf } from '../src/systems/tools.js';
import { upgradeView, buyUpgrade } from '../src/systems/progression.js';
import { nextStep } from '../src/ui/sagaText.js';
import { sceneLabel } from '../src/ui/sanctuaryText.js';
import { CANDLES, HEART_LIGHTS, STATIONS } from '../src/render/sanctuaryScene.js';
import { wandererColours } from '../src/render/wandererLook.js';
import { marks, plots, sites, tools } from '../src/render/cairn/plan.js';
import { readCairn } from '../src/render/cairn/model.js';
import { gunzipGlb } from '../src/render/glbLoader.js';
import { cairnVisit, destination, framing, celebration, horizonTransform } from '../src/render/cairn/visit.js';
import { windAt } from '../src/render/cairn/weather.js';
import { makePennant } from '../src/render/cairn/pennant.js';
import { approachCamera, cairnFps } from '../src/render/cairn/controller.js';
import { qualityProfile } from '../src/core/quality.js';
import { createFrameGate } from '../src/core/frameGate.js';
import { bandIndexAt } from '../src/systems/wake.js';

const shown = Object.keys(sites);
const model = (await gunzipGlb(readFileSync(new URL('../assets/sanctuary/cairn.glb.gz', import.meta.url)))).buffer;
const parts = new Map(readCairn(model).map((m) => [m.name, m]));

test('moving the Cairn uses the display on High and falls back to ambient pacing once still', () => {
  for (const [tier, rate] of [['high', 144], ['balanced', 60], ['low', 30]]) {
    const profile = qualityProfile(tier);
    const due = createFrameGate();
    function draws(second, moving) {
      let count = 0;
      for (let i = 0; i < 144; i++) {
        if (due((second + i / 144) * 1000, cairnFps(profile, moving))) count++;
      }
      return count;
    }
    assert.equal(draws(0, false), profile.ambientFps);
    assert.ok(Math.abs(draws(1, true) - rate) <= 1, tier);
    assert.ok(Math.abs(draws(2, false) - profile.ambientFps) <= 1, tier);
  }
});

test('station moves keep their timing across frame rates and settle on the exact pose', () => {
  const home = framing(cairnVisit({}));
  const target = framing(cairnVisit({}, { open: 'tent', portrait: true }));
  assert.equal(approachCamera(null, home, 0, false), home);
  for (const rite of [false, true]) {
    function move(fps, seconds) {
      let view = home;
      for (let i = 0; i < fps * seconds; i++) view = approachCamera(view, target, 1 / fps, rite);
      return view;
    }
    const slow = move(30, .5), fast = move(120, .5);
    assert.ok(slow.zoom > home.zoom && slow.zoom < target.zoom);
    for (const key of ['zoom', 'yaw', 'pitch']) assert.ok(Math.abs(slow[key] - fast[key]) < 1e-10);
    assert.ok(slow.centre.every((n, i) => Math.abs(n - fast.centre[i]) < 1e-10));
    assert.equal(move(60, 4), target);
  }
});

test('the pass keeps one sky from arrival through the rite and every station', () => {
  const css = readFileSync(new URL('../css/cairn.css', import.meta.url), 'utf8');
  const weather = ['dawn', 'dusk', 'moon', 'rain', 'storm'];
  for (const [i, wake] of [0, 25, 50, 75, 100].entries()) {
    const v = { banner: { band: bandIndexAt(wake) } };
    const { sky } = cairnVisit(v, { stage: 'arrival' });
    assert.equal(sky.name, weather[i]);
    const description = sceneLabel(['Lantern', 'Herb garden'], sky.name);
    assert.match(description, [/dawn/i, /dusk/i, /crescent moon/i, /rain sweeps/i, /red storm/i][i]);
    assert.match(description, /Lantern.*Herb garden.*station buttons/);
    assert.doesNotMatch(description, /undefined|\.\./);
    assert.equal(cairnVisit(v, { stage: 'rite' }).sky, sky);
    for (const open of shown) assert.equal(cairnVisit(v, { open }).sky, sky);
    const file = `cairn-${sky.name}.webp`;
    assert.ok(css.includes(file));
    const bytes = readFileSync(new URL(`../assets/sanctuary/${file}`, import.meta.url));
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  }
  assert.equal(cairnVisit({}).sky.name, 'dawn');
});

test('dragging or looking at a station never pans past the painted margins', () => {
  for (const open of [null, ...shown]) {
    const f = framing(cairnVisit({}, { open, portrait: true }));
    for (const dx of [-.66, 0, .66]) for (const dy of [-.155, 0, .244]) {
      const move = horizonTransform({ ...f, yaw: f.yaw + dx, pitch: f.pitch + dy });
      const [, x, y, scale] = move.match(/translate3d\(([-.\d]+)%, ([-.\d]+)%, 0\) scale\(([.\d]+)\)/);
      assert.ok(Math.abs(+x) <= 5 && +y >= -2 && +y <= 4 && +scale >= 1, move);
      assert.ok((+y - (+scale - 1) * 50) * 1.115 <= 2.5, 'upper edge of the landscape stays off screen');
    }
  }
});

test('gusts travel downwind even as they weaken, independently of redraw rate', () => {
  for (const wake of [0, .25, .5, .75, 1]) {
    let last = 0;
    const peaks = [];
    for (let t = .1; t < 60; t += .1) {
      const { speed, travel } = windAt(t, wake);
      const slope = (windAt(t + .001, wake).travel - windAt(t - .001, wake).travel) / .002;
      assert.ok(Math.abs(speed - slope) < .00001);
      assert.ok(speed > 0 && travel > last);
      last = travel;
      peaks.push(speed);
    }
    assert.ok(Math.max(...peaks) > 3 * Math.min(...peaks));
  }
  assert.ok(windAt(60, 1).travel > 2 * windAt(60, 0).travel);
});

test('the pennant moves on its fixed mast and belongs to the gate for picking', () => {
  const wind = { value: { x: 0, y: 0 } };
  const { mesh, fly } = makePennant({ wind }, { value: 0 });
  const visit = cairnVisit({}, { shown });
  assert.equal(destination(mesh.name, visit).station, 'gate');
  const { position, uv } = mesh.geometry.attributes;
  const rest = position.array.slice();
  for (const t of [0, 3, 7.1, 46]) {
    const { speed, travel } = windAt(t, 1);
    wind.value = { x: speed, y: travel };
    fly(t);
    assert.ok(position.array.every(Number.isFinite));
    assert.notEqual(position.getZ(position.count - 1), 0);
    for (let k = 0; k < position.count; k++) {
      if (uv.getX(k) <= 0) assert.deepEqual(position.array.slice(k * 3, k * 3 + 3), rest.slice(k * 3, k * 3 + 3));
    }
  }
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test('the shipped model has an indexed, lit mesh for every interactive piece', () => {
  assert.deepEqual(Object.keys(sites).sort(), Object.keys(STATIONS).sort());
  assert.deepEqual(Object.keys(plots).sort(), Object.values(PROJECTS).filter((p) => p.building).map((p) => p.id).sort());
  assert.deepEqual(Object.keys(tools).sort(), TOOL_IDS.slice().sort());
  assert.deepEqual(Object.keys(marks).sort(), SAGA_IDS.slice().sort());
  for (const [kind, keys] of Object.entries({
    build: Object.keys(plots), tool: TOOL_IDS, lamp: Object.keys(CANDLES), mark: SAGA_IDS, rune: UPGRADE_IDS,
  })) {
    for (const id of keys) assert.ok(parts.has(`${kind}:${id}`), id);
  }
  for (const name of ['gate', 'workbench', 'tent', 'armoury', 'hearth', 'heart', 'wanderer', 'look:cloak',
    'gear:armor', 'gear:staff', 'gear:blade', 'gear:shield', 'gear:case', 'gear:charm']) {
    assert.ok(parts.has(name), name);
  }
  for (const [name, { pos, index, pigment, bake }] of parts) {
    const n = pos.length / 3;
    assert.ok(n >= 3 && pos.every(Number.isFinite), name);
    assert.ok(index.length > 0 && index.length % 3 === 0 && index.every((i) => i < n), name);
    assert.equal(pigment.length, n * 4, name);
    assert.equal(bake.length, n * 4, name);
    assert.ok(bake.some((x, i) => i % 4 === 0 && x > 0), `skylight for ${name}`);
    if (name.startsWith('mark:')) {
      assert.ok(bake.some((x, i) => i % 4 === 3 && x > 220), `engraving in ${name}`);
    }
  }
});

test('the scene reader rejects incomplete transfers and missing binary chunks', () => {
  assert.throws(() => readCairn(new ArrayBuffer(0)), /Invalid/);
  assert.throws(() => readCairn(model.slice(0, 64)), /Invalid/);
  const copy = model.slice(0);
  const file = new DataView(copy);
  file.setUint32(24 + file.getUint32(12, true), 0, true);
  assert.throws(() => readCairn(copy), /Invalid Cairn data/);
});

test('a return lights only the remembered deeds until each step of the rite', () => {
  const state = {
    candles: [{ country: 'greenwood', lit: true }], heart: 'drift',
    saga: [{ id: 'home', lit: true }, { id: 'guard', lit: true }, { id: 'seal1', lit: false }],
    report: { outcome: 'defeated' }, banner: { band: 3 },
  };
  const arrival = cairnVisit(state, { stage: 'arrival', shown, pendingStones: ['guard'], pendingCandles: ['greenwood'] });
  assert.deepEqual([...arrival.marks], ['home']);
  assert.equal(arrival.candles.size, 0);
  assert.equal(arrival.lost, true);
  assert.equal(arrival.band, .75);
  assert.equal(arrival.heart, HEART_LIGHTS.drift);
  const rite = cairnVisit(state, { stage: 'rite', shown });
  assert.deepEqual([...rite.marks], ['home', 'guard']);
  assert.deepEqual([...rite.candles], ['greenwood']);
  assert.ok(celebration(arrival, rite));
  assert.equal(celebration(rite, rite), null);
  for (const name of parts.keys()) assert.equal(destination(name, rite), null);
  assert.equal(cairnVisit(state).lost, false);
});

test('closed stations, unbuilt projects and missing tools are never shortcuts', () => {
  const first = cairnVisit({}, { shown: ['stone', 'tent', 'gate'] });
  for (const name of ['workbench', 'armoury', 'heart', 'hearth', 'lamp:greenwood', 'tool:raft', 'build:stoneYard', 'island']) {
    assert.equal(destination(name, first), null);
  }
  assert.equal(destination('mark:home', first).station, 'gate');
  assert.equal(destination('mark:warden', first).station, 'stone');
  assert.equal(destination('rune:survivor', first).station, 'stone');
  assert.equal(destination('wanderer', first).portrait, true);
  assert.equal(nextStep({}, { shown }).station, 'tent');
  const home = cairnVisit({ buildings: Object.keys(plots), tools: TOOL_IDS }, { shown });
  for (const prop of [...Object.keys(plots), ...TOOL_IDS]) {
    const key = `${plots[prop] ? 'build' : 'tool'}:${prop}`;
    assert.deepEqual(destination(key, home), { station: 'workbench', prop });
    assert.equal(destination(key, first), null);
  }
});

test('preview, purchase, reload and research all reflect the actual game state', () => {
  const { game } = asciiGame(['S . .', '. . .']);
  addItems(game.player.inventory, { wood: 30, stone: 12, herbs: 2 });
  recordTurn(game, { action: { type: 'return' }, events: [{ type: 'returned' }] });
  const snapshot = (project) => cairnVisit({ buildings: buildingsOf(game), tools: toolsOf(game) }, { open: 'workbench', project, shown });
  const before = structuredClone(game.progress);
  const preview = snapshot('herbGarden');
  assert.equal(preview.built.size, 0);
  assert.equal(destination('build:herbGarden', preview), null);
  assert.deepEqual(before, game.progress);
  assert.equal(celebration(preview, snapshot('stoneYard')), null);
  assert.equal(doResearch(game, 'herbGarden').ok, true);
  const built = snapshot('herbGarden');
  assert.equal(celebration(preview, built).building, 'herbGarden');
  assert.equal(celebration(null, built), null);
  assert.equal(doResearch(game, 'herbGarden').ok, false);
  assert.equal(celebration(built, snapshot('herbGarden')), null);
  assert.equal(snapshot('rope').project, null);
  assert.equal(doResearch(game, 'rope').ok, false, 'a rope needs one piece of lore');
  game.progress.lore = ['wrenJournal'];
  assert.equal(doResearch(game, 'rope').ok, true);
  const withRope = snapshot('rope');
  assert.equal(withRope.project, 'rope');
  assert.deepEqual(celebration(built, withRope).at, tools.rope);
  assert.equal(snapshot('bad-key').project, null);
});

test('learning kindles a single rank independently of the Warden', () => {
  const { game } = asciiGame(['S . .', '. . .']);
  recordTurn(game, { action: { type: 'return' }, events: [{ type: 'returned' }] });
  game.progress.insight = 25;
  const stone = () => cairnVisit({ upgrades: upgradeView(game) }, { open: 'stone', shown });
  const before = stone();
  assert.equal(buyUpgrade(game, 'survivor').ok, true);
  const after = stone();
  assert.equal(after.ranks.get('survivor'), 1);
  assert.equal(after.marks.has('warden'), false);
  assert.ok(celebration(before, after).frost);
  assert.equal(buyUpgrade(game, 'survivor').ok, false);
  assert.equal(celebration(after, stone()), null);
  for (const id of UPGRADE_IDS) {
    const { bake } = parts.get(`rune:${id}`);
    for (let rank = 0; rank < maxLevel(id); rank++) {
      assert.ok(bake.some((x, i) => i % 4 === 2 && x === 16 + rank), `${id} rank ${rank + 1}`);
    }
  }
});

test('a seated Wanderer uses the chosen colours and worn gear, including tempered bases', () => {
  const armory = {
    worn: [
      { slot: 'weapon', item: 'ashStaff', def: { id: 'ashStaff' } },
      { slot: 'offhand', item: 'buckler', def: { id: 'buckler' } },
      { slot: 'charm', item: 'ironRing', def: { id: 'ironRing' } },
      { slot: 'armor', item: 'ringMail', def: { base: 'ringMail', id: 'fine-mail' } },
    ]
  };
  const look = { cloak: 'dusk', lantern: 'moon' };
  const visit = cairnVisit({ armory }, { look, shown, portrait: true, open: 'tent' });
  assert.deepEqual(visit.cloak, wandererColours(look).cloak);
  assert.deepEqual(visit.lantern, wandererColours(look).lantern);
  assert.deepEqual([...visit.gear], ['staff', 'armor', 'shield', 'charm']);
  assert.ok(visit.mail);
  const empty = cairnVisit({}, { open: 'armoury', shown });
  const armed = cairnVisit({ armory }, { open: 'armoury', shown });
  assert.ok(celebration(empty, armed));
  assert.equal(celebration(armed, armed), null);
  assert.equal(empty.gear.size, 0);
  assert.ok(framing(visit).zoom > framing(cairnVisit({}, { open: 'tent' })).zoom);
  for (const open of shown) {
    const shot = framing(cairnVisit({}, { open, shown }));
    assert.ok(shot.zoom > 1 && shot.centre.every(Number.isFinite));
  }
});

test('the camera visits the deed being honoured unless motion is reduced', () => {
  const plain = framing(cairnVisit({}, { stage: 'rite' }));
  for (const cue of [...SAGA_IDS, 'bank', 'candle', 'armoury', 'workbench']) {
    const visit = cairnVisit({}, { stage: 'rite', cue });
    assert.deepEqual(framing(visit, false), plain);
    const shot = framing(visit);
    assert.ok(shot.centre.every(Number.isFinite) && shot.zoom > 1, cue);
  }
});

test('a candle or socket must be present before it can be visited', () => {
  const bare = cairnVisit({}, { shown });
  assert.equal(destination('lamp:greenwood', bare), null);
  assert.equal(destination('heart', bare), null);
  const lit = cairnVisit({ heart: 'drift', candles: [{ country: 'greenwood', lit: true }] }, { shown });
  assert.deepEqual(destination('lamp:greenwood', lit), { station: 'hearth', country: 'greenwood' });
  assert.equal(destination('heart', lit).station, 'armoury');
});
