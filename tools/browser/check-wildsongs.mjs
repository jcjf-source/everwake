/**
 * Play the open-air encounters with real screen taps, then use the song.
 * Optional pictures at each stage. The browser uses its own profile.
 *
 *   node tools/browser/check-wildsongs.mjs [outDir] [--country id,id]
 *     [--view flat|tilt|gl] [--size 390x844] [--desktop] [--motion] [--rotate]
 *     [--journey] also test the first call from the Greenwood, through fog.
 *     [--second] test the second verses, out on the far side of each country.
 *     [--hurt] show all three field healing controls.
 *     [--reload] close and reopen each puzzle partway through.
 *     [--battle] check two songs in a saved fight and an ambush on the last note.
 *     [--powers] use three voices on a walk home, instead of the map puzzles.
 *     [--choir] arrive knowing the other five songs.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { startSession } from './cdp.mjs';
import { WORLD } from '../../src/data/expeditionTuning.js';
import { SONG_COUNTRIES } from '../../src/data/wildsongs.js';
import { createWorld } from '../../src/world/world.js';
import { hexDistance, hexNeighbor, hexNeighbors } from '../../src/world/hex.js';
import { createGame, createTurnSystem } from '../../src/core/game.js';
import { startBattle } from '../../src/systems/battleFlow.js';
import { addItem } from '../../src/systems/inventory.js';
import { planRoute } from '../../src/systems/movement.js';
import { planningCost } from '../../src/systems/wake.js';
import { restoreGame, serializeGame } from '../../src/systems/persistence.js';
import { SAVE_KEY } from '../../src/systems/saveSlot.js';
import { hearWonders, peal } from '../../src/systems/wonders.js';
import * as camera from '../../src/render/camera.js';
import { hexToScreen } from '../../src/render/gridView.js';
import * as tilt from '../../src/render/tiltView.js';
import { bellPoints } from '../../src/render/wonderArt.js';
import { nextWonderAction } from '../../tests/helpers/wonders.js';

const args = process.argv.slice(2);
const option = (flag, fallback) => args.includes(flag) ? args[args.indexOf(flag) + 1] : fallback;
const out = args[0]?.startsWith('--') ? null : args[0];
if (out) mkdirSync(out, { recursive: true });
const mobile = !args.includes('--desktop');
const [w, h] = option('--size', mobile ? '390x844' : '1280x800').split('x').map(Number);
const mode = option('--view', 'gl');
const motion = args.includes('--motion');
const second = args.includes('--second');
const rotate = args.includes('--rotate') && mode === 'gl';
const world = createWorld('everwake', WORLD.radius);
const countries = args.includes('--battle') || args.includes('--powers') ? [] : option('--country', SONG_COUNTRIES.join(',')).split(',');
const s = await startSession();
const url = `${s.appUrl}?seed=${world.seed}&all=1&view=${mode}`;

async function click(sel) {
  const point = await s.ev(`(() => {
    const b = document.querySelector(${JSON.stringify(sel)});
    if (!b || b.disabled) return null;
    b.scrollIntoView({block:'nearest'});
    const r = b.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    return b.contains(document.elementFromPoint(x,y)) ? { x, y } : null;
  })()`);
  assert.ok(point, `${sel} available and uncovered`);
  await s.tap(point.x, point.y, mobile);
}
async function shot(name) {
  if (!out) return;
  if (motion && /-(book|sung|learned)$/.test(name)) await s.wait(360);
  await s.frame();
  await s.screenshot(join(out, `${name}.png`));
}
async function save() {
  return s.ev(`(() => {
    const x = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}));
    return { turn: x.clock.turn, at: x.zones[x.activeZone].position, state: x.expedition.wonder, songs: x.expedition.songs, won: x.zones[x.activeZone].progress.wonders };
  })()`);
}
async function advanced(turn) {
  assert.ok(await s.until(async () => (await save()).turn === turn + 1), `expected turn ${turn + 1}`);
}
async function turnMap() {
  if (!rotate) return;
  await click('#turn-right');
  if (motion) await s.wait(700);
}
async function journey() {
  // Save one step short of hearing the hind. The unknown hexes between
  // here and the clearing have to come into view as the traveller walks.
  const g = createGame(world);
  const site = world.wonders.find((w) => w.country === 'emberwood');
  const turns = createTurnSystem();
  const route = planRoute(world, world.sanctuary, site.at, { avoid: g.enemies.at, stepCost: planningCost(g) });
  const start = route.path.findIndex((h) => hexDistance(h, world.sanctuary) === 27);
  assert.ok(start > 0);
  for (const to of route.path.slice(0, start)) assert.ok(turns.perform(g, { type: 'move', to }).ok);
  assert.equal(g.memory.isSighted(site.at), false);
  for (const e of g.enemies.list) if (!e.site && hexDistance(e.position, site.at) < 19) g.enemies.kill(e);
  await s.openSave(SAVE_KEY, serializeGame(g), { url });
  await s.wait(motion ? 1200 : 450);
  assert.ok(await s.ev("document.querySelector('#songs-button').hidden"));
  const c = camera.centerOnHex(camera.createCamera({ zoom: camera.initialZoom(w, h) }), g.player.position);
  const heightAt = tilt.makeHeightAt(world.has, world.tileAt, g.memory);
  const view = mode === 'flat' ? camera.cameraToView(c, w, h) : tilt.createTiltView(c, w, h, heightAt, world.has);
  const p = hexToScreen(view, route.path[start]);
  await s.tap(p.x, p.y, mobile);
  await advanced(g.clock.turn);
  await s.wait(motion ? 690 : 120);
  await shot('first-call');
  await click('#songs-button');
  await shot('following');
  await click('.songs__walk');
  await shot('walking');
  const arrived = await s.until(() => s.ev("!!document.querySelector('[data-wonder=step]')"), 30000);
  assert.ok(arrived, 'the route ended in reach');
  assert.equal(hexDistance((await save()).at, site.at), 1);
  await shot('found');
  console.log('Followed the first call across the frontier');
}
async function tapMap(g, site, action) {
  // Use the fitted clearing directly, including on a reload or rotation.
  await s.frame();
  const c0 = camera.createCamera({ bounds: camera.gridWorldBounds(WORLD.radius), angle: rotate ? Math.PI / 3 : 0 });
  const heightAt = tilt.makeHeightAt(world.has, world.tileAt, g.memory);
  const free = await s.ev("import('./src/ui/wildsongPanel.js').then(m => m.wonderSpace())");
  const c = camera.wonderCamera(mode === 'flat' ? null : tilt, c0, w, h, { ...site, free, heightAt });
  const v = mode === 'flat' ? camera.cameraToView(c, w, h) : tilt.createTiltView(c, w, h, heightAt, world.has);
  const p = action.to ? hexToScreen(v, action.to) : bellPoints(v, site.at)[action.note];
  assert.ok(await s.ev(`document.elementFromPoint(${p.x},${p.y})?.matches('canvas.world-canvas')`), `${JSON.stringify(action)} fits the playfield`);
  await s.tap(p.x, p.y, mobile);
}

async function powers() {
  const g = createGame(world);
  const turns = createTurnSystem();
  const path = planRoute(world, world.sanctuary, world.wonders[0].at, { avoid: g.enemies.at, stepCost: planningCost(g) }).path;
  for (const to of path.slice(0, 8)) assert.ok(turns.perform(g, { type: 'move', to }).ok);
  for (const e of g.enemies.list) if (!e.site && hexDistance(e.position, g.player.position) < 12) g.enemies.kill(e);
  const known = SONG_COUNTRIES.map((c) => world.wonders.find((w) => w.country === c));
  g.zoneProgress.wonders = known.map((w) => w.id);
  for (const w of known) g.memory.reveal(w.at, 1);
  await s.openSave(SAVE_KEY, serializeGame(g), { url });
  await s.wait(motion ? 1300 : 450);
  const home = () => s.ev("document.querySelector('#home-estimate').textContent");
  const sing = async (country) => {
    const { turn } = await save();
    await click('#songs-button');
    await click(`[data-song="${country}"]`);
    await click(`[data-sing="${country}"]`);
    await advanced(turn);
    if (motion) await s.wait(500);
  };
  assert.match(await home(), /Wake/);
  await sing('emberwood');
  assert.match(await home(), /free/);
  await shot('stride');
  await sing('palereach');
  const { at, turn } = await save();
  await click('#recenter');
  const c = camera.centerOnHex(camera.createCamera({ zoom: camera.initialZoom(w, h) }), at);
  const heightAt = tilt.makeHeightAt(world.has, world.tileAt, g.memory);
  const view = mode === 'flat' ? camera.cameraToView(c, w, h) : tilt.createTiltView(c, w, h, heightAt, world.has);
  const p = hexToScreen(view, path[6]);
  await s.tap(p.x, p.y, mobile);
  await advanced(turn);
  assert.deepEqual((await save()).at, path[6]);
  await shot('print');
  await sing('palereach');
  assert.deepEqual((await save()).at, at);
  assert.equal((await save()).songs.spent, 2);
  await sing('gloamwood');
  const data = await s.ev(`JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}))`);
  const loaded = restoreGame(data, { radius: WORLD.radius, makeWorld: () => world });
  assert.ok(loaded.ok, loaded.error);
  assert.ok(loaded.game.memory.knownCount > g.memory.knownCount + 50);
  assert.equal(loaded.game.expedition.songs.spent, 3);
  await shot('nightbloom');
  console.log('Home estimate, print, recall and Nightbloom checked over five turns');
}

async function battle() {
  const g = createGame(world);
  const turns = createTurnSystem();
  const pair = ['barrowdowns', 'ashlands'];
  const known = pair.flatMap((country) => world.wonders.filter((w) => w.country === country).slice(0, 2));
  g.zoneProgress.wonders = known.map((w) => w.id);
  for (const w of known) g.memory.reveal(w.at, 1);
  for (const country of pair) assert.ok(turns.perform(g, { type: 'sing', country }).ok);
  const foe = g.enemies.list.find((e) => !e.site && !e.pack && !e.elite && e.type === 'wolf');
  const near = hexNeighbors(foe.position).filter((h) => world.isWalkable(h) && !g.enemies.at(h));
  g.player.position = near.find((h) => world.tileAt(h).terrain === 'forest') ?? near[0];
  g.memory.observe(g.player.position, 4);
  startBattle(g, [foe]);
  await s.openSave(SAVE_KEY, serializeGame(g), { url });
  assert.ok(await s.until(() => s.ev("!!document.querySelector('#battle-dialog[open] #battle-terms .battle-term')")));
  await s.wait(motion ? 1600 : 500);
  await shot('battle');
  for (const title of ['Graveguard II', 'Starfire II']) {
    await click(`#battle-terms [title^="${title}"]`);
    assert.ok(await s.until(() => s.ev(`document.querySelector('#battle-message').textContent.includes('${title} · This fight')`)));
    await shot(title.split(' ')[0]);
  }
  assert.equal((await save()).turn, 2);
  console.log('Both saved battle songs readable without playing a turn');
}

function learnOthers(g, country) {
  for (const id of SONG_COUNTRIES.filter((c) => c !== country)) {
    const known = world.wonders.find((p) => p.country === id);
    (g.zoneProgress.wonders ??= []).push(known.id);
    g.memory.reveal(known.at, 1);
  }
}

// The last note brings both a wolf and the full choir. Save the song on
// that turn, but let the player see the answer after the fight.
async function lastNote() {
  const g = createGame(world);
  const turns = createTurnSystem();
  const land = 'barrowdowns';
  const site = world.wonders.find((w) => w.country === land);
  learnOthers(g, land);
  g.player.position = { ...site.at };
  g.memory.observe(site.at, 4);
  hearWonders(g);
  const next = () => nextWonderAction(site, g.expedition.wonder, site.at);
  assert.ok(turns.perform(g, next()).ok);
  const n = peal(site).length;
  for (let i = 1; i < n; i++) assert.ok(turns.perform(g, next()).ok);
  g.enemies.add('wolf', hexNeighbor(site.at, 0), undefined, { mode: 'hunting', transient: true });
  await s.openSave(SAVE_KEY, serializeGame(g), { url });
  await s.wait(motion ? 1300 : 450);
  await click(`[data-note="${next().note}"]`);
  await advanced(n);
  assert.equal((await save()).won.length, 6);
  assert.ok(await s.until(() => s.ev("!!document.querySelector('#battle-dialog[open]')")));
  await s.wait(motion ? 1600 : 500);
  assert.ok(await s.ev("!document.querySelector('#moment[data-kind=wonder]:not([hidden])')"));
  await click('#battle-basics [data-kind=flee]');
  assert.ok(await s.until(() => s.ev(`!document.querySelector('dialog[open]')
    && !!document.querySelector('#moment[data-kind=wonder]:not([hidden])')
    && document.querySelector('#wonder').innerText.includes('3 voices per expedition')`)));
  if (motion) await s.wait(750);
  await shot('after-ambush');
  console.log('The sixth song waits for the battle to close');
}

async function play(country) {
  const group = world.wonders.filter((p) => p.country === country);
  const site = group[second ? 1 : 0];
  const g = createGame(world);
  if (args.includes('--hurt')) {
    g.player.health = 12;
    addItem(g.player.inventory, 'food', 4);
  }
  if (second) {
    g.zoneProgress.wonders = [group[0].id];
    g.memory.reveal(group[0].at, 2);
    g.memory.markSighted(group[0].at);
  }
  if (args.includes('--choir')) learnOthers(g, country);
  const at = hexNeighbor(site.at, 5);
  g.player.position = at;
  g.memory.reveal(at, 6);
  g.memory.observe(at, 4);
  g.memory.markWalked(at);
  // Keep the fixture focused on the controls, without a roaming fight.
  for (const e of g.enemies.list) if (!e.site && hexDistance(e.position, at) < 12) g.enemies.kill(e);
  hearWonders(g);
  await s.openSave(SAVE_KEY, serializeGame(g), { url });
  await s.wait(motion ? 1300 : 450);
  await shot(`${country}-approach`);
  await click('#songs-button');
  await click(`[data-song="${country}"]`);
  await shot(`${country}-book`);
  await click(`[data-track="wonder/${site.id}"]`);
  assert.ok(await s.ev('!document.querySelector("#trail").hidden'));
  assert.equal((await save()).turn, 0, 'tracking is free');
  await click('[data-wonder="step"]');
  await advanced(0);
  if (motion) await s.wait(500);
  assert.deepEqual((await save()).at, site.at);
  await click('[data-wonder="listen"]');
  await advanced(1);
  if (motion) await s.wait(500);
  await turnMap();
  await shot(`${country}-begin`);
  let state = await save();
  assert.equal(!!state.state.second, second);
  if (country === 'barrowdowns') {
    await click('#wonder .wonder__head .song-key');
    assert.equal((await save()).turn, state.turn, 'hearing again is free');
  }
  for (let i = 0; state.state && i < 12; i++) {
    const a = nextWonderAction(site, state.state, state.at);
    if (a.type === 'move' || (a.act === 'ring' && i === 0)) await tapMap(g, site, a);
    else if (a.type === 'wait') await click('#wait-button');
    else if (a.act === 'ring') await click(`[data-note="${a.note}"]`);
    else await click(`[data-wonder="${a.act}"]`);
    await advanced(state.turn);
    if (motion) await s.wait(440);
    state = await save();
    if (a.type === 'move') assert.deepEqual(state.at, a.to);
    if (a.act === 'ring' && i === 0) assert.equal(state.state.rung, 1);
    if (i === 1 && state.state) {
      await shot(`${country}-middle`);
      if (args.includes('--reload')) {
        const snapshot = await s.ev(`localStorage.getItem(${JSON.stringify(SAVE_KEY)})`);
        await s.openSave(SAVE_KEY, snapshot, { url });
        await s.wait(motion ? 1300 : 450);
        assert.deepEqual(await save(), state);
        assert.ok(await s.ev("!!document.querySelector('#wonder[data-active]:not([hidden])')"));
        await turnMap();
        await shot(`${country}-restored`);
      }
    }
  }
  assert.deepEqual(state.won, [...(g.zoneProgress.wonders ?? []), site.id]);
  if (args.includes('--choir') && !second) {
    assert.ok(await s.ev("document.querySelector('#wonder').textContent.includes('3 voices per expedition')"));
  }
  await shot(`${country}-won`);
  await click('#songs-button');
  await shot(`${country}-learned`);
  await click(`[data-sing="${country}"]`);
  await advanced(state.turn);
  assert.equal((await save()).songs.spent, 1);
  await shot(`${country}-sung`);
  console.log(`${country} completed and sung in ${state.turn + 1} turns`);
}
try {
  await s.setViewport({ w, h, mobile, dpr: 1 });
  if (!motion) await s.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  if (args.includes('--journey')) await journey();
  if (args.includes('--battle')) { await battle(); await lastNote(); }
  if (args.includes('--powers')) await powers();
  for (const country of countries) await play(country);
  assert.deepEqual(s.logs.filter((l) => /^(EXC|error |LOG error)/.test(l)), []);
} catch (e) {
  await shot('failure');
  console.error(s.logs.slice(-10), await save(), await s.ev(`[document.querySelector('dialog[open]')?.id, document.querySelector('#error-list').textContent, document.querySelector('#wonder').innerText]`));
  throw e;
} finally {
  await s.close();
}
