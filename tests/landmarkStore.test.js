import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLandmark } from '../src/render/landmarkModels.js';
import { landmarkGeometry, packGeometry, unpackGeometry, warmLandmarks } from '../src/render/landmarkStore.js';

const same = (a, b) => {
  assert.deepEqual(Object.keys(a.attributes), Object.keys(b.attributes));
  for (const name of Object.keys(a.attributes)) {
    const [x, y] = [a.attributes[name], b.attributes[name]];
    assert.equal(x.array.constructor, y.array.constructor, name);
    assert.deepEqual([x.itemSize, x.normalized, x.count], [y.itemSize, y.normalized, y.count], name);
    assert.ok(Buffer.from(x.array.buffer).equals(Buffer.from(y.array.buffer)), name);
  }
  assert.deepEqual(a.userData, b.userData);
  assert.equal(a.index, b.index);
};

test('a kept landmark, and one that came back from the worker, are the carved one to the byte', () => {
  const key = 'lookout_ashlands';
  const fresh = buildLandmark(key);
  same(landmarkGeometry(key), fresh);
  same(landmarkGeometry(key), fresh);
  same(unpackGeometry(structuredClone(packGeometry(fresh))), fresh);
  assert.notEqual(landmarkGeometry(key), landmarkGeometry(key), 'each who asks has a geometry of its own');
});

test('without workers, asking ahead does nothing and the landmark is carved when wanted', () => {
  assert.equal(typeof globalThis.Worker, 'undefined');
  warmLandmarks(['lair_greenwood']);
  assert.ok(landmarkGeometry('lair_greenwood').attributes.position.count > 1000);
});
