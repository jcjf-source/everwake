/**
 * Films real play at phone size, for looking at how a moment reads in motion.
 *
 *   node tools/browser/film.mjs                              every scenario, into /tmp/everwake-film
 *   node tools/browser/film.mjs --only=greymane              one (or several: --only=hound-arrives,hound-chase)
 *   node tools/browser/film.mjs --out=/tmp/after --linger=2500
 *
 * Each scenario prepares a game in Node with the real modules, saves it into the page's storage, continues it,
 * and then plays it with real taps sent through the DevTools Protocol, so what is filmed is the real UI:
 *
 *   greymane       beside Greymane at the Wolf Stones, her health nearly gone: the Fight button, the last blows,
 *                  the win, everything that follows (whatever asks for a tap is read, then tapped), the lair's
 *                  scene, and a few seconds on the map.
 *   hound-arrives  the Wake one step under the Hound's threshold, on open ground: a moment of calm, the step
 *                  that brings it, then a long hold on whatever is shown.
 *   hound-chase    the Hound come and hunting a few hexes off: single steps away from it, a short walk along a
 *                  route, and (turning to meet it if it has not caught up) the fight opening.
 *   raft           on a lake's bank with the Raft: a step by hand onto the water and two more, then the rest of the
 *                  way over along a route, and off at the far bank.
 *
 * Writes <out>/<name>.mp4 (H.264, yuv420p, faststart: plays on a phone), <out>/<name>-sheet.png (a contact
 * sheet), <out>/<name>.log (every tap, with its time in the film), and <out>/<name>-stills/ (the frame each tap
 * was made on).
 *
 * Options (`--name=value`):
 *   --only=a,b       the scenarios to film (default: all)
 *   --out=dir        where to write (default /tmp/everwake-film; never inside the repo)
 *   --linger=ms      how long something that asks for a tap is left on screen before it is tapped (default 2000;
 *                    a long text gets up to twice that)
 *   --fps=n          frames a second (default 30)
 *   --scale=n        device pixel ratio (default 2: 780x1688 pictures of a 390x844 screen)
 *   --view=gl|tilt|flat   the map's renderer (default gl, as a phone draws it; or $EVERWAKE_VIEW)
 *   --port=n         the dev server's port (default 8144, or $EVERWAKE_FILM_PORT; the next free one if taken)
 *   --chrome-port=n  Chrome's debugging port (default 0: any free one; or $EVERWAKE_FILM_CHROME_PORT)
 *   --profile=dir    Chrome's user-data-dir (default: a fresh one under the temp dir, removed afterwards)
 *   --seed=s         the world (default everwake)
 *   --step-gap=ms    hound-chase: the time from one step by hand to the next (default 700)
 *   --gap=n          hound-chase: how many hexes behind the Hound starts (default 3; past 4 it is out of sight)
 *   --quality=q      the game's Graphics setting (default: its own choice for a phone, Balanced)
 *   --crf=n          x264 quality (default 21; lower is better and bigger)
 *   --no-taps        do not draw the ring that shows where each tap landed (it is the film's, not the game's)
 *   --keep-frames    leave the JPEG frames in <out>/<name>-frames
 *   --max=s          stop each scenario after this many seconds of film (for trying things out)
 *   --width, --height   the screen in CSS pixels (default 390x844)
 *
 * How it films. Nothing is recorded in real time (this has to work on a busy machine with no GPU, where the
 * WebGL map draws a few frames a second). The page's clock is Chrome's virtual time, moved on one frame at a
 * time; `requestAnimationFrame` is replaced by a queue that is run once per frame with that clock; CSS
 * animations and transitions, which Chrome keeps on the real clock whatever the virtual one says, are held and
 * set to the film's time each frame (and finished when they are over, so their end events fire). Then the frame
 * is captured as a JPEG, and ffmpeg encodes them all at the end. So the film runs at the game's own speed
 * however long each frame took to draw. Sound is not filmed.
 *
 * Known limits:
 *  - A defeat cannot be filmed past the fall: Chrome stops giving pictures of the page there while its clock is
 *    held (cause not found). The run says so and still encodes what it had.
 *  - Where a hex is on the screen is worked out here, from the game's own camera code and the page's own rule
 *    for when the camera follows (src/main.js followPlayer): the page cannot be asked. Every step is checked
 *    against where the page says the wanderer stands, and a miss is put right with the Centre button.
 *  - On a machine with no GPU the WebGL map is drawn in software: about 0.15 s a frame at 2x when the machine
 *    is idle, several times that when it is busy. `--scale=1` is three times quicker, for trying things out.
 *
 * Requirements: Node 22+, Chrome (CHROME_PATH), ffmpeg (FFMPEG_PATH, or on the PATH). Starts its own dev server
 * and one headless Chrome for each scenario, and stops them; EVERWAKE_FILM_CHROME_FLAGS adds flags to Chrome.
 */
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO } from './cdp.mjs';

// ---------------------------------------------------------------- options

const argv = process.argv.slice(2);
const opt = (name, d) => {
  const hit = argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return d;
  return hit.includes('=') ? hit.slice(hit.indexOf('=') + 1) : true;
};
const SCENARIO_NAMES = ['greymane', 'hound-arrives', 'hound-chase', 'raft'];
if (opt('help', false)) {
  console.log(readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0].replace(/^\/\*\*\n?/, '').replace(/^ \* ?/gm, ''));
  process.exit(0);
}
const ONLY = opt('only', null) ? String(opt('only')).split(',').filter(Boolean) : SCENARIO_NAMES;
for (const n of ONLY) if (!SCENARIO_NAMES.includes(n)) throw new Error(`--only=${n}: no such scenario (${SCENARIO_NAMES.join(', ')})`);
const OUT = resolve(String(opt('out', join(tmpdir(), 'everwake-film'))));
if ((OUT + sep).startsWith(REPO + sep)) throw new Error(`--out=${OUT} is inside the repo: film somewhere else`);
const FPS = Number(opt('fps', 30));
const SCALE = Number(opt('scale', 2));
const LINGER = Number(opt('linger', 2000));
const W = Number(opt('width', 390));
const H = Number(opt('height', 844));
const SEED = String(opt('seed', 'everwake'));
const VIEW = ['gl', 'tilt', 'flat'].includes(opt('view', process.env.EVERWAKE_VIEW)) ? opt('view', process.env.EVERWAKE_VIEW) : 'gl';
const QUALITY = opt('quality', null);
const CRF = Number(opt('crf', 21));
const TAPS = !opt('no-taps', false);
const STEP_GAP = Number(opt('step-gap', 700));
const KEEP = !!opt('keep-frames', false);
const PORT = Number(opt('port', process.env.EVERWAKE_FILM_PORT)) || 8144;
const CHROME_PORT = Number(opt('chrome-port', process.env.EVERWAKE_FILM_CHROME_PORT)) || 0;
const PROFILE = opt('profile', null) ? resolve(String(opt('profile'))) : null;
const FFMPEG = process.env.FFMPEG_PATH || ['/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg', '/opt/homebrew/bin/ffmpeg'].find((p) => existsSync(p)) || 'ffmpeg';
const FRAME_MS = 1000 / FPS;
/** (For trying things out: stop each scenario's play after this much film.) */
const MAX_MS = Number(opt('max', 0)) * 1000 || Infinity;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (...a) => console.log(...a);

// ---------------------------------------------------------------- the game, in Node

const imp = (p) => import(pathToFileURL(join(REPO, p)).href);
const C = await imp('src/render/camera.js');
const T = await imp('src/render/tiltView.js');
const { hexToScreen } = await imp('src/render/gridView.js');
const { createWorld } = await imp('src/world/world.js');
const { hexDistance, hexEquals, hexNeighbors, hexRing } = await imp('src/world/hex.js');
const { createGame, createTurnSystem } = await imp('src/core/game.js');
const { createCombatReactions } = await imp('src/systems/battleFlow.js');
const { inSanctuaryWard, siteGuards } = await imp('src/systems/enemies.js');
const { lairOf } = await imp('src/systems/lords.js');
const { houndThreshold } = await imp('src/systems/hound.js');
const { WAKE_UNITS, planningCost } = await imp('src/systems/wake.js');
const { planRoute } = await imp('src/systems/movement.js');
const { rollTravelEvent } = await imp('src/systems/travelEvents.js');
const { tierOf } = await imp('src/world/tiers.js');
const { SIGHT_RADIUS } = await imp('src/world/mapMemory.js');
const { serializeGame, restoreGame } = await imp('src/systems/persistence.js');
const SLOT = await imp('src/systems/saveSlot.js');
const { WORLD } = await imp('src/data/expeditionTuning.js');

