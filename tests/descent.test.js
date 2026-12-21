import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from '../src/vendor/three.module.min.js';
import { createRng } from '../src/core/rng.js';
import { qualityProfile } from '../src/core/quality.js';
import { STAIR_LANDINGS } from '../src/data/events/pass.js';
import { LENGTH, onPath } from '../src/render/stairPath.js';
import { createReachSky, SEA } from '../src/render/reachSky.js';
import { createReachWater } from '../src/render/reachWater.js';
import { ambienceLevels } from '../src/audio/ambience.js';

test('the stair bends both ways and descends steadily to a level shelf high above the sea', () => {
  let p = onPath(0);
  let left = false, right = false;
  for (let d = .125; d <= LENGTH; d += .125) {
    const next = onPath(d);
    assert.ok(Math.abs(Math.hypot(p.x-next.x, p.z-next.z) - .125) < .00001);
    assert.ok(next.y <= p.y && next.z < p.z);
    if (next.x < p.x - .05) left = true;
    if (next.x > p.x + .05) right = true;
    p = next;
  }
  assert.ok(left && right);
  assert.ok(onPath(0).y - p.y > 8);
  assert.ok(p.y - SEA > 200);
  assert.equal(onPath(LENGTH - 8).y, p.y);
  for (let i = 0; i < STAIR_LANDINGS.length; i++) {
    const d = LENGTH * i / (STAIR_LANDINGS.length - 1);
    assert.equal(onPath(d - .5).y, onPath(Math.min(LENGTH, d + .5)).y);
  }
});

test('the sound of the coast carries through the tunnel and opens out at the last bend', () => {
  const below = ambienceLevels('coast', null, { inside: true });
  const above = ambienceLevels('coast');
  assert.ok(below.wash > 0 && below.wash < above.wash);
  assert.ok(above.muffle > below.muffle && above.wind > below.wind);
});

test('the reflection follows the camera across sea level and always restores the main view', () => {
  const sky = createReachSky(createRng(1037).next);
  const ocean = createReachWater(sky, qualityProfile('high'));
  const camera = new PerspectiveCamera(58, 16 / 9, .9, 15000);
  camera.position.set(-3, 2, 6);
  camera.lookAt(8, -4, -18);
  const forward = camera.getWorldDirection(new Vector3());
  const screen = {}, planes = [];
  let target = screen;
  const renderer = {
    clippingPlanes: planes,
    getRenderTarget: () => target,
    setRenderTarget(next) { target = next; },
    render(_, mirror) {
      assert.equal(ocean.mesh.visible, false, 'never reflect the water into itself');
      assert.notEqual(target, screen);
      assert.equal(mirror.position.y, 2 * SEA - camera.position.y);
      const direction = mirror.getWorldDirection(new Vector3());
      assert.ok(direction.distanceTo(new Vector3(forward.x, -forward.y, forward.z)) < 1e-8);
      assert.equal(this.clippingPlanes[0].distanceToPoint(new Vector3(0, SEA, 0)), 0);
      throw new Error('interrupted reflection');
    },
  };
  assert.throws(() => ocean.prepare(renderer, {}, camera), /interrupted reflection/);
  assert.equal(ocean.mesh.visible, true);
  assert.equal(target, screen);
  assert.equal(renderer.clippingPlanes, planes);
  ocean.mesh.material.dispose();
  ocean.mesh.geometry.dispose();
  sky.material.dispose();
  sky.geometry.dispose();
});

test('Low keeps moving water without allocating a second view of the storm', () => {
  const sky = createReachSky(createRng(1037).next);
  const ocean = createReachWater(sky, qualityProfile('low'));
  const camera = new PerspectiveCamera();
  camera.lookAt(2, -1, -3);
  ocean.prepare(null, null, camera);
  assert.ok(ocean.mesh.visible && ocean.mesh.geometry.index.count > 0);
  assert.equal(ocean.mesh.material.uniforms.reflection.value, undefined);
  assert.equal(ocean.mesh.material.uniforms.clock, sky.material.uniforms.clock);
  ocean.mesh.material.dispose();
  ocean.mesh.geometry.dispose();
  sky.material.dispose();
  sky.geometry.dispose();
});
