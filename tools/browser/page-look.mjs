/**
 * Proves a change to the page (its CSS, its DOM, how its layers are stacked) alters nothing on screen. Where
 * tools/browser/fidelity.mjs reads back the canvases, this takes the whole page as the browser shows it. The game's
 * clock is held and stepped by hand, and every CSS animation is stopped at a point of its course given by a share of
 * its length, so an animation written another way is compared at the same moment.
 *
 * Usage:
 *   node tools/browser/page-look.mjs capture <folder> [page,page…]   take every screen of these games, at both phone sizes
 *   node tools/browser/page-look.mjs compare <before> <after>        every picture against its twin; exit 1 if any differs
 *   node tools/browser/page-look.mjs list
 * EVERWAKE_PORT picks the dev server's port. QUALITY (low by default, the quickest to draw) picks the tier.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { startSession } from './cdp.mjs';
import { SCENES } from './fidelityScenes.mjs';
import { createWorld } from '../../src/world/world.js';
import { createGame } from '../../src/core/game.js';
import { serializeGame } from '../../src/systems/persistence.js';
import { SAVE_KEY } from '../../src/systems/saveSlot.js';
import { siteEventOf } from '../../src/systems/sites.js';
import { sightRadiusOf } from '../../src/systems/expedition.js';
import { EVENTS } from '../../src/data/events.js';
import { hexDistance, hexNeighbors } from '../../src/world/hex.js';
import { WORLD } from '../../src/data/expeditionTuning.js';

const SIZES = { upright: { w: 390, h: 844, dpr: 3, mobile: true }, side: { w: 844, h: 390, dpr: 3, mobile: true } };

/** In the page, before anything else runs: the clock and the dice, held once `__look.hold()` is called. */
const PROBE = `(() => {
  const raf = window.requestAnimationFrame.bind(window), set = window.setTimeout.bind(window), clear = window.clearTimeout.bind(window);
  const day = 1765000000000; const RealDate = Date; let now = 1000000; let held = false; let ids = 1e6; let frames = new Map(); const timers = new Map();
  performance.now = () => now;
  window.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(day + now); } static now() { return day + now; } };
  let seed = 1; Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  crypto.getRandomValues = (list) => { for (let i = 0; i < list.length; i++) list[i] = Math.floor(Math.random() * 4294967296); return list; };
  window.requestAnimationFrame = (f) => { const id = ++ids; frames.set(id, f); if (!held) raf(() => { if (!held && frames.has(id)) { frames.delete(id); f(now); } }); return id; };
  window.cancelAnimationFrame = (id) => { frames.delete(id); };
  window.setTimeout = (f, ms = 0, ...a) => { if (!held || typeof f !== 'function') return set(f, ms, ...a); const id = ++ids; timers.set(id, { f: () => f(...a), at: now + Math.max(0, ms) }); return id; };
  window.clearTimeout = (id) => { if (!timers.delete(id)) clear(id); };
  const two = () => new Promise((r) => raf(() => raf(() => set(r, 60))));
  window.__look = {
    hold() { held = true; },
    /** The dice as they were: each screen's own numbers do not hang on what was drawn before it. */
    dice() { seed = 7; },
    step(ms) {
      const end = now + ms;
      for (;;) { let next = null; for (const [id, t] of timers) if (t.at <= end && (!next || t.at < next[1].at)) next = [id, t]; if (!next) break; timers.delete(next[0]); now = Math.max(now, next[1].at); next[1].f(); }
      now = end; const due = frames; frames = new Map(); for (const f of due.values()) f(now);
    },
    /** Every CSS animation stopped: one that ends, at its end; one that goes round for ever, at this share of a round. */
    async pose(share) {
      for (const a of document.getAnimations()) {
        const t = a.effect?.getComputedTiming(); if (!t) continue;
        try { if (t.iterations === Infinity) { a.pause(); a.currentTime = t.delay + t.duration * (share + (t.direction === 'alternate' ? 0 : 1)); } else a.finish(); } catch { /* one with no end to go to */ }
      }
      await two();
    },
    two,
  };
})();`;

const world = createWorld('everwake', WORLD.radius);
/** Beside a site of `type`, if there is one with a scene that finds something: its place card, then the scene, then the pick. */
function beside(type) {
  const loot = (o) => !o.requires && o.outcomes.length === 1 && o.outcomes[0].effects.some((e) => Object.keys(e).some((k) => /pick|reward|loot|find/i.test(k)));
  let fallback = null;
  for (const poi of world.pois.filter((p) => p.type === type && !p.great)) {
    const g = createGame(world);
    const event = EVENTS.byId[siteEventOf(g, poi)];
    const spot = hexNeighbors(poi).find((h) => world.isWalkable(h) && hexDistance(h, world.sanctuary) > 2);
    if (!event || !spot) continue;
    for (const e of g.enemies.list) if (e.health > 0 && hexDistance(e.position, poi) <= 8) g.enemies.kill(e);
    g.player.position = spot;
    g.memory.observe(spot, sightRadiusOf(g));
    g.player.health = 5; // (and the health bar as it is when low)
    Object.assign(g.player.inventory.items, { food: 2, herbs: 2, wood: 3 });
    fallback ??= g;
    if (event.options.some(loot)) return { key: SAVE_KEY, save: serializeGame(g) };
  }
  return { key: SAVE_KEY, save: serializeGame(fallback) };
}