const R = WORLD.radius;
const world = createWorld(SEED, R);
const newTurns = () => createTurnSystem({ reactions: createCombatReactions() });
/** A copy of `game` that plays on by itself (through a save, as the page gets it). */
function copyOf(game) {
  const back = restoreGame(JSON.parse(JSON.stringify(serializeGame(game))), { radius: R, makeWorld: () => world });
  if (!back.ok) throw new Error(`the prepared game does not load: ${back.error}`);
  return back.game;
}
/** A Node game standing on `at`, its ground seen and walked, as if walked there. */
function standOn(game, at) {
  game.player.position = { q: at.q, r: at.r };
  game.memory.observe(at, SIGHT_RADIUS);
  game.memory.markWalked(at);
  return game;
}
/** Nothing else near `at` to start a fight of its own (but `keep`). */
function clearAround(game, at, radius, keep = []) {
  for (const e of [...game.enemies.list]) if (!keep.includes(e) && hexDistance(e.position, at) <= radius) game.enemies.kill(e);
}
/**
 * Nothing met on the way for the next `n` checks (systems/travelEvents.js: each is a seeded roll by its number):
 * the expedition has made as many checks already as puts a run of misses next. A scene opening in the middle of
 * a chase would be real play too, but it is not what is being filmed.
 */
function quietRoad(game, n = 8) {
  const x = game.expedition;
  const wake = x.wake;
  for (let k = 0; k < 4000; k++) {
    const probe = { ...game, expedition: { ...x, wake: wake + 25, travelChecks: k, travelMet: [] } };
    let ok = true;
    for (let i = 0; i < n && ok; i++) ok = rollTravelEvent(probe) === null;
    if (ok) { x.travelChecks = k; x.travelCarry = 0; return true; }
  }
  return false;
}
/** Is `h` of the land the expedition began in (so walking there crosses no border, and no title comes up for one)? */
const HOME = { country: world.countryAt?.(world.sanctuary) ?? null, tier: tierOf(world, world.sanctuary) };
const homeLand = (h) => world.has(h) && (world.countryAt?.(h) ?? null) === HOME.country && tierOf(world, h) === HOME.tier;
const openGround = (game, h) => world.has(h) && world.isWalkable(h) && !game.enemies.at(h) && !world.poiAt(h) && !inSanctuaryWard(world, h);

// ---------------------------------------------------------------- the page's side

/**
 * Put into every page before its own scripts. Until `__film.hold()` it changes nothing a player could see
 * (frames are passed on from the real ones); after it, a frame happens only when the film asks for one.
 */
const PAGE_SHIM = `(() => {
  if (window.__film) return;
  const realRaf = window.requestAnimationFrame.bind(window);
  let queue = new Map();
  let nextId = 1;
  let held = false;
  window.requestAnimationFrame = (cb) => { const id = nextId++; queue.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => { queue.delete(id); };
  const drain = (ts) => {
    const run = queue; queue = new Map();
    for (const cb of run.values()) { try { cb(ts); } catch (err) { console.error('film: a frame callback threw', err); } }
  };
  const pump = (ts) => { if (!held) drain(ts); realRaf(pump); };
  realRaf(pump);

  // CSS animations and transitions: held, and set to the film's time each frame.
  const known = new WeakMap();
  const sync = (now, adopt) => {
    let anims = [];
    try { anims = document.getAnimations(); } catch { return; }
    for (const a of anims) {
      let s = known.get(a);
      if (a.playState === 'finished' || a.playState === 'idle') continue;
      if (!s) {
        // (One the page itself holds still is left to it.)
        if (a.playState === 'paused') { known.set(a, { theirs: true }); continue; }
        s = { base: now - (adopt ? Number(a.currentTime) || 0 : 0) };
        known.set(a, s);
      }
      if (s.theirs) continue;
      const t = (now - s.base) * (a.playbackRate || 1);
      let end = Infinity;
      try { end = Number(a.effect?.getComputedTiming().endTime); } catch { /* keep */ }
      try {
        if (Number.isFinite(end) && t >= end) a.finish();
        else { if (a.playState !== 'paused') a.pause(); a.currentTime = t; }
      } catch { /* an animation that cannot be set is left alone */ }
    }
  };

  let ring = null;
  const showTap = (x, y) => {
    if (!ring) {
      const style = document.createElement('style');
      style.textContent = '#film-tap{position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;width:0;height:0}'
        + '#film-tap i{position:absolute;left:-22px;top:-22px;width:44px;height:44px;border-radius:50%;box-sizing:border-box;border:3px solid rgba(255,255,255,.95);background:rgba(255,255,255,.28);box-shadow:0 0 0 1.5px rgba(0,0,0,.55),0 0 10px rgba(0,0,0,.5);opacity:0;animation:film-tap 520ms ease-out both}'
        + '@keyframes film-tap{0%{opacity:1;transform:scale(.55)}45%{opacity:.95;transform:scale(1)}100%{opacity:0;transform:scale(1.25)}}';
      document.head.append(style);
      ring = document.createElement('div');
      ring.id = 'film-tap';
      ring.setAttribute('aria-hidden', 'true');
      try { ring.popover = 'manual'; } catch { /* drawn under dialogs, then */ }
      document.body.append(ring);
    }
    ring.style.left = x + 'px';
    ring.style.top = y + 'px';
    ring.replaceChildren(document.createElement('i'));
    // (Shown again, so it is above a dialog opened since.)
    try { if (ring.matches(':popover-open')) ring.hidePopover(); ring.showPopover(); } catch { /* no popovers */ }
  };

  const text = (el) => (el?.getAttribute?.('aria-label') && !(el.innerText || '').trim() ? el.getAttribute('aria-label') : (el?.innerText || el?.textContent || '')).replace(/\\s+/g, ' ').trim();
  /** Where a finger would land on el, if it can be tapped now: on screen, seen, and nothing over its middle. */
  const tappable = (el) => {
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('data-disabled') || el.closest('[hidden], [inert]')) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 12 || r.height < 12) return null;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.pointerEvents === 'none' || Number(cs.opacity) < 0.1) return null;
    const x = Math.min(innerWidth - 2, Math.max(2, r.left + r.width / 2));
    const y = Math.min(innerHeight - 2, Math.max(2, r.top + r.height / 2));
    if (r.right < 4 || r.bottom < 4 || r.left > innerWidth - 4 || r.top > innerHeight - 4) return null;
    const top = document.elementFromPoint(x, y);
    if (!top || !(el.contains(top) || top === el)) return null;
    return { x, y };
  };
  const name = (el) => el ? el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '') : '';

  // What is furniture of the fight or of the map, and so never "something asking for a tap".
  // (Named one by one, not by region: a card laid over the arena when the fight is won is not the fight's furniture.)
  const BATTLE_OWN = '.battle-top, #battle-bar, #battle-basics, #battle-pouch, #battle-hand, #battle-choice-row, #battle-terms, #battle-enemies, #battle-you, #battle-weapon, .battle-corner, .battle-barrow, .battle-say, #battle-pile-view, .battle-tag, .battle-plate';
  const MAP_OWN = '#world-canvas, .hud, [class^="hud-"], [class*=" hud-"], #trail, #wake-bar, #place-card, #context-actions, #selection-readout, #turn-banner, #field-note, #error-panel, #film-tap';
  const NO = /^(close|cancel|back|menu|skip|flee|leave it|not now|later|no|x|×|✕)\\b/i;
  const YES = /^(take|claim|carry|continue|onward|on|go on|ok|okay|done|accept|keep|collect|press on|walk on|rise|go|next|yes|lift|open|search|pick|choose|begin|set out)\\b/i;
  const score = (el) => {
    const t = text(el);
    let s = 0;
    if (/primary|cta|confirm|is-due|default/.test(String(el.className))) s += 100;
    if (el.autofocus || el.type === 'submit' || el.hasAttribute('data-primary')) s += 60;
    if (YES.test(t)) s += 50;
    if (NO.test(t) || /close|dismiss|cancel|skip/.test(String(el.className) + ' ' + el.id)) s -= 200;
    if (!t) s -= 20;
    return s;
  };
  const BUTTONS = 'button, [role="button"], a[href], input[type="button"], input[type="submit"], summary';
  const TAKE = /\b(take|claim|loot|trophy|collect|carry it|keep it)\b/i;
  const sign = (b) => name(b) + '|' + text(b).slice(0, 40);
  let usual = new Set();
  const pick = (root, except) => {
    const all = [...root.querySelectorAll(BUTTONS)].filter((b) => !(except && b.closest(except)));
    let best = null;
    for (const b of all) {
      const at = tappable(b);
      if (!at) continue;
      const s = score(b);
      if (!best || s > best.s) best = { s, b, at };
    }
    return best;
  };
  /**
   * What is on top of the screen, and what in it would be tapped next:
   *   { where, battle?, tap?: { x, y, text, el }, words } or null when the map is bare.
   */
  const ask = () => {
    let ctx = null;
    for (const [fx, fy] of [[0.5, 0.5], [0.5, 0.35], [0.5, 0.65], [0.5, 0.22], [0.5, 0.8], [0.25, 0.5], [0.75, 0.5]]) {
      const el = document.elementFromPoint(innerWidth * fx, innerHeight * fy);
      if (!el) continue;
      const d = el.closest('dialog[open], [popover]:popover-open, [role="dialog"], [role="alertdialog"], [aria-modal="true"]');
      if (d) { ctx = d; break; }
      // Not a dialog, but over the map all the same: something of the page's that is not its furniture.
      if (!el.closest(MAP_OWN) && el !== document.body && el !== document.documentElement && el.id !== 'app') {
        let root = el;
        while (root.parentElement && root.parentElement !== document.body && root.parentElement.id !== 'app') root = root.parentElement;
        if (!root.matches(MAP_OWN)) { ctx = root; break; }
      }
    }
    if (!ctx) {
      const open = [...document.querySelectorAll('dialog[open]')].filter((d) => d.getBoundingClientRect().width > 0);
      ctx = open.at(-1) ?? null;
    }
    if (!ctx) {
      // The map is on top. One thing more is looked for: a button that was not there when the film began and
      // that offers something to take (a find held up in the HUD, say), wherever it is.
      for (const b of document.querySelectorAll(BUTTONS)) {
        if (usual.has(sign(b)) || !TAKE.test(text(b) + ' ' + b.id + ' ' + String(b.className))) continue;
        const at = tappable(b);
        if (at) return { where: 'the map', battle: false, chars: text(b).length, words: text(b).slice(0, 160), tap: { x: at.x, y: at.y, text: text(b).slice(0, 90) || '(no words)', el: name(b), score: 0 } };
      }
      return null;
    }
    const battle = ctx.id === 'battle-dialog';
    const hit = pick(ctx, battle ? BATTLE_OWN : null);
    const words = text(ctx);
    const out = { where: name(ctx), battle, chars: words.length, words: words.slice(0, 160) };
    if (hit) out.tap = { x: hit.at.x, y: hit.at.y, text: text(hit.b).slice(0, 90) || '(no words)', el: name(hit.b), score: hit.s };
    else if (!battle) {
      // No button in it: if it takes taps at all (a card that is tapped away), its middle.
      const r = ctx.getBoundingClientRect();
      const x = Math.min(innerWidth - 8, Math.max(8, r.left + r.width / 2)), y = Math.min(innerHeight - 8, Math.max(8, r.top + r.height / 2));
      const top = document.elementFromPoint(x, y);
      const takes = top && ctx.contains(top) && (getComputedStyle(top).cursor === 'pointer' || top.closest('[tabindex], [onclick]') || ctx.tagName === 'DIALOG');
      if (takes && ctx.tagName !== 'DIALOG') out.tap = { x, y, text: '(the ' + name(ctx) + ' itself) ' + words.slice(0, 60), el: name(ctx), score: -1 };
      else out.middle = { x, y };
    }
    return out;
  };

  /** The fight as it stands, and what a finger could do in it. */
  const battle = () => {
    const d = document.getElementById('battle-dialog');
    if (!d?.open) return null;
    const at = (el) => { const p = tappable(el); return p ? { ...p, text: text(el).slice(0, 60), key: el.dataset.key ?? el.dataset.kind ?? el.dataset.card ?? '' } : null; };
    const status = text(document.getElementById('battle-status'));
    return {
      status,
      turn: Number((status.match(/Turn ([0-9]+)/) ?? [])[1] ?? NaN),
      attack: at(document.querySelector('#battle-bar .battle-act--attack')),
      end: at(document.querySelector('#battle-basics [data-kind="endTurn"]')),
      choice: at(document.querySelector('#battle-choices button')),
      // (The cards overlap in the fan: a finger goes to the top left of one, where it shows.)
      cards: [...document.querySelectorAll('#battle-hand .battle-card[data-key]')].map((c) => {
        if (c.hasAttribute('data-disabled') || c.getAttribute('aria-disabled') === 'true') return null;
        const r = c.getBoundingClientRect();
        // (The hand takes the touch and works out the card itself: nothing to ask elementFromPoint.)
        const x = r.left + r.width * 0.24, y = r.top + r.height * 0.3;
        return r.width > 20 && y < innerHeight - 4 ? { x, y, card: c.dataset.card, text: (c.getAttribute('aria-label') || text(c)).slice(0, 60) } : null;
      }).filter(Boolean),
      plays: document.querySelectorAll('#battle-plays .battle-plays__pip').length - document.querySelectorAll('#battle-plays .battle-plays__pip.is-spent').length,
      foes: [...document.querySelectorAll('.battle-enemy')].map((p) => text(p).slice(0, 80)),
    };
  };

  window.__film = {
    hold() { held = true; sync(performance.now(), true); usual = new Set([...document.querySelectorAll(BUTTONS)].map(sign)); },
    release() { held = false; },
    /** One frame of the film: the page's frame callbacks, then the animations. */
    frame() { const now = performance.now(); drain(now); sync(now, false); return now; },
    showTap, ask, battle, tappable, text,
    at(sel) { const el = typeof sel === 'string' ? document.querySelector(sel) : sel; const p = tappable(el); return p ? { ...p, text: text(el).slice(0, 90), el: name(el) } : null; },
  };
})();`;

