import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve, sep } from 'node:path';
import { resolveRequestPath, parseRange } from '../tools/serve.mjs';

const root = resolve('/srv/everwake');

const inside = (p) => p === root || p.startsWith(root + sep);

test('maps URL paths inside the project root', () => {
  assert.equal(resolveRequestPath(root, '/'), root);
  assert.equal(resolveRequestPath(root, '/src/main.js?v=1'), resolve(root, 'src/main.js'));
  assert.equal(resolveRequestPath(root, '/css/main.css#x'), resolve(root, 'css/main.css'));
});

test('traversal attempts never resolve outside the root', () => {
  for (const url of ['/../secret.txt', '/%2e%2e/secret.txt', '/src/../../x', '/..%2f..%2fx', '/a/../b']) {
    const out = resolveRequestPath(root, url);
    assert.ok(out === null || inside(out), `${url} -> ${out}`);
  }
});

test('byte ranges: a part of the file, to the end, or its tail; anything else is the whole file', () => {
  assert.deepEqual(parseRange('bytes=0-99', 1000), { start: 0, end: 99 });
  assert.deepEqual(parseRange('bytes=500-', 1000), { start: 500, end: 999 });
  assert.deepEqual(parseRange('bytes=-200', 1000), { start: 800, end: 999 });
  assert.deepEqual(parseRange('bytes=900-5000', 1000), { start: 900, end: 999 });
  for (const header of [undefined, '', 'bytes=-', 'bytes=1000-', 'bytes=5-2', 'items=0-5', 'bytes=0-1,5-9']) {
    assert.equal(parseRange(header, 1000), null, String(header));
  }
});
