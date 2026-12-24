import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isPublicAsset, siteHtml, stylesheetsOf } from '../tools/site-parts.mjs';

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
  for (const f of ['assets/models/everwake-figures.blend', 'assets/models/everwake-figures.blend1', 'assets/models/lantern-skiff.glb.gz']) assert.ok(!isPublicAsset(f, css), f);
  for (const f of ['assets', 'assets/ui', 'assets/ui/frame-basalt.webp', 'assets/models/everwake-figures.glb.gz', 'assets/sanctuary/cairn.glb.gz']) assert.ok(isPublicAsset(f, css), f);
  for (const [, f] of css.matchAll(/url\("?\.\.\/(assets\/[^")]+)/g)) assert.ok(isPublicAsset(f, css), f);
  assert.ok(!isPublicAsset('assets/ui/reach/btn-hull.webp', 'url(../assets/ui/btn-slate.webp)'));
  assert.ok(isPublicAsset('assets/ui/reach/btn-hull.webp', 'url(../assets/ui/reach/btn-hull.webp)'), 'unless the public page has come to use it');
});