// ---------------------------------------------------------------- the browser

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const portFree = (port) => new Promise((res) => {
  const s = createServer();
  s.once('error', () => res(false));
  s.listen(port, '127.0.0.1', () => s.close(() => res(true)));
});

async function waitFor(fn, what, timeoutMs = 20000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try { const v = await fn(); if (v) return v; } catch { /* not ready yet */ }
    await wait(100);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/** This run's own dev server, on a port nobody else has. */
async function startServer() {
  let serverPort = PORT;
  // (A port in use would be somebody else's server, of another checkout: never film that.)
  while (!(await portFree(serverPort))) { if (++serverPort > PORT + 40) throw new Error(`no free port from ${PORT}`); }
  if (serverPort !== PORT) say(`port ${PORT} is taken: serving on ${serverPort}`);
  const server = spawn(process.execPath, [join(REPO, 'tools/serve.mjs'), String(serverPort)], { stdio: 'ignore' });
  const appUrl = `http://127.0.0.1:${serverPort}/`;
  await waitFor(async () => (await fetch(appUrl)).ok, 'the dev server');
  return { appUrl, close: () => server.kill() };
}

/**
 * A headless Chrome of this run's own, at the phone's size. One for each scenario: a page that has been on the
 * film's clock cannot be given the real one back, and the next scenario must load on the real one.
 */
async function startBrowser(appUrl) {
  const chromePath = CHROME_CANDIDATES.find((p) => existsSync(p));
  if (!chromePath) throw new Error('Chrome not found; set CHROME_PATH');
  const profile = PROFILE ?? mkdtempSync(join(tmpdir(), 'everwake-film-chrome-'));
  mkdirSync(profile, { recursive: true });
  try { rmSync(join(profile, 'DevToolsActivePort'), { force: true }); } catch { /* none */ }
  const chrome = spawn(chromePath, [
    '--headless=new', '--mute-audio', `--remote-debugging-port=${CHROME_PORT}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', `--window-size=${W},${H}`,
    // (Left to itself Chrome slows timers and frames of a page it thinks nobody is looking at.)
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    ...(process.env.EVERWAKE_FILM_CHROME_FLAGS ?? '').split(/\s+/).filter(Boolean),
    'about:blank',
  ], { stdio: 'ignore' });
  const port = await waitFor(() => readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(), 'Chrome DevTools port');
  const pageUrl = await waitFor(async () => {
    const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    return targets.find((t) => t.type === 'page')?.webSocketDebuggerUrl;
  }, 'Chrome page');

  const ws = new WebSocket(pageUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  const logs = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) logs.push(m.params.type + ' ' + JSON.stringify(m.params.args.map((a) => a.value ?? a.description)));
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') logs.push('LOG ' + m.params.entry.text);
    const ls = listeners.get(m.method);
    if (ls?.length) { listeners.set(m.method, []); for (const l of ls) l(m.params); }
  });
  // (An answer that never comes would hang the film for good: say which call it was instead.)
  const send = (method, params = {}, within = 60000) => new Promise((r, j) => {
    const i = ++id;
    const late = setTimeout(() => { pending.delete(i); j(new Error(`Chrome did not answer ${method} in ${within / 1000} s`)); }, within);
    pending.set(i, (m) => { clearTimeout(late); r(m); });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const once = (method) => new Promise((r) => { listeners.set(method, [...(listeners.get(method) ?? []), r]); });
  const ev = async (x) => {
    const m = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true });
    if (m.error || m.result?.exceptionDetails) throw new Error(`in the page: ${m.error?.message ?? m.result.exceptionDetails.exception?.description ?? m.result.exceptionDetails.text}\n  ${x.slice(0, 200)}`);
    return m.result.result.value;
  };
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: SCALE, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: PAGE_SHIM });

  async function close() {
    try { ws.close(); } catch { /* ignore */ }
    const gone = new Promise((r) => { if (chrome.exitCode !== null || chrome.signalCode !== null) r(); else chrome.once('exit', r); });
    chrome.kill();
    await Promise.race([gone, wait(5000)]);
    await wait(300);
    if (!PROFILE) { try { rmSync(profile, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 }); } catch { /* Chrome may still hold files */ } }
  }
  return { appUrl, send, once, ev, logs, close, glInfo: null, film: null };
}

// ---------------------------------------------------------------- the camera (film)

/**
 * One scenario's film: frames are written to `<out>/<name>-frames`, and encoded by `finish()`.
 * `t` is the film's time in ms. Everything that waits, waits in frames: `run(ms)`, `until(fn, ms)`.
 */
function createFilm(b, name) {
  const dir = join(OUT, `${name}-frames`);
  const stills = join(OUT, `${name}-stills`);
  for (const d of [dir, stills]) { rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); }
  let n = 0;
  let last = null;
  let holding = false;
  const lines = [];
  const spent = { clock: 0, page: 0, picture: 0, write: 0 };
  const film = {
    get t() { return n * FRAME_MS; },
    get frames() { return n; },
    log(msg) { const line = `[${(film.t / 1000).toFixed(2).padStart(6)}s] ${msg}`; lines.push(line); say('  ' + line); },
    /** From here on the page's clock is the film's. */
    async hold() {
      await b.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
      await b.ev('__film.hold()');
      holding = true;
    },
    /** Let `ms` pass on the page's clock with no pictures taken (before the film proper). */
    async skip(ms) {
      for (let i = 0, k = Math.round(ms / FRAME_MS); i < k; i++) {
        const expired = b.once('Emulation.virtualTimeBudgetExpired');
        await b.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: FRAME_MS });
        await Promise.race([expired, wait(5000)]);
        await b.ev('__film.frame()');
        if (i % 6 === 5) await b.send('Page.captureScreenshot', { format: 'jpeg', quality: 20, optimizeForSpeed: true }); // (the page draws only what is looked at)
      }
    },
    /** One frame: the clock on by 1/fps, the page's frame, a picture. */
    async frame() {
      if (n * FRAME_MS >= MAX_MS) throw Object.assign(new Error(`--max: stopped at ${MAX_MS / 1000} s of film`), { filmEnd: true });
      const t0 = Date.now();
      const expired = b.once('Emulation.virtualTimeBudgetExpired');
      await b.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: FRAME_MS });
      let late = null;
      await Promise.race([expired, new Promise((r) => { late = setTimeout(() => { say('  (a frame’s time never ran out: going on)'); r(); }, 20000); })]);
      clearTimeout(late);
      const t1 = Date.now();
      await b.ev('__film.frame()');
      const t2 = Date.now();
      const picture = () => b.send('Page.captureScreenshot', { format: 'jpeg', quality: 90, optimizeForSpeed: true }, 20000);
      let shot = await picture().catch(() => null);
      if (!shot) {
        // Chrome has stopped drawing with the clock held. Let the clock run a little and ask once more.
        say('  (no picture in 20 s: letting the page’s clock run a moment, and asking again)');
        const more = b.once('Emulation.virtualTimeBudgetExpired');
        await b.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 250 });
        await Promise.race([more, wait(5000)]);
        shot = await picture().catch(() => null);
        if (!shot) throw new Error('Chrome stopped giving pictures of the page (seen when the wanderer falls: the film ends where it stopped)');
      }
      if (!shot.result?.data) throw new Error(`no picture: ${JSON.stringify(shot.error)}`);
      const t3 = Date.now();
      last = join(dir, `${String(++n).padStart(6, '0')}.jpg`);
      writeFileSync(last, Buffer.from(shot.result.data, 'base64'));
      spent.clock += t1 - t0; spent.page += t2 - t1; spent.picture += t3 - t2; spent.write += Date.now() - t3;
    },
    async run(ms) { for (let i = 0, k = Math.max(1, Math.round(ms / FRAME_MS)); i < k; i++) await film.frame(); },
    /** Film until `fn()` is truthy (asked every few frames) or `ms` has passed; whether it became so. */
    async until(fn, ms = 8000, every = 3) {
      const end = film.t + ms;
      for (let i = 0; film.t < end; i++) {
        if (i % every === 0 && await fn()) return true;
        await film.frame();
      }
      return !!(await fn());
    },
    /** A quick tap of a finger at (x, y): down, two frames, up. `what` is logged. */
    async tap(x, y, what) {
      if (last) copyFileSync(last, join(stills, `${String(n).padStart(6, '0')}-${String(what).replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}.jpg`));
      film.log(`tap (${Math.round(x)}, ${Math.round(y)}) ${what}`);
      if (TAPS) await b.ev(`__film.showTap(${x}, ${y})`);
      const at = Date.now() / 1000;
      await b.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }], timestamp: at });
      await film.run(2 * FRAME_MS);
      await b.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: at + 0.066 });
      await film.frame();
    },
    /** Tap the element matching `sel`, if a finger could; whether it was. */
    async tapEl(sel, what) {
      const p = await b.ev(`__film.at(${JSON.stringify(sel)})`);
      if (!p) return false;
      await film.tap(p.x, p.y, `${what ?? ''}“${p.text}” ${p.el}`.trim());
      return true;
    },
    /** Encode what was filmed; returns what was written. */
    async finish() {
      const mp4 = join(OUT, `${name}.mp4`);
      const sheet = join(OUT, `${name}-sheet.png`);
      writeFileSync(join(OUT, `${name}.log`), lines.join('\n') + '\n');
      if (n === 0) throw new Error('nothing was filmed');
      const run = (args) => {
        const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8' });
        if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.error?.message ?? r.stderr}`);
      };
      // JPEGs are full-range BT.601: say what comes out, so a phone shows the colours as they were.
      run(['-framerate', String(FPS), '-i', join(dir, '%06d.jpg'),
        '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2:out_color_matrix=bt709:out_range=tv,format=yuv420p',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', String(CRF), '-profile:v', 'high', '-pix_fmt', 'yuv420p',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
        '-movflags', '+faststart', '-an', mp4]);
      // The contact sheet: 24 frames evenly through the film, six to a row, each with its time.
      const cols = 6, rows = 4, k = Math.max(1, Math.floor(n / (cols * rows)));
      const tile = `select='not(mod(n\\,${k}))',scale=${Math.round(W * 0.72)}:-2`;
      const stamp = `drawtext=text='%{eif\\:t\\:d}.%{eif\\:mod(t*10\\,10)\\:d}s':x=6:y=6:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=4`;
      const tail = `tile=${cols}x${rows}:padding=4:color=black`;
      try { run(['-framerate', String(FPS), '-i', join(dir, '%06d.jpg'), '-vf', `${tile},${stamp},${tail}`, '-frames:v', '1', '-update', '1', sheet]); }
      catch { run(['-framerate', String(FPS), '-i', join(dir, '%06d.jpg'), '-vf', `${tile},${tail}`, '-frames:v', '1', '-update', '1', sheet]); }
      if (!KEEP) rmSync(dir, { recursive: true, force: true });
      return { mp4, sheet, seconds: n / FPS, mb: statSync(mp4).size / 1e6, perFrame: Object.fromEntries(Object.entries(spent).map(([k, v]) => [k, Math.round(v / n)])) };
    },
  };
  return film;
}

