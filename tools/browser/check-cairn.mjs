/**
 * node tools/browser/check-cairn.mjs [screenshotDir]
 * Real UI and real WebGL context loss in a temporary local Chrome profile.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { startSession } from './cdp.mjs';
import { createWorld } from '../../src/world/world.js';
import { WORLD } from '../../src/data/expeditionTuning.js';
import { hexNeighbors } from '../../src/world/hex.js';
import { createGame, createTurnSystem } from '../../src/core/game.js';
import { createCombatReactions } from '../../src/systems/battleFlow.js';
import { serializeGame } from '../../src/systems/persistence.js';
import { SAVE_KEY } from '../../src/systems/saveSlot.js';

const session = await startSession({ serverPort: Number(process.env.EVERWAKE_PORT) || 8186 });
const { ev, send, until, frame, wait, tap, mouse } = session;
const shots = process.argv[2];
const shot = async (name) => {
  if (shots) {
    mkdirSync(shots, { recursive: true });
    await frame();
    await session.screenshot(join(shots, `${name}.png`));
  }
};
const click = async (selector) => assert.ok(await session.click(selector), `visible ${selector}`);
const matches = (selector) => ev(`!!document.querySelector(${JSON.stringify(selector)})`);
const see = async (selector) => assert.ok(await until(() => matches(selector), 9000), selector);
const size = async (w, h, mobile = false, dpr = 1) => {
  await session.setViewport({ w, h, mobile, dpr });
  await frame();
};
const motion = (reduce) => send('Emulation.setEmulatedMedia', {
  features: [{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }],
});
const atRest = async (reason) => {
  await frame();
  const count = await ev('window.cairnDraws');
  await wait(320);
  assert.equal(await ev('window.cairnDraws'), count, reason);
};
const canvas = 'document.getElementById("sanctuary-model")';
const ready = '#sanctuary-dialog[open][data-cairn]';
const render = async () => {
  await see(ready);
  assert.ok(await until(() => ev('window.cairnDraws > 0')), 'the model drew a frame');
  await frame();
};
const world = createWorld('everwake', WORLD.radius);
const g = createGame(world);
const turns = createTurnSystem({ reactions: createCombatReactions() });
turns.perform(g, { type: 'move', to: hexNeighbors(world.sanctuary).find((h) => world.isWalkable(h)) });
Object.assign(g.player.inventory.items, { wood: 22, stone: 12, herbs: 5 });
g.progress.insight = 80;
g.progress.lore = ['wrenJournal', 'companyLedger'];
g.expedition.tally.peakWake = 89;
const url = `${session.appUrl}?seed=everwake&view=gl&all=1&quality=high`;

try {
  // A test-only counter. Keep instrumentation out of the game and count
  // only the sanctuary canvas, independent of map or menu animation.
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.cairnDraws = 0;
      for (const api of [WebGLRenderingContext, WebGL2RenderingContext]) {
        const draw = api.prototype.drawElements;
        api.prototype.drawElements = function(...args) {
          if (this.canvas.id === 'sanctuary-model') window.cairnDraws++;
          return draw.apply(this, args);
        };
      }`,
  });
  await size(1280, 800);
  await session.openSave(SAVE_KEY, serializeGame(g), { url });
  await click('#context-actions button.hud-button--return');
  await render();
  await shot('surging-return');
  const draws = await ev('window.cairnDraws');
  assert.ok(await until(() => ev(`window.cairnDraws > ${draws}`)), 'fire and stream are moving');
  await click('#sanctuary-world');
  await see('#world-dialog[open]');
  await atRest('the menu suspends the sanctuary');
  await click('#world-close');
  const paused = await ev('window.cairnDraws');
  assert.ok(await until(() => ev(`window.cairnDraws > ${paused}`)), 'the scene resumes');
  console.log('ok  animated return and menu suspension');

  await motion(true);
  await wait(250);
  await atRest('reduced motion has no idle redraws');
  const box = await ev(`${canvas}.getBoundingClientRect().toJSON()`);
  const x = box.x + .52 * box.width, y = box.y + .49 * box.height;
  await mouse('mousePressed', x, y, { clickCount: 1 });
  await mouse('mouseMoved', x + 140, y + 40, { buttons: 1 });
  await mouse('mouseReleased', x + 140, y + 40, { clickCount: 1 });
  await frame();
  assert.ok(await matches(`${ready}[data-view="stones"]`), 'dragging does not visit a station');
  await click('#cairn-reset:not([hidden])');
  await see('#cairn-reset[hidden]');
  await frame();
  await tap(x, y, false);
  await see(`${ready}[data-open="hearth"]`);
  await click('#station-back');
  await see(`${ready}[data-stage="home"]`);
  await shot('surging-home');
  console.log('ok  reduced motion, drag, reset and direct fire picking');

  await click('#cairn-projects [data-building="stoneYard"]');
  await see('#cairn-sites [data-site="stoneYard"][aria-pressed="true"]');
  const stores = await ev('document.getElementById("station-stores").textContent');
  await click('#cairn-sites [data-site="herbGarden"]');
  await see('#build-list [data-plot="herbGarden"][data-preview][data-state="ready"]');
  assert.equal(await ev('document.getElementById("station-stores").textContent'), stores);
  await shot('preview');
  await click('#build-list button[data-key="research:herbGarden"]');
  await see('#build-list [data-preview][data-state="built"]');
  assert.equal(await ev('document.activeElement.dataset.site'), 'herbGarden');
  await shot('planted');
  console.log('ok  preview, purchase and focus');

  // Lose and restore this context on a real purchase, without reloading.
  assert.ok(await ev(`!!(window.cairnLoss = ${canvas}.getContext('webgl2').getExtension('WEBGL_lose_context'))`));
  await ev('window.cairnLoss.loseContext()');
  await see('#sanctuary-dialog[open]:not([data-cairn])[data-open="workbench"]');
  await see('#sanctuary-scene [data-building="herbGarden"]');
  await click('#build-list button[data-key="research:scribeDesk"]');
  await see('#sanctuary-scene [data-building="scribeDesk"]');
  await shot('fallback');
  await ev('window.cairnLoss.restoreContext()');
  await render();
  await see('#cairn-sites [data-site="scribeDesk"][aria-pressed="true"][data-state="built"]');
  await click('#station-back');
  await see('#cairn-projects [data-building="herbGarden"][data-state="built"]');
  console.log('ok  painted fallback, live purchase and context restoration');

  for (const [w, h] of [[320, 568], [390, 844], [844, 390], [768, 1024], [1280, 720]]) {
    await size(w, h, w < 1000);
    const issues = await ev(`(() => {
      const all = [...document.querySelectorAll('#sanctuary-model, #sanctuary-stations .station, #set-out, #sanctuary-world')];
      return all.filter(el => {
        const r = el.getBoundingClientRect();
        return !r.width || !r.height || r.x < -1 || r.right > innerWidth + 1 || r.y < -1 || r.bottom > innerHeight + 1 ||
          !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }).map(el => el.id);
    })()`);
    assert.deepEqual(issues, [], `usable at ${w}x${h}`);
    if (w === 390) await shot('phone');
    if (Math.min(w, h) <= 390) {
      await click('#cairn-projects [data-building="stoneYard"]');
      await see('#build-list [data-plot="stoneYard"][data-preview]');
      await frame();
      assert.ok(await ev(`(() => {
        const action = document.querySelector('#build-list [data-preview] button');
        const r = action.getBoundingClientRect();
        const x = r.x + r.width / 2;
        return r.height >= 40 && [r.y + 3, r.bottom - 3].every(y => action.contains(document.elementFromPoint(x, y)));
      })()`), `Build is fully visible at ${w}x${h}`);
      await shot(`build-${w}`);
      await click('#station-back');
    }
  }
  await click('#station-stone');
  await click('#upgrade-list button[data-upgrade="survivor"]');
  await see('#upgrade-list .rank-marks .earned');
  await click('[data-shortcut="tent"]');
  await click('#sanctuary-wanderer button[data-value="moon"]');
  await click('#sanctuary-wanderer button[data-value="dusk"]');
  await shot('seated');
  await click('#station-back');
  await click('#set-out');
  await see('#sanctuary-dialog:not([open])');
  await motion(false);
  await atRest('the closed sanctuary no longer paints');
  console.log('ok  five layouts, changing equipment colours, setting out and stopping');

  // The 2D renderers start with the painted view. No model fetch or WebGL
  // context is needed to see all building choices or use the same save.
  for (const mode of ['flat', 'tilt']) {
    await session.openSave(SAVE_KEY, serializeGame(g), { url: url.replace('view=gl', 'view=' + mode) });
    await click('#context-actions button.hud-button--return');
    await see('#sanctuary-dialog[open]:not([data-cairn])');
    await click('#station-workbench');
    await click('[aria-controls="workshop-build"]');
    assert.equal(await ev(`[...document.querySelectorAll('#build-list [data-plot]')].filter(e => e.offsetHeight).length`), 3);
    await click('#build-list button[data-key="research:herbGarden"]');
    await see('#sanctuary-scene [data-building="herbGarden"]');
    assert.equal(await ev('window.cairnDraws'), 0);
    assert.equal(await ev(`performance.getEntriesByType('resource').some(e => e.name.endsWith('/cairn.glb'))`), false);
    console.log('ok  painted sanctuary and building without a 3D download in', mode);
  }
  assert.deepEqual(session.logs.filter((l) => /EXC|error|warn/i.test(l)), []);
} catch (e) {
  await shot('failure');
  console.error(session.logs.join('\n').slice(-1800));
  throw e;
} finally {
  await session.close();
}
