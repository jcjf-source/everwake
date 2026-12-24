import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { documentHtml } from '../tools/browser/mockups/four-bells/standalone.mjs';
import { stage, playtestHtml, PLAYTEST_PAGE } from '../tools/stage-site.mjs';
import { playtestStorage, PLAYTEST_PREFIX } from '../src/systems/playtestSlot.js';
import { SAVE_KEY } from '../src/systems/saveSlot.js';

test('the playtest never reads or writes the public game’s save', () => {
  const kept = new Map([[SAVE_KEY, 'the public game']]);
  const browser = {
    getItem: k => kept.get(k) ?? null,
    setItem: (k, v) => { kept.set(k, String(v)); },
    removeItem: k => { kept.delete(k); },
  };
  const own = playtestStorage(() => browser);
  assert.equal(own.getItem(SAVE_KEY), null);
  own.setItem(SAVE_KEY, 'the playtest');
  assert.equal(own.getItem(SAVE_KEY), 'the playtest');
  assert.equal(kept.get(SAVE_KEY), 'the public game');
  own.removeItem(SAVE_KEY);
  assert.deepEqual([...kept], [[SAVE_KEY, 'the public game']]);
  assert.ok(!SAVE_KEY.startsWith(PLAYTEST_PREFIX));
  assert.throws(() => playtestStorage(() => { throw new Error('blocked'); }), /blocked/);
});

test('the phone build refuses the GitHub Pages destination and its subdirectories', async () => {
  const pages = fileURLToPath(new URL('../_site/', import.meta.url));
  for (const out of [pages, join(pages, 'private')]) await assert.rejects(stage(out), /outside the public _site/);
});

test('the playtest’s page is the game’s, unlisted, asking for its files by the names given', () => {
  const page = playtestHtml(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), { css: 'css/a-1.css', js: 'src/b-2.js', reach: 'css/c-3.css' });
  assert.match(page, /name="robots" content="noindex, nofollow"/);
  assert.ok(!page.includes('property="og:'));
  assert.deepEqual([...page.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]), ['css/a-1.css']);
  assert.deepEqual([...page.matchAll(/<script type="module" src="([^"]+)"/g)].map((m) => m[1]), ['src/b-2.js']);
  assert.match(page, /<link rel="preload" href="css\/c-3\.css" as="style">/);
  assert.match(page, /<link rel="preload" href="assets\/models\/lantern-skiff\.glb\.gz" as="fetch" crossorigin>/);
  assert.ok(!/(?:src|href)="\//.test(page), 'every address is relative');
  assert.throws(() => playtestHtml('<html></html>', {}), /main\.js/);
});

test('the sea battle’s page loads the modules in development and one script in the playtest', () => {
  const dev = documentHtml(true), built = documentHtml(true, '../src/crew-1.js');
  const { imports } = JSON.parse(/<script type="importmap">(.*?)<\/script>/s.exec(dev)[1]);
  // The ship's model is asked for once the view is open: a data: address has no folder to look for it from.
  assert.equal(imports['everwake/src/render/passageHull.js'], '../src/render/passageHull.js');
  const lab = Buffer.from(imports['everwake/tools/browser/mockups/four-bells/lab.js'].split(',')[1], 'base64').toString();
  assert.match(lab, /import\('everwake\/src\/render\/passageHull\.js'\)/);
  assert.ok(!built.includes('importmap'));
  assert.match(built, /<script type="module" src="\.\.\/src\/crew-1\.js" onerror="[^"]*lost/);
  assert.match(built, /id="loading"/);
});

// (The CI's unit tests install nothing. Its site job builds the playtest.)
const esbuild = await import('esbuild').then(() => true, () => false);
test('a private phone build is a page and a few files named by what is in them', { skip: !esbuild && 'esbuild is not installed' }, async (t) => {
  t.mock.method(console, 'log', () => {});
  const out = mkdtempSync(join(tmpdir(), 'everwake-site-'));
  try {
    await stage(out);
    const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
      .map((e) => relative(out, join(e.parentPath ?? e.path, e.name)).split(sep).join('/'));
    const code = files.filter((f) => /\.(js|css|html)$/.test(f) && f !== PLAYTEST_PAGE).sort();
    assert.deepEqual(code.map((f) => f.replace(/-[0-9A-Za-z]{8,10}(?=\.)/, '-#')),
      ['css/everwake-#.css', 'css/reach-#.css', 'src/crew-orders-#.js', 'src/playtest-#.js', 'src/render/landmarkWorker-#.js', 'tools/crew-orders-#.html']);
    // Each is asked for by its whole name, so an old page can't be given a new one.
    const read = (f) => readFileSync(join(out, f), 'utf8');
    const [css, reach, crew, js, worker, frame] = code;
    const page = read(PLAYTEST_PAGE), game = read(js);
    assert.ok(page.includes(`href="${css}"`) && page.includes(`src="${js}"`) && page.includes(`href="${reach}"`));
    for (const f of [reach, worker, frame]) assert.ok(game.includes(basename(f)), f);
    assert.ok(read(frame).includes(`src="../${crew}"`));
    assert.ok(!game.includes("'./tools/crew-orders.html'"));
    assert.ok(!read(reach).includes('@import'));
    for (const f of ['favicon.svg', '.nojekyll', 'assets/ui/reach/btn-hull.webp', 'src/audio/field/wind.mp3']) assert.ok(files.includes(f), f);
    // Lantern Isle's model and painting too: an old page can't draw a new model with its old code.
    const isle = files.filter((f) => f.startsWith('assets/harbour/'));
    assert.ok(isle.length && isle.every((f) => /^assets\/harbour\/\w+-[0-9a-f]{10}\.[a-z.]+$/.test(f)), isle.join(', '));
    const asker = { 'isle-': game, 'horizon-': read(reach) };
    for (const [name, text] of Object.entries(asker)) assert.ok(text.includes(isle.find((f) => basename(f).startsWith(name))), name);
    assert.ok(!files.some((f) => f.endsWith('.blend')));
    await assert.rejects(stage(out), /not empty/);
  } finally { rmSync(out, { recursive: true, force: true }); }
});
