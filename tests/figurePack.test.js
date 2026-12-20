import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseGlb, gunzipGlb } from '../src/render/glbLoader.js';

const RAW = new URL('../tools/blender/everwake-figures.raw.glb', import.meta.url);
const PACKED = new URL('../assets/models/everwake-figures.glb.gz', import.meta.url);
// (tools/pack-figures.mjs POINT_STEP and MOVE_STEP; not imported, as importing the tool runs it.)
const POINT_STEP = 1 / 16384;
const MOVE_STEP = 1 / 2048;

test('the packed figures are Blender\'s export to within half a step (rebuilt by tools/pack-figures.mjs after each export)', () => {
  const raw = parseGlb(readFileSync(RAW));
  const packed = parseGlb(gunzipSync(readFileSync(PACKED)));
  assert.deepEqual([...packed.keys()].sort(), [...raw.keys()].sort(), 'the same models');
  const worst = (a, b) => { let w = 0; for (let i = 0; i < a.length; i++) w = Math.max(w, Math.abs(a[i] - b[i])); return w; };
  for (const [name, r] of raw) {
    const p = packed.get(name);
    assert.equal(p.pos.length, r.pos.length, `${name}: as many points`);
    assert.ok(worst(p.pos, r.pos) <= POINT_STEP / 2 + 1e-6, `${name}: points within half a step (${worst(p.pos, r.pos)})`);
    assert.ok(worst(p.col, r.col) <= 2, `${name}: colours (shaded by height and normal: a sliver triangle's normal moves with its points, by a shade or two)`);
    assert.deepEqual(p.role, r.role, `${name}: roles`);
    assert.deepEqual(p.glow, r.glow, `${name}: glow`);
    assert.deepEqual((p.morphs ?? []).map((m) => m.name), (r.morphs ?? []).map((m) => m.name), `${name}: the same poses`);
    (r.morphs ?? []).forEach((m, t) => assert.ok(worst(p.morphs[t].delta, m.delta) <= MOVE_STEP / 2 + 1e-6, `${name} ${m.name}: moves within half a step`));
  }
});

test('the figures\' file opens whether it comes gzipped or already undone by the host', async () => {
  const gz = new Uint8Array(readFileSync(PACKED));
  const plain = await gunzipGlb(gz);
  assert.equal(new TextDecoder().decode(plain.subarray(0, 4)), 'glTF');
  assert.equal(await gunzipGlb(plain), plain, 'plain bytes are given back as they are');
});
