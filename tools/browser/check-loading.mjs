/**
 * Files that fail while the game loads (npm run check:loading): a small server
 * in front of the dev server answers 503 for chosen files, a chosen number of
 * times, and lets the rest be cached as GitHub Pages does. The game must come
 * up all the same, or offer Try again; a real error must still be shown.
 */
import { createServer } from 'node:http';
import { startSession } from './cdp.mjs';

const s = await startSession();
let failing = new Map(); // path → times still to fail
let broken = null; // a path sent with code that throws
let pages = 0;
const proxy = createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  if (path === '/') pages++;
  const left = failing.get(path) ?? 0;
  if (left > 0) { failing.set(path, left - 1); res.writeHead(503).end(); return; }
  try {
    const from = await fetch(s.appUrl.replace(/\/$/, '') + req.url);
    const body = path === broken ? Buffer.from("throw new Error('broken on purpose');") : Buffer.from(await from.arrayBuffer());
    res.writeHead(from.status, { 'Content-Type': from.headers.get('content-type') ?? '', 'Content-Length': body.length, 'Cache-Control': 'max-age=600' }).end(body);
  } catch { res.writeHead(502).end(); }
});
await new Promise((r) => proxy.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${proxy.address().port}/`;

let bad = 0;
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const up = () => s.until(() => s.ev(`!!document.getElementById('start-dialog')?.hasAttribute('data-waking')`), 25000);
const seen = (id) => s.ev(`(() => { const e = document.getElementById('${id}'); return !!e && !e.hidden && e.getBoundingClientRect().width > 0; })()`);
async function open(files, { times = 1, throws = null } = {}) {
  failing = new Map(files.map((f) => [f, times]));
  broken = throws;
  pages = 0;
  await s.send('Page.navigate', { url: 'about:blank' });
  await s.send('Network.clearBrowserCache');
  await s.send('Page.navigate', { url });
}

try {
  for (const [file, what, mayRecover] of [
    ['/src/main.js', 'the entry script'],
    ['/src/core/errorReporter.js', 'a module the entry script imports'],
    ['/src/systems/ledger.js', 'a module of the start-up', true], // (asked for twice: Chrome fetches it again itself)
    ['/src/core/assetPreload.js', 'the art loader'],
  ]) {
    console.log(`${what} fails once`);
    await open([file]);
    check(await up(), 'the game comes up');
    check(pages === 2 || (mayRecover && pages === 1), `after ${mayRecover ? 'at most ' : ''}one reload (${pages - 1})`);
    check(!(await seen('error-panel')), 'no error is shown');
    check(await s.ev(`sessionStorage.getItem('everwake-reloads') === null`), 'the count of reloads is cleared');
  }

  console.log('a stylesheet fails twice');
  await open(['/css/battle.css'], { times: 2 });
  check(await up(), 'the game comes up');
  check(pages === 1, 'with no reload');
  check(await s.until(() => s.ev(`(() => { const l = [...document.querySelectorAll('link[rel=stylesheet]')]; const i = l.findIndex((e) => e.href.endsWith('/css/battle.css')); return i === 2 && l.every((e) => !!e.sheet); })()`), 5000), 'the stylesheet is there, in its place');

  console.log('a module goes on failing');
  await open(['/src/systems/ledger.js'], { times: Infinity });
  check(await s.until(() => seen('start-retry'), 25000), 'Try again is offered');
  check(pages === 3, `after two reloads (${pages - 1})`);
  await s.wait(5000);
  check(pages === 3, 'and it does not reload again by itself');
  failing.clear();
  await s.click('#start-retry');
  check(await up(), 'Try again brings the game up');

  console.log('a module that is there but wrong');
  await open([], { throws: '/src/systems/ledger.js' });
  check(await s.until(() => seen('error-panel'), 25000), 'the error is shown');
  check(pages === 1, 'with no reload');
} finally {
  proxy.close();
  await s.close();
}
console.log(bad ? `\n${bad} CHECK(S) FAILED` : '\nALL CHECKS PASSED');
process.exitCode = bad ? 1 : 0;