// ---------------------------------------------------------------- the player (driver)

/**
 * Open the app on `game` and get to the map (or whatever the save opens on), in real time, then start the
 * film's clock. Returns the film.
 */
async function openOn(b, name, game) {
  const origin = new URL(b.appUrl).origin;
  const url = `${b.appUrl}?seed=${encodeURIComponent(SEED)}&all=1${VIEW === 'gl' ? '' : `&view=${VIEW}`}${QUALITY ? `&quality=${QUALITY}` : ''}`;
  const pageUp = () => b.ev(`!!document.getElementById('seed-text')?.textContent`);
  const real = async (fn, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn().catch(() => false)) return true; await wait(100); } return false; };
  if ((await b.ev('location.origin').catch(() => '')) !== origin) {
    await b.send('Page.navigate', { url: b.appUrl });
    await real(pageUp);
  }
  await b.send('Storage.clearDataForOrigin', { origin, storageTypes: 'local_storage' });
  await b.ev(`localStorage.setItem(${JSON.stringify(SLOT.SAVE_KEY)}, ${JSON.stringify(JSON.stringify(serializeGame(game)))})`);
  await b.send('Page.navigate', { url });
  if (!(await real(pageUp, 30000))) throw new Error('the page did not come up');
  // The wake screen, then Continue (as cdp.mjs passMenu, with a finger).
  if (!(await real(() => b.ev(`(() => { const d = document.getElementById('start-dialog'); return !!d?.open && d.hasAttribute('data-waking'); })()`), 30000))) throw new Error('the start screen did not come up');
  const touch = async (x, y) => {
    const at = Date.now() / 1000;
    await b.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }], timestamp: at });
    await b.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: at + 0.06 });
    await wait(350);
  };
  // (Any tap wakes it; its choices then rise one after another, and Continue takes a tap once it is up.)
  const woke = await real(async () => { if (await b.ev(`!document.getElementById('start-dialog').hasAttribute('data-waking')`)) return true; await touch(W / 2, H * 0.4); return false; }, 10000);
  if (!woke) throw new Error('the wake screen did not take a tap');
  if (await b.ev(`document.getElementById('start-continue').hidden`)) throw new Error('the page did not take the prepared save (no Continue on the menu)');
  const closed = await real(async () => {
    if (await b.ev(`!document.getElementById('start-dialog').open`)) return true;
    const p = await b.ev(`(() => { const r = document.getElementById('start-continue').getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; })()`);
    if (p) await touch(p.x, p.y);
    return false;
  }, 15000);
  if (!closed) throw new Error('the menu did not close');
  await wait(2500); // (the map draws its first frames, and the landmarks arrive from their worker)
  b.glInfo ??= await b.ev(`(() => { try { const c = document.createElement('canvas').getContext('webgl'); const d = c.getExtension('WEBGL_debug_renderer_info'); return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : c.getParameter(c.RENDERER); } catch { return 'no WebGL'; } })()`);
  const film = createFilm(b, name);
  b.film = film;
  await film.hold();
  await film.skip(1500); // (the first moments under the new clock, where the land sharpens and anything half-way settles)
  return film;
}

