/**
 * Both games as they are deployed (.github/workflows/pages.yml): the public site with the playtest in a folder of it,
 * built into a temporary folder and served over loopback. Exercises both save slots, a sea battle and its sound, a
 * return visit, and an update of the site under an open page. Needs esbuild (npm ci --ignore-scripts).
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { MIME_TYPES, resolveRequestPath } from '../serve.mjs';
import { stage, PLAYTEST_PAGE } from '../stage-site.mjs';
import { SAVE_KEY } from '../../src/systems/saveSlot.js';
import { PLAYTEST_PREFIX } from '../../src/systems/playtestSlot.js';
import { TRACKS } from '../../src/audio/tracks.js';
import { REPO, startSession, VIEWPORTS } from './cdp.mjs';
import { answerLight, takeShip } from './firstShip.mjs';

const site = mkdtempSync(join(tmpdir(), 'everwake-site-'));
execFileSync(process.execPath, [join(REPO, 'tools/build-site.mjs'), site], { stdio: 'inherit' });
const HIDDEN = 'a-folder-with-a-secret-name/';
await stage(join(site, HIDDEN));
renameSync(join(site, HIDDEN, PLAYTEST_PAGE), join(site, HIDDEN, 'index.html'));
const asked = [], missing = [];
const BASE = '/some/where/everwake/';
let gone = null; // (files that an update has taken away)
let slow = null; // (files whose answers are kept back, in `waiting`)
const waiting = [];
function answer(req, res) {
  const path = req.url.split('?')[0];
  asked.push(path);
  if (slow?.test(path)) { waiting.push(() => answer(req, res)); return; }
  try {
    if (!path.startsWith(BASE)) throw new Error('outside');
    if (gone?.test(path)) return res.writeHead(404, { 'Content-Type': 'text/html' }).end('<h1>File not found</h1>');
    let file = resolveRequestPath(site, '/' + path.slice(BASE.length));
    if (statSync(file).isDirectory()) file = join(file, 'index.html');
    res.writeHead(200, { 'Content-Type': MIME_TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(readFileSync(file));
  } catch { if (!path.endsWith('favicon.ico')) missing.push(path); res.writeHead(404).end(); }
}
const server = createServer(answer);
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}${BASE}`;
const s = await startSession();
const wait = async (expr, what = expr) => assert.ok(await s.until(() => s.ev(expr), 60000), what);
const stored = key => s.ev(`localStorage.getItem(${JSON.stringify(key)})`);
const shot = async name => { if (process.argv[2]) await s.screenshot(join(process.argv[2], name + '.png')); };
const quiet = "!document.querySelector('dialog[open]')";
const dealt = `(()=>{const d=document.querySelector('#crew-orders')?.contentDocument;
  return !!d?.querySelector('#loading[hidden]') && !!d.querySelector('#hand button') && !document.querySelector('#orders-shell > button')})()`;
async function tap(sel) {
  await wait(`!!document.querySelector(${JSON.stringify(sel)})`, sel);
  const p = await s.ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  await s.tap(p[0], p[1], true);
}
/** The songs streaming, and the sounds begun, by the page and by a frame in it. Nothing goes to a device. */
const LISTEN = `(()=>{
  const heard=window===window.top?(window.__heard={streams:[],contexts:0,page:0,frame:0}):window.top.__heard,here=window===window.top?'page':'frame';
  const Stream=window.Audio,Context=window.AudioContext;
  window.Audio=function(...a){const e=new Stream(...a);heard.streams.push(e);return e;};
  window.AudioContext=new Proxy(Context,{construct(T,a){heard.contexts++;return new T(...a);}});
  for(const T of [OscillatorNode,AudioBufferSourceNode]) {const start=T.prototype.start;T.prototype.start=function(...a){heard[here]++;return start.apply(this,a);};}
})()`;
const inBattle = (sel) => `document.querySelector('#crew-orders').contentDocument.querySelector(${JSON.stringify(sel)})`;
/** Play a turn of the open battle: its music is the game's own, the turn is heard, and the frame starts no sound itself. */
async function heard(why) {
  const at = await s.ev(`(()=>{const f=document.querySelector('#crew-orders').getBoundingClientRect(),r=${inBattle('#sea')}.getBoundingClientRect();return [f.x+r.x+r.width/2,f.y+r.y+r.height/2]})()`);
  await s.tap(at[0], at[1], true);
  await wait(`__heard.streams.some(e=>!e.paused && decodeURIComponent(e.src).endsWith(${JSON.stringify(`/${TRACKS.anvil.name}.mp3`)}))`, `the battle's music, ${why}`);
  const before = await s.ev('__heard.page');
  await s.ev(`${inBattle('#commit')}.click()`);
  await wait(`__heard.page>${before}`, `the turn is heard, ${why}`);
  await wait(`${inBattle('#game')}.dataset.phase!=='movie'`, `the turn is over, ${why}`);
  assert.deepEqual(await s.ev('[__heard.contexts,__heard.frame]'), [1, 0], `one audio context, the page's, ${why}`);
}
const own = async () => JSON.parse(await stored(PLAYTEST_PREFIX + SAVE_KEY));
try {
  await s.setViewport({ ...VIEWPORTS[2], dpr: 2 });
  await s.send('Page.addScriptToEvaluateOnNewDocument', { source: LISTEN });
  await s.send('Page.navigate', { url });
  await wait("!!document.querySelector('#start-dialog[open][data-waking]')", 'phone title screen');
  assert.ok(await s.passMenu(), 'the public menu');
  await wait(`!!localStorage.getItem('${SAVE_KEY}')`, 'the public save');
  await s.wait(800);
  const ordinary = await stored(SAVE_KEY);
  assert.deepEqual(asked.filter(p => /\/reach|playtest|previewReach|crew-orders/.test(p) || p.includes(HIDDEN)), [], 'the public game asked for the expansion');

  asked.length = 0;
  // (The ship's model comes late, as on a slow connection. The game waits for it: it is never the public one.)
  slow = /lantern-skiff/;
  await s.send('Page.navigate', { url: url + HIDDEN });
  await s.wait(4000);
  assert.equal(await stored(PLAYTEST_PREFIX + SAVE_KEY), null, 'nothing has begun');
  slow = null;
  for (const go of waiting.splice(0)) go();
  await wait(`!!document.querySelector('.hud-button--sail') && ${quiet}`, 'the harbour');
  assert.equal(asked.filter(p => /lantern-skiff/.test(p)).length, 2, 'the model is fetched once'); // (counted again as it is answered)
  await s.settleDialog('#start-dialog');
  // The playtest teaches: the card names the first step and a note says why.
  assert.match(await s.ev("document.querySelector('#trail').innerText"), /Choose your ship/);
  await wait("/Break the first chain/.test(document.querySelector('.hint:not([hidden])')?.innerText)", 'the first note');
  assert.equal(await s.ev("document.querySelectorAll('#context-actions .hud-button--lead').length"), 1);
  assert.equal(await s.ev('document.title'), 'Everwake · Playtest');
  assert.equal((await own()).activeZone, 'drownedReach');
  assert.equal(await stored(SAVE_KEY), ordinary, 'the public save changed');
  await shot('harbour');
  await takeShip(s, { touch: true });
  await tap('.hud-button--cast');
  await wait(`!!document.querySelector('#app[data-at-sea]') && ${quiet}`, 'at sea');
  // Its note goes with its step, read or not: "choose a ship" is behind now.
  assert.equal(await s.ev("document.querySelector('.hint:not([hidden])')?.innerText ?? ''"), '');
  const at = await own();

  // Close the page altogether, as a phone does with a tab, and come back.
  await s.send('Page.navigate', { url: 'about:blank' });
  await s.ev('sessionStorage.clear()').catch(() => {});
  // The art has all come once: the game is there though the host has yet to answer for a single picture.
  slow = /\/assets\/(?:cards|icons|rooms|banners|lands)\//;
  await s.send('Page.navigate', { url: url + HIDDEN });
  await wait(`!!document.querySelector('#app[data-at-sea]') && ${quiet}`, 'back at sea');
  slow = null;
  for (const go of waiting.splice(0)) go();
  assert.deepEqual((await own()).zones.drownedReach.ship.at, at.zones.drownedReach.ship.at);

  // Sail into the first fight, and see its cards.
  await tap('#trail .trail__target');
  await tap('.hud-button--sail-route');
  await answerLight(s);
  await wait(dealt, 'the first sea fight, its cards dealt');
  await s.wait(2500);
  await shot('fight');
  await heard('the first time');

  // Leave it for the map, and take it up again: the same frame, with nothing new to fetch and its sound again.
  const files = new Set(asked);
  asked.length = 0;
  await s.ev("document.querySelector('#crew-orders').orders.close()");
  await wait(quiet, 'the map under the fight');
  await tap('.hud-button--sail');
  await wait(dealt, 'the fight taken up again');
  await heard('the second time');
  const { battle } = (await own()).zones.drownedReach.ship;
  assert.equal(battle?.round, 3, 'two turns played');
  assert.deepEqual(asked.filter(p => /\.(js|css|html)$/.test(p) && !files.has(p)), []);
  asked.push(...files);

  // A few files of code, each with a name of its own for what is in it, and nothing asked for outside the folder.
  const code = [...new Set(asked.filter(p => /\.(js|css)$/.test(p)))];
  assert.ok(code.length <= 5 && code.every(p => /-[0-9A-Za-z]{8,10}\.(js|css)$/.test(p)), 'the code comes in a few stamped files: ' + code.join(', '));
  assert.deepEqual(asked.filter(p => !p.startsWith(BASE + HIDDEN) && !p.endsWith('favicon.ico')), []);
  assert.deepEqual(missing, []);

  // The site is updated while the page is open: its battle has gone, then only the battle's script. The page says so
  // and never shows a newer one. Loaded again, the same fight is there.
  for (const [i, files] of [/crew-orders-\w+\.html$/, /crew-orders-\w+\.js$/].entries()) {
    await s.send('Page.navigate', { url: url + HIDDEN });
    await wait(dealt, 'the fight again after a reload');
    await s.ev("document.querySelector('#crew-orders').orders.close()");
    await wait(quiet, 'the map under the fight');
    gone = files;
    await tap('.hud-button--sail');
    await wait("!!document.querySelector('.orders-lost') && !document.querySelector('#crew-orders')", 'word that the battle did not come');
    await shot('lost-' + i);
    gone = null;
    s.logs.splice(0, s.logs.length, ...s.logs.filter(l => !/LOG error.*404/.test(l)));
    await tap('.orders-lost button');
    await wait(dealt, 'the fight after loading the page again');
  }
  assert.deepEqual((await own()).zones.drownedReach.ship.battle, battle);
  assert.equal(await stored(SAVE_KEY), ordinary, 'the public save changed');

  // And the public game is as it was left.
  await s.send('Page.navigate', { url });
  await wait("!!document.getElementById('start-dialog')?.open", 'the public menu again');
  assert.equal(await stored(SAVE_KEY), ordinary);
  assert.deepEqual(missing, []);
  assert.deepEqual(s.logs.filter(l => /EXC |LOG error|THREE.WebGLProgram/.test(l)), []);
  console.log('The public game loads nothing of the expansion. The playtest sails, fights with its sound and comes back after closing, with a save of its own.');
} catch (error) {
  console.error('Phone view', await s.ev("document.body?.innerText.slice(0, 450)"), s.logs.slice(-8));
  throw error;
} finally {
  if (missing.length) console.log('missing', missing);
  await s.close();
  server.close();
  rmSync(site, { recursive: true, force: true });
}
