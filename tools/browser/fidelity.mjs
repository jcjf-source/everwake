/**
 * Proves a speed-up changes nothing on screen, and says what it saved. The game is driven on a clock of
 * its own (held still while a scene loads, then stepped by hand), so the same build draws the same frames
 * every time, and two builds can be compared pixel by pixel.
 *
 * Usage:
 *   node tools/browser/fidelity.mjs capture <folder> [scene,scene…]   draw the scenes; write their frames and counts
 *   node tools/browser/fidelity.mjs compare <before> <after>          every frame against its twin; exit 1 if any differs
 *   node tools/browser/fidelity.mjs list                              the scenes
 * Options: --time  also measure (script ms, and ms until the GPU has finished, a frame; no pictures are read back).
 * EVERWAKE_PORT picks the dev server's port, so several can run at once. Timed runs on one machine wait for each other.
 *
 * In each frame it counts draw calls, triangles (instances counted), triangles of those in the shadow pass,
 * shadow passes, kilobytes sent to the GPU and shader programs linked. These are exact and do not depend on the machine.
 * The times are from headless Chrome, whose GPU is usually the CPU: good for before against after, not for a phone's own.
 */
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { startSession } from './cdp.mjs';
import { SCENES } from './fidelityScenes.mjs';

const args = process.argv.slice(2);
const timed = args.includes('--time');
const [command, a, b] = args.filter((x) => !x.startsWith('--'));

/** In the page, before anything else runs: the clock, the dice, and the ear on WebGL. */
const PROBE = `(() => {
  const real = { now: performance.now.bind(performance), raf: window.requestAnimationFrame.bind(window), set: window.setTimeout.bind(window), clear: window.clearTimeout.bind(window) };
  const START = 1000000;
  let now = START; let stepped = false; let ids = 1e6;
  let frames = new Map(); let timers = new Map();
  performance.now = () => now;
  const day = 1765000000000; const RealDate = Date;
  window.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(day + now); } static now() { return day + now; } };
  let seed = 1;
  Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const run = () => { const due = frames; frames = new Map(); for (const f of due.values()) f(now); };
  window.requestAnimationFrame = (f) => { const id = ++ids; frames.set(id, f); if (!stepped) real.raf(() => { if (!stepped && frames.has(id)) { frames.delete(id); f(now); } }); return id; };
  window.cancelAnimationFrame = (id) => { frames.delete(id); };
  window.setTimeout = (f, ms = 0, ...a) => { if (!stepped || typeof f !== 'function') return real.set(f, ms, ...a); const id = ++ids; timers.set(id, { f: () => f(...a), at: now + Math.max(0, ms) }); return id; };
  window.clearTimeout = (id) => { if (!timers.delete(id)) real.clear(id); };
  const count = { draws: 0, tris: 0, shadowTris: 0, shadowPasses: 0, bytes: 0, programs: 0 };
  const glOf = new Map(); let off = false;
  for (const api of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    const p = api?.prototype; if (!p) continue;
    const draw = (name, n) => { const was = p[name]; if (!was) return; p[name] = function (...a) { count.draws++; const t = a[0] === 4 ? n(a) / 3 : 0; count.tris += t; if (off) count.shadowTris += t; glOf.set(this.canvas, this); return was.apply(this, a); }; };
    draw('drawArrays', (a) => a[2]); draw('drawElements', (a) => a[1]);
    draw('drawArraysInstanced', (a) => a[2] * a[3]); draw('drawElementsInstanced', (a) => a[1] * a[4]);
    const size = (x) => (typeof x === 'number' ? 0 : x?.byteLength ?? 0);
    const { bufferData, bufferSubData, linkProgram, bindFramebuffer } = p;
    p.bufferData = function (...a) { count.bytes += a.length > 4 && a[4] ? a[4] * a[1].BYTES_PER_ELEMENT : size(a[1]); return bufferData.apply(this, a); };
    p.bufferSubData = function (...a) { count.bytes += a.length > 4 && a[4] ? a[4] * a[2].BYTES_PER_ELEMENT : size(a[2]); return bufferSubData.apply(this, a); };
    p.linkProgram = function (...a) { count.programs++; return linkProgram.apply(this, a); };
    p.bindFramebuffer = function (t, f) { if (f && !off) count.shadowPasses++; off = !!f; return bindFramebuffer.call(this, t, f); };
  }
  const shown = (c) => { const r = c.getBoundingClientRect(); return c.isConnected && r.width > 0 && r.height > 0 && c.checkVisibility?.() !== false; };
  const canvases = () => [...document.querySelectorAll('canvas')].filter(shown);
  const nameOf = (c, i) => (c.id || c.className || 'canvas').toString().split(' ').join('.') + '#' + i;
  window.__fid = {
    /** Take the clock over: from here nothing moves but by step(). */
    hold() { stepped = true; seed = 7; for (const k in count) count[k] = 0; return now - START; },
    /** One frame, ms later. What it cost; in 'times' also the ms of script and the ms until the GPU was done. */
    step(ms, times) {
      for (const k in count) count[k] = 0;
      const end = now + ms;
      for (;;) { let next = null; for (const [id, t] of timers) if (t.at <= end && (!next || t.at < next[1].at)) next = [id, t]; if (!next) break; timers.delete(next[0]); now = Math.max(now, next[1].at); next[1].f(); }
      now = end;
      const t0 = real.now(); run(); const t1 = real.now();
      const out = { ...count };
      if (times) { for (const gl of new Set(glOf.values())) if (shown(gl.canvas)) gl.readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4)); out.script = t1 - t0; out.gpu = real.now() - t0; }
      return out;
    },
    /** A step, and every canvas as it then stands (raw bytes, base64). */
    async shoot(ms) {
      const cost = this.step(ms); const pics = [];
      for (const [i, c] of canvases().entries()) {
        const gl = glOf.get(c); let w = c.width; let h = c.height; let px;
        if (gl) { w = gl.drawingBufferWidth; h = gl.drawingBufferHeight; px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, 6408, 5121, px); }
        else { const t = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); t.drawImage(c, 0, 0); px = t.getImageData(0, 0, w, h).data; }
        pics.push({ name: nameOf(c, i), w, h, gl: !!gl, px });
      }
      const pack = async (px) => { const z = new Response(new Blob([px]).stream().pipeThrough(new CompressionStream('gzip'))); const u = new Uint8Array(await z.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
      for (const p of pics) p.px = await pack(p.px);
      return { cost, pics };
    },
  };
})();`;

