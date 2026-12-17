/**
 * Watches the Hound come: a game one step short of the Wake that calls it (prepared in Node, saved into
 * the page and continued, as check-world.mjs), a step taken, and pictures of what the page then shows:
 * the arrival (ui/houndBeat.js), the sign of being hunted in the Wake bar, the first-time hint.
 *
 *   EVERWAKE_PORT=8142 node tools/browser/hound-came.mjs <out-dir> [--teach] [--reduced] [--south]
 *
 * `--teach`: as a newcomer (first-time hints shown; without it the page is opened with `all=1`).
 * `--reduced`: with prefers-reduced-motion set. `--south`: a Hound that comes from under the bottom stack. Prints what the page says at each picture, and any
 * console errors. VIEWPORT picks the viewport (phone-390 by default). Starts its own dev server and
 * headless Chrome; see cdp.mjs.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startSession, REPO, VIEWPORTS } from './cdp.mjs';

const args = process.argv.slice(2);
const outDir = args.find((a) => !a.startsWith('--'));
if (!outDir) throw new Error('usage: hound-came.mjs <out-dir> [--teach] [--reduced]');
const teach = args.includes('--teach');
const reduced = args.includes('--reduced');
const south = args.includes('--south');

const imp = (p) => import(pathToFileURL(join(REPO, p)).href);
const C = await imp('src/render/camera.js');
const T = await imp('src/render/tiltView.js');
const { hexToScreen } = await imp('src/render/gridView.js');
const { createWorld } = await imp('src/world/world.js');
const { hexDistance, hexNeighbors } = await imp('src/world/hex.js');
const { createGame } = await imp('src/core/game.js');
const { inSanctuaryWard } = await imp('src/systems/enemies.js');
const { WAKE_UNITS } = await imp('src/systems/wake.js');
const { houndSpot } = await imp('src/systems/hound.js');
const { SIGHT_RADIUS } = await imp('src/world/mapMemory.js');
const { serializeGame } = await imp('src/systems/persistence.js');
const SLOT = await imp('src/systems/saveSlot.js');
const { WORLD, HOUND } = await imp('src/data/expeditionTuning.js');

const SEED = 'everwake';
const R = WORLD.radius;
const world = createWorld(SEED, R);
const vp = VIEWPORTS.find((v) => v.name.includes(process.env.VIEWPORT ?? 'phone-390'));
const { w, h } = vp;

mkdirSync(outDir, { recursive: true });
const s = await startSession();
try {
  await s.setViewport(vp);
  if (reduced) await s.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  // A spot out past the ward with a clear neighbour to step to (as check-world.mjs verifyMoment).
  let g = null, to = null, view = null;
  const spots = [...world.cells].filter((x) => hexDistance(x, world.sanctuary) >= 6 && hexDistance(x, world.sanctuary) <= 10
    && world.isWalkable(x) && !world.poiAt(x) && !inSanctuaryWard(world, x));
  for (const spot of spots) {
    const t = createGame(world);
    t.player.position = { q: spot.q, r: spot.r };
    t.memory.observe(spot, SIGHT_RADIUS);
    t.memory.markWalked(spot);
    const cam = C.centerOnHex(C.createCamera({ zoom: C.initialZoom(w, h), bounds: C.gridWorldBounds(R) }), spot);
    const v = T.createTiltView(cam, w, h, T.makeHeightAt(world.has, world.tileAt, t.memory), world.has);
    const next = hexNeighbors(spot).find((x) => {
      if (!world.isWalkable(x) || world.poiAt(x) || world.resourceAt(x) || inSanctuaryWard(world, x)) return false;
      const p = hexToScreen(v, x);
      return p.x > 40 && p.x < w - 80 && p.y > h * 0.3 && p.y < h * 0.6;
    });
    // `--south`: only a spot whose Hound comes from the south, under the bottom stack on a phone (the mark is then at the map's edge).
    if (next && south) {
      t.player.position = { q: next.q, r: next.r };
      const at = houndSpot(t);
      t.player.position = { q: spot.q, r: spot.r };
      if (!at || at.r - next.r < 3) continue;
    }
    if (next) { g = t; to = next; view = v; break; }
  }
  if (!g) throw new Error('no clear step past the ward');
  for (const e of [...g.enemies.list]) if (hexDistance(e.position, g.player.position) <= 14) g.enemies.kill(e);
  // One unit short of the Wake that calls it: any step past the ward brings the Hound.
  Object.assign(g.expedition, { wake: HOUND.at - 1, wakeCarry: WAKE_UNITS - 1 });
  g.expedition.tally.peakWake = HOUND.at - 1;
  g.expedition.wakestorm = { left: 0, struck: true }; // (the Wakestorm has been and gone, as it has by then)
  await s.openSave(SLOT.SAVE_KEY, serializeGame(g), { url: `${s.appUrl}?seed=${SEED}${teach ? '&teach=1' : '&all=1'}` });
  await s.until(() => s.ev(`!document.querySelector('dialog[open]')`), 15000);
  await s.wait(1500);
  const say = () => s.ev(`JSON.stringify({
    moment: document.getElementById('moment').hidden ? null : document.getElementById('moment').innerText.replace(/\\n+/g, ' | '),
    beat: document.getElementById('hound-beat') && !document.getElementById('hound-beat').hidden ? document.getElementById('hound-beat').innerText.replace(/\\n+/g, ' | ') : null,
    sign: document.getElementById('hunted-sign') && !document.getElementById('hunted-sign').hidden ? document.getElementById('hunted-sign').innerText : null,
    hint: document.querySelector('.hint:not([hidden])')?.innerText.replace(/\\n+/g, ' | ') ?? null,
    locked: document.getElementById('hound-beat')?.hasAttribute('data-locked') ?? null,
    readout: document.getElementById('selection-readout').textContent,
    wake: document.getElementById('wake-text').textContent,
  })`);
  const shot = async (name) => { await s.screenshot(join(outDir, `${name}.png`)); console.log(name, await say()); };
  await shot('0-before');
  const p = hexToScreen(view, to);
  await s.tap(p.x, p.y, vp.mobile);
  const t0 = Date.now();
  for (const [name, ms] of [['1-at-0.4s', 400], ['2-at-1.2s', 800], ['3-at-2.5s', 1300], ['4-at-4.5s', 2000]]) { await s.wait(ms); await shot(name); }
  // Put the arrival away, if it waits for a tap, and look at what stays.
  if (await s.click('#hound-beat:not([hidden]) button')) { await s.wait(700); await shot('5-after-tap'); }
  // A newcomer's earlier hints (the Wake's, long seen by now in a real game) are put away: the Hound's is next.
  for (let i = 0; i < 3 && !/Hound/.test(await s.ev(`document.querySelector('.hint:not([hidden]) .hint__title')?.textContent ?? 'Hound'`)); i++) await s.click('.hint:not([hidden]) .hint__close');
  await s.wait(4200); // (the turn's own title has passed)
  await shot('6-settled');
  // Turns on: the sign counts the hexes between, and beats when the Hound is close.
  for (let i = 0; i < 2; i++) { await s.ev(`document.getElementById('wait-button').click()`); await s.wait(900); }
  await shot('7-two-turns-on');
  const errors = s.logs.filter((l) => /^EXC|error/i.test(String(l)));
  console.log(errors.length ? `console: ${JSON.stringify(errors)}` : 'no console errors');
} finally {
  await s.close();
}
