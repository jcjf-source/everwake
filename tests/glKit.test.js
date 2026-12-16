/**
 * The shader additions (render/glKit.js extend): every hook lands in three.js r150's standard shader,
 * after the chunk it is meant to follow. If an upgrade of three moves or renames a chunk, this fails
 * rather than the effect quietly going missing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.min.js';
import { extend } from '../src/render/glKit.js';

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
