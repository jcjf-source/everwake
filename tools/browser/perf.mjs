/**
 * Frame-time benchmark. On three viewports it measures:
 *  - start-up: from navigation until the map is up (the seed is shown and a frame drawn);
 *  - drag-pans over a *widely explored* map at the default, minimum and maximum zoom
 *    (script and task milliseconds per frame);
 *  - a walked route: script milliseconds per step, which is the turn, its save and the redraws.
 *
 * The game under test is prepared in Node and saved into the page (as the checks do), so
 * nothing stands between the pointer and the map: a new world opens on the wanderer picker,
 * and a drag over that dialog measures nothing.
 *
 * Usage: node tools/browser/perf.mjs [--profile]
 * WALK=1: walks only (1280x800, three routes), with layout and style recalculation per step.
 * --profile also prints the top self-time functions at minimum zoom on the
 * 1440x900@2 viewport (useful for finding hot canvas calls).
 *
 * Numbers are from headless Chrome on the current machine: compare runs
 * against each other, not against real devices.
 */
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startSession, REPO } from './cdp.mjs';

const imp = (p) => import(pathToFileURL(join(REPO, p)).href);
const { createWorld } = await imp('src/world/world.js');
const { WORLD } = await imp('src/data/expeditionTuning.js');
const { createGame } = await imp('src/core/game.js');
const { serializeGame } = await imp('src/systems/persistence.js');
const { hexDistance } = await imp('src/world/hex.js');
const { planRoute } = await imp('src/systems/movement.js');
const { planningCost } = await imp('src/systems/wake.js');
const C = await imp('src/render/camera.js');
const T = await imp('src/render/tiltView.js');
const { hexToScreen } = await imp('src/render/gridView.js');
const SLOT = await imp('src/systems/saveSlot.js');

const SEED = 'everwake';
/** How far round the sanctuary the benchmark's map is known: more than any zoom shows. */
const EXPLORED = 40;
const profile = process.argv.includes('--profile');

const world = createWorld(SEED, WORLD.radius);
/** A game whose map is known `EXPLORED` hexes round the sanctuary, with no enemy near enough to stop a walk. */
function exploredGame() {
  const g = createGame(world);
  g.memory.reveal(world.sanctuary, EXPLORED);
  for (const e of g.enemies.list) if (hexDistance(e.position, world.sanctuary) <= 16) g.enemies.kill(e);
  return g;
}

const s = await startSession();
const { ev, frame } = s;
const click = (sel) => ev(`document.querySelector('${sel}').click()`);
const until = (fn, ms = 15000) => s.until(fn, ms, 30);
const metrics = async () => Object.fromEntries((await s.send('Performance.getMetrics')).result.metrics.map((m) => [m.name, m.value]));

/** Open the page on `game` and go on from the start screen. Returns the start-up time in ms. */
async function open(game) {
  const boot = await s.openSave(SLOT.SAVE_KEY, serializeGame(game), { url: `${s.appUrl}?seed=${SEED}` });
  await until(async () => !(await ev(`!!document.querySelector('dialog[open]')`)));
  if (await ev(`!document.getElementById('brief').hidden`)) await click('#brief-close');
  await s.wait(400);
  await frame();
  return boot;
}

/** Walk a route of about `steps` hexes from the sanctuary and return script ms per step. */
async function measureWalk(game, w, h) {
  const from = world.sanctuary;
  const view = T.createTiltView(C.centerOnHex(C.createCamera({ zoom: C.initialZoom(w, h), bounds: C.gridWorldBounds(WORLD.radius) }), from), w, h, T.makeHeightAt(world.has, world.tileAt, game.memory), world.has);
  const hud = await ev(`[...document.querySelectorAll('button, #selection-readout, #clock-status, #inventory-status, .hud-bottom')].map(b => { const r = b.getBoundingClientRect(); return r.width ? [r.left - 24, r.top - 80, r.right + 24, r.bottom + 24] : null; }).filter(Boolean)`);
  const clear = (x) => { const p = hexToScreen(view, x); return p.x > 30 && p.x < w - 30 && p.y > 30 && p.y < h - 30 && !hud.some(([l, t, r, b]) => p.x >= l && p.x <= r && p.y >= t && p.y <= b); };
  const target = [...world.cells]
    .filter((x) => hexDistance(x, from) >= 3 && hexDistance(x, from) <= 6 && world.isWalkable(x) && !world.poiAt(x) && clear(x))
    .map((x) => ({ x, r: planRoute(world, from, x, { knows: game.memory.isKnown, stepCost: planningCost(game) }) }))
    .filter(({ r }) => r.status === 'ok')
    .sort((a, b) => b.r.path.length - a.r.path.length)[0];
  if (!target) return null;
  const p = hexToScreen(view, target.x);
  const turn = async () => Number(((await ev(`document.getElementById('clock-status').textContent`)).match(/turn (\d+)/) ?? [])[1]);
  const before = await turn();
  const m0 = await metrics();
  await s.tap(p.x, p.y, false);
  await s.tap(p.x, p.y, false);
  await until(async () => !(await ev(`document.getElementById('selection-readout').textContent`)).startsWith('Travelling'), 20000);
  const m1 = await metrics();
  const steps = (await turn()) - before;
  const per = (k, scale = 1000) => ((m1[k] - m0[k]) * scale) / steps;
  return steps > 0 ? { steps, script: per('ScriptDuration'), task: per('TaskDuration'), layout: per('LayoutDuration'), style: per('RecalcStyleDuration'), layouts: per('LayoutCount', 1), styles: per('RecalcStyleCount', 1) } : null;
}