/** Where the page says the wanderer stands, and the clock's turn. */
async function pageState(b) {
  return b.ev(`(() => {
    const t = (id) => (document.getElementById(id)?.textContent ?? '').replaceAll('\\u00a0', ' ');
    const m = t('player-status').match(/q (−?-?\\d+), r (−?-?\\d+)/);
    const c = t('clock-status').match(/turn (\\d+)/);
    const n = (x) => Number(x.replace('−', '-'));
    const open = [...document.querySelectorAll('dialog[open]')].map((d) => d.id);
    return { pos: m ? { q: n(m[1]), r: n(m[2]) } : null, turn: c ? Number(c[1]) : null, open, battle: open.includes('battle-dialog'), readout: t('selection-readout').slice(0, 120), health: t('health-status').slice(0, 40), wake: t('wake-text').slice(0, 40) };
  })()`);
}

/**
 * One go at the fight: the bar's Attack if it can be pressed, else a strike from the hand, else End turn.
 * Returns false when there was nothing to do (the fight is showing something: film on).
 */
async function fightOn(b, film, state) {
  const s = state ?? await b.ev('__film.battle()');
  if (!s) return false;
  if (process.env.EVERWAKE_FILM_DEBUG) say('    ' + JSON.stringify(s));
  if (s.choice) { await film.tap(s.choice.x, s.choice.y, `fight: choose “${s.choice.text}”`); await film.run(700); return true; }
  if (s.attack) { await film.tap(s.attack.x, s.attack.y, `fight: Attack “${s.attack.text}” (${s.foes[0] ?? ''})`); await film.run(1300); return true; }
  // Two cards a turn: a strike while she stands, and a block against what is coming.
  const card = s.plays > 0 && fightOn.cards < 2 ? (fightOn.cards === 0 ? s.cards.find((c) => /^(slash|lunge|rend)$/.test(c.card)) : null) ?? s.cards.find((c) => /^(brace|dodge)$/.test(c.card)) : null;
  if (card) { fightOn.cards += 1; await film.tap(card.x, card.y, `fight: play the card “${card.text}”`); await film.run(1200); return true; }
  if (s.end) {
    fightOn.cards = 0;
    await film.tap(s.end.x, s.end.y, `fight: “${s.end.text}”`);
    await film.until(async () => { const n = await b.ev('__film.battle()'); return !n || n.turn > s.turn; }, 7000);
    await film.run(500);
    return true;
  }
  return false;
}
fightOn.cards = 0;

/**
 * Play on by whatever the screen asks, until `done()` or `ms` of film: a fight is fought (`fight`), and anything
 * else on top of the map that can be tapped is left up for the linger, then tapped, and logged. With nothing on
 * top, the film just runs.
 */
async function playOn(b, film, { done = async () => false, ms = 60000, fight = true, linger = LINGER, quiet = 400 } = {}) {
  const end = film.t + ms;
  let lastKey = null;
  let same = 0;
  let stuck = { where: null, since: 0, tries: 0 };
  while (film.t < end) {
    if (await done()) return true;
    const a = await b.ev('__film.ask()');
    if (!a) { await film.run(quiet); continue; }
    if (a.battle && !a.tap) {
      if (!fight || !(await fightOn(b, film))) await film.run(300);
      continue;
    }
    if (!a.tap) {
      // Something is up with nothing in it to press. If it stays, it may be waiting for a tap anywhere.
      if (stuck.where !== a.where) stuck = { where: a.where, since: film.t, tries: 0 };
      if (a.middle && stuck.tries < 3 && film.t - stuck.since > linger + 2500) {
        stuck.tries += 1; stuck.since = film.t;
        await film.tap(a.middle.x, a.middle.y, `(nothing to press in ${a.where} after ${((linger + 2500) / 1000).toFixed(1)} s: its middle) “${a.words.slice(0, 60)}”`);
      }
      await film.run(300);
      continue;
    }
    stuck = { where: null, since: 0, tries: 0 };
    // Read it first: the linger, longer for a long text; then see that it is still what is asked.
    const key = `${a.where}|${a.tap.el}|${a.tap.text}|${a.words}`;
    same = key === lastKey ? same + 1 : 0;
    lastKey = key;
    if (same >= 4) { film.log(`gave up tapping “${a.tap.text}” in ${a.where}: it does not go away`); await film.run(1500); same = 0; lastKey = null; if (film.t >= end) break; continue; }
    await film.run(Math.round(linger * (1 + Math.min(1, a.chars / 500))));
    const now = await b.ev('__film.ask()');
    if (!now?.tap || now.where !== a.where || now.tap.el !== a.tap.el || now.tap.text !== a.tap.text) continue;
    await film.tap(now.tap.x, now.tap.y, `“${now.tap.text}” ${now.tap.el} in ${now.where}`);
    await film.run(500);
  }
  return !!(await done());
}

/**
 * The map's camera, kept in step with the page's by doing what the page does (src/main.js followPlayer: it
 * recentres when the wanderer nears an edge of the view). There is no way to ask the page where a hex is on the
 * screen, so this is a guess that is checked: every step's outcome is read back from the page, and a miss puts
 * the camera right by the page's own Centre button.
 */
function createCameraModel(game, bottomTop) {
  let cam = C.centerOnHex(C.createCamera({ zoom: C.initialZoom(W, H), bounds: C.gridWorldBounds(R) }), game.player.position);
  const view = () => (VIEW === 'flat' ? C.cameraToView(cam, W, H) : T.createTiltView(cam, W, H, T.makeHeightAt(world.has, world.tileAt, game.memory), world.has));
  return {
    /** Where to tap for hex `h`: a point that picks it, or null if it is off the screen. */
    pointOf(h) {
      const v = view();
      const p = VIEW === 'flat' ? hexToScreen(v, h) : (T.hexTopCentre?.(v, h) ?? hexToScreen(v, h));
      if (!p || !(p.x > 14 && p.x < W - 14 && p.y > 14 && p.y < H - 14)) return null;
      if (VIEW !== 'flat' && T.pickHex) { const got = T.pickHex(v, p.x, p.y, world.has); if (!got || !hexEquals(got, h)) { const q = hexToScreen(v, h); const g2 = T.pickHex(v, q.x, q.y, world.has); if (g2 && hexEquals(g2, h)) return q; return null; } }
      return p;
    },
    /** After a step: recentre as the page does. */
    follow() {
      const v = view();
      const c = hexToScreen(v, game.player.position);
      const mx = Math.min(W * 0.4, Math.max(v.size * 2, W * 0.18));
      const my = Math.min(H * 0.4, Math.max(v.size * 2, H * 0.18));
      const under = H - bottomTop + v.size;
      const myBottom = Math.min(H * 0.45, Math.max(my, under));
      if (c.x < mx || c.x > W - mx || c.y < my || c.y > H - myBottom) cam = C.centerOnHex(cam, game.player.position);
    },
    centre() { cam = C.centerOnHex(cam, game.player.position); },
  };
}