const click = (sel) => (s) => s.ev(`(document.querySelector(${JSON.stringify(sel)})?.click(), 1)`);
const close = (id) => (s) => s.ev(`(document.getElementById('${id}').close(), 1)`);
const drag = async (s) => {
  for (let i = 0; i <= 8; i++) {
    await s.ev(`(() => { const c = document.getElementById('world-canvas'); c.setPointerCapture = () => {}; c.dispatchEvent(new PointerEvent('${i === 0 ? 'pointerdown' : i === 8 ? 'pointerup' : 'pointermove'}', { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: innerWidth / 2 - ${i * 9}, clientY: innerHeight / 2 - ${i * 6}, buttons: 1, button: 0 })); __look.step(16); return 1; })()`);
  }
};
const UP = SCENES.shore.ready;
/** A game to open, and the screens to go through in it: `[name, what to do first, ms to let pass]`. */
const PAGES = {
  title: { save: SCENES.shore.save, title: true, shots: [['wake', null], ['menu', click('#start-wake'), 1500], ['newworld', click('#start-new'), 800]] },
  map: { save: SCENES.shore.save, query: 'weather=clear', ready: UP, shots: [
    ['still', null], ['dragged', drag], ['walk', async (s) => { await click('#recenter')(s); await s.ev('__look.step(600)'); await click('#wait-button')(s); }, 120], ['after', null, 4000],
    ['pack', click('#pack-button'), 800], ['menu', async (s) => { await close('pack-dialog')(s); await click('#seed-button')(s); }, 800],
    ['log', async (s) => { await close('world-dialog')(s); await click('#log-button')(s); }, 800], ['atlas', async (s) => { await close('log-dialog')(s); await click('#map-button')(s); }, 800]] },
  newcomer: { save: SCENES.shore.save, fresh: true, query: 'weather=clear', ready: UP, shots: [['still', null, 1000]] },
  storm: { save: SCENES.storm.save, query: 'weather=storm&wisp=now', ready: UP, shots: [['still', null, 400], ['wisp', null, 2500]] },
  ruins: { save: () => beside('ruins'), ready: UP, shots: [['place', null, 3000], ['inside', click('#place-action button'), 6000]] },
  event: { save: () => beside('shrine'), ready: UP, shots: [['place', null, 3000], ['scene', click('#place-action button'), 6000], ['chosen', click('#event-options button:not([aria-disabled="true"])'), 3000], ['on', click('#event-next'), 3000], ['later', null, 3000]] },
  cave: { save: SCENES.cave.save, ready: SCENES.cave.ready, shots: [['still', null, 2000], ['dragged', drag]] },
  battle: { save: SCENES.battle.save, ready: SCENES.battle.ready, shots: [['still', null, 2500], ['later', null, 1000], ['ended', click('.battle-basic--end'), 600], ['next', null, 6000]] },
  cairn: { save: SCENES.cairn.save, ready: UP, shots: [['home', async (s) => { await SCENES.cairn.before(s); }, 4000], ['still', null, 2000], ['station', click('#sanctuary-scene .station, #cairn-sites button'), 1500]] },
};

