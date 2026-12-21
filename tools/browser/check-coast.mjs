/** Inspect the playable coast at normal zoom, including the Canvas fallback. */
import assert from 'node:assert/strict';
import '../enableReach.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { createGame, createTurnSystem } from '../../src/core/game.js';
import { parseSave, serializeGame } from '../../src/systems/persistence.js';
import { SAVE_KEY } from '../../src/systems/saveSlot.js';
import { hexEquals } from '../../src/world/hex.js';
import * as camera from '../../src/render/camera.js';
import { createTiltView, makeHeightAt } from '../../src/render/tiltView.js';
import { hexToScreen } from '../../src/render/gridView.js';

const previous = readFileSync(new URL('../../tests/fixtures/save-v52.json', import.meta.url), 'utf8');
const { game } = parseSave(previous);
const first = serializeGame(createGame(game.world));
const turns = createTurnSystem();
for (const type of ['stairStep', 'stairStep', 'enterHarbour']) {
  const result = turns.perform(game, { type });
  assert.ok(result.ok, result.reason);
}
const saved = serializeGame(game);
const tower = game.world.landmarks.find(l => l.id === 'lighthouse').at;
const skiff = game.world.landmarks.find(l => l.id === 'skiff').at;
const s = await startSession({ reach: true });
const shots = process.argv.slice(2).find(arg => !arg.startsWith('--'));
const bench = process.argv.includes('--bench');
const text = id => s.ev(`document.getElementById('${id}').textContent`);
const slot = () => s.ev(`JSON.parse(localStorage.getItem('${SAVE_KEY}'))`);
const shot = async name => {
  if (!shots) return;
  await s.wait(1100); // Let the menu or atlas finish fading.
  await s.frame();
  await s.screenshot(join(shots, name + '.png'));
};

function target({ w, h }, flat, at) {
  const { world, memory, player } = game;
  const cam = camera.centerOnHex(camera.createCamera({
    zoom: camera.initialZoom(w, h), bounds: camera.gridWorldBounds(world.radius),
  }), player.position);
  const view = flat ? camera.cameraToView(cam, w, h) : createTiltView(cam, w, h, makeHeightAt(world.has, world.tileAt, memory), world.has);
  return hexToScreen(view, at);
}

async function measure(name, viewport, data, url) {
  const { w, h, mobile } = viewport;
  const runs = [];
  for (let i = 0; i < 3; i++) {
    const boot = await s.openSave(SAVE_KEY, data, { url });
    await s.wait(1100);
    assert.equal((await slot()).activeZone, data.activeZone);
    runs.push({ boot, ...await s.measureDrag(w, h, mobile, 30) });
  }
  const median = key => runs.map(r => r[key]).sort((a, b) => a - b)[1];
  console.log(`${name} ${data.activeZone} (median of three): boot ${median('boot')}ms, drag ${median('task').toFixed(2)}ms main thread (${median('script').toFixed(2)}ms script) per input`);
}

async function chartPreview() {
  const before = await slot();
  await s.send('Page.navigate', { url: s.appUrl + 'tools/coast.html?seed=everwake' });
  assert.ok(await s.until(() => s.ev('document.querySelectorAll(".pin").length === 7')));
  for (const [name, viewport] of [['desktop', VIEWPORTS[0]], ['phone', VIEWPORTS[2]]]) {
    await s.setViewport(viewport);
    await s.frame();
    assert.ok(await s.ev('document.documentElement.scrollWidth <= innerWidth'));
    assert.ok(await s.ev(`[...document.querySelectorAll('.pin')].every(pin => {
      const r = pin.getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === pin;
    })`));
    assert.ok(await s.click('.pin[title="The Sunken Crown"]'));
    assert.match(await text('route'), /^\d+ hexes from the harbour/);
    assert.doesNotMatch(await text('islands'), /Blocked/);
    await shot(name + '-preview');
    assert.ok(await s.click('.pin[title="Lantern Isle"]'));
    assert.equal(await text('route'), 'Home harbour');
  }
  await s.ev('document.getElementById("seed").value = "misty-tarn-417"');
  assert.ok(await s.click('#generate'));
  assert.equal(await s.ev('location.search'), '?seed=misty-tarn-417');
  assert.deepEqual((await slot()).zones, before.zones);
  console.log('Chart preview and seed change passed');
}

try {
  for (const [name, viewport, settings] of [
    ['desktop', VIEWPORTS[0], 'quality=high'],
    ['phone', VIEWPORTS[2], 'quality=low'],
    ['wide-phone', VIEWPORTS[3], 'quality=balanced'],
    ['flat', VIEWPORTS[0], 'view=flat'],
  ]) {
    await s.setViewport(viewport);
    const url = s.appUrl + '?all=1&' + settings;
    await s.openSave(SAVE_KEY, saved, { url });
    await s.settleDialog('#start-dialog');
    assert.match(await text('clock-status'), /Harbour/);
    assert.match(await text('home-estimate'), /Back to the pass/);
    await shot(name);
    assert.ok(await s.click('#map-button'));
    await s.settleDialog('#map-dialog');
    assert.ok(await s.ev('document.querySelector(\'[data-scale="local"]\').getAttribute("aria-pressed") === "true"'));
    assert.equal(await text('atlas-tier'), 'The Shattered Coast');
    assert.ok(await s.click('#atlas-tab-sites'));
    assert.match(await text('atlas-list'), /Ruined lighthouse/);
    assert.match(await text('atlas-list'), /Damaged skiff/);
    await shot(name + '-atlas');
    assert.ok(await s.click('#atlas-tab-lands'));
    assert.match(await text('atlas-list'), /Lantern Isle/);
    assert.doesNotMatch(await text('atlas-list'), /The Sunken Crown/);
    assert.ok(await s.click('#map-close'));
    await s.settleDialog('#map-dialog');
    assert.ok(await s.click('.hud-button--gather'));
    const after = await slot();
    assert.equal(after.activeZone, 'drownedReach');
    assert.equal(after.zones.drownedReach.changes.gathered.length, 1);
    const boat = target(viewport, name === 'flat', skiff);
    await s.tap(boat.x, boat.y, viewport.mobile);
    assert.match(await text('selection-readout'), /Damaged skiff.*repairs/);
    assert.equal((await slot()).clock.turn, after.clock.turn);
    const p = target(viewport, name === 'flat', tower);
    await s.tap(p.x, p.y, viewport.mobile);
    assert.match(await text('selection-readout'), /Ruined lighthouse.*no Wake/);
    await s.tap(p.x, p.y, viewport.mobile);
    assert.ok(await s.until(async () => hexEquals((await slot()).zones.drownedReach.position, tower), 15000),
      name + ' walk to the lighthouse: ' + await text('selection-readout'));
    const lookout = await slot();
    assert.match(await text('clock-status'), /Lantern Isle/);
    assert.ok(lookout.zones.drownedReach.sight > after.zones.drownedReach.sight);
    assert.equal(lookout.expedition.wake, saved.expedition.wake);
    await shot(name + '-lookout');
    console.log(name + ' harbour, atlas and walk to the lighthouse passed');
    if (bench && (name === 'desktop' || name === 'phone')) {
      await measure(name, viewport, first, url);
      await measure(name, viewport, saved, url);
    }
    assert.deepEqual(s.logs.filter(l => /EXC |LOG error|THREE.WebGLProgram/.test(l)), []);
  }
  await chartPreview();
  assert.deepEqual(s.logs.filter(l => /EXC |LOG error/.test(l)), []);
} finally {
  if (s.logs.length) console.log(s.logs.slice(-10));
  await s.close();
}
