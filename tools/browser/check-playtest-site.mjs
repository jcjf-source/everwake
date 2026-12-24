/** Exercise both save slots in a private, temporary phone build served over loopback. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { MIME_TYPES, resolveRequestPath } from '../serve.mjs';
import { stage, PLAYTEST_PAGE } from '../stage-site.mjs';
import { SAVE_KEY } from '../../src/systems/saveSlot.js';
import { PLAYTEST_PREFIX } from '../../src/systems/playtestSlot.js';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { answerLight, takeShip } from './firstShip.mjs';

const site = mkdtempSync(join(tmpdir(), 'everwake-site-'));
stage(site);
const asked = [], missing = [];
const BASE = '/everwake/';
const server = createServer((req, res) => {
  const path = req.url.split('?')[0];
  asked.push(path);
  try {
    if (!path.startsWith(BASE)) throw new Error('outside');
    let file = resolveRequestPath(site, '/' + path.slice(BASE.length));
    if (statSync(file).isDirectory()) file = join(file, 'index.html');
    res.writeHead(200, { 'Content-Type': MIME_TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(readFileSync(file));
  } catch { if (!path.endsWith('favicon.ico')) missing.push(path); res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}${BASE}`;
const s = await startSession();
const wait = async (expr, what = expr) => assert.ok(await s.until(() => s.ev(expr), 60000), what);
const stored = key => s.ev(`localStorage.getItem(${JSON.stringify(key)})`);
const shot = async name => { if (process.argv[2]) await s.screenshot(join(process.argv[2], name + '.png')); };
const quiet = "!document.querySelector('dialog[open]')";
async function tap(sel) {
  await wait(`!!document.querySelector(${JSON.stringify(sel)})`, sel);
  const p = await s.ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  await s.tap(p[0], p[1], true);
}
const own = async () => JSON.parse(await stored(PLAYTEST_PREFIX + SAVE_KEY));
try {
  await s.setViewport({ ...VIEWPORTS[2], dpr: 2 });
  await s.send('Page.navigate', { url });
  await wait("!!document.querySelector('#start-dialog[open][data-waking]')", 'phone title screen');
  assert.ok(await s.passMenu(), 'the public menu');
  await wait(`!!localStorage.getItem('${SAVE_KEY}')`, 'the public save');
  await s.wait(800);
  const ordinary = await stored(SAVE_KEY);
  assert.ok(!asked.some(p => /world\/reach\.js|previewReach|crew-orders|reach-playtest/.test(p)), 'the public game asked for the expansion');

  await s.send('Page.navigate', { url: url + PLAYTEST_PAGE });
  await wait(`!!document.querySelector('.hud-button--sail') && ${quiet}`, 'the harbour');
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
  await s.send('Page.navigate', { url: url + PLAYTEST_PAGE });
  await wait(`!!document.querySelector('#app[data-at-sea]') && ${quiet}`, 'back at sea');
  assert.deepEqual((await own()).zones.drownedReach.ship.at, at.zones.drownedReach.ship.at);

  // Sail into the first fight, and see its cards.
  await tap('#trail .trail__target');
  await tap('.hud-button--sail-route');
  await answerLight(s);
  await wait("!!document.querySelector('#crew-orders')", 'the first sea fight');
  await wait("!document.querySelector('#orders-shell > button')", 'its cards are dealt');
  await s.wait(2500);
  await shot('fight');
  assert.ok((await own()).zones.drownedReach.ship.battle);
  assert.equal(await stored(SAVE_KEY), ordinary, 'the public save changed');

  // And the public game is as it was left.
  await s.send('Page.navigate', { url });
  await wait("!!document.getElementById('start-dialog')?.open", 'the public menu again');
  assert.equal(await stored(SAVE_KEY), ordinary);
  assert.deepEqual(missing, []);
  assert.deepEqual(s.logs.filter(l => /EXC |LOG error|THREE.WebGLProgram/.test(l)), []);
  console.log('The public game loads nothing of the expansion. The playtest sails, fights and comes back after closing, with a save of its own.');
} catch (error) {
  console.error('Phone view', await s.ev("document.body?.innerText.slice(0, 450)"), s.logs.slice(-8));
  throw error;
} finally {
  if (missing.length) console.log('missing', missing);
  await s.close();
  server.close();
  rmSync(site, { recursive: true, force: true });
}