/** Is (x, y) bare map under a finger (not a button, a bar or a card)? */
const onMap = (b, p) => b.ev(`document.elementFromPoint(${p.x}, ${p.y})?.id === 'world-canvas'`);

/**
 * Walk by hand on the map: `mirror` is the same game in Node, played in step with the page so the film knows
 * where everything is (the page tells only where the wanderer stands).
 */
function createWalker(b, film, mirror) {
  const turns = newTurns();
  let model = null;
  const init = async () => { model ??= createCameraModel(mirror, await b.ev(`document.querySelector('.hud-bottom')?.getBoundingClientRect().top ?? innerHeight`)); };
  const recentre = async () => {
    await film.tapEl('#recenter', 'the camera is lost: ');
    await film.run(900);
    model.centre();
  };
  const recentreSafe = async () => { await init(); await recentre(); };
  /** A point to tap for `h`, recentring first if it is off the map or under the HUD. */
  const pointFor = async (h) => {
    await init();
    for (let i = 0; i < 2; i++) {
      const p = model.pointOf(h);
      if (p && await onMap(b, p)) return p;
      if (i === 0) await recentre();
    }
    return null;
  };
  return {
    turns,
    pointFor,
    /** A point for `h` as the camera stands, or null: never moves the camera. */
    async peek(h) { await init(); const p = model.pointOf(h); return p && await onMap(b, p) ? p : null; },
    /** One step to the neighbour `to`, by a tap on it; whether the page took it. `after`: ms of film after the tap. */
    async step(to, { after = 700, what = '' } = {}) {
      for (let attempt = 0; attempt < 3; attempt++) {
        // Something has come up over the map (a scene met on the way): it is read and answered first.
        const up = await pageState(b);
        if (up.battle) return false;
        if (up.open.length) { film.log(`${up.open.join(', ')} is open: answering it first (the game in Node does not follow this)`); await playOn(b, film, { fight: false, ms: 40000, done: async () => (await pageState(b)).open.length === 0 }); await recentreSafe(); }
        const p = await pointFor(to);
        if (!p) { film.log(`no way to tap hex ${to.q},${to.r}`); return false; }
        const before = await pageState(b);
        await film.tap(p.x, p.y, `the hex ${to.q},${to.r}${what ? ` (${what})` : ''}`);
        // The step is taken at once; what is shown of it (and of what moves after it) is given its time.
        const t0 = film.t;
        await film.until(async () => { const st = await pageState(b); return st.battle || st.open.length > 0 || (st.pos && !hexEquals(st.pos, before.pos)); }, 2500, 2);
        await film.run(Math.max(FRAME_MS, after - (film.t - t0)));
        const st = await pageState(b);
        if (st.pos && hexEquals(st.pos, to)) {
          const r = turns.perform(mirror, { type: 'move', to });
          if (!r.ok) film.log(`(the game in Node refused the step the page took: ${r.reason})`);
          model.follow();
          return true;
        }
        if (st.battle && !before.battle) return false;
        if (st.pos && before.pos && !hexEquals(st.pos, before.pos)) {
          // It went somewhere else: follow it there, and put the camera right.
          film.log(`the tap moved the wanderer to ${st.pos.q},${st.pos.r}, not ${to.q},${to.r}`);
          turns.perform(mirror, { type: 'move', to: st.pos });
          await recentre();
          return false;
        }
        // Not taken. The first time, the page may only have been busy showing the last step: once more, as it is.
        film.log(`the tap on ${to.q},${to.r} did not move the wanderer (“${st.readout}”)`);
        if (attempt === 0) await film.run(600); else await recentre();
      }
      return false;
    },
    follow: () => model?.follow(),
    centre: () => model?.centre(),
  };
}

// ---------------------------------------------------------------- the scenarios

