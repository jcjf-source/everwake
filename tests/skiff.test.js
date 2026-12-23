import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { KINDS, mapGeometry, readSkiff, SKIFF } from '../src/render/skiffModel.js';
import { buildModel } from '../src/render/figureModels.js';
import { mapFigures } from '../src/render/figurePlace.js';
import { PROW_SHAPES } from '../src/render/voyageArt.js';
import { BANNERS } from '../src/data/banners.js';

const PARTS = ['skiff', 'skiffMap', 'skiffGuns', 'skiffHarpoon', 'skiffPlates', 'skiffSilks', 'skiffBanner', 'skiffShield', 'skiffFoam'];

test('the skiff opens with every fitting, and each is sound', () => {
  assert.deepEqual([...SKIFF.keys()].sort(), [...PARTS].sort());
  for (const [name, geo] of SKIFF) {
    const count = geo.attributes.position.count;
    assert.ok(count > 0 && geo.index.count % 3 === 0, name);
    assert.ok(geo.index.array.every((i) => i < count), `${name}: corners`);
    for (const [id, a] of Object.entries(geo.attributes)) {
      assert.equal(a.count, count, `${name} ${id}`);
      assert.ok(a.array.every(Number.isFinite), `${name} ${id}`);
    }
    assert.ok(geo.attributes.color.array.every((v) => v >= 0 && v <= 1), `${name}: colours`);
    assert.ok(geo.attributes.aWind.array.every((v) => v >= -0.01 && v <= 1.01), `${name}: wind and shade`);
  }
  const kinds = new Set(SKIFF.get('skiff').attributes.aKind.array);
  assert.equal(kinds.size, Object.keys(KINDS).length, 'wood, paint, cloth, rope, metal and glass');
});

test('without WebGL the skiff uses the painted fallback without a renderer error', async (t) => {
  const { skiffStage } = await import('../src/render/skiffStage.js?painted');
  const errors = t.mock.method(console, 'error', () => {});
  const warnings = t.mock.method(console, 'warn', () => {});
  const contexts = [];
  const canvas = {
    addEventListener() {},
    setAttribute() {},
    getContext(type) { contexts.push(type); return null; },
  };
  globalThis.document = { createElement: () => canvas };
  t.after(() => { delete globalThis.document; });
  assert.equal(skiffStage(), null);
  assert.equal(skiffStage(), null);
  assert.equal(errors.mock.callCount(), 0);
  assert.equal(warnings.mock.callCount(), 0);
  assert.deepEqual(contexts, ['webgl2', 'webgl'], 'check both paths just once');
});

test('the map draws the new skiff within a lane, light enough for a phone', () => {
  const geo = buildModel('coast:boat0');
  assert.equal(geo.index, SKIFF.get('skiffMap').index);
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox;
  assert.ok(min.y > -0.2 && min.y < 0 && max.y < 2.4, 'keel and mast');
  assert.ok(Math.max(-min.z, max.z) < 0.87, 'beam');
  assert.ok(min.x > -1.6 && max.x < 1.9, 'length');
  assert.ok(geo.index.count / 3 < 20000);
  assert.ok(mapGeometry(SKIFF.get('skiffMap')).attributes.aGlow.array.some((v) => v > 200), 'the lantern is lit');
  // The other hulls keep their own models.
  assert.equal(buildModel('coast:boat1').index, null);
});

test('her lantern lights the water off the bow, whichever way she heads', () => {
  for (const turn of [0, 1, -2.2]) {
    const { figures } = mapFigures({ view: { size: 40, heightAt: () => 0 }, tileAt: () => null, cells: [],
      boat: { key: 'coast:boat0', x: 3, z: 4, turn, scale: 1, aboard: true } });
    const { light } = figures.find((f) => f.boat);
    assert.ok(Math.abs(light.x - 1.41 * Math.cos(turn)) < 1e-9 && Math.abs(light.z + 1.41 * Math.sin(turn)) < 1e-9);
  }
});

test('the packed skiff is Blender\'s export, and there is a prow for every banner', () => {
  const raw = readSkiff(readFileSync(new URL('../tools/blender/lantern-skiff.raw.glb', import.meta.url)));
  const packed = readSkiff(gunzipSync(readFileSync(new URL('../assets/models/lantern-skiff.glb.gz', import.meta.url))));
  for (const name of PARTS) {
    const a = raw.get(name).attributes.position.array, b = packed.get(name).attributes.position.array;
    assert.equal(a.length, b.length, name);
    assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 1e-4), name);
  }
  assert.equal(PROW_SHAPES.length, BANNERS.length);
});
