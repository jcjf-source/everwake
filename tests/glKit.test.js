/**
 * The shader additions (render/glKit.js extend): every hook lands in three.js r150's standard shader,
 * after the chunk it is meant to follow. If an upgrade of three moves or renames a chunk, this fails
 * rather than the effect quietly going missing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.min.js';
import { extend, LIT_ONLY, NINE_READS, Pool } from '../src/render/glKit.js';

test('every hook of extend() lands after its chunk in the standard shader', () => {
  const mat = extend(new THREE.MeshStandardMaterial(), { uMark: { value: 1 } }, {
    vDecl: '/*vDecl*/', vBegin: '/*vBegin*/', vColor: '/*vColor*/',
    fDecl: '/*fDecl*/', fColor: '/*fColor*/', fRoughness: '/*fRoughness*/', fNormal: '/*fNormal*/',
    fEmissive: '/*fEmissive*/', fLight: '/*fLight*/', fLast: '/*fLast*/', glint: [0.4, 0.3],
  });
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  mat.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uMark.value, 1);
  const after = (src, chunk, mark) => {
    const at = src.indexOf(`#include <${chunk}>`);
    assert.ok(at >= 0, `${chunk} is in the shader`);
    assert.ok(src.indexOf(mark) > at, `${mark} after ${chunk}`);
  };
  after(shader.vertexShader, 'common', '/*vDecl*/');
  after(shader.vertexShader, 'begin_vertex', '/*vBegin*/');
  after(shader.vertexShader, 'color_vertex', '/*vColor*/');
  after(shader.fragmentShader, 'common', '/*fDecl*/');
  after(shader.fragmentShader, 'color_fragment', '/*fColor*/');
  after(shader.fragmentShader, 'roughnessmap_fragment', '/*fRoughness*/');
  after(shader.fragmentShader, 'normal_fragment_maps', '/*fNormal*/');
  after(shader.fragmentShader, 'emissivemap_fragment', '/*fEmissive*/');
  after(shader.fragmentShader, 'lights_fragment_end', '/*fLight*/');
  after(shader.fragmentShader, 'encodings_fragment', '/*fLast*/');
  // In the order the shader runs them: colour, roughness, normal, emissive, light.
  const order = ['/*fColor*/', '/*fRoughness*/', '/*fNormal*/', '/*fEmissive*/', '/*fLight*/'].map((m) => shader.fragmentShader.indexOf(m));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  // The glint's soft ceiling, after the specular is summed.
  assert.match(shader.fragmentShader, /vec3 totalSpecular = [^;]+;\ntotalSpecular \*= 0\.400;\ntotalSpecular \/= 1\.0 \+ totalSpecular \/ 0\.300;/);
});

test('a light that comes to nothing is not summed: the gate stands in for three\'s own lights by the names three calls', () => {
  const mat = extend(new THREE.MeshStandardMaterial(), {}, { fLight: '/*fLight*/' });
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  mat.onBeforeCompile(shader);
  const f = shader.fragmentShader;
  const at = (s) => { const i = f.indexOf(s); assert.ok(i >= 0, `${s} is in the shader`); return i; };
  // After what it stands in for is declared, and before it is called.
  assert.ok(at(LIT_ONLY) > at('#include <lights_pars_begin>') && at(LIT_ONLY) > at('#include <lights_physical_pars_fragment>'));
  assert.ok(at(LIT_ONLY) < at('#include <lights_fragment_begin>'));
  // The surface's colour goes on once, after the last light and before anything of ours or the sky's is added.
  const tint = at('reflectedLight.directDiffuse *= BRDF_Lambert( material.diffuseColor );');
  assert.ok(tint > at('#include <lights_fragment_begin>') && tint < at('#include <lights_fragment_end>') && tint < at('/*fLight*/'));
  const { lights_pars_begin: pars, lights_physical_pars_fragment: physical, lights_fragment_begin: begin } = THREE.ShaderChunk;
  for (const name of ['getPointLightInfo', 'getDirectionalLightInfo', 'getLightProbeIrradiance']) {
    assert.ok(pars.includes(`${name}(`) && begin.includes(`${name}(`), `three calls ${name}`);
    assert.ok(LIT_ONLY.includes(`#define ${name}`));
  }
  assert.ok(physical.includes('#define RE_Direct\t\t\t\tRE_Direct_Physical') && begin.includes('RE_Direct( directLight, geometry, material, reflectedLight );'));
  // `visible` is what three asks before it looks in the sun's shadow map, so a face turned from the sun costs no look.
  assert.match(begin, /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap/);
  // The sum written out in litDirect is three's own (without the clear coat, sheen and iridescence no material here has).
  assert.ok(physical.includes('reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometry.viewDir, geometry.normal, material.specularColor, material.specularF90, material.roughness );'));
  assert.ok(physical.includes('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );'));
});

