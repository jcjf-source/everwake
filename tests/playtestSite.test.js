import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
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

test('the phone build refuses the GitHub Pages destination and its subdirectories', () => {
  const pages = fileURLToPath(new URL('../_site/', import.meta.url));
  for (const out of [pages, join(pages, 'private')]) assert.throws(() => stage(out), /outside the public _site/);
});

test('a private phone build serves the ordinary page unchanged and the playtest on a page of its own', () => {
  const out = mkdtempSync(join(tmpdir(), 'everwake-site-'));
  try {
    stage(out);
    const page = readFileSync(join(out, 'index.html'), 'utf8');
    assert.equal(page, readFileSync(new URL('../index.html', import.meta.url), 'utf8'));
    assert.ok(!page.includes(PLAYTEST_PAGE) && !page.includes('previewReach'));
    const hidden = readFileSync(join(out, PLAYTEST_PAGE), 'utf8');
    assert.match(hidden, /name="robots" content="noindex, nofollow"/);
    assert.match(hidden, /previewReach\.js\?orders&keep'; import '\.\/src\/main\.js'/);
    assert.ok(!hidden.includes('property="og:'));
    for (const file of ['favicon.svg', '.nojekyll', 'src/main.js', 'src/world/reach.js', 'tools/previewReach.js', 'tools/crew-orders.html']) {
      assert.ok(existsSync(join(out, file)), file);
    }
    assert.ok(!existsSync(join(out, 'tools/browser')) && !existsSync(join(out, 'tests')));
    assert.throws(() => stage(out), /not empty/);
  } finally { rmSync(out, { recursive: true, force: true }); }
  assert.throws(() => playtestHtml('<html></html>'), /main\.js/);
});
