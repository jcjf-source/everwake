/**
 * Shared helpers for the headless-browser checks in tools/browser/.
 *
 * `startSession()` launches its own dev server and headless Chrome (in a
 * throwaway profile), connects over the Chrome DevTools Protocol, and
 * returns helpers. `session.close()` stops only those two processes.
 *
 * Requirements: Node 22+ (global WebSocket) and Chrome or Chromium. Set
 * CHROME_PATH if Chrome is not in a standard location.
 *
 * Notes learned the hard way:
 *  - Do NOT pass --disable-gpu: it forces software raster, which inflates
 *    frame times 10-50x and makes performance numbers meaningless.
 *  - Chrome's touch adjustment snaps taps near buttons onto the button, so
 *    picking checks skip points within ~24px of HUD controls.
 *  - With deviceScaleFactor 2, CDP delivers halved wheel deltas; predict
 *    from what the page received, not from what was sent.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = resolve(fileURLToPath(new URL('../..', import.meta.url)));

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, what, timeoutMs = 15000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const v = await fn();
      if (v) return v;
    } catch { /* not ready yet */ }
    await wait(100);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/** @param {{ serverPort?: number, reach?: boolean, chromeArgs?: string[] }} [opts] */
export async function startSession({ serverPort = Number(process.env.EVERWAKE_PORT) || 8137, reach = false, chromeArgs = [] } = {}) {
  const chromePath = CHROME_CANDIDATES.find((p) => existsSync(p));
  if (!chromePath) throw new Error('Chrome not found; set CHROME_PATH');

  const args = [join(REPO, 'tools/serve.mjs'), String(serverPort)];
  if (reach) args.push('--test-reach');
  const server = spawn(process.execPath, args, { stdio: 'ignore' });
  const appUrl = `http://127.0.0.1:${serverPort}/`;
  await waitFor(async () => (await fetch(appUrl)).ok, 'dev server');

  const profile = mkdtempSync(join(tmpdir(), 'everwake-chrome-'));
  const chrome = spawn(chromePath, [
    '--headless=new', '--mute-audio', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--window-size=1440,900', ...chromeArgs, 'about:blank',
  ], { stdio: 'ignore' });
  const port = await waitFor(() => readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(), 'Chrome DevTools port');
  // Chrome can publish /json before the first page exists. An empty
  // target list is truthy, so wait for the page's socket itself.
  const pageUrl = await waitFor(async () => {
    const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    return targets.find(t => t.type === 'page')?.webSocketDebuggerUrl;
  }, 'Chrome page');

  const ws = new WebSocket(pageUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  let id = 0;
  const pending = new Map();
  const logs = [];
  let layerTree = null;
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + m.params.exceptionDetails.exception?.description);
    if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.type + ' ' + JSON.stringify(m.params.args.map((a) => a.value)));
    if (m.method === 'LayerTree.layerTreeDidChange' && m.params.layers) layerTree = m.params.layers;
    if (m.method === 'Log.entryAdded') logs.push('LOG ' + m.params.entry.level + ' ' + m.params.entry.text);
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result.result.value;
  const frame = () => ev(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))`);
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable'); await send('Performance.enable');

  const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', ...extra });
  const touch = (type, pts, extra = {}) => send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i })), ...extra });

  async function tap(x, y, isTouch) {
    // A quick tap, stamped 60 ms apart however long the page takes between them (a finger held longer only reads a card: ui/handLayout.js LOOK_MS).
    const at = Date.now() / 1000;
    if (isTouch) { await touch('touchStart', [{ x, y }], { timestamp: at }); await touch('touchEnd', [], { timestamp: at + 0.06 }); }
    else { await mouse('mouseMoved', x, y, { button: 'none' }); await mouse('mousePressed', x, y, { clickCount: 1 }); await mouse('mouseReleased', x, y, { clickCount: 1 }); }
    await frame();
  }

  /** Drag in a wobbly loop for `frames` frames; returns script/task ms per frame. */
  async function measureDrag(w, h, isTouch, frames = 40) {
    const metric = async () => Object.fromEntries((await send('Performance.getMetrics')).result.metrics.map((m) => [m.name, m.value]));
    const m0 = await metric();
    const p0 = { x: w / 2, y: h / 2 };
    if (isTouch) await touch('touchStart', [p0]); else await mouse('mousePressed', p0.x, p0.y, { clickCount: 1 });
    for (let i = 1; i <= frames; i++) {
      const p = { x: p0.x + Math.sin(i / 6) * w * 0.2, y: p0.y + Math.cos(i / 6) * h * 0.1 };
      if (isTouch) await touch('touchMove', [p]); else await mouse('mouseMoved', p.x, p.y, { buttons: 1 });
      await frame();
    }
    if (isTouch) await touch('touchEnd', []); else await mouse('mouseReleased', p0.x, p0.y, { clickCount: 1 });
    const m1 = await metric();
    await frame();
    return {
      script: ((m1.ScriptDuration - m0.ScriptDuration) * 1000) / frames,
      task: ((m1.TaskDuration - m0.TaskDuration) * 1000) / frames,
    };
  }

  async function setViewport({ w, h, dpr, mobile }) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile });
    await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 1 });
  }

  async function screenshot(path) {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(path, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
  }

  async function close() {
    try { ws.close(); } catch { /* ignore */ }
    const gone = new Promise((r) => { if (chrome.exitCode !== null || chrome.signalCode !== null) r(); else chrome.once('exit', r); });
    chrome.kill();
    server.kill();
    await wait(500);
    // Its files are held until every one of Chrome's processes has gone: a profile left behind is about 45 MB.
    // (The timer is cleared, or the check would stay for all of it.)
    let late;
    await Promise.race([gone, new Promise((r) => { late = setTimeout(r, 5000); })]);
    clearTimeout(late);
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 }); } catch { /* Chrome may still hold files */ }
  }

  /** Wait until `fn()` is truthy, asked every `every` ms for up to `ms`; whether it became so. */
  async function until(fn, ms = 8000, every = 50) {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await fn()) return true; await wait(every); }
    return false;
  }

  /** The layers the page is drawn in now, each kept by the graphics card: `{ count, mb }` at `dpr`. */
  async function drawnLayers(dpr = 1) {
    layerTree = null;
    await send('LayerTree.enable');
    await until(() => layerTree, 8000);
    await wait(400);
    const drawn = (layerTree ?? []).filter((l) => l.drawsContent);
    await send('LayerTree.disable');
    return { count: drawn.length, mb: Math.round(drawn.reduce((n, l) => n + l.width * l.height * dpr * dpr * 4, 0) / 1048576) };
  }

  /** A sliding dialog's buttons move under the pointer until the transition ends. */
  const settleDialog = sel => ev(`Promise.allSettled(document.querySelector(${JSON.stringify(sel)})
    .getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished)).then(() => true)`);

  /** Click the middle of the element matching `sel` with the mouse; false if there is none on screen. */
  async function click(sel) {
    const r = await ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; el.scrollIntoView({ block: 'nearest' }); const b = el.getBoundingClientRect(); return b.width ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null; })()`);
    if (!r) return false;
    await mouse('mouseMoved', r.x, r.y, { button: 'none' });
    await mouse('mousePressed', r.x, r.y, { clickCount: 1 });
    await mouse('mouseReleased', r.x, r.y, { clickCount: 1 });
    await frame();
    return true;
  }

  /** The page is up: the game has booted far enough to show its seed. */
  const pageUp = () => ev(`!!document.getElementById('seed-text')?.textContent`);

  /**
   * Go on from the main menu once it is up (start-up time varies, so it is waited for): Continue is pressed, and the
   * menu is waited out. With no save there is no Continue: New world, then the new-world screen's Set out as it
   * stands (the opening, if it plays, is skipped), and the crossing into the Outer Wilds is waited out.
   * @returns {Promise<boolean>} whether the menu came up
   */
  async function passMenu() {
    const startOpen = () => ev(`!!document.getElementById('start-dialog')?.open`);
    // (It is the loading screen first, then the wake screen once `data-loading` is off: a tap wakes it, and its
    // choices come. Real clicks, as a player's: the sound the first starts is then allowed to.)
    if (!(await until(() => ev(`(() => { const d = document.getElementById('start-dialog'); return !!d?.open && d.hasAttribute('data-waking'); })()`), 15000))) return false;
    await click('#start-wake');
    await until(() => ev(`!document.getElementById('start-dialog').hasAttribute('data-waking')`), 2000);
    if (await ev(`document.getElementById('start-continue').hidden`)) {
      await wait(600); // (the choices rise one after another: click once they have)
      await click('#start-new');
      await until(() => ev(`document.getElementById('newworld-dialog').open`), 3000);
      await wait(500); // (it slides in, css/motion.css: click once it has stopped)
      await click('#newworld-go');
      // A first world opens with the opening (ui/prologue.js; not with `all=1`): leave it by its Skip.
      if (await until(() => ev(`!!document.getElementById('prologue')?.open`), 1200)) await click('#prologue-skip');
      await until(() => ev(`!document.getElementById('newworld-dialog').open && !document.getElementById('crossing-veil').open`), 10000);
    } else await click('#start-continue');
    await until(async () => !(await startOpen()), 5000);
    await frame();
    return true;
  }

  /**
   * Open the app on a saved game, as every check and picture tool does: storage is cleared, `save` (a
   * save object from systems/persistence.js serializeGame, or its JSON text) is put in the slot `key`
   * (systems/saveSlot.js SAVE_KEY), the page is opened at `url`, and Continue is pressed on the main
   * menu once it is up (`passMenu`).
   * @returns {Promise<number>} ms from the navigation until the page was up (before the start screen)
   */
  async function openSave(key, save, { url = appUrl } = {}) {
    const origin = new URL(appUrl).origin;
    await send('Storage.clearDataForOrigin', { origin, storageTypes: 'local_storage' });
    // localStorage is the origin's: be on it before writing (the first page of a session is about:blank).
    if ((await ev('location.origin')) !== origin) {
      await send('Page.navigate', { url: appUrl });
      await until(pageUp, 15000);
    }
    await ev(`localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(typeof save === 'string' ? save : JSON.stringify(save))})`);
    const t0 = Date.now();
    await send('Page.navigate', { url });
    await until(pageUp, 15000);
    await frame();
    const boot = Date.now() - t0;
    await passMenu();
    await frame();
    return boot;
  }

  return { appUrl, send, ev, frame, mouse, touch, tap, measureDrag, setViewport, screenshot, logs, close, wait, until, click, openSave, passMenu, settleDialog, drawnLayers };
}

/** Standard viewports used by the checks. */
export const VIEWPORTS = [
  { name: 'desktop-1280x800-dpr1', w: 1280, h: 800, dpr: 1, mobile: false },
  { name: 'desktop-1440x900-dpr2', w: 1440, h: 900, dpr: 2, mobile: false },
  { name: 'phone-390x844-dpr3', w: 390, h: 844, dpr: 3, mobile: true },
  { name: 'phone-844x390-dpr3', w: 844, h: 390, dpr: 3, mobile: true },
  // A Galaxy Fold's inner screen in Firefox, its bars up (estimated from screenshots, 2026-12-17: wide enough for the
  // battle's side-by-side layout upright, so at least 860 CSS px).
  { name: 'fold-880x975-dpr1.9', w: 880, h: 975, dpr: 1.9, mobile: true },
  { name: 'fold-1164x690-dpr1.9', w: 1164, h: 690, dpr: 1.9, mobile: true },
];