test('nine reads of the sun\'s shadow map come to what three\'s seventeen do, wherever in a texel the point falls', () => {
  const three = THREE.ShaderChunk.shadowmap_pars_fragment;
  // three's own points, from its shader: x and y are each dx0…dx3 (−1, 1, −½, ½ of a texel) or nothing.
  const pcf = three.slice(three.indexOf('SHADOWMAP_TYPE_PCF )'), three.indexOf('SHADOWMAP_TYPE_PCF_SOFT'));
  const step = { 0: -1, 1: 1, 2: -0.5, 3: 0.5 };
  const of = (s) => (s.startsWith('d') ? step[s[2]] : 0);
  const points = [...pcf.matchAll(/shadowCoord\.xy(?: \+ vec2\( ([\w.]+), ([\w.]+) \))?, shadowCoord\.z/g)].map(([, x = '0', y = '0']) => [of(x), of(y)]);
  assert.equal(points.length, 17);
  // Ours, from the shader: its weight, and where it reads (n is the near side's step).
  const body = NINE_READS.slice(NINE_READS.indexOf('shadow = ('));
  const reads = []; let weight = 1;
  for (const [, w, at] of body.matchAll(/(\d\.0) \*|shadowMap, (mid[^;]*?), z \)/g)) {
    if (w) { weight = Number(w); continue; }
    reads.push([weight, (nx, ny) => {
      const m = at.match(/^mid(?: ([+-]) (?:near|vec2\( (.+), (.+) \)))?$/);
      if (!m[1]) return [0, 0];
      const sign = m[1] === '-' ? -1 : 1;
      const part = (t, n) => (t === undefined ? n : t === '0.0' ? 0 : t.startsWith('-') ? -n : n);
      return [sign * part(m[2], nx), sign * part(m[3], ny)];
    }]);
    if (weight !== 3 || reads.length === 3) weight = 1; // (the 3 is for the two in its brackets)
  }
  assert.equal(reads.length, 9);
  assert.equal(reads.reduce((n, [w]) => n + w, 0), 17);
  for (const fx of [0, 0.2, 0.49, 0.5, 0.75, 0.99]) for (const fy of [0, 0.3, 0.5, 0.9]) {
    const want = {}; const got = {};
    const add = (into, x, y, w) => { const k = `${x + 0},${y + 0}`; into[k] = (into[k] ?? 0) + w; };
    for (const [dx, dy] of points) add(want, Math.floor(fx + dx), Math.floor(fy + dy), 1);
    const n = [fx >= 0.5 ? 1 : -1, fy >= 0.5 ? 1 : -1];
    for (const [w, at] of reads) add(got, ...at(...n), w);
    assert.deepEqual(got, want, `at ${fx}, ${fy} of a texel`);
  }
});

