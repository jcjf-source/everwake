/**
 * The built site (tools/build-site.mjs), opened as a player would (npm run
 * check:site [folder]; default _site): a new world is begun, every file asked
 * for has come, and nothing has gone wrong. Run before each deploy.
 */
import { join, resolve } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { isleIn } from '../site-parts.mjs';
import { REPO, startSession, VIEWPORTS } from './cdp.mjs';

process.env.EVERWAKE_SITE = resolve(process.argv[2] ?? join(REPO, '_site')); // (what tools/serve.mjs serves)
// Check the actual artifact, independent of which routes the local web server allows.
for (const path of ['reach-playtest.html', 'tools', 'src/world/reach.js', 'src/world/campaign.js', 'src/render/isle', 'src/ui/isleHome.js', 'css/isle.css', 'css/reach.css', 'assets/harbour']) {
  if (existsSync(join(process.env.EVERWAKE_SITE, path))) throw new Error('Private playtest file in the public site: ' + path);
}
for (const path of ['index.html', 'css/everwake.css', 'src/main.js', 'src/render/landmarkWorker.js']) {
  const isle = isleIn(readFileSync(join(process.env.EVERWAKE_SITE, path), 'utf8'));
  if (isle.length) throw new Error(`Lantern Isle in 3D is in the public site's ${path}: ${isle.join(', ')}`);
}
// (GitHub's machines have no graphics card: WebGL is drawn in software there, or the 3D map would never start.)
const s = await startSession({ chromeArgs: process.env.CI ? ['--enable-unsafe-swiftshader'] : [] });
let bad = 0;
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
try {
  await s.setViewport(VIEWPORTS[0]);
  await s.send('Page.addScriptToEvaluateOnNewDocument', { source: 'performance.setResourceTimingBufferSize(3000);' });
  await s.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await s.send('Page.navigate', { url: `${s.appUrl}?seed=everwake` }); // (a world with a great landmark near its start, for the worker to carve)
  check(await s.passMenu(), 'the menu comes up');
  // (Set out is pressed again if the first press came while the screen was still moving.)
  check(await s.until(async () => {
    if (await s.ev(`!!document.getElementById('prologue')?.open`)) await s.click('#prologue-skip');
    else if (await s.ev(`document.getElementById('newworld-dialog').open`)) await s.click('#newworld-go');
    return s.ev(`!document.querySelector('dialog[open]')`);
  }, 20000, 700), 'a new world is begun');
  check(await s.until(() => s.ev(`performance.getEntriesByType('resource').some((e) => e.name.endsWith('/landmarkWorker.js'))`), 30000, 250), 'the 3D map has started, and its worker');
  const carved = await s.ev(`new Promise((r) => {
    const w = new Worker('src/render/landmarkWorker.js', { type: 'module' });
    w.onmessage = ({ data }) => r(data.geometry.attributes.length > 0);
    w.onerror = () => r(false);
    setTimeout(() => r(false), 20000);
    w.postMessage('lair_greenwood');
  })`);
  check(carved, 'the worker carves a landmark');
  await s.wait(1500);
  const got = await s.ev(`performance.getEntriesByType('resource').map((e) => ({ path: new URL(e.name).pathname, status: e.responseStatus }))`);
  const missing = got.filter((e) => e.status >= 400);
  check(!missing.length, `every file asked for has come${missing.map((e) => ` · ${e.status} ${e.path}`).join('')}`);
  const code = [...new Set(got.map((e) => e.path).filter((p) => /\.(js|css)$/.test(p)))];
  check(code.length <= 3, `the code comes in a few files (${code.join(', ')})`);
  check(await s.ev(`document.getElementById('error-panel').hidden`), 'no error is shown');
  const errors = s.logs.filter((l) => /^(EXC|error|LOG error)/.test(l));
  check(!errors.length, `the console is clean${errors.map((e) => `\n       ${e}`).join('')}`);
  console.log(`  (${got.length} files asked for)`);
  if (process.argv[3]) await s.screenshot(process.argv[3]);
} finally { await s.close(); }
console.log(bad ? `\n${bad} CHECK(S) FAILED` : '\nALL CHECKS PASSED');
process.exitCode = bad ? 1 : 0;
