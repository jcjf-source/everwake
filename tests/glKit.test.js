/**
 * The shader additions (render/glKit.js extend): every hook lands in three.js r150's standard shader,
 * after the chunk it is meant to follow. If an upgrade of three moves or renames a chunk, this fails
 * rather than the effect quietly going missing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.min.js';
import { extend, Pool } from '../src/render/glKit.js';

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
  assert.equal(attrs().m.updateRange.count, 32);
  // Filled twice before it could be sent: the longer stretch still goes, for it is counted as sent.
  fill([[1, 0.5, 1]]);
  fill([[9, 0.5, 1]]);
  assert.equal(attrs().m.updateRange.count, 32);
  upload();
  // One more than ever before: what was never sent is.
  const then = versions();
  fill([[9, 0.5, 1], [3, 0.5, 1], [4, 0.5, 2]]);
  assert.ok(versions().every((v, i) => v > then[i]));
  assert.equal(attrs().lit.updateRange.count, 6);
  // Grown past its size: new buffers, all sent afresh.
  fill(Array.from({ length: 9 }, (_, i) => [i, 0.5, 1]));
  assert.equal(pool.mesh.count, 9);
  assert.equal(attrs().m.updateRange.count, 144);
});