const SCENARIOS = {
  /** Greymane's last blows, the win, and all that follows it. */
  async greymane(b) {
    const game = createGame(world);
    const lair = lairOf(game, 'greenwood');
    const [lord] = lair ? siteGuards(game, lair) : [];
    if (!lord) throw new Error('this world has no Greymane at her lair');
    // Beside the lair, on the side away from her, so both are in the picture above the wanderer if that can be.
    const spots = hexNeighbors(lair).filter((h) => openGround(game, h) && !hexEquals(h, lord.position));
    const stand = spots.sort((a, c) => (hexDistance(c, lord.position) - hexDistance(a, lord.position)) || (c.r - a.r))[0];
    if (!stand) throw new Error('no ground to stand on beside the lair');
    standOn(game, stand);
    game.memory.observe(lair, 2);
    clearAround(game, stand, 9, [lord]);
    // Nearly beaten: two or three blows are left in her (of 115).
    lord.health = Math.min(lord.health, 13);
    // Strong enough that her last bite is not the end: whole, and a potion spare.
    game.player.health = game.player.maxHealth;
    copyOf(game);
    say(`  the lair at ${lair.q},${lair.r}; Greymane at ${lord.position.q},${lord.position.r} with ${lord.health} of ${lord.maxHealth}; the wanderer at ${stand.q},${stand.r}`);

    const film = await openOn(b, 'greymane', game);
    await film.run(1500);
    // The lair's own button on the map starts the fight.
    const fight = await b.ev(`(() => { const all = [...document.querySelectorAll('#context-actions button, #place-action button')]; const i = all.findIndex((x) => /fight|greymane/i.test(__film.text(x)) && __film.tappable(x)); if (i < 0) return null; all[i].setAttribute('data-film', 'fight'); return __film.at(all[i]); })()`);
    if (!fight) throw new Error(`no Fight button on the map beside the lair (${JSON.stringify(await pageState(b))})`);
    await film.run(600);
    await film.tap(fight.x, fight.y, `“${fight.text}” ${fight.el}`);
    if (!(await film.until(async () => (await pageState(b)).battle, 6000))) throw new Error('the fight did not open');
    await film.run(2200); // the scene opens, the hand is dealt: a look at her before the first blow
    // The fight, and whatever follows it, until the map is bare again.
    // (Bare for a second and a half on end: what follows a fight may come up a moment after the last thing closed.)
    let bareSince = null;
    const bare = async () => {
      const st = await pageState(b);
      if (st.open.length || await b.ev('__film.ask()')) { bareSince = null; return false; }
      bareSince ??= film.t;
      return film.t - bareSince >= 1500;
    };
    const won = await playOn(b, film, { done: bare, ms: 120000 });
    film.log(won ? 'back on the map' : 'the map never came back bare');
    await film.run(600);
    // The lair is open now: its scene, by its button on the map, if it has one.
    const search = await b.ev(`(() => { const all = [...document.querySelectorAll('#context-actions button, #place-action button')]; const x = all.find((y) => !/fight/i.test(__film.text(y)) && /lair|stones|search|enter|open|look|den/i.test(__film.text(y) + ' ' + (y.getAttribute('aria-label') ?? '')) && __film.tappable(y)); return x ? __film.at(x) : null; })()`);
    if (search) {
      await film.run(600);
      await film.tap(search.x, search.y, `“${search.text}” ${search.el}`);
      await film.until(async () => (await pageState(b)).open.length > 0, 5000);
      bareSince = null;
      await playOn(b, film, { done: bare, ms: 90000 });
    } else film.log('no button for the lair on the map after the fight: ' + JSON.stringify(await b.ev(`[...document.querySelectorAll('#context-actions button, #place-action button')].map((x) => __film.text(x))`)));
    // The map afterwards: anything that comes up in these seconds is still played.
    await playOn(b, film, { ms: 6000, done: async () => false });
    const st = await pageState(b);
    film.log(`ends: ${JSON.stringify(st)}`);
    return film;
  },

  /** The step that brings the Hound. */
  async 'hound-arrives'(b) {
    const base = createGame(world);
    const turns = newTurns();
    // Open ground well away from the sanctuary, where one step takes the Wake over and the Hound comes in view.
    const near = (h) => { const d = hexDistance(h, world.sanctuary); return d >= 12 && d <= 30; };
    let found = null;
    const cam0 = (at) => C.centerOnHex(C.createCamera({ zoom: C.initialZoom(W, H), bounds: C.gridWorldBounds(R) }), at);
    const seen = (g, at, h) => {
      const v = VIEW === 'flat' ? C.cameraToView(cam0(at), W, H) : T.createTiltView(cam0(at), W, H, T.makeHeightAt(world.has, world.tileAt, g.memory), world.has);
      const p = hexToScreen(v, h);
      return p.x > 36 && p.x < W - 36 && p.y > H * 0.2 && p.y < H * 0.66 ? p : null;
    };
    let tried = 0;
    for (const at of world.cells) {
      if (!near(at) || !openGround(base, at) || world.tileAt(at).terrain !== 'grassland' || !hexRing(at, 3).every(homeLand)) continue;
      const ring = hexNeighbors(at).filter((h) => openGround(base, h));
      if (ring.length < 5 || base.enemies.list.some((e) => hexDistance(e.position, at) <= 9)) continue;
      if (++tried > 400) break;
      for (const to of ring) {
        const g = copyOf(base);
        for (const h of hexRing(at, 3)) g.memory.observe(h, SIGHT_RADIUS); // (the land about is known, as it would be this far into an expedition)
        standOn(g, at);
        // A hair under the threshold: any step takes it over. (The Wakestorm has been and gone, as it would have by now.)
        g.expedition.wake = houndThreshold(g) - 1;
        g.expedition.wakeCarry = WAKE_UNITS - 1;
        g.expedition.wakestorm = { left: 0, struck: true };
        g.expedition.tally.peakWake = g.expedition.wake;
        const start = copyOf(g);
        const r = turns.perform(g, { type: 'move', to });
        if (!r.ok) continue;
        const came = r.events.find((e) => e.type === 'houndCame');
        if (!came) continue;
        const hound = g.enemies.list.find((e) => e.id === came.id);
        if (!seen(g, at, hound.position) || g.battle || g.scene) continue;
        found = { start, at, to, hound: { ...hound.position }, events: r.events.map((e) => e.type) };
        break;
      }
      if (found) break;
    }
    if (!found) {
      throw new Error('no open ground where one step brings the Hound into view (try another --seed)');
    }
    say(`  the wanderer at ${found.at.q},${found.at.r}, Wake ${found.start.expedition.wake}; a step to ${found.to.q},${found.to.r} brings the Hound at ${found.hound.q},${found.hound.r} (${found.events.join(', ')})`);
    const film = await openOn(b, 'hound-arrives', found.start);
    const walker = createWalker(b, film, copyOf(found.start));
    await film.run(1500);
    const ok = await walker.step(found.to, { after: 300, what: 'the step that takes the Wake over' });
    if (!ok) film.log('the step was not taken as planned');
    // Hold on whatever is shown: anything that asks for a tap is read, then tapped.
    await playOn(b, film, { ms: 8000, fight: false, done: async () => false });
    film.log(`ends: ${JSON.stringify(await pageState(b))}`);
    return film;
  },

  /** The Hound on the wanderer's heels. */
  async 'hound-chase'(b) {
    const game = createGame(world);
    // (Three off is well inside what the wanderer sees, four hexes: further and it is not drawn at all.)
    const GAP = Math.max(2, Number(opt('gap', 3)));
    const RUN = 13; // hexes of room to run, straight away from it
    // The most open stretch there is: grass under the Hound, the wanderer and the whole run, the Hound on the
    // screen clear of the HUD when the film starts.
    const grassy = (h) => ['grassland', 'sand'].includes(world.tileAt(h)?.terrain);
    const DIRS = hexNeighbors({ q: 0, r: 0 });
    const view0 = (at) => C.cameraToView(C.centerOnHex(C.createCamera({ zoom: C.initialZoom(W, H), bounds: C.gridWorldBounds(R) }), at), W, H);
    let best = null;
    for (const at of world.cells) {
      const d = hexDistance(at, world.sanctuary);
      if (d < 12 || d > 45 || !openGround(game, at) || !grassy(at)) continue;
      for (const dir of DIRS) {
        // The Hound stands GAP back along the line; the run goes on RUN hexes the other way.
        const line = Array.from({ length: GAP + RUN + 1 }, (_, i) => ({ q: at.q + dir.q * (i - GAP), r: at.r + dir.r * (i - GAP) }));
        if (!line.every((h) => world.has(h) && world.isWalkable(h) && !world.poiAt(h) && !inSanctuaryWard(world, h))) continue;
        // (All of it in the land the expedition began in: a border crossed puts its own title over the chase.)
        if (!line.every((h) => homeLand(h) && hexRing(h, 3).every(homeLand))) continue;
        const p = hexToScreen(view0(at), line[0]);
        if (!(p.x > 44 && p.x < W - 70 && p.y > H * 0.2 && p.y < H * 0.6)) continue;
        // (Its neighbours count too: trees beside the way hide the figures as well as trees on it.)
        const score = line.reduce((n, h, i) => n + (grassy(h) ? (i <= GAP + 8 ? 3 : 1) : 0) + hexNeighbors(h).filter((x) => world.has(x) && grassy(x)).length / 6, 0);
        if (!best || score > best.score) best = { at, dir, score, line };
      }
    }
    if (!best) throw new Error('no open ground for the chase in this world (try another --seed)');
    const spot = best.at;
    const from = best.line[0];
    // (The land about is known and walked, as it is this far into an expedition; what is in sight is the usual.)
    for (const h of world.cells) if (hexDistance(h, spot) <= RUN + 2 && world.isWalkable(h)) { game.memory.observe(h, 2); game.memory.markWalked(h); }
    standOn(game, spot);
    clearAround(game, spot, RUN + 6);
    // The Hound has come (the Wake is past its threshold), and is GAP hexes behind.
    game.expedition.wake = houndThreshold(game) + 1;
    game.expedition.wakestorm = { left: 0, struck: true };
    game.expedition.tally.peakWake = game.expedition.wake;
    if (!quietRoad(game)) say('  (no quiet stretch of road found: a scene may open on the way)');
    const hound = game.enemies.add('hound', from, undefined, { transient: true, mode: 'hunting' });
    game.expedition.hound = { id: hound.id, slain: false };
    game.player.health = game.player.maxHealth;
    const mirror = copyOf(game);
    say(`  the wanderer at ${spot.q},${spot.r}, the Hound at ${from.q},${from.r} (${hexDistance(spot, from)} off), Wake ${game.expedition.wake}`);

    const film = await openOn(b, 'hound-chase', game);
    const walker = createWalker(b, film, mirror);
    const houndAt = () => mirror.enemies.list.find((e) => e.id === mirror.expedition.hound?.id)?.position ?? null;
    const free = (h) => world.has(h) && world.isWalkable(h) && !mirror.enemies.at(h) && !world.poiAt(h);
    const inFight = async () => (await pageState(b)).battle;
    await film.run(1200);
    // Single steps straight away from it.
    let heading = { ...best.dir };
    for (let i = 0; i < 7 && !(await inFight()); i++) {
      const me = mirror.player.position, hd = houndAt();
      if (!hd) break;
      const best = hexNeighbors(me).filter(free).map((h) => ({ h, d: hexDistance(h, hd), straight: heading && h.q - me.q === heading.q && h.r - me.r === heading.r ? 1 : 0 }))
        .sort((a, c) => (c.d - a.d) || (c.straight - a.straight))[0];
      if (!best) break;
      heading = { q: best.h.q - me.q, r: best.h.r - me.r };
      const gap = hexDistance(me, hd);
      if (!(await walker.step(best.h, { after: STEP_GAP, what: `away; the Hound ${gap} off at ${hd.q},${hd.r}` })) && await inFight()) break;
    }
    // A short walk along a route: a hex four or five on, tapped twice (the first tap shows the way).
    if (!(await inFight()) && houndAt()) {
      const me = { ...mirror.player.position }, hd = houndAt();
      const routeTo = (h) => planRoute(world, me, h, { knows: mirror.memory.isKnown, avoid: (x) => !!mirror.enemies.at(x), stepCost: planningCost(mirror) });
      // (Straight on first; else anywhere that far that is no nearer the Hound.)
      const ahead = heading ? [5, 4].map((d) => ({ q: me.q + heading.q * d, r: me.r + heading.r * d })) : [];
      const on = ahead[0] ?? me;
      const around = [5, 4, 3].flatMap((d) => hexRing(me, d).filter((x) => homeLand(x) && hexDistance(x, hd) >= hexDistance(me, hd) + d - 1)).sort((a, c) => hexDistance(a, on) - hexDistance(c, on));
      let p = null, to = null, way = null;
      for (let round = 0; round < 2 && !p; round++) {
        for (const h of [...ahead, ...around]) {
          if (!free(h)) continue;
          const r = routeTo(h);
          if (r.status !== 'ok' || r.path.length > 6) continue;
          p = await walker.peek(h);
          if (p) { to = h; way = r.path; break; }
        }
        // (Nothing that far is on the screen clear of the HUD: centre the map, once, and look again.)
        if (!p && round === 0) { await film.tapEl('#recenter', 'room to walk: '); await film.run(900); walker.centre(); }
      }
      if (p) {
        await film.tap(p.x, p.y, `the hex ${to.q},${to.r}, ${way.length} steps on: shows the way`);
        await film.run(1000);
        await film.tap(p.x, p.y, `the hex ${to.q},${to.r} again: walks it`);
        // Until the walk stops (the page says where the wanderer stands), or the fight opens.
        let lastPos = null, still = 0;
        await film.until(async () => {
          const st = await pageState(b);
          if (st.battle || st.open.length) return true;
          still = lastPos && st.pos && hexEquals(lastPos, st.pos) ? still + 1 : 0;
          lastPos = st.pos;
          return still >= 10 || (st.pos && hexEquals(st.pos, to) && still >= 4);
        }, 14000, 3);
        // The game in Node walks the same route, as far as the page got.
        const st = await pageState(b);
        if (st.pos) {
          for (const h of way) {
            if (hexEquals(mirror.player.position, st.pos) || mirror.battle) break;
            if (!walker.turns.perform(mirror, { type: 'move', to: h }).ok) break;
          }
          film.log(`the walk ended at ${st.pos.q},${st.pos.r}${hexEquals(mirror.player.position, st.pos) ? '' : ' (the game in Node is elsewhere: ' + JSON.stringify(mirror.player.position) + ')'}; the Hound (by the game in Node) at ${houndAt()?.q},${houndAt()?.r}`);
        }
        await film.run(500);
      } else film.log('nowhere on screen to walk to');
    }
    // Not caught: turn, and step to meet it.
    for (let i = 0; i < 8 && !(await inFight()); i++) {
      // (After a walk the camera has followed the wanderer its own way: the Centre button puts the film's right.)
      if (i === 0) { await film.tapEl('#recenter', 'before turning back: '); await film.run(900); walker.centre(); }
      const me = mirror.player.position, hd = houndAt();
      if (!hd) break;
      const best = hexNeighbors(me).filter(free).sort((a, c) => hexDistance(a, hd) - hexDistance(c, hd))[0];
      if (!best) break;
      await walker.step(best, { after: STEP_GAP + 100, what: `to meet it; the Hound ${hexDistance(me, hd)} off` });
    }
    if (await film.until(inFight, 4000)) { film.log('the fight opens'); await film.run(2000); }
    else film.log('the Hound never caught the wanderer');
    film.log(`ends: ${JSON.stringify(await pageState(b))}`);
    return film;
  },

  /** A lake crossed on the Raft (render/figurePlace.js raftUnder). */
  async raft(b) {
    const game = createGame(world);
    const terrain = (h) => (world.has(h) ? world.tileAt(h).terrain : null);
    const water = (h) => T.isWaterTerrain(terrain(h));
    const bank = (h) => openGround(game, h) && ['grassland', 'sand'].includes(terrain(h)) && homeLand(h);
    // The straight way over with the most deep water in it, from one open bank to another, five to eight steps long.
    let best = null;
    for (const at of world.cells) {
      if (!bank(at)) continue;
      for (const dir of hexNeighbors({ q: 0, r: 0 })) {
        const line = [at];
        while (line.length < 9) { const h = { q: at.q + dir.q * line.length, r: at.r + dir.r * line.length }; line.push(h); if (!water(h)) break; }
        const far = line.at(-1);
        if (line.length < 6 || !bank(far) || line.some((h) => world.isRim?.(h) || world.poiAt(h))) continue;
        const deep = line.filter((h) => terrain(h) === 'deepWater').length;
        // (Across the screen or towards the top: the wanderer is seen from the side, clear of the bottom bar.)
        const score = deep * 4 - line.length + (dir.r === 0 ? 3 : dir.r < 0 ? 1 : 0);
        if (!best || score > best.score) best = { line, score };
      }
    }
    if (!best) throw new Error('no lake to cross in this world (try another --seed)');
    const [at, ...way] = best.line;
    game.progress.research.raft = 1;
    for (const h of world.cells) if (hexDistance(h, at) <= way.length + 3) game.memory.observe(h, 2);
    standOn(game, at);
    clearAround(game, at, way.length + 6);
    if (!quietRoad(game)) say('  (no quiet stretch of road found: a scene may open on the way)');
    say(`  over the water: ${best.line.map((h) => `${h.q},${h.r} ${terrain(h)}`).join(' > ')}`);
    const film = await openOn(b, 'raft', game);
    const walker = createWalker(b, film, copyOf(game));
    await film.run(1000);
    for (const h of way.slice(0, 3)) await walker.step(h, { after: 1100, what: terrain(h) });
    await film.tapEl('#recenter', 'the rest of the way: ');
    await film.run(900);
    walker.centre();
    const to = way.at(-1);
    const p = await walker.peek(to);
    if (p) {
      await film.tap(p.x, p.y, 'the far bank: shows the way');
      await film.run(700);
      await film.tap(p.x, p.y, 'the far bank again: crosses');
      await film.until(async () => { const st = await pageState(b); return st.pos && hexEquals(st.pos, to); }, 14000, 3);
      await film.run(1500);
    } else film.log('the far bank is not on the screen');
    film.log(`ends: ${JSON.stringify(await pageState(b))}`);
    return film;
  },
};
// ---------------------------------------------------------------- run