async function capture(dir, only) {
  mkdirSync(dir, { recursive: true });
  for (const name of only ? only.split(',') : Object.keys(PAGES)) for (const [size, viewport] of Object.entries(SIZES)) {
    const page = PAGES[name];
    const s = await startSession();
    const stop = () => s.close().then(() => process.exit(1)); // (stopped half way, it takes its browser with it)
    process.once('SIGTERM', stop); process.once('SIGINT', stop);
    try {
      await s.send('Page.addScriptToEvaluateOnNewDocument', { source: PROBE });
      await s.setViewport(viewport);
      const { key, save } = page.save();
      const url = `${s.appUrl}?seed=everwake&${page.fresh ? '' : 'all=1&'}quality=${process.env.QUALITY ?? 'low'}&${page.query ?? ''}`;
      // (Not cdp.mjs openSave: its real mouse is left hovering over whatever the menu's button stood on.)
      await s.send('Page.navigate', { url });
      await s.until(() => s.ev(`document.readyState === 'complete'`), 60000);
      await s.ev(`localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(JSON.stringify(save))})`);
      await s.send('Page.navigate', { url });
      await s.wait(500);
      if (!(await s.until(() => s.ev(`!!document.getElementById('start-dialog')?.hasAttribute('data-waking')`), 120000, 200))) throw new Error(`${name}: the menu never came up`);
      if (!page.title) {
        await s.ev(`(document.getElementById('start-wake').click(), document.getElementById('start-continue').click(), 1)`);
        if (!(await s.until(() => s.ev(page.ready), 90000, 200))) throw new Error(`${name}: never became ready: ${await s.ev(`document.querySelector('dialog[open]')?.id ?? document.getElementById('player-status')?.textContent`)}`);
      }
      await s.wait(3000); // pictures, models and fonts come in on real time
      await s.ev('__look.hold()');
      await s.ev('for (let i = 0; i < 6; i++) __look.step(50)');
      for (const [shot, act, ms = 200] of page.shots) {
        await s.ev('__look.dice()');
        await act?.(s);
        for (let left = ms; left > 0; left -= 100) await s.ev(`__look.step(${Math.min(100, left)})`);
        await s.wait(700); // (a picture this screen is first to want)
        for (const [tag, share] of [['a', 0.5], ['b', 0.2]]) {
          await s.ev('__look.step(16)');
          await s.ev(`__look.pose(${share})`);
          await s.ev('__look.two()');
          await s.screenshot(join(dir, `${name}-${size}-${shot}-${tag}.png`));
        }
      }
      const bad = s.logs.filter((l) => /^EXC|^error/.test(l));
      console.log(`${name} ${size}: ${page.shots.length * 2} pictures${bad.length ? ` ERRORS ${bad.slice(0, 3).join(' | ').slice(0, 500)}` : ''}`);
    } finally { process.off('SIGTERM', stop); process.off('SIGINT', stop); await s.close(); }
  }
}

/** The pixels of a PNG as Chrome writes them (8 bits a channel, RGB or RGBA, not interlaced). */
function pixels(file) {
  const b = readFileSync(file); const w = b.readUInt32BE(16); const h = b.readUInt32BE(20); const n = b[25] === 6 ? 4 : 3;
  const parts = []; for (let i = 8; i < b.length; i += b.readUInt32BE(i) + 12) if (b.toString('latin1', i + 4, i + 8) === 'IDAT') parts.push(b.subarray(i + 8, i + 8 + b.readUInt32BE(i)));
  const z = inflateSync(Buffer.concat(parts)); const row = w * n; const px = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    const kind = z[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const l = x >= n ? px[y * row + x - n] : 0; const u = y ? px[(y - 1) * row + x] : 0; const c = x >= n && y ? px[(y - 1) * row + x - n] : 0;
      const p = l + u - c; const [pl, pu, pc] = [Math.abs(p - l), Math.abs(p - u), Math.abs(p - c)];
      px[y * row + x] = z[y * (row + 1) + 1 + x] + [0, l, u, (l + u) >> 1, pl <= pu && pl <= pc ? l : pu <= pc ? u : c][kind];
    }
  }
  return { w, h, n, px };
}

function compare(before, after) {
  let differ = 0; let same = 0;
  for (const file of readdirSync(after).filter((f) => f.endsWith('.png'))) {
    if (!existsSync(join(before, file))) { console.log(`${file}: not in ${before}`); continue; }
    if (readFileSync(join(before, file)).equals(readFileSync(join(after, file)))) { same += 1; continue; }
    const [a, b] = [pixels(join(before, file)), pixels(join(after, file))];
    let n = 0; let worst = 0; const box = [1e9, 1e9, 0, 0];
    for (let i = 0; i < a.px.length; i += a.n) {
      const d = Math.max(Math.abs(a.px[i] - b.px[i]), Math.abs(a.px[i + 1] - b.px[i + 1]), Math.abs(a.px[i + 2] - b.px[i + 2]));
      if (!d) continue;
      n += 1; worst = Math.max(worst, d); const x = (i / a.n) % a.w; const y = Math.floor(i / a.n / a.w);
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
    }
    if (!n) { same += 1; continue; }
    differ += 1;
    console.log(`DIFFER ${file}: ${n} pixels, by at most ${worst}/255, in ${box.map((v) => Math.round(v / 3)).join(',')} (CSS px)`);
  }
  console.log(`${same} pictures identical; ${differ} differ`);
  return !differ;
}

const [command, a, b] = process.argv.slice(2);
if (command === 'capture' && a) await capture(a, b);
else if (command === 'compare' && a && b) process.exitCode = compare(a, b) ? 0 : 1;
else if (command === 'list') for (const [k, v] of Object.entries(PAGES)) console.log(`${k.padEnd(8)} ${v.shots.map((x) => x[0]).join(', ')}`);
else { console.log('usage: page-look.mjs capture <folder> [pages] | compare <before> <after> | list'); process.exitCode = 1; }
