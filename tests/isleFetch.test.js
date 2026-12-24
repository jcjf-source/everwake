/** Lantern Isle fetched ahead of its dock (render/isle/controller.js `prefetchIsle`): started, stopped, taken over by
 * the dock, failed and asked for again. Each test has a page of its own: the module is loaded afresh. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const model = readFileSync(new URL('../assets/harbour/isle.glb.gz', import.meta.url));
let page = 0;
/** A page with a line that answers when told to: `calls` are the fetches so far, `skies` the images. */
async function open() {
  const calls = [], skies = [], ends = [];
  globalThis.Image = class { constructor() { skies.push(this); } };
  globalThis.fetch = (url, how) => new Promise((resolve, reject) => {
    how?.signal?.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError')));
    calls.push({ url, how, answer: () => resolve(new Response(model)), refuse: () => resolve(new Response('', { status: 503 })) });
  });
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  globalThis.cancelAnimationFrame = () => {};
  globalThis.document = { addEventListener() {}, hidden: false };
  const { prefetchIsle, makeIsle } = await import(`../src/render/isle/controller.js?page=${++page}`);
  /** The dock, on a canvas whose context goes as soon as the model is there, so nothing is drawn. */
  function dock() {
    const el = () => ({ addEventListener() {}, classList: { remove() {}, toggle() {} }, style: {}, dataset: {} });
    const lost = [], heard = new Map(), canvas = { ...el(), contexts: 0,
      addEventListener: (type, act) => heard.set(type, act), tell: (type) => heard.get(type)({ preventDefault() {} }), getContext() { this.contexts++; return { isContextLost: () => true, getExtension: () => ({ loseContext: () => ends.push(1) }) }; } };
    const isle = makeIsle({ canvas, horizon: el(), host: { ...el(), closest: () => null }, tip: el(), reset: el(), quality: () => ({}), lost: () => lost.push(1) });
    return { isle, lost, canvas };
  }
  return { prefetchIsle, dock, calls, skies, ends };
}
const settled = () => new Promise((r) => setTimeout(r, 20));

test('the island is fetched once ahead of its dock, behind everything else, with its sky', async () => {
  const { prefetchIsle, dock, calls, skies } = await open();
  const there = prefetchIsle();
  for (let i = 0; i < 5; i++) prefetchIsle(true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].how.priority, 'low');
  assert.deepEqual(skies.map((s) => new URL(s.src).pathname.split('/').at(-1)), ['horizon.webp']);
  calls[0].answer();
  assert.equal(await there, true);
  prefetchIsle(false);
  assert.equal(await prefetchIsle(true), true, 'what is there stays');
  dock().isle.show();
  assert.equal(calls.length, 1, 'the dock has it already');
});

test('casting off stops the early fetch, and the dock or the next visit asks afresh', async () => {
  const { prefetchIsle, dock, calls, skies } = await open();
  const there = prefetchIsle(true);
  assert.equal(await prefetchIsle(false), false);
  assert.ok(calls[0].how.signal.aborted && skies[0].src === '');
  assert.equal(await there, false);
  prefetchIsle(false);
  prefetchIsle(true);
  prefetchIsle(false);
  assert.equal(calls.length, 2);
  const { isle, lost } = dock();
  isle.show();
  assert.equal(calls.length, 3);
  assert.equal(calls[2].how, undefined);
  calls[2].answer();
  assert.equal(await prefetchIsle(true), true);
  assert.deepEqual([calls.length, lost.length], [3, 0]);
});

test('the dock takes over a fetch on its way, which can then not be stopped', async () => {
  const { prefetchIsle, dock, calls } = await open();
  const there = prefetchIsle(true);
  dock().isle.show();
  prefetchIsle(false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].how.signal.aborted, false);
  calls[0].answer();
  assert.equal(await there, true);
});

test('a failed early fetch is not repeated until the next visit, but the dock may ask at once', async () => {
  const { prefetchIsle, dock, calls } = await open();
  const there = prefetchIsle(true);
  calls[0].refuse();
  assert.equal(await there, false);
  for (let i = 0; i < 3; i++) assert.equal(await prefetchIsle(true), false);
  assert.equal(calls.length, 1);
  const { isle, lost } = dock();
  const said = console.warn;
  console.warn = () => {};
  isle.show();
  assert.equal(calls.length, 2);
  calls[1].refuse();
  await settled();
  console.warn = said;
  assert.equal(lost.length, 1);
  prefetchIsle(true);
  assert.equal(calls.length, 2);
  prefetchIsle(false);
  const next = prefetchIsle(true);
  assert.equal(calls.length, 3);
  calls[2].answer();
  assert.equal(await next, true);
});

test('a fetch that was stopped cannot spoil the one after it', async () => {
  const { prefetchIsle, calls } = await open();
  prefetchIsle(true);
  prefetchIsle(false);
  const there = prefetchIsle(true);
  await settled(); // (by now the first has said that it was stopped)
  prefetchIsle(true);
  assert.equal(calls.length, 2);
  calls[1].answer();
  assert.equal(await there, true);
});

test('a dock that closes before it drew makes no context to end', async () => {
  const { dock, ends, calls } = await open();
  const first = dock();
  first.isle.dispose();
  assert.equal(first.canvas.contexts, 0);
  const second = dock();
  second.isle.show();
  second.isle.dispose();
  assert.ok(second.canvas.contexts > 0);
  assert.equal(calls.length, 1);
  assert.equal(ends.length, 0, 'a lost context is not ended twice');
});

test('an island that cannot be had is reported, but not to a dock that has closed', async (t) => {
  const { dock, calls } = await open(), warned = t.mock.method(console, 'warn', () => {});
  const shut = dock();
  shut.isle.show();
  shut.isle.dispose();
  calls[0].refuse();
  await settled();
  assert.deepEqual([warned.mock.callCount(), shut.lost.length], [0, 0]);
  const waiting = dock();
  waiting.isle.show();
  calls[1].refuse();
  await settled();
  assert.deepEqual([warned.mock.callCount(), waiting.lost.length], [1, 1]);
});

test('a picture lost comes back with its context, also from behind another page', async () => {
  for (const hidden of [false, true]) {
    const { dock, calls } = await open(), { isle, lost, canvas } = dock();
    isle.show();
    calls[0].answer();
    await settled();
    if (hidden) isle.hide();
    assert.equal(canvas.contexts, 1);
    canvas.tell('webglcontextlost');
    assert.equal(lost.length, 1);
    await settled();
    canvas.tell('webglcontextrestored');
    await settled();
    assert.equal(canvas.contexts, 2, hidden ? 'hidden' : 'in sight');
    isle.dispose();
  }
});