try {
  if (process.env.WALK) {
    const [w, h] = [1280, 800];
    await s.setViewport({ w, h, dpr: 1, mobile: false });
    const game = exploredGame();
    for (let i = 0; i < 3; i++) {
      await open(game);
      const k = await measureWalk(game, w, h);
      console.log(k ? `walk ${k.steps} steps: script ${k.script.toFixed(1)} | layout ${k.layout.toFixed(2)} ms (${k.layouts.toFixed(1)}x) | style ${k.style.toFixed(2)} ms (${k.styles.toFixed(1)}x) | task ${k.task.toFixed(0)}  per step` : 'no route');
    }
    process.exit(0);
  }
  for (const [w, h, dpr] of [[1280, 800, 1], [1440, 900, 2], [390, 844, 3]]) {
    await s.setViewport({ w, h, dpr, mobile: false });
    const game = exploredGame();
    const boot = await open(game);
    const out = [];
    for (const mode of ['default', 'min', 'max']) {
      if (mode === 'min') for (let i = 0; i < 20; i++) await click('#zoom-out');
      if (mode === 'max') for (let i = 0; i < 20; i++) await click('#zoom-in');
      await frame();
      const m = await s.measureDrag(w, h, false);
      out.push(`${mode}: script ${m.script.toFixed(2)} task ${m.task.toFixed(2)}`);
    }
    console.log(`${w}x${h}@${dpr}  drag  ${out.join(' | ')}  (ms/frame)`);
    const boot2 = await open(game);
    const walk = await measureWalk(game, w, h);
    console.log(`${' '.repeat(`${w}x${h}@${dpr}`.length)}  start-up ${Math.min(boot, boot2)} ms | walk ${walk ? `${walk.steps} steps: script ${walk.script.toFixed(1)} task ${walk.task.toFixed(1)} ms/step` : 'no route found'}`);
  }

  if (profile) {
    const [w, h] = [1440, 900];
    await s.setViewport({ w, h, dpr: 2, mobile: false });
    await s.send('Profiler.enable');
    await s.send('Profiler.setSamplingInterval', { interval: 100 });
    /** Profile `run` (which returns how many units it did) and print the top self times per unit. */
    const profiled = async (title, unit, run) => {
      await s.send('Profiler.start');
      const units = await run();
      const { result: { profile: p } } = await s.send('Profiler.stop');
      const self = new Map();
      const byId = new Map(p.nodes.map((n) => [n.id, n]));
      p.samples.forEach((sid, i) => {
        const n = byId.get(sid);
        const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
        self.set(k, (self.get(k) || 0) + (p.timeDeltas[i] || 0));
      });
      console.log(`\n${title}, 1440x900@2:`);
      for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 15)) {
        console.log(`  ${(v / 1000 / Math.max(1, units)).toFixed(2)} ms/${unit}  ${k}`);
      }
    };
    await open(exploredGame());
    for (let i = 0; i < 20; i++) await click('#zoom-out');
    await frame();
    await profiled('Top self time at min zoom', 'frame', async () => { await s.measureDrag(w, h, false, 40); return 40; });
    const game = exploredGame();
    await open(game);
    await profiled('Top self time on a walk', 'step', async () => (await measureWalk(game, w, h))?.steps ?? 1);
  }
} finally {
  await s.close();
}
