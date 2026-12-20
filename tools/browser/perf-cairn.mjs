/**
 * node tools/browser/perf-cairn.mjs [high|balanced|low] [--mobile]
 * Count actual WebGL frames submitted by the Cairn, not map draws or
 * requestAnimationFrame callbacks that the controller chose to skip.
 */
import assert from 'node:assert/strict';
import { startSession } from './cdp.mjs';
import { createWorld } from '../../src/world/world.js';
import { WORLD } from '../../src/data/expeditionTuning.js';
import { hexNeighbors } from '../../src/world/hex.js';
import { createGame, createTurnSystem } from '../../src/core/game.js';
import { createCombatReactions } from '../../src/systems/battleFlow.js';
import { serializeGame } from '../../src/systems/persistence.js';
import { SAVE_KEY } from '../../src/systems/saveSlot.js';

const mobile = process.argv.includes('--mobile');
const tier = process.argv.slice(2).find(a => !a.startsWith('--')) ?? (mobile ? 'balanced' : 'high');
assert.ok(['high', 'balanced', 'low'].includes(tier));
const viewport = mobile ? { w: 390, h: 844, mobile, dpr: 2 } : { w: 1280, h: 800, mobile, dpr: 1 };
const world = createWorld('everwake', WORLD.radius);
const game = createGame(world);
const turns = createTurnSystem({ reactions: createCombatReactions() });
turns.perform(game, { type: 'move', to: hexNeighbors(world.sanctuary).find(h => world.isWalkable(h)) });
game.expedition.tally.peakWake = 89;

// Runs in the page. One colour clear starts each Three render. Record gaps
// between these calls, so dropped frames and browser backpressure count.
function instrument() {
  window.cairnTimes = [];
  for (const api of [WebGLRenderingContext, WebGL2RenderingContext]) {
    const clear = api.prototype.clear;
    api.prototype.clear = function(mask) {
      if (this.canvas.id === 'sanctuary-model' && (mask & this.COLOR_BUFFER_BIT)) {
        window.cairnTimes.push(performance.now());
      }
      return clear.call(this, mask);
    };
  }
}

async function sample(phase) {
  const canvas = document.getElementById('sanctuary-model');
  const { x, y, width, height } = canvas.getBoundingClientRect();
  if (phase === 'station') document.getElementById('station-stone').click();
  const start = performance.now();
  // The first second of a station visit is the camera trip. For a
  // continuous orbit allow the initial press to settle before timing.
  const warmup = phase === 'orbit' ? 400 : 0;
  const duration = phase === 'station' ? 1000 : 4000;
  // Drive a continuous orbit at the browser's own refresh rate, independent
  // of the speed of DevTools messages. The press and release use real input.
  while (performance.now() - start < duration + warmup) {
    await new Promise(requestAnimationFrame);
    if (phase === 'orbit') {
      const t = (performance.now() - start) * .003;
      canvas.dispatchEvent(new PointerEvent('pointermove', {
        isPrimary: true, buttons: 1,
        clientX: x + width * (.5 + .24 * Math.sin(t)),
        clientY: y + height * (.5 + .12 * Math.cos(t)),
      }));
    }
  }
  const times = window.cairnTimes.filter(t => t > start + warmup);
  const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
  if (!gaps.length) return null;
  return {
    fps: +(1000 * gaps.length / (times.at(-1) - times[0])).toFixed(1),
    medianMs: +gaps[Math.floor(gaps.length * .5)].toFixed(1),
    p95Ms: +gaps[Math.floor(gaps.length * .95)].toFixed(1),
    worstMs: +gaps.at(-1).toFixed(1),
  };
}

const s = await startSession({ serverPort: 8187 });
try {
  await s.setViewport(viewport);
  await s.send('Page.addScriptToEvaluateOnNewDocument', { source: `(${instrument})()` });
  await s.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await s.openSave(SAVE_KEY, serializeGame(game), { url: `${s.appUrl}?seed=everwake&view=gl&all=1&quality=${tier}` });
  assert.ok(await s.click('#context-actions button.hud-button--return'));
  assert.ok(await s.until(() => s.ev('window.cairnTimes.length > 1'), 30000), 'first frames');
  await s.ev("document.getElementById('arrival-dismiss').click()");
  assert.ok(await s.until(() => s.ev(`window.cairnTimes.length > 5 &&
    !!document.querySelector('#sanctuary-dialog[data-cairn][data-stage="home"]')`), 30000), 'Cairn ready');
  const info = await s.ev(`(() => {
    const el = document.getElementById('sanctuary-model');
    const gl = el.getContext('webgl2') ?? el.getContext('webgl');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const { x, y, width, height } = el.getBoundingClientRect();
    return { gpu: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), width: el.width, height: el.height,
      x: x + width / 2, y: y + height / 2 };
  })()`);
  console.log(tier, mobile ? 'phone viewport' : 'desktop', info.gpu, info.width, 'x', info.height);
  const measure = phase => s.ev(`(${sample})('${phase}')`);
  const opening = await measure('opening');
  const { x, y } = info;
  if (mobile) await s.touch('touchStart', [{ x, y }]);
  else await s.mouse('mousePressed', x, y, { clickCount: 1 });
  const orbit = await measure('orbit');
  if (mobile) await s.touch('touchEnd', []);
  else await s.mouse('mouseReleased', x, y, { clickCount: 1 });
  assert.ok(await s.ev("!document.getElementById('cairn-reset').hidden"), 'the drag rotated the model');
  const visitStone = async () => {
    const result = await measure('station');
    assert.ok(await s.ev("document.getElementById('sanctuary-dialog').dataset.open === 'stone'"), 'opened the Stone');
    return result;
  };
  const firstVisit = await visitStone();
  await s.wait(1200);
  const idle = await measure('idle');
  // A new Chrome profile can spend a substantial part of the first visit
  // on raster work. Keep the first and subsequent transitions separate.
  await s.ev("document.getElementById('station-back').click()");
  await s.wait(1800);
  const repeatVisit = await visitStone();
  const results = { opening, orbit, firstVisit, idle, repeatVisit };
  console.table(results);
  for (const result of Object.values(results)) assert.ok(result?.fps > 0, 'expected multiple Cairn draws');
} finally {
  await s.close();
}
