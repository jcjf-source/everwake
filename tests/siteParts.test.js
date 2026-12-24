import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { atOwnAddress, givenNames, isPublicAsset, ownAddress, siteHtml, squeezeStyles, stampArt, stampedName, stylesheetsOf, unstamped } from '../tools/site-parts.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the deployed page asks for one stylesheet and one script, by what is in them', () => {
  const page = siteHtml(html, { css: 'a{}', js: 'let a' });
  assert.equal(stylesheetsOf(page).length, 1);
  const css = /href="css\/everwake\.css\?v=([0-9a-f]{10})"/.exec(page);
  const js = /<script type="module" src="src\/main\.js\?v=([0-9a-f]{10})"><\/script>/.exec(page);
  assert.ok(css && js);
  assert.equal(siteHtml(html, { css: 'a{}', js: 'let a' }), page, 'the same files, the same page');
  const next = siteHtml(html, { css: 'a{}', js: 'let b' });
  assert.ok(next.includes(css[0]) && !next.includes(js[0]), 'new code has a new address, the unchanged stylesheet its old one');
  assert.throws(() => siteHtml('<html></html>', { css: '', js: '' }), /main\.js/);
});

test('model sources and the Drowned Reach’s art stay off the public site, and nothing the page asks for does', () => {
  const css = stylesheetsOf(html).map((f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')).join('');
  for (const f of ['assets/models/everwake-figures.blend', 'assets/models/everwake-figures.blend1', 'assets/models/lantern-skiff.glb.gz', 'assets/harbour/isle.glb.gz', 'assets/harbour/horizon.webp']) assert.ok(!isPublicAsset(f, css), f);
  for (const f of ['assets', 'assets/ui', 'assets/ui/frame-basalt.webp', 'assets/models/everwake-figures.glb.gz', 'assets/sanctuary/cairn.glb.gz']) assert.ok(isPublicAsset(f, css), f);
  for (const [, f] of css.matchAll(/url\("?\.\.\/(assets\/[^")]+)/g)) assert.ok(isPublicAsset(f, css), f);
  assert.ok(!isPublicAsset('assets/ui/reach/btn-hull.webp', 'url(../assets/ui/btn-slate.webp)'));
  assert.ok(isPublicAsset('assets/ui/reach/btn-hull.webp', 'url(../assets/ui/reach/btn-hull.webp)'), 'unless the public page has come to use it');
});

test('in a bundle a module keeps its own address, and the options it was asked for with', async () => {
  const text = "const a = new URL('../../assets/x.webp', import.meta.url), o = new URL(import.meta.url).searchParams;";
  const run = (address, bundle) => new Function('page', `${atOwnAddress(text, address).replaceAll('import.meta.url', 'page')} return [a.href, o.has('keep')];`)(bundle);
  // In a folder of any name and depth.
  assert.deepEqual(run('ui/a.js', 'https://host/game/secret/src/one-AB.js'), ['https://host/game/secret/assets/x.webp', false]);
  assert.deepEqual(run('../tools/a.js?orders&keep', 'https://host/src/one-AB.js'), ['https://host/assets/x.webp', true]);

  const root = fileURLToPath(new URL('..', import.meta.url));
  let load;
  const read = [];
  ownAddress(root, 'src', { renamed: { 'src/ui/crewOrders.js': { './tools/crew-orders.html': './tools/crew-1.html' } }, read: async (t, module) => { read.push([module, t.includes('crew-1.html')]); } }).setup({ onLoad: ({ filter }, f) => { if (filter.test('a.js')) load = f; } });
  const at = (path, suffix = '') => load({ path: join(root, path), suffix });
  assert.match((await at('tools/previewReach.js', '?orders&keep')).contents, /new URL\("\.\.\/tools\/previewReach\.js\?orders&keep", import\.meta\.url\)\.href/);
  assert.match((await at('src/ui/crewOrders.js')).contents, /'\.\/tools\/crew-1\.html'/);
  assert.equal((await at('src/world/hex.js')).contents, readFileSync(join(root, 'src/world/hex.js'), 'utf8'), 'one with neither is as it was');
  assert.deepEqual(read, [['tools/previewReach.js', false], ['src/ui/crewOrders.js', true], ['src/world/hex.js', false]], 'each is read for what it asks for, by its new name');
});

test('a file asked for by a new name is asked for in one place, or the build stops', () => {
  const names = { './a.js': './a-1.js' };
  assert.equal(givenNames("new Worker('./a.js')", 'x.js', names), "new Worker('./a-1.js')");
  assert.throws(() => givenNames("new Worker('./b.js')", 'x.js', names), /x\.js does not ask for '\.\/a\.js'/);
  assert.throws(() => givenNames("['./a.js', './a.js']", 'x.js', names), /exactly once/);
});

test('art with stamped names is asked for by them, and by nothing else', async () => {
  assert.match(stampedName('isle.glb.gz', 'a'), /^isle-[0-9a-f]{10}\.glb\.gz$/);
  assert.notEqual(stampedName('isle.glb.gz', 'a'), stampedName('isle.glb.gz', 'b'));
  assert.match(stampedName('LICENCE', 'a'), /^LICENCE-[0-9a-f]{10}$/);
  const art = { 'assets/harbour/isle.glb.gz': 'assets/harbour/isle-1.glb.gz', 'assets/harbour/horizon.webp': 'assets/harbour/horizon-2.webp' };
  const good = stampArt("new URL('../../../assets/harbour/isle.glb.gz', import.meta.url); url(../assets/harbour/horizon.webp?x)", art);
  assert.equal(good, "new URL('../../../assets/harbour/isle-1.glb.gz', import.meta.url); url(../assets/harbour/horizon-2.webp?x)");
  assert.deepEqual(unstamped(good, art), []);
  assert.deepEqual(unstamped('`../assets/harbour/${id}.glb.gz` "assets/harbour/new.webp"', art), ['assets/harbour/', 'assets/harbour/new.webp']);

  const root = fileURLToPath(new URL('..', import.meta.url)), loads = [];
  ownAddress(root, 'css', { art }).setup({ onLoad: ({ filter }, f) => loads.push([filter, f]) });
  const { contents, loader } = await loads.find(([filter]) => filter.test('isle.css'))[1]({ path: join(root, 'css/isle.css') });
  assert.equal(loader, 'css');
  assert.ok(contents.includes('../assets/harbour/horizon-2.webp') && !contents.includes('horizon.webp'));
});

test('a stylesheet the build is unsure of stops it', async () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const squeeze = (warnings) => squeezeStyles(root, ['css/tokens.css', 'css/main.css'], async (_, { sourcefile }) => ({ code: sourcefile, warnings }));
  assert.deepEqual(await squeeze([]), ['css/tokens.css', 'css/main.css']);
  await assert.rejects(squeeze([{ text: 'odd', location: { line: 3 } }]), /css\/tokens\.css: 3: odd/);
});