test('a steady pool sends only what has changed since it was last sent', () => {
  const scene = new THREE.Scene();
  const pool = new Pool(scene, new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), { extras: { aLit: 2 }, steady: true });
  const fill = (list) => {
    pool.begin();
    for (const [x, r, lit] of list) { const i = pool.add(x, 0, 0, 1, 1, 1, 0, r, 0, 0, 0); pool.x.aLit[i * 2] = lit; }
    pool.end();
  };
  const attrs = () => ({ m: pool.mesh.instanceMatrix, c: pool.mesh.instanceColor, lit: pool.mesh.geometry.attributes.aLit });
  const versions = () => Object.values(attrs()).map((a) => a.version);
  /** As three does once it has sent them. */
  const upload = () => { for (const a of Object.values(attrs())) a.updateRange.count = -1; };
  fill([[1, 0.5, 1], [2, 0.5, 1]]);
  upload();
  const first = versions();
  fill([[1, 0.5, 1], [2, 0.5, 1]]);
  assert.deepEqual(versions(), first, 'the same again: nothing is sent');
  fill([[1, 0.5, 1], [3, 0.5, 1]]);
  assert.deepEqual(versions(), [first[0] + 1, first[1], first[2]], 'one moved: its place is sent, and nothing else');
  assert.deepEqual(attrs().m.updateRange, { offset: 28, count: 1 }, 'only the moved x coordinate');
  // Filled twice before it could be sent: the longer stretch still goes, for it is counted as sent.
  fill([[1, 0.5, 1]]);
  fill([[9, 0.5, 1]]);
  assert.deepEqual(attrs().m.updateRange, { offset: 12, count: 17 }, 'include both pending changes');
  upload();
  // One more than ever before: what was never sent is.
  const then = versions();
  fill([[9, 0.5, 1], [3, 0.5, 1], [4, 0.5, 2]]);
  assert.ok(versions().every((v, i) => v > then[i]));
  assert.deepEqual(attrs().lit.updateRange, { offset: 4, count: 2 });
  // Grown past its size: new buffers, all sent afresh.
  fill(Array.from({ length: 9 }, (_, i) => [i, 0.5, 1]));
  assert.equal(pool.mesh.count, 9);
  assert.equal(attrs().m.updateRange.count, 144);
});

test('a figure carries its veil and idle motion in one slot through growth and culling', () => {
  const pool = new Pool(new THREE.Scene(), new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(),
    { extras: { aVeil: 4 }, sifted: true, steady: true, cap: 1 });
  pool.begin();
  for (let x = 0; x < 3; x++) {
    const i = pool.add(x, 0, 0, 1, 1, 1, 0, 1, 1, 1, x / 4);
    pool.x.aVeil.set([x + 1, x + 2, x + 3], i * 4 + 1);
  }
  pool.end();
  pool.show(x => x !== 1);
  assert.deepEqual([...pool.mesh.geometry.attributes.aVeil.array.slice(0, 8)], [0, 1, 2, 3, 0.5, 3, 4, 5]);
});

test('growing a figure pool keeps the original vertex and pose data', () => {
  const geo = new THREE.BoxGeometry();
  const pose = geo.attributes.position.clone();
  geo.morphAttributes.position = [pose];
  geo.morphTargetsRelative = true;
  const pool = new Pool(new THREE.Scene(), geo, new THREE.MeshStandardMaterial(), { cap: 1 });
  for (const count of [1, 5]) {
    pool.begin();
    for (let i = 0; i < count; i++) pool.add(i, 0, 0, 1, 1, 1, 0, 1, 1, 1, 0);
    pool.end();
    assert.equal(pool.mesh.geometry.attributes.position.array, geo.attributes.position.array);
    assert.equal(pool.mesh.geometry.morphAttributes.position[0].array, pose.array);
    assert.deepEqual(pool.mesh.morphTargetInfluences, [0]);
    assert.equal(pool.mesh.count, count);
  }
});

test('reusing terrain across a pan matches rebuilding the same cells in their new order', () => {
  const make = () => new Pool(new THREE.Scene(), new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(),
    { cap: 2, sifted: true, steady: true, extras: { aMix: 3, aOpen: 1 } });
  const pan = make();
  const fresh = make();
  const add = (p, x) => {
    const i = p.add(x, x / 2, -x, 1 + x / 4, 1 + x, 1, x / 5, 1, 0.5, x / 10, x % 2, x / 40);
    p.x.aMix.set([x, 2 * x, x + 2], i * 3);
    p.x.aOpen[i] = x + 3;
  };
  let old = [];
  for (const row of [[1, 2], [3, 2, 1, 4], [2, 4, 5], [5, 6, 2, 7, 4], [], [8]]) {
    pan.begin(true);
    fresh.begin();
    for (const x of row) {
      const from = old.indexOf(x);
      if (from < 0) add(pan, x);
      else assert.equal(pan.repeat(from), row.indexOf(x));
      add(fresh, x);
    }
    for (const p of [pan, fresh]) { p.end(); p.show(x => x !== 2); }
    assert.equal(pan.caster.count, row.length);
    assert.deepEqual(pan.m, fresh.m);
    assert.deepEqual(pan.c, fresh.c);
    assert.deepEqual(pan.wide, fresh.wide);
    assert.deepEqual(pan.x, fresh.x);
    assert.deepEqual(pan.out, fresh.out);
    old = row;
  }
});
