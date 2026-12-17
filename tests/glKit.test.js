/**
 * The shader additions (render/glKit.js extend): every hook lands in three.js r150's standard shader,
 * after the chunk it is meant to follow. If an upgrade of three moves or renames a chunk, this fails
 * rather than the effect quietly going missing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.min.js';
import { extend, LIT_ONLY } from '../src/render/glKit.js';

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