mkdirSync(OUT, { recursive: true });
const server = await startServer();
let browser = null;
// (Stopped from outside: Chrome and the server go too.)
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { server.close(); (browser?.close() ?? Promise.resolve()).finally(() => process.exit(130)); });
const results = [];
let failed = 0;
let glInfo = null;
try {
  for (const name of ONLY) {
    const t0 = Date.now();
    say(`${name}:`);
    let film = null;
    browser = await startBrowser(server.appUrl);
    try {
      try {
        film = await SCENARIOS[name](browser);
      } catch (err) {
        film = browser.film; // what was filmed before it stopped is still worth a look
        if (err.filmEnd) say(`  ${err.message}`);
        else {
          failed++;
          say(`  FAILED: ${err.message}`);
          // What was on the screen when it failed.
          try {
            const shot = await Promise.race([browser.send('Page.captureScreenshot', { format: 'png' }), wait(8000).then(() => null)]);
            if (shot?.result?.data) { writeFileSync(join(OUT, `${name}-failed.png`), Buffer.from(shot.result.data, 'base64')); say(`  ${join(OUT, `${name}-failed.png`)}`); }
          } catch { /* no picture */ }
        }
      }
      const errors = browser.logs.splice(0).filter((l) => /^EXC|^error|^LOG/.test(l) && !/GPU stall|ReadPixels|WebGL: INVALID|favicon/i.test(l));
      if (errors.length) say('  the page said:\n    ' + [...new Set(errors)].slice(0, 8).join('\n    '));
      glInfo ??= browser.glInfo;
    } finally {
      await browser.close();
      browser = null;
    }
    if (film?.frames) {
      try {
        const done = await film.finish();
        results.push({ name, ...done, took: (Date.now() - t0) / 1000 });
        say(`  ${done.mp4}  ${done.seconds.toFixed(1)} s, ${done.mb.toFixed(1)} MB (filmed and encoded in ${((Date.now() - t0) / 1000).toFixed(0)} s; ms a frame: ${JSON.stringify(done.perFrame)})\n  ${done.sheet}`);
      } catch (err) {
        failed++;
        say(`  FAILED to encode: ${err.message}`);
      }
    }
  }
} finally {
  server.close();
}
say(`\nview: ${VIEW}${VIEW === 'gl' ? ` (WebGL: ${glInfo})` : ' (2D canvases)'}, ${W}x${H} at ${SCALE}x, ${FPS} fps`);
for (const r of results) say(`${r.name.padEnd(14)} ${r.seconds.toFixed(1).padStart(5)} s  ${r.mb.toFixed(1).padStart(5)} MB  ${r.mp4}`);
process.exit(failed ? 1 : 0);