/** Timed runs take turns: two at once would each measure the other. */
async function turn(run) {
  const lock = join(tmpdir(), 'everwake-fidelity.lock');
  for (;;) {
    try { const f = openSync(lock, 'wx'); writeFileSync(f, String(process.pid)); closeSync(f); break; } catch {
      let holder = 0; try { holder = Number(readFileSync(lock, 'utf8')); process.kill(holder, 0); } catch { if (holder) try { unlinkSync(lock); } catch { /* another took it */ } }
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  try { return await run(); } finally { try { unlinkSync(lock); } catch { /* gone */ } }
}

async function capture(dir, only) {
  mkdirSync(dir, { recursive: true });
  const names = only ? only.split(',') : Object.keys(SCENES);
  for (const name of names) {
    const scene = SCENES[name];
    if (!scene) throw new Error(`no scene "${name}" (node tools/browser/fidelity.mjs list)`);
    const s = await startSession();
    try {
      await s.send('Page.addScriptToEvaluateOnNewDocument', { source: PROBE });
      await s.setViewport(scene.viewport ?? { w: 390, h: 844, dpr: 3, mobile: true });
      const { key, save } = scene.save();
      await s.openSave(key, save, { url: `${s.appUrl}?seed=everwake&all=1&${scene.query}` });
      if (!(await s.until(() => s.ev(scene.ready), 60000, 200))) throw new Error(`${name}: never became ready`);
      await scene.before?.(s);
      await s.wait(2500); // models, pictures and the horizon come in on real time
      await s.ev('__fid.hold()');
      const frames = [];
      for (const [i, f] of scene.frames.entries()) {
        if (f.do) await f.do(s);
        if (timed) { const c = await s.ev(`__fid.step(${f.ms ?? 50}, true)`); frames.push({ kind: f.kind ?? 'idle', ...c }); continue; }
        const got = await s.ev(`__fid.shoot(${f.ms ?? 50})`);
        if (!got) throw new Error(`${name}: frame ${i} could not be read (${s.logs.slice(-3).join(' | ')})`);
        const pics = got.pics.map((p) => {
          const px = gunzipSync(Buffer.from(p.px, 'base64'));
          const file = `${name}-${String(i).padStart(2, '0')}-${p.name.replace(/[^\w.#-]/g, '_')}.rgba.gz`;
          writeFileSync(join(dir, file), gzipSync(px, { level: 1 }));
          return { name: p.name, w: p.w, h: p.h, gl: p.gl, file, hash: createHash('sha1').update(px).digest('hex') };
        });
        frames.push({ kind: f.kind ?? 'idle', ...got.cost, pics });
      }
      const bad = s.logs.filter((l) => /^EXC|^error/.test(l));
      const file = join(dir, `${name}.${timed ? 'time' : 'frames'}.json`);
      writeFileSync(file, JSON.stringify({ name, frames, bad }, null, 1));
      report(name, frames, bad);
    } finally { await s.close(); }
  }
}

/** One line a kind of frame: the middle value of each number. */
function summary(frames) {
  const kinds = {};
  for (const f of frames) (kinds[f.kind] ??= []).push(f);
  const mid = (xs) => [...xs].sort((x, y) => x - y)[xs.length >> 1];
  return Object.fromEntries(Object.entries(kinds).map(([k, fs]) => [k, Object.fromEntries(
    ['draws', 'tris', 'shadowTris', 'shadowPasses', 'bytes', 'programs', 'script', 'gpu'].filter((n) => n in fs[0]).map((n) => [n, mid(fs.map((f) => f[n]))]),
  )]));
}
const show = (m) => `draws ${m.draws} | tris ${Math.round(m.tris / 1000)}k (shadow ${Math.round(m.shadowTris / 1000)}k, ${m.shadowPasses} pass) | sent ${Math.round(m.bytes / 1024)} KB${'gpu' in m ? ` | script ${m.script.toFixed(1)} ms | to GPU done ${m.gpu.toFixed(1)} ms` : ''}`;
function report(name, frames, bad) {
  for (const [k, m] of Object.entries(summary(frames))) console.log(`${name.padEnd(14)} ${k.padEnd(7)} ${show(m)}`);
  if (bad.length) console.log(`${name}: ERRORS ${bad.slice(0, 3).join(' | ').slice(0, 600)}`);
}

function compare(before, after) {
  let differ = 0; let same = 0;
  for (const file of readdirSync(after).filter((f) => f.endsWith('.frames.json'))) {
    if (!existsSync(join(before, file))) { console.log(`${file}: not in ${before}`); continue; }
    const x = JSON.parse(readFileSync(join(before, file), 'utf8'));
    const y = JSON.parse(readFileSync(join(after, file), 'utf8'));
    let worst = 0; let most = 0; let off = 0; let lost = '';
    if (x.frames.length !== y.frames.length) lost = `${x.frames.length} frames against ${y.frames.length}`;
    x.frames.forEach((f, i) => {
      const g = y.frames[i]; if (!g) return;
      const names = (z) => z.pics.map((p) => `${p.name} ${p.w}x${p.h}`).join(', ');
      if (names(f) !== names(g)) { lost ||= `frame ${i}: canvases ${names(f)} against ${names(g)}`; return; }
      f.pics.forEach((p, k) => {
        const q = g.pics[k];
        if (p.hash === q.hash) { same += 1; return; }
        const u = gunzipSync(readFileSync(join(before, p.file))); const v = gunzipSync(readFileSync(join(after, q.file)));
        let n = 0; let d = 0;
        for (let j = 0; j < u.length; j += 4) { const m = Math.max(Math.abs(u[j] - v[j]), Math.abs(u[j + 1] - v[j + 1]), Math.abs(u[j + 2] - v[j + 2]), Math.abs(u[j + 3] - v[j + 3])); if (m) { n += 1; if (m > d) d = m; } }
        off += 1; worst = Math.max(worst, d); most = Math.max(most, n / (u.length / 4));
      });
    });
    const ok = !off && !lost && !y.bad.length;
    if (!ok) differ += 1;
    console.log(`${ok ? 'same  ' : 'DIFFER'} ${x.name}${off ? `: ${off} pictures; at most ${(most * 100).toFixed(4)}% of pixels, by at most ${worst}/255` : ''}${lost ? ` ${lost}` : ''}${y.bad.length ? ` errors: ${y.bad[0].slice(0, 200)}` : ''}`);
    const [p, q] = [summary(x.frames), summary(y.frames)];
    for (const k of Object.keys(q)) if (p[k]) console.log(`         ${k.padEnd(7)} before ${show(p[k])}\n         ${' '.repeat(7)} after  ${show(q[k])}`);
  }
  console.log(`${same} pictures identical; ${differ} scenes differ`);
  return differ === 0;
}

if (command === 'capture' && a) await (timed ? turn(() => capture(a, b)) : capture(a, b));
else if (command === 'compare' && a && b) process.exitCode = compare(a, b) ? 0 : 1;
else if (command === 'list') for (const [k, v] of Object.entries(SCENES)) console.log(`${k.padEnd(14)} ${v.about}`);
else { console.log('usage: fidelity.mjs capture <folder> [scenes] [--time] | compare <before> <after> | list'); process.exitCode = 1; }
