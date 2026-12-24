/**
 * Asset preloader (core/assetPreload.js): every listed art and audio URL exists on disk,
 * and preloadBatch respects concurrency, retries transient failures, and reports progress.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { artCame, ART_KEY, artUrls, audioUrls, noteArt, preloadBatch } from '../src/core/assetPreload.js';

test('every preloaded art and audio URL exists on disk and has no duplicates', () => {
  const art = artUrls();
  const audio = audioUrls();
  assert.ok(art.length > 300, `expected >300 art assets, got ${art.length}`);
  assert.ok(audio.length > 50, `expected >50 audio assets, got ${audio.length}`);
  assert.equal(new Set(art).size, art.length, 'art URLs are unique');
  assert.equal(new Set(audio).size, audio.length, 'audio URLs are unique');
  const missing = [...art, ...audio].filter((u) => !existsSync(fileURLToPath(u)));
  assert.deepEqual(missing, [], 'every preloaded asset file exists');
});

test('art that has all come once is not waited for again, until the list or its address changes', () => {
  const kept = new Map();
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); } };
  const urls = ['https://host/a/x.webp', 'https://host/a/y.webp'];
  assert.equal(artCame(storage, urls), false);
  noteArt(storage, urls);
  assert.deepEqual([...kept.keys()], [ART_KEY]);
  assert.equal(artCame(storage, urls), true);
  assert.equal(artCame(storage, [...urls, 'https://host/a/z.webp']), false, 'new art');
  assert.equal(artCame(storage, urls.map((u) => u.replace('/a/', '/b/'))), false, 'a site that has moved');
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); } };
  for (const none of [null, blocked]) { noteArt(none, urls); assert.equal(artCame(none, urls), false); }
});

test('preloadBatch enforces concurrency, retries transient errors, and reports failed URLs without throwing', async () => {
  const urls = ['a', 'b', 'c', 'd', 'e'];
  let active = 0;
  let peak = 0;
  const attempts = new Map();
  const progress = [];

  const fetchImpl = async (url) => {
    active++;
    peak = Math.max(peak, active);
    const n = (attempts.get(url) ?? 0) + 1;
    attempts.set(url, n);
    await new Promise((r) => setTimeout(r, 5));
    active--;
    // 'b' fails once then succeeds; 'd' always fails.
    if (url === 'b' && n === 1) return { ok: false, status: 503 };
    if (url === 'd') throw new Error('network error');
    return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(8) };
  };

  const res = await preloadBatch(urls, {
    concurrency: 2,
    timeoutMs: 1000,
    retries: 1,
    backoffMs: 1,
    fetchImpl,
    onProgress: (p) => progress.push(p),
  });

  assert.equal(peak, 2, 'never exceeds concurrency');
  assert.equal(res.loaded, 4);
  assert.equal(res.failed, 1);
  assert.equal(res.total, 5);
  assert.deepEqual(res.failedUrls, ['d']);
  assert.equal(attempts.get('b'), 2, 'transient failure retried once');
  assert.equal(attempts.get('d'), 2, 'permanent failure retried up to limit');
  assert.equal(progress.length, 5);
  assert.equal(progress.at(-1).ratio, 1);
});
